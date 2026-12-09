// ---------- net.js : host-authoritative networking (PeerJS or loopback) ----------
// Host: owns the game. Clients send commands, host applies them and broadcasts the new state (per-key diffs, gzip).
// This file knows nothing about the career: the host is given a `game` adapter (see Net.Host).
'use strict';
(function(){
const Net = TR.Net = {};
const PREFIX = 'tlr-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // no I L O 0 1
Net.PREFIX = PREFIX; Net.PROTO = 1;
Net.CMDS = ['ready','unready','holiday','back','advance','forceAdvance','setLineup','autoLineup','setTactics','setTraining','offer','terms','respond','answerBid','renew','release','shortlist','upgrade','moveBudget','scout','takeJob','simMatch','matchResult'];
Net.makeCode = function(n){ n=n||6; let s=''; const a=new Uint32Array(n); (window.crypto||window.msCrypto).getRandomValues(a); for(let i=0;i<n;i++) s+=ALPHA[a[i]%ALPHA.length]; return s; };
Net.normCode = function(s){ return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'').slice(0,8); };
Net.validCode = function(s){ s=Net.normCode(s); return s.length>=5 && s.length<=6 && [...s].every(c=>ALPHA.indexOf(c)>=0); };
const rid = ()=>Net.makeCode(10) + Net.makeCode(10);
const clampStr = (s,n)=>String(s==null?'':s).replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,n);
const sleep = ms=>new Promise(r=>setTimeout(r,ms));

// ---------- gzip helpers (state frames) ----------
const CAN_GZ = typeof CompressionStream!=='undefined' && typeof DecompressionStream!=='undefined' && typeof Response!=='undefined';
async function gz(str){ const cs=new CompressionStream('gzip'); const w=cs.writable.getWriter(); w.write(new TextEncoder().encode(str)); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); }
async function gunz(u8){ const ds=new DecompressionStream('gzip'); const w=ds.writable.getWriter(); w.write(u8); w.close(); return new TextDecoder().decode(await new Response(ds.readable).arrayBuffer()); }
async function packFrame(str){ if(CAN_GZ && str.length>1500){ try{ return {z:await gz(str)}; }catch(e){} } return {j:str}; }
async function unpackFrame(m){ if(m.z){ const u=m.z instanceof Uint8Array? m.z : new Uint8Array(m.z.buffer||m.z); return JSON.parse(await gunz(u)); } return JSON.parse(m.j); }
Net.gz = gz; Net.gunz = gunz;

