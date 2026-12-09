// ---------- onlineui.js : Play online dialog, lobby, in-game room bar ----------
'use strict';
(function(){
const O=TR.Online, N=TR.Net, esc=TR.esc, fmtMoney=TR.fmtMoney; const C=()=>TR.Career; const G=()=>TR.Career.G;
const UI={}; TR.OnlineUI=UI;
let lastEntered=false, lobby=null, tab='clubs', clubDiv=null, lobbyOpen=false, chatSeen=0, unread=0, feedSeen=0;
const q=(el,s)=>el.querySelector(s);
const toast=m=>TR.UI.toast(m);
const DIV=()=>TR.World.DIV_NAMES;
function copyText(t){ try{ if(navigator.clipboard&&window.isSecureContext){ navigator.clipboard.writeText(t); return true; } }catch(e){} const ta=document.createElement('textarea'); ta.value=t; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select(); let ok=false; try{ ok=document.execCommand('copy'); }catch(e){} ta.remove(); return ok; }
function roomLink(code){ try{ const u=new URL(location.href); u.search='?room='+code; u.hash=''; return u.toString(); }catch(e){ return code; } }
const kit=c=>`<span class="kit" style="background:${c.kit.home.shirt};border-color:${c.kit.home.shorts}"></span>`;
function savedName(){ return (TR.Settings.mgr||'').slice(0,24); }

// ================= entry dialog =================
UI.open=function(prefillCode){
  const last=O.lastRoom(); const canRejoin=last&&last.role==='client'; const canReopen=last&&last.role==='host'&&C().hasSave();
  const m=TR.UI.modal(`<h2>Play online</h2><p class="muted" style="margin-top:-4px">Share a room code with friends. Each of you manages a club in the same league; the game moves on when everyone is ready.</p>
   ${canRejoin?`<div class="ol-note">You were in room <b class="mono">${esc(last.code)}</b>. <button class="small primary" data-a="rejoin">Rejoin</button></div>`:''}
   ${canReopen?`<div class="ol-note">You hosted room <b class="mono">${esc(last.code)}</b>. <button class="small primary" data-a="reopen">Re-open with my saved career</button></div>`:''}
   <div class="ol-note"><span>Saved online leagues: resume as host from this device, a mirror copy or the cloud, or import a league file.</span> <button class="small" data-a="saves" id="olSaves">Saved leagues...</button></div>
   <div class="tabs"><button data-t="join" class="on">Join with a code</button><button data-t="create">Create a room</button></div>
   <div id="olPane"></div>`);
  const pane=q(m.el,'#olPane'); let mode='join';
  const setMode=x=>{ mode=x; m.el.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===x)); x==='join'? joinPane(pane,m,prefillCode) : createPane(pane,m); };
  m.el.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>setMode(b.dataset.t));
  const rj=q(m.el,'[data-a=rejoin]'); if(rj) rj.onclick=async()=>{ m.close(); await UI.rejoin(); };
  q(m.el,'[data-a=saves]').onclick=()=>{ m.close(); UI.savesModal(); };
  const ro=q(m.el,'[data-a=reopen]'); if(ro) ro.onclick=async()=>{ m.close(); await UI.reopen(); };
  setMode(prefillCode||!canReopen?'join':'join');
  return m;
};
function joinPane(pane,m,prefill){
  pane.innerHTML=`<div class="form-row"><label for="olName">Your name</label><input id="olName" maxlength="24" value="${esc(savedName())}" placeholder="Manager name" autocomplete="nickname"></div>
   <div class="form-row"><label for="olCode">Room code</label><input id="olCode" class="mono ol-codein" maxlength="8" value="${esc(prefill||'')}" placeholder="K7M2QP" autocapitalize="characters" autocomplete="off" spellcheck="false"></div>
   <div id="olErr" class="bad" role="alert" style="min-height:18px"></div>
   <div class="m-actions"><button class="primary" id="olGo">Join room</button></div>`;
  const code=q(pane,'#olCode'), err=q(pane,'#olErr'), go=q(pane,'#olGo');
  code.oninput=()=>{ code.value=N.normCode(code.value); };
  const run=async()=>{ err.textContent=''; const name=q(pane,'#olName').value.trim(); if(!name){ err.textContent='Enter your name.'; return; } if(!N.validCode(code.value)){ err.textContent='Room codes are 5 or 6 letters and numbers.'; return; }
    TR.Settings.mgr=name; TR.saveSettings(); go.disabled=true; go.textContent='Connecting...';
    try{ await O.joinRoom({code:code.value, name}); m.close(); UI.afterJoin(); }catch(e){ err.textContent=e.message||'Could not join.'; go.disabled=false; go.textContent='Join room'; } };
  go.onclick=run; pane.onkeydown=e=>{ if(e.key==='Enter') run(); }; setTimeout(()=>{ (prefill? q(pane,'#olName'):code).focus(); },30);
}
function createPane(pane,m){
  const W=TR.World.generate(20261126);
  const rows=d=>W.clubs.filter(c=>c.div===d).map(c=>({c,s:TR.World.clubStrength(c,W.players)})).sort((a,b)=>b.s-a.s);
  let chosen=null, dv=0;
  pane.innerHTML=`<div class="two" style="gap:10px 16px"><div class="form-row"><label for="crName">Your name</label><input id="crName" maxlength="24" value="${esc(savedName())}" placeholder="Manager name"></div>
   <div class="form-row"><label for="crRoom">Room name</label><input id="crRoom" maxlength="40" placeholder="Sunday League"></div>
   <div class="form-row"><label for="crDiff">Match difficulty</label><select id="crDiff"><option value=0>Amateur</option><option value=1 selected>Pro</option><option value=2>World Class</option></select></div>
   <div class="form-row"><label for="crSeed">Nation seed</label><input id="crSeed" type="number" value="20261126" min="1" max="99999999"></div></div>
   <h4 style="margin-top:10px">Your club</h4>
   <div class="tabs">${[0,1,2].map(d=>`<button data-d="${d}" class="${d===0?'on':''}">${DIV()[d]}</button>`).join('')}</div><div id="crList" class="scroll" style="max-height:34vh"></div>
   <div id="crErr" class="bad" role="alert" style="min-height:18px"></div>
   <div class="m-actions"><button class="primary" id="crGo" disabled>Create room</button></div>`;
  const list=()=>{ q(pane,'#crList').innerHTML=`<table class="grid sel"><tr><th>Club</th><th class="n">Strength</th><th class="n">Rep</th><th class="n">Balance</th></tr>${rows(dv).map(r=>`<tr data-c="${r.c.id}" tabindex="0" class="${chosen===r.c.id?'on':''}"><td>${kit(r.c)} ${esc(r.c.name)}</td><td class="n">${Math.round(r.s)}</td><td class="n">${r.c.rep}</td><td class="n">${fmtMoney(r.c.balance)}</td></tr>`).join('')}</table>`;
    pane.querySelectorAll('[data-c]').forEach(r=>{ const pick=()=>{ chosen=+r.dataset.c; pane.querySelectorAll('[data-c]').forEach(x=>x.classList.toggle('on',+x.dataset.c===chosen)); q(pane,'#crGo').disabled=false; }; r.onclick=pick; r.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); pick(); } }; }); };
  { const rs=document.createElement('p'); rs.className='muted'; rs.innerHTML='Already have a league? <button class="small" id="crResume">Resume a saved online league</button>'; pane.appendChild(rs); q(pane,'#crResume').onclick=()=>{ m.close(); UI.savesModal(); }; }
  list(); pane.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{ dv=+b.dataset.d; pane.querySelectorAll('[data-d]').forEach(x=>x.classList.toggle('on',x===b)); list(); });
  q(pane,'#crGo').onclick=async()=>{ const name=q(pane,'#crName').value.trim()||'The Gaffer'; const err=q(pane,'#crErr'); const go=q(pane,'#crGo'); err.textContent=''; go.disabled=true; go.textContent='Creating room...';
    TR.Settings.mgr=name; TR.Settings.difficulty=+q(pane,'#crDiff').value; TR.saveSettings();
    try{ await O.createRoom({name, clubId:chosen, seed:+q(pane,'#crSeed').value||20261126, difficulty:+q(pane,'#crDiff').value, roomName:q(pane,'#crRoom').value.trim()||(name+"'s league")}); m.close(); UI.afterJoin(); }
    catch(e){ err.textContent=(e&&e.message)||'Could not create the room.'; go.disabled=false; go.textContent='Create room'; } };
}
UI.afterJoin=function(){ if(!G()){ const t0=Date.now(); const w=()=>{ if(G()||!O.net||Date.now()-t0>20000){ if(G()) UI.afterJoin(); return; } setTimeout(w,100); }; toast('Loading the league...'); setTimeout(w,100); return; }
  document.getElementById('title').style.display='none'; chatSeen=O.chatLog().length; feedSeen=(G().feed||[]).length; tab='clubs';
  const g=G(); if(O.role==='host'&&!lastEntered){ tab='players'; UI.showLobby(); } else if(g&&g.humans[O.hid]){ UI.enterGame(); } else UI.showLobby(); };
