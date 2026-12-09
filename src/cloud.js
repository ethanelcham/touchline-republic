// ---------- cloud.js : Firebase Realtime Database REST adapter (disabled until window.TR_FIREBASE_CONFIG is set) ----------
// config: {apiKey, databaseURL}. Anonymous auth via identitytoolkit REST. No SDK, no network unless enabled.
'use strict';
(function(){
const TRn = (typeof window!=='undefined' ? (window.TR=window.TR||{}) : {});
const cfg=()=> (typeof window!=='undefined' && window.TR_FIREBASE_CONFIG) || null;
const LS='tr_cloud_auth';
let auth=null; // {idToken, refreshToken, uid, exp}
try{ auth=JSON.parse(localStorage.getItem(LS)||'null'); }catch(e){}
const enabled=()=>{ const c=cfg(); return !!(c&&c.apiKey&&c.databaseURL); };
const db=()=>cfg().databaseURL.replace(/\/$/,'');
const okCode=c=>/^[A-Z0-9]{4,8}$/.test(String(c||''));
async function j(url,opt){ const r=await fetch(url,opt); if(!r.ok) throw new Error('cloud '+r.status); return r.status===204?null:r.json(); }
async function token(){ if(!enabled()) throw new Error('cloud disabled');
  if(auth&&auth.exp>Date.now()+60000) return auth.idToken;
  const k=encodeURIComponent(cfg().apiKey); let d;
  if(auth&&auth.refreshToken){ try{ d=await j('https://securetoken.googleapis.com/v1/token?key='+k,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(auth.refreshToken)});
      auth={idToken:d.id_token,refreshToken:d.refresh_token,uid:d.user_id,exp:Date.now()+(+d.expires_in)*1000}; }catch(e){ auth=null; } }
  if(!auth||auth.exp<=Date.now()){ d=await j('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+k,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
    auth={idToken:d.idToken,refreshToken:d.refreshToken,uid:d.localId,exp:Date.now()+(+d.expiresIn)*1000}; }
  try{ localStorage.setItem(LS,JSON.stringify(auth)); }catch(e){}
  return auth.idToken; }
async function url(path){ return db()+'/'+path+'.json?auth='+encodeURIComponent(await token()); }
async function uid(){ await token(); return auth.uid; }
// data: {meta:{name,hostUid,...}, state:<career json string>, members:{uid:{name,clubId}}}. Room creator must include themselves in members.
async function saveRoom(code,data){ if(!okCode(code)) throw new Error('bad room code'); const me=await uid();
  const body=Object.assign({},data); body.members=Object.assign({},data.members||{}); if(!body.members[me]) body.members[me]={name:(data.meta&&data.meta.name)||'host'};
  body.updated=Date.now(); if(body.state && body.state.length>900000) throw new Error('save too large for cloud (limit ~900 KB); use export');
  return j(await url('rooms/'+code),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}); }
async function patchRoom(code,part){ return j(await url('rooms/'+code),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({updated:Date.now()},part))}); }
async function loadRoom(code){ if(!okCode(code)) throw new Error('bad room code'); return j(await url('rooms/'+code)); }
async function loadPart(code,part){ if(!okCode(code)) throw new Error('bad room code'); return j(await url('rooms/'+code+'/'+part)); }
async function removeRoom(code){ if(!okCode(code)) throw new Error('bad room code'); return j(await url('rooms/'+code),{method:'DELETE'}); }
async function listMyRooms(){ const me=await uid(); // index kept at users/<uid>/rooms/<code>=true
  const idx=await j(await url('users/'+me+'/rooms')); return idx?Object.keys(idx):[]; }
async function indexRoom(code){ const me=await uid(); return j(await url('users/'+me+'/rooms/'+code),{method:'PUT',headers:{'Content-Type':'application/json'},body:'true'}); }
// polling subscription: cb(data) on change of "updated"; returns unsubscribe()
function subscribe(code,cb,ms){ let stop=false,last=-1,t=null;
  const tick=async()=>{ if(stop) return; try{ const d=await loadRoom(code); if(d&&d.updated!==last){ last=d.updated; cb(d); } }catch(e){ console.warn('cloud poll',e.message); } if(!stop) t=setTimeout(tick,ms||4000); };
  tick(); return ()=>{ stop=true; clearTimeout(t); }; }
const api={enabled, saveRoom, patchRoom, loadRoom, loadPart, removeRoom, listMyRooms, indexRoom, subscribe, uid, okCode};
TRn.Cloud=api; if(typeof module!=='undefined') module.exports=api;
})();
