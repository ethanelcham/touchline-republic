// ---------- store.js : local save slots (IndexedDB, localStorage fallback), export/import ----------
'use strict';
(function(){
const TRn = (typeof window!=='undefined' ? (window.TR=window.TR||{}) : {});
const FMT='trsave', VER=1, DB='touchline_republic', STORE='slots', LS_PREFIX='tr_slot_', LS_KEY='tr_career_v1';
const MAX_SLOTS=12;   // manual slots kept (autosave is extra)

// ----- meta + envelope (pure, testable) -----
function metaOf(g){
  const hum=g.humans&&g.humans[g.persp]; const clubId = g.userClubId!=null ? g.userClubId : (hum&&hum.clubId);
  const cl=(g.clubs||[]).find(c=>c.id===clubId); const mgr=(g.manager)||(hum&&hum.manager)||{};
  return {club:cl?cl.name:'Unknown club', season:g.year, week:g.week, manager:mgr.name||'', division:cl?cl.div:null, online:!!g.mp, ts:Date.now()};
}
function pack(jsonStr, id, name, extra){ const g=JSON.parse(jsonStr); if(!g||!g.clubs||!g.players) throw new Error('bad save');
  return {fmt:FMT, v:VER, id, name:name||id, meta:Object.assign(metaOf(g),extra||{}), size:jsonStr.length, data:jsonStr}; }
// accepts an envelope object/string or a plain career json; returns {json, meta}
function unpack(text){ const o=typeof text==='string'?JSON.parse(text):text;
  if(o&&o.fmt===FMT){ if(o.v>VER) throw new Error('save is from a newer version'); const g=JSON.parse(o.data); if(!g.clubs||!g.players) throw new Error('bad save'); return {json:o.data, meta:o.meta||metaOf(g), name:o.name}; }
  if(o&&o.clubs&&o.players&&(o.userClubId!=null||o.humans)) return {json:typeof text==='string'?text:JSON.stringify(o), meta:metaOf(o)};
  throw new Error('not a Touchline Republic save'); }

// ----- backends: {get,put,del,all} all return promises -----
function memBackend(){ const m=new Map(); return {name:'mem', get:async k=>m.get(k)||null, put:async(k,v)=>{m.set(k,JSON.parse(JSON.stringify(v)));}, del:async k=>{m.delete(k);}, all:async()=>[...m.values()]}; }
function lsBackend(ls){ const idx=()=>{ const a=[]; for(let i=0;i<ls.length;i++){ const k=ls.key(i); if(k&&k.startsWith(LS_PREFIX)) a.push(k); } return a; };
  return {name:'localStorage', get:async k=>{ const s=ls.getItem(LS_PREFIX+k); return s?JSON.parse(s):null; }, put:async(k,v)=>{ ls.setItem(LS_PREFIX+k, JSON.stringify(v)); }, del:async k=>{ ls.removeItem(LS_PREFIX+k); }, all:async()=>idx().map(k=>JSON.parse(ls.getItem(k)))}; }
function idbBackend(idb){ let dbp=null;
  const open=()=>dbp||(dbp=new Promise((res,rej)=>{ const r=idb.open(DB,1); r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'}); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); r.onblocked=()=>rej(new Error('blocked')); }));
  const tx=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{ const t=db.transaction(STORE,mode); const rq=fn(t.objectStore(STORE)); t.oncomplete=()=>res(rq&&rq.result); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('aborted')); }));
  return {name:'indexedDB', get:k=>tx('readonly',s=>s.get(k)).then(v=>v||null), put:(k,v)=>tx('readwrite',s=>s.put(v)), del:k=>tx('readwrite',s=>s.delete(k)), all:()=>tx('readonly',s=>s.getAll()).then(v=>v||[])}; }

const isOl=id=>String(id).startsWith('ol_');   // online league saves (host copy / member mirror / imported league) live in their own slots
function create(backend){
  const S={backend, lastError:null};
  const wrap=async(f)=>{ try{ return await f(); }catch(e){ S.lastError=e; throw e; } };
  S.saveJson=(id,jsonStr,name,extra)=>wrap(async()=>{ const env=pack(jsonStr,id,name,extra); await backend.put(id,env);
    if(id!=='auto'&&!isOl(id)){ const l=(await backend.all()).filter(e=>e.id!=='auto'&&!isOl(e.id)&&e.id!==id).sort((a,b)=>b.meta.ts-a.meta.ts); for(const old of l.slice(MAX_SLOTS-1)) await backend.del(old.id); }
    return env.meta; });
  S.list=()=>wrap(async()=>(await backend.all()).filter(e=>e&&e.fmt===FMT).map(e=>({id:e.id,name:e.name,meta:e.meta,size:e.size})).sort((a,b)=>b.meta.ts-a.meta.ts));
  S.loadJson=(id)=>wrap(async()=>{ const e=await backend.get(id); if(!e) throw new Error('no such slot'); return unpack(e).json; });
  S.remove=(id)=>wrap(()=>backend.del(id));
  S.importText=(text,id)=>wrap(async()=>{ const u=unpack(text); id=id||('imp'+Date.now().toString(36)); await S.saveJson(id,u.json,'Imported: '+u.meta.club); return {id, json:u.json, meta:u.meta}; });
  return S;
}

const api={isOl,FMT,VER,metaOf,pack,unpack,create,memBackend,lsBackend,idbBackend,MAX_SLOTS};
if(typeof window==='undefined' || typeof document==='undefined'){ if(typeof module!=='undefined') module.exports=api; return; }

// ----- browser wiring -----
let backend; try{ backend = window.indexedDB ? idbBackend(window.indexedDB) : lsBackend(localStorage); }catch(e){ backend=lsBackend(localStorage); }
let S=create(backend);
// if IndexedDB is unusable (private mode, file://), fall back to localStorage on first failure
async function safe(fn){ try{ return await fn(S); }catch(e){ if(S.backend.name==='indexedDB'){ S=create(lsBackend(localStorage)); api.store=S; return await fn(S); } throw e; } }
const C=()=>TRn.Career;
const toast=m=>{ if(TRn.UI&&TRn.UI.toast) TRn.UI.toast(m); };
function curJson(){ return C().serialize(); }
function saveSlot(id,name){ return safe(s=>s.saveJson(id,curJson(),name)); }
function autosave(){ return saveSlot('auto','Autosave').catch(e=>{ console.warn('autosave failed',e); }); }
// hook every career save: keep the classic localStorage copy (so Continue works) and mirror to a slot
if(C()&&!C().saveHook){ C().saveHook=function(g){ let ok=true;
  try{ localStorage.setItem(LS_KEY, C().serialize()); }catch(e){ ok=false; console.warn('localStorage full, using slots only'); }
  autosave(); return ok; }; }
function download(name,text){ const b=new Blob([text],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500); }
function exportFile(){ C().save(); const g=C().G; download(`TouchlineRepublic_${C().me().short||'club'}_${g.year}_w${g.week}.json`, curJson()); }
function pickFile(cb){ const f=document.createElement('input'); f.type='file'; f.accept='.json,.trsave'; f.onchange=()=>{ const file=f.files[0]; if(!file) return; const r=new FileReader(); r.onload=()=>cb(String(r.result)); r.readAsText(file); }; f.click(); }
async function loadSlot(id){ const json=await safe(s=>s.loadJson(id)); C().load(json); try{ localStorage.setItem(LS_KEY, C().serialize()); }catch(e){} return C().G; }
async function importText(text){ const r=await safe(s=>s.importText(text)); C().load(r.json); C().save(); return r.meta; }
const ago=ts=>{ const m=Math.round((Date.now()-ts)/60000); return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'; };
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function slotsModal(mode, onLoaded){ // mode 'title' (load only) or 'career' (save + load)
  const m=TRn.UI.modal('<h2>Saved games</h2><div id="slotBody" class="muted">Loading...</div>');
  const body=m.el.querySelector('#slotBody');
  async function draw(){ let list=[]; try{ list=(await safe(s=>s.list())).filter(e=>!isOl(e.id)); }catch(e){ body.innerHTML='Could not read saved games.'; return; }
    body.className=''; body.innerHTML=`${mode==='career'?'<div class="m-actions" style="justify-content:flex-start"><button class="small primary" data-k="new">Save to new slot</button></div>':''}
      ${list.length?`<table class="grid slots"><tr><th>Save</th><th>Club</th><th>Season</th><th>When</th><th></th></tr>${list.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.meta.club)}</td><td>${e.meta.season}/${(e.meta.season+1)%100} wk ${e.meta.week}</td><td>${ago(e.meta.ts)}</td><td style="white-space:nowrap"><button class="small primary" data-k="load" data-id="${esc(e.id)}">Load</button> ${mode==='career'&&e.id!=='auto'?`<button class="small" data-k="over" data-id="${esc(e.id)}">Overwrite</button> `:''}<button class="small danger" data-k="del" data-id="${esc(e.id)}">Delete</button></td></tr>`).join('')}</table>`:'<p class="muted">No saved games yet. The game autosaves every week.</p>'}
      <p class="muted">Stored in this browser (${esc(S.backend.name)}). Use Export to keep a file copy.</p>`; }
  body.onclick=async e=>{ const b=e.target.closest('button'); if(!b) return; const id=b.dataset.id, k=b.dataset.k;
    try{ if(k==='load'){ await loadSlot(id); m.close(); toast('Loaded'); if(onLoaded) onLoaded(); }
      else if(k==='del'){ if(confirm('Delete this saved game?')){ await safe(s=>s.remove(id)); await draw(); } }
      else if(k==='over'){ await saveSlot(id, (await safe(s=>s.list())).find(x=>x.id===id).name); toast('Saved'); await draw(); }
      else if(k==='new'){ const n=prompt('Name this save', C().me().name+' wk '+C().G.week); if(n){ await saveSlot('s'+Date.now().toString(36), n.slice(0,40)); toast('Saved'); await draw(); } } }
    catch(err){ alert('That did not work: '+err.message); } };
  draw(); }
Object.assign(api,{store:S, saveJson:(id,json,name,extra)=>safe(s=>s.saveJson(id,json,name,extra)), loadJson:id=>safe(s=>s.loadJson(id)), listAll:()=>safe(s=>s.list()), download, saveSlot, autosave, loadSlot, importText, exportFile, pickFile, slotsModal, list:()=>safe(s=>s.list()), remove:id=>safe(s=>s.remove(id)), get backendName(){return S.backend.name;}});
TRn.Store=api;
})();