UI.rejoin=async function(){ const last=O.lastRoom(); if(!last||last.role!=='client') return; const el=document.getElementById('title'); toast('Rejoining room '+last.code+'...');
  try{ await O.joinRoom({code:last.code, name:last.name}); UI.afterJoin(); }catch(e){ O.forgetLast(); TR.UI.modal('<h2>Could not rejoin</h2><p>'+esc(e.message||'The room is not available.')+'</p>'); } };
const ago=ts=>{ if(!ts) return ''; const m=Math.round((Date.now()-ts)/60000); return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'; };
const dateOf=ts=>ts? new Date(ts).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) : '';
const SRC={host:'Host copy (this device)', mirror:'Mirror copy (this device)', file:'Imported file', cloud:'Cloud copy'};
UI.savesModal=async function(){
  const m=TR.UI.modal('<h2>Saved online leagues</h2><p class="muted" style="margin-top:-4px">Pick a saved league and host it again. Other managers rejoin with the new room code and choose a club.</p><div id="svBody" class="muted" role="status">Loading...</div><div class="m-actions" style="justify-content:flex-start"><button class="small" id="svImport">Import a league file</button><span class="muted" id="svMsg" role="status"></span></div>');
  const body=q(m.el,'#svBody'), msg=q(m.el,'#svMsg'); let entries=[];
  const say=t=>{ msg.textContent=t; };
  let drawN=0;
  async function draw(){ const my=++drawN; let local=[], cloud=[], cerr=''; try{ local=await TR.Mirror.list(); }catch(e){ cerr='Could not read this device: '+e.message; }
    if(TR.Cloud&&TR.Cloud.enabled()){ try{ cloud=await TR.Mirror.listCloud(); }catch(e){ cerr+=(cerr?' ':'')+'Cloud copies not available ('+e.message+').'; } }
    if(my!==drawN) return;
    entries=local.concat(cloud.filter(c=>!local.some(l=>l.role==='host'&&l.room===c.room&&l.ts>=c.ts)));
    entries.sort((a,b)=>(b.ts||0)-(a.ts||0));
    const rows=entries.map((e,i)=>{ const hs=e.humans||[]; const def=(e.hid&&hs.some(h=>h.hid===e.hid))?e.hid:(hs.some(h=>h.hid==='host')?'host':(hs[0]&&hs[0].hid)); const opts=hs.map(h=>`<option value="${esc(h.hid)}" ${h.hid===def?'selected':''}>${esc(h.name)} (${esc(h.club)})</option>`).join('');
      return `<li class="sv-row" data-i="${i}"><div><b class="mono">${esc(e.room||'?')}</b> ${esc(e.roomName||'')} <span class="ol-tag">${esc(SRC[e.source==='cloud'?'cloud':e.role]||'Saved copy')}</span></div>
        <div class="muted">Season ${e.season}/${String((e.season+1)%100).padStart(2,'0')}, week ${e.week} &middot; ${esc(e.clubs||'')} &middot; ${esc(dateOf(e.ts))} (${esc(ago(e.ts))})</div>
        <div class="ol-hrow"><label>Host as <select aria-label="Which manager you play as" data-role>${opts}</select></label><button class="small primary" data-a="resume">Resume as host</button>${e.source==='local'?'<button class="small" data-a="export">Export file</button><button class="small danger" data-a="del">Delete</button>':''}</div></li>`; }).join('');
    body.className=''; body.innerHTML=(rows?`<ul class="sv-list">${rows}</ul>`:'<p class="muted">No saved online leagues yet. Hosts save automatically, and every player keeps a mirror copy while in a room.</p>')+(cerr?`<p class="warn">${esc(cerr)}</p>`:''); }
  body.onclick=async ev=>{ const b=ev.target.closest('button'); if(!b) return; const li=b.closest('[data-i]'); const e=entries[+li.dataset.i]; if(!e) return;
    try{ if(b.dataset.a==='resume'){ b.disabled=true; say('Loading...'); const json=await TR.Mirror.loadJson(e); const asHid=q(li,'[data-role]').value; TR.Settings.mgr=TR.Settings.mgr||''; say('Starting the room...');
        await O.resumeRoom({json, asHid, code:e.room&&/^[A-Z0-9]{5,6}$/.test(e.room)?e.room:null, roomName:e.roomName}); m.close(); if(O.resumeNote) toast(O.resumeNote); O.resumeNote=null; UI.afterJoin(); }
      else if(b.dataset.a==='export'){ const json=await TR.Mirror.loadJson(e); const g=JSON.parse(json); TR.Store.download(`TouchlineRepublic_league_${e.room||'FILE'}_${g.year}_w${g.week}.json`, JSON.stringify(TR.Store.pack(json,e.id,'League '+e.room,{room:e.room,role:e.role,hid:e.hid,roomName:e.roomName,humans:e.humans,clubs:e.clubs}))); say('League file downloaded.'); }
      else if(b.dataset.a==='del'){ if(confirm('Delete this saved copy from this device?')){ await TR.Mirror.remove(e); await draw(); } } }
    catch(err){ say('That did not work: '+((err&&err.message)||err)); b.disabled=false; } };
  q(m.el,'#svImport').onclick=()=>TR.Store.pickFile(async text=>{ try{ await TR.Mirror.importText(text); say('League imported.'); await draw(); }catch(err){ say('Could not import: '+err.message); } });
  draw(); return m; };
