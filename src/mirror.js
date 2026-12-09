// ---------- mirror.js : online league saves (host copy + member mirrors + cloud + league files) ----------
// Host: debounced save of the full online career to its own IndexedDB (slot ol_host_<CODE>) and to Firebase (rooms/<CODE>).
// Guest: debounced save of the latest synced host state to its own IndexedDB (slot ol_mirror_<CODE>), so any member can re-host.
// The raw state a guest holds (net.raw) is the full host snapshot, so a mirror is a complete league save.
'use strict';
(function(){
const TRn = (typeof window!=='undefined' ? (window.TR=window.TR||{}) : {});
const M = TRn.Mirror = { opts:Object.assign({localMs:4000, cloudMs:30000, weekMs:500}, (typeof window!=='undefined'&&window.TR_MIRROR_OPTS)||{}),
  status:{local:0, mirror:0, cloud:0, cloudErr:null, localErr:null}, listeners:[] };
const St=()=>TRn.Store, Cl=()=>TRn.Cloud, O=()=>TRn.Online, C=()=>TRn.Career;
const note=()=>{ for(const f of M.listeners) try{ f(M.status); }catch(e){} };
M.onStatus=f=>M.listeners.push(f);

function humansOf(g){ return Object.values(g.humans||{}).map(h=>{ const cl=(g.clubs||[]).find(c=>c.id===h.clubId); return {hid:h.hid, name:h.name, club:cl?cl.name:'?', host:!!h.isHost}; }); }
function extraOf(g, role, code, roomName, myHid){ const hs=humansOf(g); const me=hs.find(h=>h.hid===myHid);
  const x={room:code, role, hid:myHid, roomName:roomName||'', humans:hs, clubs:hs.map(h=>h.club).join(', ')}; if(me) x.club=me.club; return x; }
const idOf=(role,code)=>'ol_'+role+'_'+code;

// ----- gzip + base64 for the cloud copy (state is several MB of JSON; the database limit is ~900 KB per value) -----
const CAN_GZ=()=>typeof CompressionStream!=='undefined' && typeof DecompressionStream!=='undefined' && typeof Response!=='undefined';
async function viaDeflate(bytes, S, kind){ const cs=new S(kind); const w=cs.writable.getWriter(); w.write(bytes); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); }
function b64(u8){ let s=''; for(let i=0;i<u8.length;i+=0x8000) s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000)); return btoa(s); }
function unb64(s){ const b=atob(s); const u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
async function encode(json){ if(!CAN_GZ()) return {enc:'raw', state:json}; const z=await viaDeflate(new TextEncoder().encode(json), CompressionStream, 'gzip'); return {enc:'gz1', state:b64(z)}; }
async function decode(state, enc){ if(enc!=='gz1') return state; const u=await viaDeflate(unb64(state), DecompressionStream, 'gzip'); return new TextDecoder().decode(u); }
M._encode=encode; M._decode=decode;

// ----- saving -----
async function saveHost(){ const o=O(), c=C(); if(!o||o.role!=='host'||!o.code||!c.G||!c.G.mp) return false;
  const json=c.serialize(), g=JSON.parse(json); const rn=o.net&&o.net.room?o.net.room.name:'';
  try{ await St().saveJson(idOf('host',o.code), json, 'Online league '+o.code+' (host copy)', extraOf(g,'host',o.code,rn,o.hid)); M.status.local=Date.now(); M.status.localErr=null; }catch(e){ M.status.localErr=e.message; console.warn('league save failed',e); }
  note(); return true; }
async function saveMirror(){ const o=O(); if(!o||o.role!=='client'||!o.code||!o.net) return false; const raw=o.net.raw; if(!raw||!raw.clubs||!raw.humans||!raw.players) return false;
  const json=JSON.stringify(raw); const rn=o.net.room?o.net.room.name:'';
  try{ await St().saveJson(idOf('mirror',o.code), json, 'Mirror of room '+o.code, extraOf(raw,'mirror',o.code,rn,o.hid)); M.status.mirror=Date.now(); M.status.localErr=null; }catch(e){ M.status.localErr=e.message; console.warn('mirror save failed',e); }
  note(); return true; }
async function saveCloud(){ const o=O(), c=C(), cl=Cl(); if(!cl||!cl.enabled()||!o||o.role!=='host'||!o.code||!c.G||!c.G.mp) return false;
  try{ const json=c.serialize(), g=JSON.parse(json); const e=await encode(json); if(e.state.length>880000){ M.status.cloudErr='league too big for the cloud copy ('+Math.round(e.state.length/1000)+' KB)'; note(); return false; }
    const uid=await cl.uid(); const rn=o.net&&o.net.room?o.net.room.name:'';
    const meta=Object.assign({name:rn||('League '+o.code), hostUid:uid, week:g.week, season:g.year, enc:e.enc, app:'tr2'}, (({humans,clubs})=>({humans,clubs}))(extraOf(g,'host',o.code,rn,o.hid)));
    await cl.saveRoom(o.code,{meta, state:e.state, members:{[uid]:{name:(g.humans[o.hid]&&g.humans[o.hid].name||'host').slice(0,30)}}}); if(!M._indexed||M._indexed!==o.code){ await cl.indexRoom(o.code); M._indexed=o.code; }
    M.status.cloud=Date.now(); M.status.cloudErr=null; note(); return true;
  }catch(err){ M.status.cloudErr=err.message; console.warn('cloud save failed',err.message); note(); return false; } }

// ----- debounce: at most one save per interval; a week change saves almost at once -----
const T={}; let lastSig={host:'',client:''};
function arm(k,ms,fn){ if(T[k]&&!(ms<M.opts.localMs&&T[k].ms>ms)) return; if(T[k]) clearTimeout(T[k].t); T[k]={ms, t:setTimeout(()=>{ T[k]=null; fn(); }, ms)}; }
const sigOf=g=>g? g.year+':'+g.week+':'+(g.stage||'') : '';
M.hostChanged=function(){ const o=O(); if(!o||o.role!=='host'||!C().G) return; const s=sigOf(C().G); const wk=s!==lastSig.host; lastSig.host=s;
  arm('l', wk?M.opts.weekMs:M.opts.localMs, saveHost); if(Cl()&&Cl().enabled()&&!M.opts.noCloud) arm('c', wk?M.opts.weekMs+1500:M.opts.cloudMs, saveCloud); };
M.clientChanged=function(){ const o=O(); if(!o||o.role!=='client'||!o.net||!o.net.raw||!o.net.raw.clubs) return; const s=sigOf(o.net.raw); const wk=s!==lastSig.client; lastSig.client=s; arm('m', wk?M.opts.weekMs:M.opts.localMs, saveMirror); };
M.reset=function(){ for(const k in T){ if(T[k]) clearTimeout(T[k].t); T[k]=null; } lastSig={host:'',client:''}; M._indexed=null; };
// save right now (leaving a room, closing the page, tests). Returns a promise.
M.flush=async function(){ const o=O(); const had=!!(T.l||T.c||T.m); for(const k in T){ if(T[k]) clearTimeout(T[k].t); T[k]=null; }
  if(!o) return; if(o.role==='host'){ await saveHost(); if(Cl()&&Cl().enabled()&&!M.opts.noCloud) await saveCloud(); } else if(o.role==='client') await saveMirror(); return had; };
M.flushNow=()=>{ const o=O(); if(!o) return Promise.resolve(); if(o.role==='host'){ const p=saveHost(); if(Cl()&&Cl().enabled()&&!M.opts.noCloud) return p.then(saveCloud); return p; } if(o.role==='client') return saveMirror(); return Promise.resolve(); };
M.saveCloudNow=saveCloud;

// ----- listing / loading -----
M.list=async function(){ const all=await St().listAll(); return all.filter(e=>St().isOl(e.id)).map(e=>({source:'local', id:e.id, role:e.meta.role||'host', room:e.meta.room||'', week:e.meta.week, season:e.meta.season, clubs:e.meta.clubs||e.meta.club||'', humans:e.meta.humans||[], hid:e.meta.hid||null, roomName:e.meta.roomName||e.name, ts:e.meta.ts})); };
M.listCloud=async function(){ const cl=Cl(); if(!cl||!cl.enabled()) return []; const codes=await cl.listMyRooms(); const out=[]; const me=await cl.uid();
  for(const code of codes){ try{ const meta=await cl.loadPart(code,'meta'); if(!meta) continue; const upd=await cl.loadPart(code,'updated');
    out.push({source:'cloud', id:code, role:'cloud', room:code, week:meta.week, season:meta.season, clubs:(meta.clubs||''), humans:meta.humans||[], hid:meta.hostUid===me?'host':null, roomName:meta.name||code, ts:upd||0, enc:meta.enc}); }catch(e){ /* room gone or not readable */ } }
  return out.sort((a,b)=>b.ts-a.ts); };
M.loadJson=async function(entry){ if(entry.source==='cloud'){ const d=await Cl().loadRoom(entry.id); if(!d||!d.state) throw new Error('That cloud save is empty.'); return decode(d.state, (d.meta&&d.meta.enc)||'raw'); } return St().loadJson(entry.id); };
M.remove=async function(entry){ if(entry.source==='local') return St().remove(entry.id); throw new Error('Cloud copies are not deleted from the game.'); };

// ----- league file export / import -----
M.currentJson=function(){ const o=O(); if(o&&o.role==='client'&&o.net&&o.net.raw&&o.net.raw.clubs) return JSON.stringify(o.net.raw); return C().serialize(); };
M.exportFile=function(){ const o=O(); const json=M.currentJson(); const g=JSON.parse(json); const role=o&&o.role==='client'?'mirror':'host'; const code=(o&&o.code)||'LOCAL';
  const env=St().pack(json, idOf(role,code), 'League '+code, extraOf(g,role,code,(o&&o.net&&o.net.room&&o.net.room.name)||'',o&&o.hid)); St().download(`TouchlineRepublic_league_${code}_${g.year}_w${g.week}.json`, JSON.stringify(env)); return env.meta; };
M.importText=async function(text){ const u=St().unpack(text); const g=JSON.parse(u.json); if(!g.humans||!Object.keys(g.humans).length) throw new Error('That file has no manager in it.');
  const m=u.meta||{}; const code=(m.room&&/^[A-Z0-9]{4,8}$/.test(m.room))?m.room:'FILE'; const id='ol_imp_'+Date.now().toString(36);
  await St().saveJson(id,u.json,'Imported league '+code,Object.assign(extraOf(g,'file',code,m.roomName||'',m.hid||null),{room:code})); return id; };

TRn.Mirror.humansOf=humansOf;
if(typeof window!=='undefined') window.addEventListener('pagehide',()=>{ try{ M.flushNow(); }catch(e){} });
})();
