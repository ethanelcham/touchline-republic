// ---------- online.js : glue between the career layer and net.js ----------
// Host: runs the real career, applies client commands, auto-advances when everybody is ready.
// Client: keeps a local COPY of the host state (loadCareer) for the existing UI; mutating career calls are
// predicted locally and sent to the host as commands; the next state from the host overwrites the copy.
'use strict';
(function(){
const Net = TR.Net; const C0 = ()=>TR.Career;
const O = TR.Online = { role:null, net:null, code:null, hid:null, status:'idle', transport:null, listeners:{}, lastMsg:null };
O.on=(ev,f)=>{ (O.listeners[ev]=O.listeners[ev]||[]).push(f); };
O.off=(ev,f)=>{ O.listeners[ev]=(O.listeners[ev]||[]).filter(x=>x!==f); };
O.emit=(ev,d)=>{ for(const f of (O.listeners[ev]||[])) try{ f(d); }catch(e){ console.error('online handler',e); } };
const LS='tlr_last';
const lsGet=k=>{ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } };
const lsSet=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
O.lastRoom=()=>lsGet(LS);
O.forgetLast=()=>{ try{ localStorage.removeItem(LS); }catch(e){} };
const G=()=>C0().G;
const myHid=()=>O.hid;
const toast=m=>{ if(TR.UI&&TR.UI.toast) TR.UI.toast(m); };

// ================= shared helpers =================
let orig=null;           // original TR.Career functions while hooks are installed
function clubFree(cid){ return !C0().humanOf(cid); }
// the fixture of my club that is waiting to be played on the pending day (null if none)
O.myPendingFixture=function(){ const g=G(); if(!g||!g.pendingDay||!g.humans[g.persp]) return null; const me=C0().me(); if(!me||g.humans[g.persp].away) return null;
  return g.fixtures.find(f=>f.week===g.pendingDay.week && f.day===g.pendingDay.day && !f.res && (f.h===me.id||f.a===me.id))||null; };
const syncSig=()=>{ const g=G(); if(!g) return ''; const hs=Object.values(g.humans).map(h=>h.hid+':'+(h.ready?1:0)+(h.away?'a':'')+':'+(h.clubId!=null?h.clubId:'')).join(','); const me=g.humans[g.persp];
  return [g.year,g.week,g.stage,g.pendingDay?g.pendingDay.day:'-',g.inbox.length,(g.offers||[]).map(o=>o.id+o.status).join(''),hs,(g.feed||[]).length,me&&me.ready,g.sacked].join('|'); };
let lastSig='';
const matchActive=()=>{ const l=document.getElementById('matchLayer'); return !!l && l.style.display==='block'; };
const typing=()=>{ const a=document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!a.closest('#view'); };
const inGame=()=>{ const app=document.getElementById('app'); const g=G(); return !!app && app.style.display!=='none' && !!g && !!g.humans[g.persp] && O.status==='online'; };
let shown={};
// UI refresh after any change of the shared state (host or client)
O.uiSync=function(force){ O.emit('change');
  if(!inGame()||matchActive()) return; const sig=syncSig();
  if((force||sig!==lastSig) && !typing() && TR.CareerUI){ lastSig=sig; TR.CareerUI.render(); }
  const g=G(); if(g.pendingDay){ const f=O.myPendingFixture(); if(f){ const key=`${g.year}-${g.week}-${g.pendingDay.day}-${f.id}`; if(!shown[key]){ shown[key]=1; setTimeout(()=>{ if(matchActive()||!G().pendingDay) return; if(O.Hv.live(f)) return; else if(TR.CareerUI.matchdayModal) TR.CareerUI.matchdayModal(f); },50); } } } };
O.waitModal=function(f){ const g=G(); const h=C0().club(f.h); const hid=C0().humanOf(f.h); const nm=hid&&g.humans[hid]?g.humans[hid].name:'the home manager';
  const m=TR.UI.modal(`<h2>Match day</h2><p><b>${TR.esc(C0().club(f.h).name)}</b> v <b>${TR.esc(C0().club(f.a).name)}</b> is a manager-v-manager match.</p><p class="muted">${TR.esc(nm)} plays or sims it on their screen and the result appears here. You can also sim it now.</p><div class="m-actions"><button data-a="sim">Quick sim it now</button><button class="primary" data-a="ok">Wait</button></div>`);
  m.el.querySelector('[data-a=ok]').onclick=()=>m.close(); m.el.querySelector('[data-a=sim]').onclick=()=>{ C0().applyCommand(g.persp,{t:'simMatch',fixture:f.id}); m.close(); }; };

// ================= HOST =================
function hostAdapter(){ const hostHid=()=>O.hid;
  return {
    snapshot:()=>orig.serializeCareer(),
    apply:(hid,cmd)=>orig.applyCommand(hid,cmd),
    hasHuman:hid=>!!(G()&&G().humans[hid]),
    claim:(hid,name,clubId)=>{ if(!orig.club(clubId)) return {ok:false,msg:'Unknown club.'}; if(!clubFree(clubId)) return {ok:false,msg:'That club already has a manager.'}; return orig.addHuman(hid,name,clubId); },
    release:hid=>{ if(G().humans[hid]) return orig.removeHuman(hid); return {ok:true}; },
    setAway:(hid,on)=>{ if(!G().humans[hid]) return; if(on) orig.applyCommand(hid,{t:'holiday',weeks:30}); else orig.applyCommand(hid,{t:'back'}); },
    rename:(hid,name)=>{ const h=G().humans[hid]; if(h){ h.name=name; orig.withHuman(hid,()=>{ G().manager.name=name; }); } },
    afterApply:(hid,cmd,res)=>{ O.drive(); O.uiSync(); }
  }; }
// when everyone is ready (and nothing is pending) the host moves the game on by itself
O.drive=function(){ const g=G(); if(O.role!=='host'||!g||!g.mp) return; let n=0;
  while(n++<3 && orig.canAdvance() && !g.pendingDay){ const r=orig.advance(); if((r.matchdays&&r.matchdays.length)||r.matchday||r.seasonEnd||r.sacked) break; if(!orig.canAdvance()) break; }
  O.net.markDirty(); };
function installHostHooks(){ const C=C0(); orig={}; for(const k of ['save','advance','finishUserMatch','applyCommand','serializeCareer','canAdvance','withHuman','addHuman','removeHuman']) orig[k]=C[k];
  orig.club=C.club;
  const dirty=()=>{ if(O.net) O.net.markDirty(); };
  C.save=function(){ const r=orig.save.apply(C,arguments); dirty(); return r; };
  C.advance=function(){ const r=orig.advance.apply(C,arguments); dirty(); setTimeout(()=>{ O.uiSync(); Hv.scan(); },0); return r; };
  C.finishUserMatch=function(){ const r=orig.finishUserMatch.apply(C,arguments); dirty(); return r; };
  C.applyCommand=function(){ const r=orig.applyCommand.apply(C,arguments); dirty(); return r; }; }
function removeHooks(){ clearInterval(O.Hv&&O.Hv.timer); if(O.Hv){ for(const id in O.Hv.S){ clearInterval(O.Hv.S[id].timer); } O.Hv.S={}; } if(!orig) return; const C=C0(); for(const k of ['save','advance','finishUserMatch','applyCommand']) C[k]=orig[k]; orig=null; }

// opts: {name, clubId, seed, difficulty, halfLen, roomName, transport, code}
O.createRoom=async function(o){
  if(O.role) throw new Error('Already in a room.'); const C=C0();
  const hid='host'; const name=(o.name||'The Gaffer').trim().slice(0,24)||'The Gaffer';
  C.newCareer({clubId:+o.clubId, name, hid, seed:o.seed||20261126, difficulty:o.difficulty==null?1:o.difficulty, halfLen:o.halfLen||240, mp:true});
  return O._startHost({name, roomName:o.roomName, transport:o.transport, code:o.code, members:o.members, throttleMs:o.throttleMs, awayAfterMs:o.awayAfterMs});
};
// resume a hosted career from the local save (same code if the signalling server still lets us have it)
O.reopenRoom=async function(){ const last=lsGet(LS); if(!last||last.role!=='host') throw new Error('No room to reopen.'); const C=C0(); C.load(); const g=C.G; if(!g||!g.humans[last.hid||'host']) throw new Error('The saved career does not contain that room.');
  C.setPerspective(last.hid||'host'); return O._startHost({name:last.name, roomName:last.roomName, transport:last.transport, code:last.code, members:lsGet('tlr_members_'+last.code)}); };
// resume an online league from a saved copy (host copy, member mirror, cloud copy or league file).
// o: {json, asHid (the manager in the save who becomes the host), code, roomName, transport, throttleMs, awayAfterMs}
// Everyone else in the save is released back to the AI (their clubs are free again); players rejoin the new room and pick a club.
O.prepareResume=function(json, asHid){ const C=C0(); const g=typeof json==='string'?JSON.parse(json):json;
  if(!g||!g.clubs||!g.players||!g.humans) throw new Error('That is not an online league save.'); asHid=asHid||'host'; if(!g.humans[asHid]) throw new Error('That manager is not in this league.');
  C.loadCareer(g); const ids=Object.keys(C.G.humans); C.setPerspective(asHid);
  for(const h of ids) if(h!==asHid) C.removeHuman(h);
  const s=C.serializeCareer(); s.mp=true; s.pendingDay=null;
  const swap=(o,k,from,to)=>{ if(o&&o[k]===from) o[k]=to; };
  if(asHid!=='host'){ const mapAll=(from,to)=>{ for(const x of (s.offers||[])){ swap(x,'fromHid',from,to); swap(x,'toHid',from,to); } for(const f of (s.feed||[])) swap(f,'hid',from,to); };
    s.retired=s.retired||{}; if(s.retired.host){ s.retired.prev_host=s.retired.host; s.retired.prev_host.hid='prev_host'; delete s.retired.host; } mapAll('host','prev_host'); mapAll(asHid,'host');
    const rec=s.humans[asHid]; delete s.humans[asHid]; rec.hid='host'; s.humans.host=rec; s.persp='host'; }
  for(const h of Object.values(s.humans)){ h.isHost=(h.hid==='host'); h.ready=false; h.away=false; h.awayWeeks=0; }
  C.loadCareer(s,'host'); C.save(); return C.G; };
O.resumeRoom=async function(o){ if(O.role) throw new Error('Already in a room.'); O.prepareResume(o.json, o.asHid);
  const me=C0().G.humans.host; const name=(o.name||me.name||'The Gaffer').slice(0,24);
  const base={name, roomName:o.roomName, transport:o.transport, throttleMs:o.throttleMs, awayAfterMs:o.awayAfterMs};
  if(o.code){ try{ return await O._startHost(Object.assign({code:o.code},base)); }catch(e){ if(O.role) throw e; O.resumeNote='The old room code '+o.code+' was not free, so this room has a new code.'; } }
  return O._startHost(base); };
O._startHost=async function(o){
  installHostHooks(); O.role='host'; O.hid='host'; O.status='connecting';
  const net=O.net=new Net.Host({ transport:o.transport||'peer', game:hostAdapter(), name:o.name, hostHid:'host', roomName:o.roomName||(o.name+"'s league"), code:o.code, throttleMs:o.throttleMs, awayAfterMs:o.awayAfterMs });
  if(o.members) net.restoreMembers(o.members);
  { const md=net.markDirty.bind(net); net.markDirty=function(n){ md(n); if(TR.Mirror) TR.Mirror.hostChanged(); }; if(TR.Mirror) TR.Mirror.reset(); }
  net.on('members',()=>{ lsSet('tlr_members_'+net.room.code, net.exportMembers()); O.emit('members'); O.emit('change'); });
  net.on('chat',m=>O.emit('chat',m)); net.on('broadcast',()=>O.emit('change'));
  net.on('command',()=>{ O.emit('change'); }); net.on('claim',()=>{ O.emit('members'); });
  net.on('hv',e=>Hv.onMsg(e.hid,e.m)); net.on('members',()=>Hv.members()); clearInterval(Hv.timer); Hv.timer=setInterval(()=>Hv.scan(),1000);
  try{ const code=await net.start(); O.code=code; O.status='online'; O.transport=o.transport||'peer';
    lsSet(LS,{role:'host', code, name:o.name, roomName:net.room.name, transport:o.transport||'peer', hid:'host', ts:Date.now()});
    net.markDirty(true); O.emit('status','online'); return code;
  }catch(e){ removeHooks(); O.role=null; O.net=null; O.status='idle'; throw e; } };
O.hostClubs=function(){ return G().clubs; };

// ================= CLIENT =================
const CMD_MAP = { // original career function -> command builder (the function is also run locally as a prediction)
  makeBid:(pid,fee)=>({t:'offer',kind:'transfer',pid,fee}),
  loanRequest:(pid,pct)=>({t:'offer',kind:'loan',pid,pct}),
  completeTransfer:(pid,buyer,fee,wage,yrs)=>({t:'terms',pid,fee,wage,yrs}),
  signFree:(pid,wage,yrs)=>({t:'terms',pid,fee:0,wage,yrs}),
  renewContract:(pid,wage,yrs)=>({t:'renew',pid,wage,yrs}),
  releasePlayer:pid=>({t:'release',pid}),
  answerBid:(msgId,action,fee)=>({t:'answerBid',msgId,action,fee}),
  moveBudget:(toWages,amount)=>({t:'moveBudget',toWages,amount}),
  upgrade:kind=>({t:'upgrade',kind}),
  scout:pid=>({t:'scout',pid}),
  scoutPos:(pos,maxAge)=>({t:'scout',pos,maxAge}),
  takeJob:clubId=>({t:'takeJob',clubId})
};
let base=null;   // snapshot of my club/training as last agreed with the host
function mineSnap(){ const g=G(); if(!g||!g.humans[g.persp]||g.humans[g.persp].clubId==null&&g.humans[g.persp].userClubId==null) return null; const u=C0().me(); if(!u) return null;
  return { lineup:JSON.stringify(u.lineup), duties:JSON.stringify(u.duties), tac:JSON.stringify(u.tac), training:JSON.stringify(g.training), sl:(g.shortlist||[]).slice() }; }
// after UI edits that only mutate local objects (lineup, tactics, training, shortlist) + save(): send the differences
function syncMine(){ if(O.role!=='client'||!O.net||!G()||!G().humans[myHid()]) return; const cur=mineSnap(); if(!cur) return; if(!base){ base=cur; return; }
  const u=C0().me(), g=G(), net=O.net, p=[];
  if(cur.lineup!==base.lineup||cur.duties!==base.duties){ if(u.lineup) p.push({t:'setLineup',xi:u.lineup.xi,bench:u.lineup.bench,duties:u.duties}); }
  if(cur.tac!==base.tac) p.push({t:'setTactics',tac:JSON.parse(cur.tac)});
  if(cur.training!==base.training){ const t=g.training; p.push({t:'setTraining',focus:t.focus,intensity:t.intensity,indiv:t.indiv}); }
  for(const id of cur.sl) if(base.sl.indexOf(id)<0) p.push({t:'shortlist',pid:id}); for(const id of base.sl) if(cur.sl.indexOf(id)<0) p.push({t:'shortlist',pid:id});
  base=cur; for(const c of p) net.cmd(c).then(r=>{ if(r&&!r.ok&&r.msg) toast(r.msg); }); }
O.syncMine=syncMine;
function slimRes(res){ try{ return JSON.parse(JSON.stringify(res)); }catch(e){ return {hs:res.hs,as:res.as,pens:res.pens,motm:res.motm,ps:{},events:[]}; } }
function installClientShim(){ const C=C0(); orig={}; const keys=Object.keys(CMD_MAP).concat(['save','advance','tryAdvance','finishUserMatch','applyCommand','forceAdvance','addHuman','removeHuman']); for(const k of keys) orig[k]=C[k]; orig.saveHook=C.saveHook;
  for(const k in CMD_MAP){ C[k]=function(){ const cmd=CMD_MAP[k].apply(null,arguments); let r; try{ r=orig[k].apply(C,arguments); }catch(e){ r={ok:false,msg:'Not possible.'}; }
      if(r&&r.ok===false) return r; syncMine(); O.net.cmd(cmd).then(a=>{ if(a&&a.msg&&!a.ok) toast(a.msg); }); return r; }; }
  C.applyCommand=function(hid,cmd){ if(hid!==myHid()||!cmd) return {ok:false,msg:'Not your club.'}; if(cmd.t==='forceAdvance'||cmd.t==='advance') { return {ok:false,msg:'The host moves the game on.'}; }
    {
      if(cmd.t!=='simMatch'){ try{ orig.applyCommand.call(C,hid,cmd); }catch(e){} }
      O.net.cmd(cmd).then(a=>{ if(a&&a.msg&&(!a.ok||cmd.t==='respond'||cmd.t==='offer')) toast(a.msg); });
      if(cmd.t==='autoLineup'||cmd.t==='setLineup'||cmd.t==='setTactics'||cmd.t==='setTraining') base=mineSnap();
      return {ok:true, canAdvance:C.canAdvance()};
    } };
  C.advance=function(){ return {waiting:true, waitingFor:C.waitingFor()}; }; C.tryAdvance=C.advance;
  C.finishUserMatch=function(f,res){ syncMine(); const fid=f&&typeof f==='object'? f.id : f; const fx=G().fixtures.find(x=>x.id===fid); const rs=slimRes(res);
    try{ if(fx&&!fx.res) C.applyResult(fx,res); }catch(e){ console.warn('local result',e); }
    O.net.cmd({t:'matchResult',fixture:fid,res:rs},20000).then(a=>{ if(a&&!a.ok) toast(a.msg||'The host could not take that result.'); }); return {ok:true}; };
  C.save=function(){ syncMine(); return true; }; C.saveHook=null; }
function removeClientShim(){ if(!orig) return; const C=C0(); for(const k in orig) if(k!=='saveHook') C[k]=orig[k]; C.saveHook=orig.saveHook; orig=null; base=null; }
function applyRemoteState(){ const net=O.net; if(!net||!net.raw||!net.raw.clubs||!net.raw.humans) return; const C=C0();
  const had=!!(G()&&G().humans[myHid()]); const hostRaw=net.raw;
  C.loadCareer(hostRaw, hostRaw.humans[myHid()]?myHid():undefined);
  base=mineSnap(); if(!had&&G().humans[myHid()]) O.emit('joinedClub'); O.emit('state'); O.uiSync(); }

// join by code. opts: {code, name, transport}
O.joinRoom=async function(o){ if(O.role) throw new Error('Already in a room.');
  const code=Net.normCode(o.code); if(!Net.validCode(code)) throw new Error('Room codes are 5 or 6 letters and numbers.');
  const net=new Net.Client({ transport:o.transport||'peer', code, name:o.name||'Manager', storage:o.storage, token:o.token, retryMs:o.retryMs, maxRetries:o.maxRetries });
  O.net=net; O.role='client'; O.code=code; O.transport=o.transport||'peer'; O.status='connecting';
  net.on('state',()=>{ applyRemoteState(); if(TR.Mirror) TR.Mirror.clientChanged(); });
  net.on('meta',()=>{ O.emit('members'); O.emit('change'); }); net.on('chat',m=>O.emit('chat',m)); net.on('hv',m=>Hv.clientRecv(m));
  net.on('status',s=>{ O.status = s==='online'?'online': s; if(s==='online') net.send({t:'ping',ts:Date.now()}); O.emit('status',s); });
  net.on('kicked',m=>{ O.emit('kicked',m); O.cleanup(); });
  net.on('denied',r=>{ O.emit('denied',r); });
  try{ const w=await net.connect(); O.hid=w.hid; installClientShim();
    lsSet(LS,{role:'client', code, name:net.name, transport:O.transport, ts:Date.now()}); O.status='online'; return w;
  }catch(e){ O.cleanup(); throw e; } };
O.claimClub=async function(clubId){ const r=await O.net.claim(+clubId); return r; };
O.cleanup=function(){ if(O.role==='client') removeClientShim(); if(O.role==='host') removeHooks(); O.net=null; O.role=null; O.code=null; O.hid=null; O.status='idle'; lastSig=''; shown={}; O.emit('status','idle'); };
// leave the room. release: give the club back to the AI (clients) ; host: closes the room and goes on solo
O.leave=function(release){ const net=O.net; if(!net) return; const role=O.role;
  if(TR.Mirror){ try{ TR.Mirror.flushNow(); }catch(e){} TR.Mirror.reset(); }
  if(role==='client'){ net.leave(!!release); O.forgetLast(); const C=C0(); O.cleanup(); }
  else { const C=C0(); const hids=Object.keys(G().humans).filter(h=>h!==O.hid); net.stop(); removeHooks(); for(const h of hids) C.removeHuman(h); try{ C.save(); }catch(e){} O.forgetLast(); O.net=null; O.role=null; O.code=null; O.hid=null; O.status='idle'; O.emit('status','idle'); } };
// host: force the game to move on although somebody is not ready
O.forceContinue=function(){ if(O.role!=='host') return {ok:false,msg:'Only the host can force.'}; const g=G(); const r=orig.applyCommand(O.hid,{t:'forceAdvance'}); O.net.markDirty(); O.uiSync(true); if(r.matchday||g.pendingDay) O.uiSync(); return r; };
O.sendChat=function(text){ text=String(text||'').trim(); if(!text||!O.net) return; if(O.role==='host') O.net.say(O.hid,text); else O.net.say(text); };
O.members=function(){ return O.net? (O.role==='host'? O.net.membersList() : (O.net.members||[])) : []; };
O.room=function(){ return O.net? (O.role==='host'? O.net._roomInfo() : O.net.room) : null; };
O.chatLog=function(){ return O.net? O.net.chat : []; };
O.myName=function(){ const m=O.members().find(x=>x.hid===O.hid); return m?m.name:(O.net&&O.net.name)||''; };
O.waiting=function(){ const g=G(); if(!g||!g.mp) return []; return C0().waitingFor(); };
// ================= HUMAN v HUMAN MATCHES =================
// When two human managers' clubs meet, both get a kick-off lobby (pick Watch + manage or Play, press ready). The room host then runs ONE
// match engine for the pair (headless, TR.MatchUI.hvCreate) and streams frames + info to both screens (TR.MatchUI.hvStart is the viewer).
// Watch + manage: both teams AI-controlled, the managers relay subs/shouts/tactics. Play: each manager controls the player nearest the ball
// for their own team (input relayed to the host); a round trip > 250 ms drops that manager back to Watch + manage. A manager who disconnects
// is replaced by the AI; on rejoin they resume watching. The week only moves on when the match has finished and the result is applied.
const Hv = O.Hv = { S:{}, lobby:null, timer:null, MAXRTT:250, fast:1 };   // fast: sim speed multiplier (tests)
const HV_ACT=['pass','shoot','through','lob','skill','sw','sprint'];
const mkIn=()=>{ const s={}; for(const a of HV_ACT.concat(['pause'])) s[a]={down:false,pressed:false,released:false,held:0,relHeld:0}; return {s, ax:0, ay:0, d:0, pend:{p:0,r:0,rh:{}}}; };
const fxOf=S=>G().fixtures.find(x=>x.id===S.id)||null;
Hv.live=function(f){ if(!f||!f.hvh||f.res) return false; const g=G(), C=C0(); const a=C.humanOf(f.h), b=C.humanOf(f.a); return !!(a&&b&&a!==b&&g.humans[a]&&g.humans[b]&&!g.humans[a].away&&!g.humans[b].away); };
Hv.here=function(hid){ if(!hid) return false; if(hid===O.hid) return true; return !!(O.net&&O.net.isConnected&&O.net.isConnected(hid)); };
// deliver a message to one manager: the host's own viewer is called directly, everybody else gets it over the room connection
Hv.to=function(hid,msg){ if(hid===O.hid){ setTimeout(()=>Hv.clientRecv(msg),0); return true; } return !!(O.net&&O.net.sendTo(hid,Object.assign({t:'hv'},msg))); };
Hv.toAll=function(S,msg){ for(const h of S.hids) Hv.to(h,msg); };
Hv.scan=function(){ if(O.role!=='host'||!G()||!G().mp) return; const g=G();
  if(g.pendingDay) for(const f of g.fixtures) if(f.week===g.pendingDay.week&&f.day===g.pendingDay.day&&!f.res&&Hv.live(f)&&!Hv.S[f.id]) Hv.create(f);
  for(const id of Object.keys(Hv.S)){ const S=Hv.S[id]; const f=fxOf(S);
    if(S.phase==='lobby'){ if(!f||f.res||!Hv.live(f)){ Hv.toAll(S,{k:'cancel',fx:S.id}); delete Hv.S[id]; setTimeout(()=>O.uiSync(true),50); continue; }
      if(S.readyAt && Date.now()-S.readyAt>60000) Hv.begin(S); else Hv.sendLobby(S); }
    if(S.phase==='done' && Date.now()-S.doneAt>90000) delete Hv.S[id]; } };
Hv.create=function(f){ const C=C0(); const S={ id:f.id, hids:[C.humanOf(f.h),C.humanOf(f.a)], phase:'lobby', pick:{}, ready:{}, hr:{}, conn:{}, M:null, inp:{by:[mkIn(),mkIn()]}, speed:1, readyAt:0, mode:['watch','watch'] };
  Hv.S[f.id]=S; Hv.sendLobby(S); return S; };
Hv.sendLobby=function(S){ const C=C0(), g=G(), f=fxOf(S); if(!f) return; const mk=i=>{ const hid=S.hids[i], c=C.club(i?f.a:f.h); return {hid, name:g.humans[hid].name, club:c.name, kit:c.kit.home.shirt, ready:!!S.ready[hid], pick:S.pick[hid]||'watch', online:Hv.here(hid)}; };
  const p=[mk(0),mk(1)]; for(const hid of S.hids) Hv.to(hid,{k:'lobby', fx:S.id, you:hid, p, host:O.role==='host', comp:f.comp==='C'?'Crown Cup':'League', auto:S.readyAt? Math.max(0,60-Math.round((Date.now()-S.readyAt)/1000)) : null}); };
Hv.maybeBegin=function(S){ const present=S.hids.filter(Hv.here); if(present.length && present.every(h=>S.ready[h])) Hv.begin(S); };
Hv.begin=function(S){ if(S.phase!=='lobby') return; const g=G(), C=C0(), f=fxOf(S); if(!f||f.res){ delete Hv.S[S.id]; return; }
  const h=C.club(f.h), a=C.club(f.a); const wantPlay=S.hids.every(x=>S.pick[x]==='play');
  const M=TR.MatchUI.hvCreate({home:h, away:a, players:g.players, homeLU:C.lineupFor(h), awayLU:C.lineupFor(a), homeTac:h.tac, awayTac:a.tac, homeDuties:h.duties, awayDuties:a.duties,
    halfLen:TR.Settings.halfLen, needWinner:f.comp==='C', onHalf:()=>Hv.onHalf(S), onEnd:res=>Hv.onEnd(S,res)});
  S.M=M; S.night=Math.random()<0.6; S.info=TR.R3.infoFrom(M,{night:S.night}); S.names=S.hids.map(x=>g.humans[x].name);
  for(let s=0;s<2;s++){ const here=Hv.here(S.hids[s]); S.conn[S.hids[s]]=here; S.mode[s]=wantPlay?'play':'watch'; M.users[s]=wantPlay&&here; M.mgd[s]=here; }
  S.phase='live'; S.last=performance.now(); S.acc=0; S.fAcc=0; S.iAcc=0;
  S.timer=setInterval(()=>Hv.tick(S),16);
  for(let s=0;s<2;s++) if(Hv.here(S.hids[s])) Hv.to(S.hids[s],{k:'start', fx:S.id, side:s, mode:S.mode[s], info:S.info, mgr:S.names});
  Hv.sendInf(S); };
const applyIn=(i,dt,down)=>{ HV_ACT.forEach((a,idx)=>{ const s=i.s[a]; const pr=(i.pend.p>>idx)&1, rl=(i.pend.r>>idx)&1; let dn=(i.d>>idx)&1;
    s.pressed=!!pr; s.released=false; s.relHeld=0;
    if(pr){ dn=1; i.pend.p&=~(1<<idx); }                  // a tap that was pressed and released inside one packet keeps its release for the next tick
    else if(rl){ s.released=true; s.relHeld=i.pend.rh[a]!=null? i.pend.rh[a] : s.held; i.pend.r&=~(1<<idx); dn=0; }
    s.down=!!dn; s.held= s.down? s.held+dt : 0; }); };
const clearEdges=i=>{ for(const a of HV_ACT){ i.s[a].pressed=false; i.s[a].released=false; } };
const zeroIn=i=>{ i.ax=0; i.ay=0; i.d=0; i.pend={p:0,r:0,rh:{}}; for(const a of HV_ACT){ const s=i.s[a]; s.down=s.pressed=s.released=false; s.held=0; } };
Hv.tick=function(S){ const M=S.M; if(!M||S.phase==='done') return; const now=performance.now(); const dt=Math.min(2,(now-S.last)/1000); S.last=now;
  const present=S.hids.filter(Hv.here); S.speed= present.length? (Hv.fast||1) : 8;
  if(S.phase==='ht'){ const waited=(now-S.htAt)/1000; if(!present.length? waited>4 : (present.every(h=>S.hr[h])||waited>90)){ S.phase='live'; S.hr={}; TR.Match.startSecondHalf(M); Hv.sendInf(S); } }
  S.acc+=dt*S.speed; const cap=Math.max(12,Math.ceil(dt*S.speed*60)+2); let n=0;
  const ins=S.inp.by; for(let s=0;s<2;s++) if(M.users[s]) applyIn(ins[s],dt,true);
  while(S.acc>=TR.Match.DT && n<cap){ TR.Match.step(M, TR.Match.DT, S.inp); S.acc-=TR.Match.DT; n++; if(n===1) for(const i of ins) clearEdges(i); if(S.phase==='done') return; }
  if(n>=cap) S.acc=0;
  S.fAcc+=dt; if(S.fAcc>=0.08){ S.fAcc=0; Hv.sendFrames(S); }
  S.iAcc+=dt; if(S.iAcc>=1){ S.iAcc=0; Hv.sendInf(S); } };
Hv.sendFrames=function(S){ const M=S.M; const base=TR.R3.snap(M,0);
  for(let s=0;s<2;s++){ const hid=S.hids[s]; if(!S.conn[hid]) continue; const c=M.ctl[s]; const fr=Object.assign({},base,{pw:c.charging?+c.power.toFixed(2):0, en:c.cp?+c.cp.energy.toFixed(2):1}); Hv.to(hid,{k:'f', fx:S.id, f:fr}); } };
Hv.inf=function(S){ const M=S.M; const T=s=>{ const t=M.teams[s]; return {name:t.name, kit:t.kit.shirt, stats:t.stats, subsLeft:t.subsLeft, tac:t.tac, shout:t.shout? {id:t.shout.id, left:Math.max(1,Math.ceil((t.shout.until-M.gameSec)/60))} : null,
    on:TR.Match.active(t).map(mp=>{ const pos=TR.Match.slotOf(t,mp)[0]; return [mp.p.id,pos,mp.p.first[0]+'. '+mp.p.last,TR.Data.overall(mp.p,pos),Math.round(mp.energy*100),mp.injured?1:0,mp.yellow?1:0]; }),
    bench:t.bench.map(p=>[p.id,p.pos,p.first[0]+'. '+p.last,TR.Data.overall(p),p.fit])}; };
  return { gs:M.gameSec, half:M.half, st:M.state, sc:[M.home.score,M.away.score], possT:M.possT.slice(), ev:M.events.filter(e=>e.type==='goal'||e.type==='red').map(e=>({type:e.type,team:e.team,name:e.name,min:e.min})), teams:[T(0),T(1)],
    users:M.users.slice(), here:S.hids.map(h=>!!S.conn[h]), hr:S.hids.map(h=>!!S.hr[h]), mode:S.mode.slice() }; };
Hv.sendInf=function(S){ if(!S.M) return; const inf=Hv.inf(S); for(let s=0;s<2;s++) if(S.conn[S.hids[s]]) Hv.to(S.hids[s],{k:'inf', fx:S.id, inf}); };
Hv.onHalf=function(S){ S.phase='ht'; S.htAt=performance.now(); S.hr={}; setTimeout(()=>Hv.sendInf(S),0); };
Hv.onEnd=function(S,res){ S.phase='done'; S.doneAt=Date.now(); clearInterval(S.timer); setTimeout(()=>{
  const M=S.M, f=fxOf(S); if(f&&!f.res){ try{ C0().finishUserMatch(f,res); }catch(e){ console.error('hvh result failed',e); } }
  const rows=s=>M.teams[s].players.concat(M.teams[s].gone).map(mp=>({mp,r:res.ps[mp.p.id]})).filter(x=>x.r).sort((a,b)=>b.r.rating-a.r.rating).map(x=>[x.mp.p.last,TR.Match.slotOf(M.teams[s],x.mp)[0],x.r.rating,x.r.goals||0,x.r.assists||0]);
  let motm=''; for(const t of M.teams) for(const mp of t.players.concat(t.gone)) if(mp.p.id===res.motm) motm=mp.p.first+' '+mp.p.last;
  S.endMsg={k:'end', fx:S.id, res:{hs:res.hs,as:res.as,pens:res.pens||null}, rt:[rows(0),rows(1)], motm, inf:Hv.inf(S)};
  for(const h of S.hids) if(Hv.here(h)) Hv.to(h,S.endMsg);
  if(O.net) O.net.markDirty(true); try{ O.drive(); }catch(e){} O.uiSync(); },0); };
Hv.members=function(){ for(const id in Hv.S){ const S=Hv.S[id]; if(S.phase==='lobby') continue; const M=S.M;
  for(let s=0;s<2;s++){ const hid=S.hids[s], here=Hv.here(hid), was=!!S.conn[hid]; if(here===was) continue; S.conn[hid]=here; const other=S.hids[1-s]; const nm=S.names[s];
    if(S.phase==='done'){ if(here&&S.endMsg) Hv.to(hid,S.endMsg); continue; }
    if(!here){ M.users[s]=false; M.mgd[s]=false; zeroIn(S.inp.by[s]); S.hr[hid]=false; Hv.to(other,{k:'toast',fx:S.id,text:`${nm} lost connection. The AI has taken over ${M.teams[s].name}.`}); }
    else { M.mgd[s]=true; M.users[s]=false; S.mode[s]='watch'; Hv.to(hid,{k:'start', fx:S.id, side:s, mode:'watch', info:S.info, mgr:S.names, resume:true}); Hv.to(other,{k:'toast',fx:S.id,text:`${nm} is back and is watching the match.`}); setTimeout(()=>Hv.sendInf(S),50); } } } };
Hv.onMsg=function(hid,m){ const S=Hv.S[m.fx]; if(!S) return; const side=S.hids.indexOf(hid); if(side<0) return; const M=S.M;
  switch(m.k){
    case 'pick': if(S.phase==='lobby'){ S.pick[hid]=m.mode==='play'?'play':'watch'; S.ready[hid]=false; Hv.sendLobby(S); } break;
    case 'ready': if(S.phase==='lobby'){ S.ready[hid]=true; S.readyAt=S.readyAt||Date.now(); Hv.sendLobby(S); Hv.maybeBegin(S); } break;
    case 'sim': if(hid===O.hid&&O.role==='host'&&S.phase==='lobby'){ const f=fxOf(S); delete Hv.S[S.id]; Hv.toAll(S,{k:'cancel',fx:S.id}); if(f&&!f.res) orig.applyCommand(S.hids[0],{t:'simMatch',fixture:f.id}); O.net.markDirty(true); O.drive(); O.uiSync(true); } break;
    case 'ping': Hv.to(hid,{k:'pong',fx:S.id,ts:m.ts}); break;
    case 'in': { if(!M||!M.users[side]) break; const i=S.inp.by[side]; const n=v=>Number.isFinite(+v)?+v:0; i.ax=Math.max(-1,Math.min(1,n(m.ax))); i.ay=Math.max(-1,Math.min(1,n(m.ay))); i.d=n(m.d)&127; i.pend.p|=n(m.p)&127; i.pend.r|=n(m.r)&127;
      if(m.rh&&typeof m.rh==='object') for(const a of HV_ACT) if(Number.isFinite(+m.rh[a])) i.pend.rh[a]=Math.max(0,Math.min(3,+m.rh[a])); break; }
    case 'mode': if(M&&m.mode==='watch'&&M.users[side]){ M.users[side]=false; zeroIn(S.inp.by[side]); S.mode[side]='watch';
      Hv.to(hid,{k:'mode',fx:S.id,mode:'watch',text: m.why==='lag'? 'Your connection is too slow for live play (over '+Hv.MAXRTT+' ms). Switched to Watch + manage.' : 'Switched to Watch + manage.'});
      Hv.to(S.hids[1-side],{k:'toast',fx:S.id,text:`${S.names[side]} is now watching (${m.why==='lag'?'slow connection':'switched mode'}). The AI plays their team.`}); Hv.sendInf(S); } break;
    case 'ht': if(S.phase==='ht'){ S.hr[hid]=true; Hv.sendInf(S); } break;
    case 'cmd': if(M&&(S.phase==='live'||S.phase==='ht')) Hv.cmd(S,side,m); break;
  } };
Hv.cmd=function(S,side,m){ const M=S.M, t=M.teams[side], hid=S.hids[side]; let ok=true, msg='';
  if(m.c==='sub'){ const mp=TR.Match.active(t).find(x=>x.p.id===+m.out), p=t.bench.find(b=>b.id===+m.inn); ok=!!(mp&&p&&TR.Match.makeSub(M,side,mp,p)); msg=ok?'Substitution made.':'That substitution is not possible.'; }
  else if(m.c==='tac'){ const k=m.key; if(['formation','mentality','pressing','width','tempo','line','passing'].indexOf(k)<0) ok=false; else if(k==='formation'){ ok=!!TR.Data.FORMATIONS[m.val]; if(ok){ TR.Match.dropShout(M,side); t.tac.formation=m.val; } } else { const v=Math.round(+m.val); ok=v>=1&&v<=5; if(ok){ TR.Match.dropShout(M,side); t.tac[k]=v; } } if(!ok) msg='Not a valid tactic.'; }
  else if(m.c==='shout'){ if(m.id){ ok=!!TR.Match.SHOUTS[m.id]; if(ok) TR.Match.setShout(M,side,m.id); } else TR.Match.clearShout(M,side,true); }
  else ok=false;
  if(msg) Hv.to(hid,{k:'toast',fx:S.id,text:msg}); Hv.sendInf(S); };
// ---- manager side (also runs on the host for the host's own viewer)
Hv.clientSend=function(msg){ if(O.role==='host') Hv.onMsg(O.hid,msg); else if(O.net) O.net.send(Object.assign({t:'hv'},msg)); };
Hv.clientRecv=function(m){ if(!m) return;
  if(m.k==='lobby') return Hv.showLobby(m);
  if(m.k==='cancel'){ if(Hv.lobby&&Hv.lobby.fx===m.fx){ Hv.lobby.modal.close(); Hv.lobby=null; } return; }
  if(m.k==='start'){ if(Hv.lobby){ Hv.lobby.modal.close(); Hv.lobby=null; }
    TR.MatchUI.hvStart({ fx:m.fx, side:m.side, mode:m.mode, info:m.info, mgr:m.mgr, send:Hv.clientSend, onClose:()=>Hv.afterClose(m.fx) }); if(m.resume) toast('Reconnected: you are watching the match. The AI has been running your team.'); return; }
  TR.MatchUI.hvRecv(m); };
Hv.afterClose=function(fx){ let n=0; const iv=setInterval(()=>{ const f=G()&&G().fixtures.find(x=>x.id===fx); if((f&&f.res)||++n>24){ clearInterval(iv); O.uiSync(true); if(f&&f.res&&TR.CareerUI&&TR.CareerUI.resultModal) TR.CareerUI.resultModal(f); } },250); };
Hv.showLobby=function(m){ const esc=TR.esc; const me=m.p.findIndex(p=>p.hid===m.you); const mine=m.p[me], other=m.p[1-me];
  const both=m.p.every(p=>p.pick==='play');
  const html=`<div class="hv-lobby"><h2>Manager v manager</h2><div class="muted">${esc(m.comp)}. You and ${esc(other.name)} watch the same live 3D match.</div>
   <div class="m-score"><span class="sw" style="background:${m.p[0].kit}"></span>${esc(m.p[0].club)} <b>v</b> ${esc(m.p[1].club)}<span class="sw" style="background:${m.p[1].kit}"></span></div>
   <table class="grid"><tr><th></th><th>Manager</th><th>Club</th><th>Wants</th><th>Status</th></tr>${m.p.map((p,i)=>`<tr class="${i===me?'me':''}"><td>${i?'Away':'Home'}</td><td>${esc(p.name)}${i===me?' (you)':''}</td><td>${esc(p.club)}</td><td>${p.pick==='play'?'Play':'Watch'}</td><td>${!p.online?'<span class="bad">Offline</span>':p.ready?'<b class="good">Ready</b>':'<span class="muted">Not ready</span>'}</td></tr>`).join('')}</table>
   <h4>How do you want to take part?</h4>
   <label class="hv-opt"><input type="radio" name="hvm" value="watch" ${mine.pick!=='play'?'checked':''}> <b>Watch + manage</b> <span class="muted">(default) the match plays itself while you make live substitutions, shouts and tactical changes for your team.</span></label>
   <label class="hv-opt"><input type="radio" name="hvm" value="play" ${mine.pick==='play'?'checked':''}> <b>Play</b> <span class="muted">you control the player nearest the ball for your team. It only runs as Play if both managers pick it${both?'':' (the other manager has not picked Play yet)'}; a connection slower than ${Hv.MAXRTT} ms drops you back to Watch + manage.</span></label>
   <div class="m-actions"><button class="primary" data-a="ready" ${mine.ready?'disabled':''}>${mine.ready?'Ready: waiting for '+esc(other.name):'Ready for kick-off'}</button>${m.host?'<button data-a="sim" class="danger">Quick sim instead</button>':''}</div>
   <p class="muted">${m.auto!=null?`The match starts automatically in ${m.auto}s.`:'The match starts when both managers are ready.'}</p></div>`;
  if(!Hv.lobby||Hv.lobby.fx!==m.fx||!document.body.contains(Hv.lobby.modal.el)){ if(Hv.lobby) try{ Hv.lobby.modal.close(); }catch(e){} Hv.lobby={fx:m.fx, modal:TR.UI.modal('<div data-lb></div>')}; Hv.lobby.modal.el.classList.add('hv-modal'); }
  const L=Hv.lobby; L.modal.el.querySelector('[data-lb]').innerHTML=html; const el=L.modal.el;
  el.querySelectorAll('[name=hvm]').forEach(r=>r.onchange=()=>Hv.clientSend({k:'pick',fx:m.fx,mode:r.value}));
  el.querySelector('[data-a=ready]').onclick=e=>{ e.target.disabled=true; Hv.clientSend({k:'ready',fx:m.fx}); };
  const sb=el.querySelector('[data-a=sim]'); if(sb) sb.onclick=()=>Hv.clientSend({k:'sim',fx:m.fx}); };
})();