UI.exportLeague=function(){ try{ const meta=TR.Mirror.exportFile(); toast('League file saved (week '+meta.week+')'); }catch(e){ toast('Export failed: '+e.message); } };
UI.reopen=async function(){ try{ await O.reopenRoom(); UI.afterJoin(); }catch(e){ TR.UI.modal('<h2>Could not re-open the room</h2><p>'+esc(e.message||String(e))+'</p><p class="muted">The room code may still be held by the signalling server for a minute. Try again shortly, or create a new room.</p>'); } };

UI.enterGame=function(){ lastEntered=true; hideLobby(); document.getElementById('title').style.display='none'; if(TR.CareerUI){ TR.CareerUI.setView('home'); TR.CareerUI.show(); } ensureBar(); updateBar(); };

// ================= lobby =================
function memberRows(){
  const g=G(), mem=O.members(), isHost=O.role==='host'; const rows=[];
  for(const m of mem){ const h=g.humans[m.hid]; const cid=h?(h.clubId!=null?h.clubId:null):null; const club=cid!=null?C().club(cid):null;
    let st, cls; if(!m.connected&&!m.host){ st='Offline'; cls='off'; } else if(!h){ st='Choosing a club'; cls='idle'; } else if(h.away){ st='Away'; cls='away'; } else if(h.ready){ st='Ready'; cls='ready'; } else { st='Not ready'; cls='wait'; }
    if(h&&h.sacked){ st='Sacked'; cls='off'; }
    rows.push(`<li class="ol-mem ${cls}"><span class="ol-dot"></span><div class="ol-mn"><b>${esc(m.name)}</b>${m.hid===O.hid?' <span class="muted">(you)</span>':''}${m.host?' <span class="ol-tag">host</span>':''}<div class="muted">${club?kit(club)+' '+esc(club.name):'No club yet'}</div></div><span class="ol-st">${st}</span>${isHost&&!m.host?`<span class="ol-acts"><button class="small" data-kick="${esc(m.hid)}" aria-label="Remove ${esc(m.name)}">Kick</button><button class="small danger" data-ban="${esc(m.hid)}" aria-label="Ban ${esc(m.name)}">Ban</button></span>`:''}</li>`); }
  return rows.join(''); }