// ---------- transports ----------
// conn: {send(obj), close(), open:bool, onData(fn), onClose(fn)}
function wrapPeerConn(c){
  const w={ open:false, _q:[], _d:[], _c:[], raw:c, peerId:c.peer,
    send(o){ if(w.open){ try{ c.send(o); }catch(e){ console.warn('send failed',e); } } else w._q.push(o); },
    close(){ try{ c.close(); }catch(e){} },
    onData(f){ w._d.push(f); }, onClose(f){ w._c.push(f); } };
  const opened=()=>{ w.open=true; for(const o of w._q.splice(0)) try{ c.send(o); }catch(e){} if(w._onOpen) w._onOpen(); };
  c.on('open', opened); if(c.open) opened();
  c.on('data', d=>{ for(const f of w._d) f(d); });
  let closed=false; const cl=()=>{ if(closed) return; closed=true; w.open=false; for(const f of w._c) f(); };
  c.on('close', cl); c.on('error', cl);
  return w;
}
Net.transports = {
  peer: {
    name:'peer',
    listen(code, h){ let tries=0, peer=null, dead=false; const handle={ code, destroy(){ dead=true; try{ peer&&peer.destroy(); }catch(e){} } };
      const go=()=>{ if(typeof Peer==='undefined'){ h.onError({type:'nopeer', message:'PeerJS is not loaded'}); return; }
        peer=new Peer(PREFIX+code, {debug:0});
        peer.on('open', ()=>{ if(!dead) h.onOpen(code); });
        peer.on('connection', c=>{ if(dead) return; const w=wrapPeerConn(c); h.onConn(w); });
        peer.on('disconnected', ()=>{ if(!dead){ try{ peer.reconnect(); }catch(e){} } });
        peer.on('error', e=>{ if(e.type==='unavailable-id' && !handle.fixed && tries++<8){ try{ peer.destroy(); }catch(x){} code=handle.code=Net.makeCode(); go(); return; } if(e.type==='network'||e.type==='disconnected'||e.type==='socket-error'||e.type==='socket-closed'){ if(h.onWarn) h.onWarn(e); return; } h.onError(e); }); };
      handle.fixed=!!h.fixed; go(); return handle; },
    connect(code, h){ let peer=null, dead=false, done=false; const handle={ destroy(){ dead=true; try{ peer&&peer.destroy(); }catch(e){} } };
      if(typeof Peer==='undefined'){ setTimeout(()=>h.onError({type:'nopeer', message:'PeerJS is not loaded'}),0); return handle; }
      peer=new Peer({debug:0});
      const tm=setTimeout(()=>{ if(!done&&!dead){ done=true; h.onError({type:'timeout', message:'Could not reach the room (timed out).'}); handle.destroy(); } }, 15000);
      peer.on('open', ()=>{ if(dead) return; const c=peer.connect(PREFIX+code, {reliable:true}); const w=wrapPeerConn(c); w._onOpen=()=>{ if(done) return; done=true; clearTimeout(tm); h.onOpen(w); }; });
      peer.on('error', e=>{ if(done||dead) return; done=true; clearTimeout(tm); h.onError(e); });
      return handle; }
  },
  loopback: null   // filled below
};
// in-page hub for tests: Net.Loopback.latency = ms
const LB = Net.Loopback = { hubs:{}, latency:0, conns:[], reset(){ for(const k in LB.hubs) delete LB.hubs[k]; LB.conns.length=0; }, dropAll(){ for(const c of LB.conns.slice()) c.close(); } };
function lbPair(){
  const mk=()=>({ open:true, _d:[], _c:[], _closed:false, peer:null, peerId:'lb-'+Math.random().toString(36).slice(2,8), onData(f){ this._d.push(f); }, onClose(f){ this._c.push(f); } });
  const a=mk(), b=mk(); a.peer=b; b.peer=a;
  const send=function(o){ if(this._closed) return; const other=this.peer; let copy; try{ copy=structuredClone(o); }catch(e){ copy=JSON.parse(JSON.stringify(o)); } setTimeout(()=>{ if(!other._closed) for(const f of other._d) f(copy); }, LB.latency); };
  const close=function(){ if(this._closed) return; this._closed=true; this.open=false; const other=this.peer; const i=LB.conns.indexOf(this); if(i>=0) LB.conns.splice(i,1); for(const f of this._c) f(); setTimeout(()=>{ if(!other._closed){ other._closed=true; other.open=false; for(const f of other._c) f(); } }, 0); };
  a.send=send; b.send=send; a.close=close; b.close=close; LB.conns.push(a,b); return [a,b];
}
Net.transports.loopback = {
  name:'loopback',
  listen(code, h){ const handle={ code, destroy(){ delete LB.hubs[handle.code]; for(const c of (handle.conns||[]).slice()) c.close(); }, conns:[] }; if(LB.hubs[code]) code=handle.code=Net.makeCode(); LB.hubs[code]=h; h._handle=handle; setTimeout(()=>h.onOpen(handle.code),0); return handle; },
  connect(code, h){ const hub=LB.hubs[code]; const handle={ destroy(){} };
    setTimeout(()=>{ if(!hub){ h.onError({type:'peer-unavailable', message:'No such room'}); return; } const [c,s]=lbPair(); if(hub._handle) hub._handle.conns.push(s); hub.onConn(s); h.onOpen(c); }, LB.latency);
    return handle; }
};
Net.getTransport = t=> typeof t==='string'? Net.transports[t] : (t||Net.transports.peer);

