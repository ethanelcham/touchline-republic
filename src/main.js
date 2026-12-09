// ---------- main.js : boot, settings, title screen, quick match ----------
'use strict';
(function(){
const {esc}=TR; const D=TR.Data;
TR.VERSION='v1';
TR.Settings = (function(){ try{ return JSON.parse(localStorage.getItem('tr_settings')||'{}'); }catch(e){ return {}; } })();
if(TR.Settings.difficulty==null) TR.Settings.difficulty=1; if(TR.Settings.halfLen==null) TR.Settings.halfLen=240;
TR.saveSettings=()=>{ try{ localStorage.setItem('tr_settings', JSON.stringify(TR.Settings)); }catch(e){} };
TR.Audio.setOn(TR.Settings.sound!==false);

function toast(msg){ const t=document.getElementById('toast'); const d=document.createElement('div'); d.textContent=msg; t.appendChild(d); setTimeout(()=>d.remove(), 3500); }
TR.UI = TR.UI || {}; TR.UI.toast = toast;

const HALF_OPTS=[[180,'3 min'],[240,'4 min'],[300,'5 min'],[420,'7 min'],[600,'10 min']];
function title(){
  const el=document.getElementById('title'); el.style.display='flex'; document.getElementById('app').style.display='none';
  const hasCareer = !!TR.CareerUI; const hasSave = hasCareer && TR.Career.hasSave();
  el.innerHTML = `<div class="box"><h1>TOUCHLINE <span>REPUBLIC</span></h1><div class="tag">Manage a club in the Republic of Valdora. Then play the match yourself. ${TR.VERSION}</div>
   <div class="flex"><div class="menu">
    ${hasSave?'<button class="primary" data-a="continue">Continue career</button>':''}
    ${hasCareer?`<button ${hasSave?'':'class="primary"'} data-a="career">New career</button>`:''}
    <button ${hasCareer?'':'class="primary"'} data-a="quick">Quick match</button>
    ${TR.Online&&TR.Online.role?`<button class="primary" data-a="room">Back to my room (${TR.Online.code})</button>`:''}
    ${hasCareer&&TR.OnlineUI&&!(TR.Online&&TR.Online.role)?'<button data-a="online">Play online</button>':''}
    ${hasCareer&&TR.Store?'<button data-a="slots">Load game</button>':''}
    ${hasCareer?'<button data-a="import">Import save file</button>':''}
    <button data-a="controls">Controls</button>
    <button data-a="settings">Settings</button>
   </div><div class="grow muted" style="padding-left:20px;max-width:360px">
    <p><b style="color:#fff">48 clubs, 3 divisions, the Crown Cup.</b> All clubs, players and places are fictional.</p>
    <p>Pick a club, set your tactics, buy and sell, bring through youth, keep the board happy, then play match days yourself, watch them, or quick-sim.</p>
    <p>Works offline. Your career autosaves in this browser; export it from the Club screen to back it up.</p></div></div>
   <input type="file" id="impFile" accept=".json,.trsave" style="display:none"></div>`;
  el.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; TR.Audio.resume(); TR.Audio.click(); const a=b.dataset.a;
    if(a==='quick') quickMatch(); if(a==='career') TR.CareerUI.newCareer(); if(a==='continue') TR.CareerUI.load();
    if(a==='online') TR.OnlineUI.open(); if(a==='room') TR.OnlineUI.afterJoin();
    if(a==='slots') TR.Store.slotsModal('title', ()=>TR.CareerUI.load());
    if(a==='controls') modal('<h2>Controls</h2>'+TR.MatchUI.CONTROLS_HTML);
    if(a==='settings') settingsModal();
    if(a==='import'){ const f=document.getElementById('impFile'); f.onchange=()=>{ const file=f.files[0]; if(!file) return; const r=new FileReader(); r.onload=()=>{ try{ TR.Career.importSave(r.result); toast('Save imported'); TR.CareerUI.load(); }catch(err){ alert('That file is not a valid Touchline Republic save.'); } }; r.readAsText(file); }; f.click(); }
  };
}
function modal(html, onClose){
  const bg=document.createElement('div'); bg.className='modal-bg'; bg.innerHTML=`<div class="modal"><button class="x small" data-x>Close</button>${html}</div>`; document.body.appendChild(bg);
  const close=()=>{ bg.remove(); if(onClose) onClose(); };
  bg.addEventListener('click',e=>{ if(e.target===bg||e.target.dataset.x!==undefined) close(); });
  return {el:bg.querySelector('.modal'), close};
}
TR.UI.modal=modal;
function settingsModal(){
  const S=TR.Settings;
  const m=modal(`<h2>Settings</h2>
   <div class="form-row"><label>Difficulty</label><select id="sDiff"><option value=0>Amateur</option><option value=1>Pro</option><option value=2>World Class</option></select></div>
   <div class="form-row"><label>Half length (real time)</label><select id="sHalf">${HALF_OPTS.map(h=>`<option value=${h[0]}>${h[1]}</option>`).join('')}</select></div>
   <div class="form-row"><label>Camera</label><select id="sZoom"><option value=0>Close</option><option value=1>Normal</option><option value=2>Wide</option></select></div>
   <div class="form-row"><label>Match graphics</label><select id="sR3"><option value=1>3D</option><option value=0>Classic 2D</option></select></div>
   <div class="form-row"><label>3D quality</label><select id="sQ"><option value="auto">Auto</option><option value="low">Low</option><option value="mid">Medium</option><option value="high">High</option><option value="ultra">Ultra</option></select></div>
   <div class="form-row"><label>Goal replays</label><select id="sRp"><option value=1>On</option><option value=0>Off</option></select></div>
   <div class="form-row"><label>Sound</label><select id="sSound"><option value=1>On</option><option value=0>Off</option></select></div>
   <div class="form-row"><label>Auto-switch player</label><select id="sAuto"><option value=1>On</option><option value=0>Off</option></select></div>`);
  const q=id=>m.el.querySelector(id);
  q('#sDiff').value=S.difficulty; q('#sHalf').value=S.halfLen; q('#sZoom').value=S.zoom==null?1:S.zoom; q('#sSound').value=S.sound===false?0:1; q('#sR3').value=S.render3d===false?0:1; q('#sQ').value=S.quality||'auto'; q('#sRp').value=S.replays===false?0:1; q('#sAuto').value=S.autoSwitch===false?0:1;
  m.el.querySelectorAll('select').forEach(s=>s.onchange=()=>{ S.difficulty=+q('#sDiff').value; S.halfLen=+q('#sHalf').value; S.zoom=+q('#sZoom').value; S.sound=q('#sSound').value==='1'; S.autoSwitch=q('#sAuto').value==='1'; S.render3d=q('#sR3').value==='1'; S.quality=q('#sQ').value; S.replays=q('#sRp').value==='1'; TR.Audio.setOn(S.sound); TR.saveSettings(); });
}
TR.UI.settingsModal=settingsModal;
let QW=null;
function quickMatch(){
  if(!QW) QW=TR.World.generate(20261126);
  const opts=d=>QW.clubs.map(c=>`<option value="${c.id}" ${c.id===d?'selected':''}>${esc(c.name)} (${['Prem','Div 1','Div 2'][c.div]}) ${Math.round(TR.World.clubStrength(c,QW.players))}</option>`).join('');
  const m=modal(`<h2>Quick match</h2>
   <div class="form-row"><label>Home</label><select id="qH">${opts(1)}</select></div>
   <div class="form-row"><label>Away</label><select id="qA">${opts(2)}</select></div>
   <div class="form-row"><label>You control</label><select id="qU"><option value=0>Home</option><option value=1>Away</option></select></div>
   <div class="form-row"><label>Difficulty</label><select id="qD"><option value=0>Amateur</option><option value=1>Pro</option><option value=2>World Class</option></select></div>
   <div class="form-row"><label>Half length</label><select id="qL">${HALF_OPTS.map(h=>`<option value=${h[0]}>${h[1]}</option>`).join('')}</select></div>
   <div class="m-actions"><button data-a="watch">Watch AI v AI</button><button class="primary" data-a="play">Kick off</button></div>`);
  const q=id=>m.el.querySelector(id); q('#qD').value=TR.Settings.difficulty; q('#qL').value=TR.Settings.halfLen;
  m.el.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{
    const h=QW.clubs.find(c=>c.id===+q('#qH').value), a=QW.clubs.find(c=>c.id===+q('#qA').value); if(h===a){ alert('Pick two different clubs.'); return; }
    TR.Settings.difficulty=+q('#qD').value; TR.Settings.halfLen=+q('#qL').value; TR.saveSettings();
    m.close();
    document.getElementById('title').style.display='none';
    TR.MatchUI.start({home:h, away:a, players:QW.players, homeLU:TR.World.pickLineup(h,QW.players), awayLU:TR.World.pickLineup(a,QW.players), userSide:+q('#qU').value, mode:b.dataset.a, difficulty:TR.Settings.difficulty, halfLen:TR.Settings.halfLen,
      onDone:()=>{ for(const id in QW.players){ QW.players[id].fit=100; } title(); }});
  });
}
TR.UI.title=title;
window.addEventListener('load', ()=>{ title(); });
window.addEventListener('error', e=>{ console.error('TR error', e.message); });
})();