function clubsHtml(){ const g=G(); const mine=g.humans[O.hid]; const free=new Set(C().freeClubs());
  if(clubDiv==null) clubDiv=0; const W=TR.World;
  const rows=g.clubs.filter(c=>c.div===clubDiv&&free.has(c.id)).map(c=>({c,s:W.clubStrength(c,g.players)})).sort((a,b)=>b.s-a.s);
  const taken=g.clubs.filter(c=>c.div===clubDiv&&!free.has(c.id));
  return `<div class="tabs ol-divs">${[0,1,2].map(d=>`<button data-div="${d}" class="${d===clubDiv?'on':''}">${DIV()[d]}</button>`).join('')}</div>
   ${mine?'<p class="muted">You already manage a club. Free clubs are shown for reference.</p>':'<p class="muted">Pick a free club to take over. You join the save at its current week.</p>'}
   <div class="scroll ol-clubs"><table class="grid"><tr><th>Club</th><th class="n">Str</th><th class="n">Pos</th><th class="n">Balance</th><th></th></tr>
   ${rows.map(r=>`<tr><td>${kit(r.c)} ${esc(r.c.name)}</td><td class="n">${Math.round(r.s)}</td><td class="n">${C().position(r.c.id)}</td><td class="n">${fmtMoney(r.c.balance)}</td><td class="n">${mine?'':`<button class="small primary" data-take="${r.c.id}">Take over</button>`}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">No free clubs in this division.</td></tr>'}</table>
   ${taken.length?`<div class="muted" style="margin-top:8px">Managed: ${taken.map(c=>esc(c.name)).join(', ')}</div>`:''}</div>`; }
function chatHtml(){ const log=O.chatLog(); return `<div class="ol-chatlog" id="olLog" role="log" aria-live="polite">${log.map(m=>`<div class="ol-msg ${m.hid===O.hid?'me':''}"><b>${esc(m.from)}</b> <span>${esc(m.text)}</span></div>`).join('')||'<div class="muted">No messages yet. Say hello.</div>'}</div>
   <form class="ol-chatform" id="olChatForm"><input id="olChatIn" maxlength="300" placeholder="Message the room" aria-label="Chat message" autocomplete="off"><button class="primary" type="submit">Send</button></form>`; }
function feedHtml(){ const g=G(); const f=(g.feed||[]).slice(0,40); const n=(g.news||[]).slice(0,25);
  const row=(w,s,t)=>`<li><span class="muted">${s}/${(s+1)%100} wk ${w}</span> ${esc(t)}</li>`;
  return `<h4>Room</h4><ul class="ol-feed">${f.map(x=>row(x.week,x.season,x.txt)).join('')||'<li class="muted">Nothing yet.</li>'}</ul><h4 style="margin-top:12px">League news</h4><ul class="ol-feed">${n.map(x=>row(x.week,x.season,x.txt)).join('')||'<li class="muted">No news yet.</li>'}</ul>`; }
function saveStatus(){ const st=TR.Mirror.status; const p=[]; p.push(st.local?'Saved here '+ago(st.local):'Not saved yet'); if(TR.Cloud&&TR.Cloud.enabled()) p.push(st.cloudErr?'cloud: '+st.cloudErr:st.cloud?'cloud '+ago(st.cloud):'cloud pending'); return esc(p.join(' / ')); }
function guestPanel(){ if(O.role!=='client') return ''; const st=TR.Mirror.status; return `<div class="ol-host"><h4>Your mirror copy</h4><p class="muted">This browser keeps a copy of the league${st.mirror?' (updated '+ago(st.mirror)+')':''}. If the host's save is lost, you can host it again from Play online &gt; Saved leagues.</p><div class="ol-hrow"><button class="small" id="olExport">Export league file</button></div></div>`; }
function hostPanel(){ if(O.role!=='host') return ''; const room=O.room(); const w=C().waitingFor();
  return `<div class="ol-host"><h4>Host controls</h4><div class="ol-hrow"><label><input type="checkbox" id="olLock" ${room.locked?'checked':''}> Lock room (no new players)</label></div>
   <div class="ol-hrow"><input id="olRoomName" maxlength="40" value="${esc(room.name)}" aria-label="Room name"><button class="small" id="olRename">Rename</button></div>
   <div class="ol-hrow"><button class="small" id="olExport">Export league file</button><span class="muted" id="olSaveSt">${saveStatus()}</span></div>
   <div class="ol-hrow"><button class="small" id="olForce" ${w.length?'':'disabled'}>Force continue${w.length?' (skip '+w.map(h=>esc(G().humans[h].name)).join(', ')+')':''}</button><button class="small danger" id="olClose">Close room</button></div></div>`; }
function lobbyShell(){ lobby=document.createElement('div'); lobby.id='olobby'; lobby.className='olobby'; lobby.setAttribute('role','dialog'); lobby.setAttribute('aria-label','Online room'); document.body.appendChild(lobby);
  lobby.addEventListener('click',onLobbyClick); lobby.addEventListener('submit',e=>{ if(e.target.id==='olChatForm'){ e.preventDefault(); const i=q(lobby,'#olChatIn'); O.sendChat(i.value); i.value=''; } });
  lobby.addEventListener('change',e=>{ if(e.target.id==='olLock') O.net.lock(e.target.checked); }); }
function onLobbyClick(e){ const b=e.target.closest('button'); if(!b) return; const d=b.dataset;
  if(d.tab){ tab=d.tab; if(tab==='chat'){ chatSeen=O.chatLog().length; unread=0; } if(tab==='feed') feedSeen=(G().feed||[]).length; renderLobby(); return; }
  if(d.div!=null){ clubDiv=+d.div; renderLobby(); return; }
  if(d.take){ b.disabled=true; O.claimClub(+d.take).then(r=>{ if(!r||!r.ok){ toast((r&&r.msg)||'Could not take that club.'); renderLobby(); } else toast(r.msg||'Club taken.'); }); return; }
  if(d.kick){ if(confirm('Remove this manager from the room? Their club goes back to the AI.')) O.net.kick(d.kick,false); return; }
  if(d.ban){ if(confirm('Ban this manager? They cannot rejoin this room.')) O.net.kick(d.ban,true); return; }
  if(b.id==='olCopy'){ toast(copyText(O.code)?'Room code copied':'Copy failed: '+O.code); return; }
  if(b.id==='olLink'){ toast(copyText(roomLink(O.code))?'Invite link copied':'Copy failed'); return; }
  if(b.id==='olExport'){ UI.exportLeague(); return; }
  if(b.id==='olRename'){ O.net.setRoomName(q(lobby,'#olRoomName').value); toast('Room renamed'); return; }
  if(b.id==='olForce'){ O.forceContinue(); renderLobby(); if(G().pendingDay) hideLobby(); return; }
  if(b.id==='olClose'){ if(confirm('Close the room? Other managers are disconnected and their clubs return to the AI. You carry on solo.')){ hideLobby(); O.leave(); removeBar(); TR.UI.title(); } return; }
  if(b.id==='olEnter'){ UI.enterGame(); return; }
  if(b.id==='olLeave'){ const keep=confirm('Leave the room but keep your club?\n\nOK = keep my club (you can rejoin later)\nCancel = more options'); if(keep){ doLeave(false); } else if(confirm('Give up your club? It returns to the AI and anyone can take it.')) doLeave(true); return; } }
function doLeave(release){ hideLobby(); O.leave(release); removeBar(); document.getElementById('app').style.display='none'; TR.UI.title(); }
function renderLobby(){ if(!lobby||!lobbyOpen) return; const g=G(); if(!g||!O.net){ return; } const room=O.room()||{}; const mine=g.humans[O.hid]; const st=O.status;
  const active=lobby.contains(document.activeElement)&&document.activeElement.tagName==='INPUT'? document.activeElement.id : null; const inVal=active?document.activeElement.value:null; const sel=active&&document.activeElement.selectionStart;
  const w=C().waitingFor(); const chatN=O.chatLog().length; const unreadChat=tab==='chat'?0:Math.max(0,chatN-chatSeen);
  const tabs=[['players','Managers'],['clubs','Clubs'],['chat','Chat'+(unreadChat?` <i class="ol-badge">${unreadChat}</i>`:'')],['feed','Feed']];
  const sec=(id,html,cls)=>`<section class="ol-sec ${cls||''} ${tab===id?'show':''}" data-sec="${id}">${html}</section>`;
  lobby.innerHTML=`<div class="ol-head"><div class="ol-codebox"><span class="ol-lbl">Room code</span><b class="ol-code mono" id="olCodeTxt">${esc(O.code||'')}</b><button class="small" id="olCopy">Copy code</button><button class="small" id="olLink">Copy invite link</button></div>
     <div class="ol-title"><b>${esc(room.name||'Room')}</b>${room.locked?' <span class="ol-tag">locked</span>':''}<div class="muted">${O.role==='host'?'You are the host':'Hosted by '+esc((O.members().find(m=>m.host)||{}).name||'?')} &middot; ${O.members().filter(m=>m.connected||m.host).length} online${st!=='online'?` &middot; <span class="warn">${esc(st==='reconnecting'?'Reconnecting...':st==='lost'?'Connection lost':st)}</span>`:''}</div></div>
     <div class="ol-hbtns">${mine?'<button class="primary" id="olEnter">'+(lastEntered?'Back to game':'Enter game')+' &#9654;</button>':''}<button class="small" id="olLeave">Leave room</button></div></div>
   <div class="ol-wait ${w.length?'':'ok'}" role="status">${mine? (w.length? 'Waiting for '+w.map(h=>esc(g.humans[h].name)).join(', ')+' to be ready' : 'Everyone is ready') : 'Pick a club below to join the league'}</div>
   <nav class="ol-tabs" role="tablist">${tabs.map(t=>`<button role="tab" data-tab="${t[0]}" class="${tab===t[0]?'on':''}" aria-selected="${tab===t[0]}">${t[1]}</button>`).join('')}</nav>
   <div class="ol-body">${sec('players',`<h3>Managers</h3><ul class="ol-mems">${memberRows()}</ul>${hostPanel()}${guestPanel()}`)}${sec('clubs',`<h3>Clubs</h3>${clubsHtml()}`)}${sec('chat',`<h3>Chat</h3>${chatHtml()}`,'ol-chat')}${sec('feed',`<h3>News and transfers</h3>${feedHtml()}`)}</div>`;
  const lg=q(lobby,'#olLog'); if(lg) lg.scrollTop=lg.scrollHeight;
  if(active){ const el=lobby.querySelector('#'+active); if(el){ el.value=inVal; el.focus(); try{ el.setSelectionRange(sel,sel); }catch(e){} } } }
UI.showLobby=function(){ if(!lobby) lobbyShell(); lobbyOpen=true; lobby.style.display='flex'; document.getElementById('title').style.display='none'; if(!G().humans[O.hid]) tab='clubs'; else if(!lastEntered && tab==='clubs') tab='players'; renderLobby(); };
function hideLobby(){ lobbyOpen=false; if(lobby) lobby.style.display='none'; }
UI.hideLobby=hideLobby;
UI.lobbyOpen=()=>lobbyOpen;

// ================= in-game bar =================
function ensureBar(){ let b=document.getElementById('onbar'); if(b) return b; const main=document.getElementById('main'); if(!main) return null; b=document.createElement('div'); b.id='onbar'; b.className='onbar'; const top=document.getElementById('topbar'); main.insertBefore(b, top.nextSibling);
  b.onclick=e=>{ const x=e.target.closest('button'); if(!x) return; if(x.id==='obForce'){ O.forceContinue(); updateBar(); return; } if(x.id==='obLobby'||x.id==='obCode'){ lastEntered=true; UI.showLobby(); } }; return b; }
function removeBar(){ const b=document.getElementById('onbar'); if(b) b.remove(); lastEntered=false; }
function updateBar(){ const b=document.getElementById('onbar'); if(!b||!O.net||!G()) return; const g=G(); const w=C().waitingFor(); const st=O.status; const me=g.humans[O.hid];
  const online=O.members().filter(m=>m.connected||m.host).length; let msg;
  if(st!=='online') msg=`<span class="warn">${st==='reconnecting'?'Reconnecting to the room...':st==='lost'?'Connection to the room lost':esc(st)}</span>`;
  else if(g.pendingDay){ const pend=g.fixtures.filter(f=>f.week===g.pendingDay.week&&f.day===g.pendingDay.day&&!f.res&&(C().humanOf(f.h)||C().humanOf(f.a))); const names=[...new Set(pend.flatMap(f=>[C().humanOf(f.h),C().humanOf(f.a)]).filter(Boolean))].map(h=>g.humans[h].name); msg='Match day: waiting for '+esc(names.join(', ')); }
  else if(w.length) msg='Waiting for '+esc(w.map(h=>g.humans[h].name).join(', '));
  else msg='Everyone is ready';
  b.innerHTML=`<button class="ol-pill" id="obCode" title="Open the room (players, chat, feed)"><span class="ol-live ${st==='online'?'on':''}"></span><span class="mono">${esc(O.code||'')}</span><span class="muted">&middot; ${online} online${unreadNow()?` <i class="ol-badge">${unreadNow()}</i>`:''}</span></button><span class="ob-msg" role="status">${msg}</span>${O.role==='host'&&w.length&&!g.pendingDay?'<button class="small" id="obForce">Force continue</button>':''}<button class="small" id="obLobby">Room</button>`; }
const unreadNow=()=>Math.max(0,O.chatLog().length-chatSeen);
UI.updateBar=updateBar;

// ================= wiring =================
let rt=null; const later=()=>{ if(rt) return; rt=setTimeout(()=>{ rt=null; renderLobby(); updateBar(); },120); };
O.on('change',later); O.on('members',later); O.on('state',later);
O.on('chat',()=>{ if(lobbyOpen&&tab==='chat') chatSeen=O.chatLog().length; later(); });
O.on('status',s=>{ later(); });
O.on('joinedClub',()=>{ if(lobbyOpen||!document.getElementById('onbar')){ toast('You are now managing '+C().me().name); UI.enterGame(); } });
O.on('kicked',m=>{ hideLobby(); removeBar(); document.getElementById('app').style.display='none'; TR.UI.title(); TR.UI.modal(`<h2>${m&&m.ban?'Banned':'Removed from the room'}</h2><p>The host has ${m&&m.ban?'banned you from':'removed you from'} the room.</p>`); });
O.on('denied',r=>{ toast(r||'The room refused the connection'); });
O.on('status',s=>{ if(s==='lost'){ toast('Connection to the room lost'); } });
UI.autoRejoin=function(){ const q0=new URLSearchParams(location.search).get('room'); if(q0&&N.validCode(q0)){ setTimeout(()=>UI.open(N.normCode(q0)),50); return true; }
  const last=O.lastRoom(); if(last&&last.role==='client'&&Date.now()-last.ts<6*3600e3){ UI.rejoin(); return true; } return false; };
window.addEventListener('load',()=>{ setTimeout(()=>{ if(TR.UI&&TR.Career&&!O.role) UI.autoRejoin(); },300); });
})();