// ---------- Host ----------
// game adapter: { snapshot()->plain object, apply(hid,cmd)->res, claim(hid,name,clubId)->{ok,msg}, release(hid)->res, hasHuman(hid)->bool,
//                 setAway(hid,bool), rename(hid,name), afterApply(hid,cmd,res) }
Net.Host = function(o){
  const H=this; H.o=o; H.game=o.game; H.t=Net.getTransport(o.transport); H.hostHid=o.hostHid||'host';
  H.throttle = o.throttleMs==null? 500 : o.throttleMs; H.awayAfter = o.awayAfterMs==null? 40000 : o.awayAfterMs; H.stale = o.staleMs==null? 25000 : o.staleMs;
  H.maxPlayers = o.maxPlayers||24;
  H.room = { code:null, name: clampStr(o.roomName||'Touchline Republic', 40), locked:false, hostHid:H.hostHid };
  H.members = {}; H.banned = {}; H.chat=[]; H.seq=0; H.last={}; H.dirty=false; H.lastSend=0; H.timer=null; H._q=Promise.resolve(); H.ev={}; H.nid=0; H.started=false;
  H.members[H.hostHid]={ hid:H.hostHid, name:clampStr(o.name||'Host',24), token:null, conn:null, connected:true, isHost:true, lastSeen:Date.now() };
};
Net.Host.prototype = {
  on(ev,f){ (this.ev[ev]=this.ev[ev]||[]).push(f); return this; },
  emit(ev,d){ for(const f of (this.ev[ev]||[])) try{ f(d); }catch(e){ console.error('net handler',e); } },
  start(){ const H=this; return new Promise((res,rej)=>{
    H.handle=H.t.listen(H.o.code||Net.makeCode(), { fixed:!!H.o.code,
      onOpen:code=>{ H.room.code=code; H.started=true; H._tick=setInterval(()=>H._sweep(),1000); H.emit('open',code); res(code); },
      onConn:c=>H._onConn(c), onError:e=>{ H.emit('error',e); rej(e); }, onWarn:e=>H.emit('warn',e) }); }); },
  stop(){ const H=this; clearInterval(H._tick); clearTimeout(H.timer); for(const m of Object.values(H.members)) if(m.conn){ try{ m.conn.send({t:'closed'}); }catch(e){} } setTimeout(()=>{ for(const m of Object.values(H.members)) if(m.conn) m.conn.close(); if(H.handle) H.handle.destroy(); }, 50); H.started=false; },
  _onConn(conn){ const H=this; let hid=null; const rate={n:0,t:Date.now()};
    const guard=setTimeout(()=>{ if(!hid) conn.close(); }, 10000);
    conn.onData(m=>{ if(!m||typeof m!=='object') return; const now=Date.now(); if(now-rate.t>1000){ rate.t=now; rate.n=0; } if(++rate.n>60) return;
      if(!hid){ if(m.t!=='hello') return; hid=H._hello(conn,m); if(hid) clearTimeout(guard); return; }
      const mem=H.members[hid]; if(!mem||mem.conn!==conn) return; mem.lastSeen=now; H._msg(mem,m); });
    conn.onClose(()=>{ clearTimeout(guard); if(!hid) return; const mem=H.members[hid]; if(mem&&mem.conn===conn){ mem.conn=null; mem.connected=false; mem.discAt=Date.now(); H.emit('members'); H.sendMeta(); } }); },
  _hello(conn,m){ const H=this; const tok=clampStr(m.token,64); const name=clampStr(m.name,24)||'Manager';
    if(m.proto!==Net.PROTO){ conn.send({t:'denied',reason:'This room runs a different game version.'}); setTimeout(()=>conn.close(),200); return null; }
    if(tok.length<8){ conn.send({t:'denied',reason:'Bad join request.'}); setTimeout(()=>conn.close(),200); return null; }
    if(H.banned[tok]){ conn.send({t:'denied',reason:'You have been removed from this room.'}); setTimeout(()=>conn.close(),200); return null; }
    let mem=Object.values(H.members).find(x=>x.token===tok); const rejoin=!!mem;
    if(!mem){ if(H.room.locked){ conn.send({t:'denied',reason:'This room is locked by the host.'}); setTimeout(()=>conn.close(),200); return null; }
      if(Object.keys(H.members).length>=H.maxPlayers){ conn.send({t:'denied',reason:'The room is full.'}); setTimeout(()=>conn.close(),200); return null; }
      let hid; do{ hid='p'+Net.makeCode(5).toLowerCase(); }while(H.members[hid]);
      mem=H.members[hid]={ hid, name, token:tok, conn:null, connected:false, joinedAt:Date.now() }; }
    else if(name && !H.game.hasHuman(mem.hid)) mem.name=name;
    if(mem.conn && mem.conn!==conn){ const old=mem.conn; mem.conn=null; try{ old.send({t:'closed',reason:'replaced'}); }catch(e){} setTimeout(()=>old.close(),100); }
    mem.conn=conn; mem.connected=true; mem.lastSeen=Date.now(); mem.needFull=true; mem.discAt=0;
    if(mem.netAway){ mem.netAway=false; try{ H.game.setAway(mem.hid,false); }catch(e){} }
    conn.send({t:'welcome', hid:mem.hid, code:H.room.code, room:H._roomInfo(), rejoined:rejoin, hasClub:H.game.hasHuman(mem.hid), name:mem.name, chat:H.chat.slice(-40), proto:Net.PROTO});
    H.emit('members'); H.sendMeta(); H.markDirty(true); if(rejoin) H.emit('rejoin',mem.hid);
    return mem.hid; },
  _msg(mem,m){ const H=this;
    switch(m.t){
      case 'ping': mem.conn.send({t:'pong', ts:m.ts}); break;
      case 'cmd': { const id=m.id; const cmd=m.cmd; let res;
        if(!cmd||typeof cmd!=='object'||Net.CMDS.indexOf(cmd.t)<0) res={ok:false,msg:'Unknown command.'};
        else if(!H.game.hasHuman(mem.hid)) res={ok:false,msg:'Pick a club first.'};
        else { try{ res=H.game.apply(mem.hid,cmd); }catch(e){ console.error('command failed',cmd.t,e); res={ok:false,msg:'The host could not apply that.'}; } }
        mem.conn.send({t:'ack', id, res:slim(res)}); H.markDirty(); try{ if(H.game.afterApply) H.game.afterApply(mem.hid,cmd,res); }catch(e){ console.error(e); } H.emit('command',{hid:mem.hid,cmd,res}); break; }
      case 'claim': { let res; if(H.game.hasHuman(mem.hid)) res={ok:false,msg:'You already manage a club.'}; else { try{ res=H.game.claim(mem.hid,mem.name,+m.clubId); }catch(e){ console.error(e); res={ok:false,msg:'Could not take that club.'}; } }
        mem.conn.send({t:'claimed', res:slim(res)}); H.markDirty(); H.emit('members'); H.sendMeta(); if(res&&res.ok) H.emit('claim',{hid:mem.hid,clubId:+m.clubId}); break; }
      case 'rename': { const n=clampStr(m.name,24); if(n){ mem.name=n; try{ H.game.rename&&H.game.rename(mem.hid,n); }catch(e){} H.sendMeta(); H.markDirty(); H.emit('members'); } break; }
      case 'chat': { const txt=clampStr(m.text,300); if(txt) H.say(mem.hid,txt); break; }
      case 'resync': mem.needFull=true; H.markDirty(true); break;
      case 'hv': H.emit('hv',{hid:mem.hid,m}); break;   // human v human match channel (online.js handles it)
      case 'bye': { if(m.release){ try{ H.game.release(mem.hid); }catch(e){} H.markDirty(); } if(m.forget){ delete H.members[mem.hid]; } mem.conn&&mem.conn.close(); H.emit('members'); H.sendMeta(); break; }
    } },
  _sweep(){ const H=this; const now=Date.now();
    for(const mem of Object.values(H.members)){ if(mem.isHost) continue;
      if(mem.conn && now-mem.lastSeen>H.stale){ try{ mem.conn.close(); }catch(e){} }
      if(!mem.conn && mem.discAt && !mem.netAway && now-mem.discAt>H.awayAfter && H.game.hasHuman(mem.hid)){ mem.netAway=true; try{ H.game.setAway(mem.hid,true); }catch(e){ console.error(e); } H.markDirty(); H.emit('members'); H.sendMeta(); try{ if(H.game.afterApply) H.game.afterApply(mem.hid,{t:'away'},{ok:true}); }catch(e){} } } },
  _roomInfo(){ return { code:this.room.code, name:this.room.name, locked:this.room.locked, hostHid:this.hostHid }; },
  exportMembers(){ return Object.values(this.members).filter(m=>!m.isHost).map(m=>({hid:m.hid,name:m.name,token:m.token})); },
  restoreMembers(list){ for(const m of (list||[])) if(m&&m.hid&&m.token&&!this.members[m.hid]) this.members[m.hid]={hid:m.hid,name:clampStr(m.name,24),token:m.token,conn:null,connected:false,discAt:Date.now(),joinedAt:Date.now()}; },
  membersList(){ return Object.values(this.members).map(m=>({ hid:m.hid, name:m.name, connected:!!m.connected, host:!!m.isHost, netAway:!!m.netAway })); },
  sendTo(hid,msg){ const m=this.members[hid]; if(m&&m.conn&&m.conn.open){ try{ m.conn.send(msg); return true; }catch(e){} } return false; },
  isConnected(hid){ const m=this.members[hid]; return !!(m&&(m.isHost||(m.conn&&m.conn.open))); },
  _each(f){ for(const m of Object.values(this.members)) if(m.conn&&m.conn.open) try{ f(m); }catch(e){} },
  sendMeta(){ const msg={t:'meta', room:this._roomInfo(), members:this.membersList()}; this._each(m=>m.conn.send(msg)); },
  say(hid,text){ const mem=this.members[hid]; const msg={ id:++this.nid, hid, from:mem?mem.name:'?', text, ts:Date.now() }; this.chat.push(msg); if(this.chat.length>120) this.chat.shift(); this._each(m=>m.conn.send({t:'chat', m:msg})); this.emit('chat',msg); return msg; },
  // admin
  kick(hid, ban){ const H=this; const mem=H.members[hid]; if(!mem||mem.isHost) return false; if(ban&&mem.token) H.banned[mem.token]=1;
    try{ H.game.release(hid); }catch(e){} if(mem.conn){ try{ mem.conn.send({t:'kicked', ban:!!ban}); }catch(e){} const c=mem.conn; setTimeout(()=>c.close(),150); } delete H.members[hid]; H.markDirty(); H.emit('members'); H.sendMeta(); H.say(H.hostHid, `${mem.name} was ${ban?'banned':'removed'} from the room.`); return true; },
  lock(b){ this.room.locked=!!b; this.sendMeta(); this.emit('members'); },
  setRoomName(n){ this.room.name=clampStr(n,40)||this.room.name; this.sendMeta(); this.emit('members'); },
  setHostName(n){ const m=this.members[this.hostHid]; m.name=clampStr(n,24)||m.name; this.sendMeta(); },
  // state sync
  markDirty(now){ const H=this; H.dirty=true; if(H.timer) return; const wait=now? 0 : Math.max(0, H.throttle-(Date.now()-H.lastSend)); H.timer=setTimeout(()=>{ H.timer=null; H.flush(); }, wait); },
  flush(){ const H=this; if(!H.dirty && !Object.values(H.members).some(m=>m.needFull&&m.conn)) return Promise.resolve(); H.dirty=false; H.lastSend=Date.now();
    H._q=H._q.then(()=>H._broadcast()).catch(e=>console.error('broadcast failed',e)); return H._q; },
  async _broadcast(){ const H=this; const targets=Object.values(H.members).filter(m=>m.conn&&m.conn.open); if(!targets.length){ return; }
    const snap=H.game.snapshot(); const strs={}; const changed=[]; for(const k in snap){ const s=JSON.stringify(snap[k]); strs[k]=s; if(H.last[k]!==s) changed.push(k); } for(const k in H.last) if(!(k in strs)) changed.push(k); H.last=strs;
    const needFull=targets.filter(m=>m.needFull), others=targets.filter(m=>!m.needFull);
    if(changed.length) H.seq++;
    const build=(keys,full)=>'{"seq":'+H.seq+',"full":'+full+',"keys":{'+keys.filter(k=>k in strs).map(k=>JSON.stringify(k)+':'+strs[k]).join(',')+'}'+(full?'':',"drop":'+JSON.stringify(keys.filter(k=>!(k in strs))))+'}';
    if(needFull.length){ const f=await packFrame(build(Object.keys(strs),true)); for(const m of needFull){ m.needFull=false; if(m.conn&&m.conn.open) m.conn.send(Object.assign({t:'state'},f)); } }
    if(changed.length && others.length){ const f=await packFrame(build(changed,false)); for(const m of others) if(m.conn&&m.conn.open) m.conn.send(Object.assign({t:'state'},f)); }
    H.emit('broadcast',{seq:H.seq,changed}); }
};
function slim(res){ try{ const s=JSON.stringify(res||{}); if(s.length>4000) return {ok:!!(res&&res.ok), msg:res&&res.msg}; return JSON.parse(s); }catch(e){ return {ok:!!(res&&res.ok), msg:res&&res.msg}; } }

// ---------- Client ----------
Net.Client = function(o){
  const C=this; C.o=o; C.t=Net.getTransport(o.transport); C.code=Net.normCode(o.code); C.name=clampStr(o.name,24)||'Manager';
  C.storage = o.storage===undefined? (function(){ try{ return window.localStorage; }catch(e){ return null; } })() : o.storage;
  C.token = o.token || (C.storage && C.storage.getItem('tlr_tok_'+C.code)) || rid(); if(C.storage) try{ C.storage.setItem('tlr_tok_'+C.code, C.token); }catch(e){}
  C.ev={}; C.raw={}; C.seq=0; C.hid=null; C.conn=null; C.status='idle'; C.pending={}; C.nid=0; C.members=[]; C.room=null; C.chat=[]; C.retries=0; C.maxRetries=o.maxRetries==null? 8 : o.maxRetries; C.manual=false; C._rx=Promise.resolve();
};
Net.Client.prototype = {
  on(ev,f){ (this.ev[ev]=this.ev[ev]||[]).push(f); return this; },
  emit(ev,d){ for(const f of (this.ev[ev]||[])) try{ f(d); }catch(e){ console.error('net handler',e); } },
  connect(){ const C=this; C.status='connecting'; C.emit('status',C.status);
    return new Promise((res,rej)=>{ let settled=false; const fail=e=>{ if(settled) return; settled=true; rej(e); };
      C._first={res:v=>{ if(!settled){ settled=true; res(v); } }, rej:fail}; C._try(); }); },
  _try(){ const C=this; if(C.handle) try{ C.handle.destroy(); }catch(e){}
    C.handle=C.t.connect(C.code, { onOpen:conn=>{ C.conn=conn; C.retries=0; conn.onData(m=>C._rx=C._rx.then(()=>C._onMsg(m)).catch(e=>console.error('rx',e))); conn.onClose(()=>C._closed(conn));
        conn.send({t:'hello', name:C.name, token:C.token, proto:Net.PROTO}); C._beat(); },
      onError:e=>{ const msg = e.type==='peer-unavailable'? 'No room with that code. Check the code and that the host is online.' : (e.message||String(e.type||e)); if(C._first && C.status==='connecting' && !C.hid){ C.status='failed'; C.emit('status',C.status); C._first.rej(new Error(msg)); C._first=null; } else C._retry(); } }); },
  _beat(){ const C=this; clearInterval(C._hb); C._hb=setInterval(()=>{ if(C.conn&&C.conn.open) C.conn.send({t:'ping',ts:Date.now()}); }, C.o.heartbeatMs||4000); },
  _closed(conn){ const C=this; if(conn!==C.conn) return; C.conn=null; clearInterval(C._hb); for(const id in C.pending){ C.pending[id]({ok:false,msg:'Disconnected from the room.'}); delete C.pending[id]; }
    if(C.manual||C.status==='denied'||C.status==='kicked'||C.status==='failed') return; C.status='reconnecting'; C.emit('status',C.status); C._retry(); },
  _retry(){ const C=this; if(C.manual) return; if(C.retries>=C.maxRetries){ C.status='lost'; C.emit('status',C.status); return; } const d=Math.min(8000, 800*Math.pow(1.6,C.retries++)); C.status='reconnecting'; C.emit('status',C.status); clearTimeout(C._rt); C._rt=setTimeout(()=>C._try(), C.o.retryMs==null? d : C.o.retryMs); },
  async _onMsg(m){ const C=this; if(!m||typeof m!=='object') return;
    switch(m.t){
      case 'welcome': C.hid=m.hid; C.room=m.room; C.chat=m.chat||[]; C.hasClub=m.hasClub; C.name=m.name||C.name; C.status='online'; C.emit('status',C.status); C.emit('welcome',m); if(C._first){ C._first.res(m); C._first=null; } break;
      case 'denied': C.status='denied'; C.deniedReason=m.reason; C.emit('status',C.status); C.emit('denied',m.reason); if(C._first){ C._first.rej(new Error(m.reason)); C._first=null; } break;
      case 'kicked': C.status='kicked'; C.manual=true; C.emit('status',C.status); C.emit('kicked',m); break;
      case 'closed': if(m.reason==='replaced'){ C.status='denied'; C.manual=true; C.emit('status',C.status); C.emit('denied','This room was opened in another tab.'); } break;
      case 'meta': C.room=m.room; C.members=m.members; C.emit('meta',m); break;
      case 'chat': C.chat.push(m.m); if(C.chat.length>120) C.chat.shift(); C.emit('chat',m.m); break;
      case 'ack': { const f=C.pending[m.id]; if(f){ delete C.pending[m.id]; f(m.res); } break; }
      case 'claimed': C.emit('claimed',m.res); break;
      case 'pong': C.rtt=Date.now()-m.ts; break;
      case 'hv': C.emit('hv',m); break;
      case 'state': { let d; try{ d=await unpackFrame(m); }catch(e){ console.error('bad state frame',e); C.send({t:'resync'}); return; }
        if(d.full){ C.raw={}; } else if(d.seq!==C.seq && d.seq!==C.seq+1 && C.seq){ C.send({t:'resync'}); return; }
        Object.assign(C.raw,d.keys); if(d.drop) for(const k of d.drop) delete C.raw[k]; C.seq=d.seq; C.emit('state',{ raw:C.raw, seq:C.seq, full:d.full, keys:Object.keys(d.keys) }); break; }
    } },
  send(o){ if(this.conn&&this.conn.open){ this.conn.send(o); return true; } return false; },
  cmd(cmd, timeoutMs){ const C=this; return new Promise(res=>{ const id=++C.nid; let done=false; const f=r=>{ if(done) return; done=true; res(r); }; C.pending[id]=f; if(!C.send({t:'cmd',id,cmd})){ delete C.pending[id]; f({ok:false,msg:'Not connected to the room.'}); return; } setTimeout(()=>{ if(C.pending[id]){ delete C.pending[id]; f({ok:false,msg:'The host did not answer.'}); } }, timeoutMs||12000); }); },
  claim(clubId){ const C=this; return new Promise(res=>{ const f=r=>{ C.ev.claimed=(C.ev.claimed||[]).filter(x=>x!==f); res(r); }; C.on('claimed',f); if(!C.send({t:'claim',clubId})){ res({ok:false,msg:'Not connected.'}); } setTimeout(()=>res({ok:false,msg:'The host did not answer.'}),12000); }); },
  say(text){ return this.send({t:'chat',text}); },
  rename(name){ this.name=clampStr(name,24)||this.name; return this.send({t:'rename',name:this.name}); },
  leave(release){ const C=this; C.manual=true; clearInterval(C._hb); clearTimeout(C._rt); if(C.conn){ C.send({t:'bye', release:!!release, forget:!!release}); const c=C.conn; setTimeout(()=>{ try{ c.close(); }catch(e){} if(C.handle) try{ C.handle.destroy(); }catch(e){} }, 120); } else if(C.handle) try{ C.handle.destroy(); }catch(e){} C.status='left'; if(release&&C.storage) try{ C.storage.removeItem('tlr_tok_'+C.code); }catch(e){} }
};
})();
