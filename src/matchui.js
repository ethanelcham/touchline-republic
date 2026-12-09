// ---------- matchui.js : runs a match on screen (loop, pause menu, half/full time) ----------
'use strict';
(function(){
const {clamp,esc}=TR; const D=TR.Data; const hyp=Math.hypot;
let RUN=null;
const CONTROLS_HTML = `
<div class="ctl-grid">
 <div><h4>Attacking</h4>
  <table class="ctl"><tr><th>Action</th><th>Keys A</th><th>Keys B</th><th>Pad</th></tr>
  <tr><td>Move</td><td>W A S D</td><td>Arrows</td><td>Left stick</td></tr>
  <tr><td>Sprint</td><td colspan=2>Shift (hold)</td><td>RB / RT</td></tr>
  <tr><td>Short pass</td><td>J</td><td>Z</td><td>A</td></tr>
  <tr><td>Shoot (hold = power)</td><td>K</td><td>X</td><td>B</td></tr>
  <tr><td>Through ball</td><td>L</td><td>C</td><td>Y</td></tr>
  <tr><td>Lob / cross</td><td>I</td><td>V</td><td>X</td></tr>
  <tr><td>Skill move</td><td>U</td><td>B</td><td>RT button 7</td></tr></table></div>
 <div><h4>Defending</h4>
  <table class="ctl"><tr><th>Action</th><th>Keys A</th><th>Keys B</th><th>Pad</th></tr>
  <tr><td>Switch player</td><td>J or Q</td><td>Z or Space</td><td>A / LB</td></tr>
  <tr><td>Slide tackle</td><td>K</td><td>X</td><td>B</td></tr>
  <tr><td>Press + tackle (hold)</td><td>L</td><td>C</td><td>Y</td></tr>
  <tr><td>Pause / subs / tactics</td><td colspan=2>Esc or P</td><td>Start</td></tr></table>
  <p class="tip">Press pass or shoot while the ball is on its way to you for a first-time pass or volley. Passes go to the teammate in the direction you hold. Over 90% shot power risks blasting it over.</p></div>
</div>`;

function matchSide(club, players, lineup, kitKey, tac, duties){
  const kit=club.kit[kitKey];
  return { id:club.id, name:club.name, short:club.short, kit, tac:Object.assign({},tac||club.tac), duties:(duties||club.duties||[]).slice(),
    players: lineup.xi.map(id=>players[id]), bench: lineup.bench.map(id=>players[id]), penTaker: club.penTaker||null };
}
function start(o){
  // o: {home, away, players, homeLU, awayLU, homeTac, awayTac, userSide, mode, halfLen, difficulty, needWinner, onDone, title}
  TR.Audio.resume();
  const clash = TR.World.colDist(o.home.kit.home.shirt, o.away.kit.home.shirt) < 160;
  const hs = matchSide(o.home, o.players, o.homeLU, 'home', o.homeTac, o.homeDuties);
  const as = matchSide(o.away, o.players, o.awayLU, clash?'away':'home', o.awayTac, o.awayDuties);
  if(TR.World.colDist(hs.kit.shirt, as.kit.shirt)<120) as.kit = Object.assign({}, as.kit, {shirt:'#f2f2f2', shorts:'#1b1b1b', socks:'#f2f2f2'});
  const layer=document.getElementById('matchLayer'); layer.innerHTML=''; layer.style.display='block';
  const use3d = (TR.Settings||{}).render3d!==false && TR.R3 && TR.R3.available() && o.mode!=='highlights';
  const cv=document.createElement('canvas'); if(!use3d) layer.appendChild(cv);
  const ov=document.createElement('div'); ov.className='m-overlay'; ov.style.display='none'; layer.appendChild(ov);
  const bar=document.createElement('div'); bar.className='m-topbar'; layer.appendChild(bar);
  const settings = TR.Settings || {};
  const M = TR.Match.create({home:hs, away:as, userSide: (o.mode==='watch'||o.mode==='highlights')? null : o.userSide, difficulty: o.difficulty, halfLen:o.halfLen||settings.halfLen||240, needWinner:o.needWinner, sound: settings.sound!==false,
    onHalf: ()=> halftime(), onEnd: r=> fulltime(r) });
  M.autoSwitch = settings.autoSwitch!==false;
  const mgr = o.mode==='watch' ? (o.userSide!=null? o.userSide : 0) : null; if(mgr!=null) M.managed=mgr;   // watch mode = manager view: you run this side's subs, shouts and tactics
  TR.Render.Rn.zoomLv = settings.zoom==null?1:settings.zoom;
  const ctx=use3d? null : cv.getContext('2d');
  RUN = { use3d, M, o, cv, ctx, ov, layer, paused:false, acc:0, last:performance.now(), raf:0, fps:60, fpsAcc:0, fpsN:0, mgr, speed: o.mode==='watch'?2:1, done:false, hint: o.mode==='play'?14:0 };
  TR.Input.active=true;
  function resize(){ const dpr=Math.min(window.devicePixelRatio||1, 1.5); cv.width=Math.floor(layer.clientWidth*dpr); cv.height=Math.floor(layer.clientHeight*dpr); cv.style.width=layer.clientWidth+'px'; cv.style.height=layer.clientHeight+'px'; RUN.dpr=dpr; }
  if(use3d){ const ok=TR.R3.start(layer, TR.R3.infoFrom(M,{night:o.night}), {mySide:M.user}); if(!ok){ RUN.use3d=false; layer.insertBefore(cv,layer.firstChild); } else { layer.insertBefore(ov,null); layer.appendChild(bar); } }
  resize(); RUN.onResize=resize; window.addEventListener('resize', resize);
  bar.innerHTML = o.mode==='highlights' ? `<span class="fps" style="color:#ffcf3d">HIGHLIGHTS: quiet spells fast-forwarded</span><button data-a="pause">Pause (Esc)</button><button data-a="simrest">Skip to full time</button>` : o.mode==='watch' ? `<button data-a="pause">Pause<span class="esc"> (Esc)</span></button><button data-a="manage" class="mgr">Manage</button><button data-s="1">1x</button><button data-s="2">2x</button><button data-s="4">4x</button><button data-s="8">8x</button><button data-a="simrest">Sim<span class="esc"> to end</span></button>` : `<button data-a="pause">Pause (Esc)</button><button data-a="help">Controls</button><span class="fps"></span>`;
  bar.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.s){ RUN.speed=+b.dataset.s; } else if(b.dataset.a==='pause') pause(); else if(b.dataset.a==='help') pause('controls'); else if(b.dataset.a==='manage') pause('shouts'); else if(b.dataset.a==='simrest') simRest(); b.blur(); };
  RUN.raf=requestAnimationFrame(loop);
  if(o.mode==='play' && !TR.Settings.seenControls){ TR.Settings.seenControls=true; TR.saveSettings&&TR.saveSettings(); pause('controls'); }
  return RUN;
}
function loop(now){
  if(!RUN) return; const R_=RUN, M=R_.M;
  let dt=(now-R_.last)/1000; R_.last=now; if(dt>0.1) dt=0.1;
  R_.fpsAcc+=dt; R_.fpsN++; if(R_.fpsAcc>1){ R_.fps=Math.round(R_.fpsN/R_.fpsAcc); R_.fpsAcc=0; R_.fpsN=0; const f=R_.layer.querySelector('.fps'); if(f) f.textContent=R_.fps+' fps'; }
  TR.Input.poll(dt);
  if(TR.Input.s.pause.pressed && !R_.done){ if(R_.paused) resume(); else if(M.state!=='halftime' && M.state!=='full') pause(); }
  const replaying = R_.use3d && TR.R3.busy;
  if(!R_.paused && !replaying){
    if(R_.o.mode==='highlights'){ const b=M.ball; const dG=Math.min(b.x,105-b.x); R_.speed = (M.state==='goal'||(M.state==='restart'&&M.restart&&(M.restart.type==='penalty'||M.restart.type==='corner'))||(M.state==='play'&&dG<26)||M.flash)? 1.25 : 14; }
    R_.acc += dt*R_.speed; let n=0;
    const cap = R_.speed>4? 240 : 12;
    while(R_.acc>=TR.Match.DT && n<cap){ TR.Match.step(M, TR.Match.DT, TR.Input); R_.acc-=TR.Match.DT; n++; if(n===1) TR.Input.clearEdges(); if(!RUN) return; }
    if(n>=cap) R_.acc=0;
  }
  if(R_.use3d){ try{ TR.R3.render(TR.R3.snap(M), dt); }catch(e){ console.error('3D render failed, using classic', e); TR.R3.stop(); R_.use3d=false; R_.layer.insertBefore(R_.cv,R_.layer.firstChild); R_.ctx=R_.cv.getContext('2d'); R_.onResize(); }
    if(RUN) RUN.raf=requestAnimationFrame(loop); return; }
  const c=R_.ctx; c.setTransform(R_.dpr,0,0,R_.dpr,0,0);
  TR.Render.draw(M, c, R_.cv.width/R_.dpr, R_.cv.height/R_.dpr);
  if(R_.hint>0 && !R_.paused){ R_.hint-=dt; const W=R_.cv.width/R_.dpr; c.globalAlpha=Math.min(1,R_.hint); c.fillStyle='rgba(10,16,24,0.85)'; c.fillRect(W/2-330,92,660,26); c.fillStyle='#dfe7ef'; c.font='600 13px Segoe UI'; c.textAlign='center'; c.textBaseline='middle'; c.fillText('WASD/Arrows move  Shift sprint  J/Z pass  K/X shoot (hold)  L/C through  I/V lob  U/B skill  Q switch  Esc pause', W/2, 105); c.globalAlpha=1; }
  if(RUN) RUN.raf=requestAnimationFrame(loop);
}
function pause(tab){ if(!RUN) return; RUN.paused=true; TR.Audio.stopCrowd(); showMenu(tab||'main'); }
function resume(){ if(!RUN) return; RUN.paused=false; RUN.ov.style.display='none'; RUN.last=performance.now(); }
function mgrTeam(M){ return M.user!=null? M.teams[M.user] : (RUN&&RUN.mgr!=null? M.teams[RUN.mgr] : null); }
function teamOf(M){ return M.user==null? M.home : M.teams[M.user]; }
function statsTable(M){
  const h=M.home.stats, a=M.away.stats; if(M.possT[0]+M.possT[1]<1){ M.possT=[1,1]; } const tot=M.possT[0]+M.possT[1];
  const rows=[['Possession',Math.round(M.possT[0]/tot*100)+'%',Math.round(M.possT[1]/tot*100)+'%'],['Shots',h.shots,a.shots],['On target',h.onT,a.onT],['Passes',h.passes,a.passes],['Pass accuracy',h.passes?Math.round(h.passOk/h.passes*100)+'%':'-',a.passes?Math.round(a.passOk/a.passes*100)+'%':'-'],['Tackles',h.tackles,a.tackles],['Corners',h.corners,a.corners],['Fouls',h.fouls,a.fouls],['Offsides',h.offs,a.offs],['Yellow / red',h.yel+' / '+h.red,a.yel+' / '+a.red],['Saves',h.saves,a.saves]];
  return `<table class="mstats"><tr><th>${esc(M.home.name)}</th><th></th><th>${esc(M.away.name)}</th></tr>${rows.map(r=>`<tr><td>${r[1]}</td><td class="lbl">${r[0]}</td><td>${r[2]}</td></tr>`).join('')}</table>`;
}
function scorersHtml(M){
  const ev=M.events.filter(e=>e.type==='goal'||e.type==='red');
  const col=s=>ev.filter(e=>e.team===s).map(e=>`<div>${e.type==='red'?'<span class="card red"></span>':'&#9917;'} ${esc(e.name)} ${e.min}'</div>`).join('');
  return `<div class="scorers"><div>${col(0)}</div><div>${col(1)}</div></div>`;
}
function header(M){ return `<div class="m-score"><span class="sw" style="background:${M.home.kit.shirt}"></span>${esc(M.home.name)} <b>${M.home.score} - ${M.away.score}</b> ${esc(M.away.name)}<span class="sw" style="background:${M.away.kit.shirt}"></span><div class="sub">${TR.Match.minuteStr(M)}</div></div>`; }
function showMenu(tab){
  const R_=RUN, M=R_.M, ov=R_.ov; ov.style.display='flex';
  const userT = mgrTeam(M);
  const tabs = [['main','Match'],['subs','Substitutions'],['tactics','Tactics'],['shouts','Shouts'],['controls','Controls'],['settings','Settings']].filter(t=> userT || (t[0]!=='subs'&&t[0]!=='tactics'&&t[0]!=='shouts'));
  let body='';
  if(tab==='main') body = header(M)+scorersHtml(M)+statsTable(M);
  if(tab==='subs') body = subsHtml(M,userT);
  if(tab==='tactics') body = tacticsHtml(userT);
  if(tab==='shouts') body = shoutsHtml(M,userT);
  if(tab==='controls') body = CONTROLS_HTML;
  if(tab==='settings') body = `<div class="form-row"><label>Camera</label><select data-set="zoom"><option value=0>Close</option><option value=1>Normal</option><option value=2>Wide</option></select></div>
   <div class="form-row"><label>Sound</label><select data-set="sound"><option value=1>On</option><option value=0>Off</option></select></div>
   <div class="form-row"><label>Auto-switch player</label><select data-set="autoSwitch"><option value=1>On</option><option value=0>Off (manual only)</option></select></div>
   ${RUN.use3d?`<div class="form-row"><label>3D graphics quality</label><select data-set="quality"><option value="auto">Auto</option><option value="low">Low</option><option value="mid">Medium</option><option value="high">High</option><option value="ultra">Ultra</option></select></div>`:''}`;
  const isHalf = M.state==='halftime';
  ov.innerHTML = `<div class="m-panel"><div class="m-tabs">${tabs.map(t=>`<button class="${t[0]===tab?'on':''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div>
    <div class="m-body">${body}</div>
    <div class="m-actions">${isHalf? `<button class="primary" data-a="second">Start second half</button>` : `<button class="primary" data-a="resume">Resume (Esc)</button>`}
      <button data-a="simrest">Quick-sim the rest</button>${R_.o.allowQuit!==false?`<button class="danger" data-a="quit">Abandon match</button>`:''}</div></div>`;
  if(tab==='settings'){ const S=TR.Settings; ov.querySelector('[data-set=zoom]').value=TR.Render.Rn.zoomLv; ov.querySelector('[data-set=sound]').value=M.sound?1:0; ov.querySelector('[data-set=autoSwitch]').value=M.autoSwitch?1:0; const qs=ov.querySelector('[data-set=quality]'); if(qs) qs.value=S.quality||'auto';
    ov.querySelectorAll('[data-set]').forEach(s=>s.onchange=()=>{ if(s.dataset.set==='quality'){ TR.R3.setQualitySetting(s.value); return; } const v=+s.value; if(s.dataset.set==='zoom'){ TR.Render.Rn.zoomLv=v; S.zoom=v; } if(s.dataset.set==='sound'){ M.sound=!!v; S.sound=!!v; TR.Audio.setOn(!!v);} if(s.dataset.set==='autoSwitch'){ M.autoSwitch=!!v; S.autoSwitch=!!v; } TR.saveSettings&&TR.saveSettings(); }); }
  if(tab==='tactics') bindTactics(ov, userT);
  if(tab==='subs') bindSubs(ov, M, userT);
  if(tab==='shouts') bindShouts(ov, M, userT);
  ov.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>showMenu(b.dataset.tab));
  ov.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{ const a=b.dataset.a; if(a==='resume') resume(); if(a==='second'){ TR.Match.startSecondHalf(M); resume(); } if(a==='simrest') simRest(); if(a==='quit'){ if(confirm('Abandon this match? It will be quick-simmed from here.')) simRest(); } });
}
function subsHtml(M,t){
  const rows=TR.Match.active(t).map(mp=>{ const pos=TR.Match.slotOf(t,mp)[0]; return `<tr data-out="${mp.p.id}"><td>${pos}</td><td>${esc(mp.p.first[0]+'. '+mp.p.last)}${mp.injured?' <span class="inj">INJ</span>':''}${mp.yellow?' <span class="card"></span>':''}</td><td>${D.overall(mp.p,pos)}</td><td><div class="bar"><i style="width:${Math.round(mp.energy*100)}%;background:${mp.energy>0.6?'#4fd17a':mp.energy>0.4?'#ffcf3d':'#ff5a4d'}"></i></div></td></tr>`; }).join('');
  const bench=t.bench.map(p=>`<tr data-in="${p.id}"><td>${p.pos}</td><td>${esc(p.first[0]+'. '+p.last)}</td><td>${D.overall(p)}</td><td>${p.fit}%</td></tr>`).join('');
  return `<p class="muted">Subs left: <b>${t.subsLeft}</b>. Click a player on the pitch, then a bench player.</p><div class="two"><table class="grid sel"><tr><th>Pos</th><th>On pitch</th><th>Ovr</th><th>Energy</th></tr>${rows}</table><table class="grid sel"><tr><th>Pos</th><th>Bench</th><th>Ovr</th><th>Fit</th></tr>${bench||'<tr><td colspan=4>No one left</td></tr>'}</table></div><div class="m-actions"><button data-sub="1" class="primary">Make substitution</button></div>`;
}
function bindSubs(ov, M, t){
  let out=null, inn=null;
  ov.querySelectorAll('[data-out]').forEach(r=>r.onclick=()=>{ ov.querySelectorAll('[data-out]').forEach(x=>x.classList.remove('on')); r.classList.add('on'); out=+r.dataset.out; });
  ov.querySelectorAll('[data-in]').forEach(r=>r.onclick=()=>{ ov.querySelectorAll('[data-in]').forEach(x=>x.classList.remove('on')); r.classList.add('on'); inn=+r.dataset.in; });
  ov.querySelector('[data-sub]').onclick=()=>{ if(out==null||inn==null) return; const mp=TR.Match.active(t).find(m=>m.p.id===out); const p=t.bench.find(b=>b.id===inn); if(mp&&p&&TR.Match.makeSub(M,t.side,mp,p)) showMenu('subs'); };
}
function tacticsHtml(t){
  const tac=t.tac; const sel=(k,opts)=>`<select data-tac="${k}">${opts.map((o,i)=>`<option value="${typeof o==='string'&&k==='formation'?o:i+1}" ${ (k==='formation'?tac[k]===o:tac[k]===i+1)?'selected':''}>${o}</option>`).join('')}</select>`;
  return `<div class="tacgrid">
   <div class="form-row"><label>Formation</label>${sel('formation',Object.keys(D.FORMATIONS))}</div>
   <div class="form-row"><label>Mentality</label>${sel('mentality',['Very defensive','Defensive','Balanced','Attacking','All-out attack'])}</div>
   <div class="form-row"><label>Pressing</label>${sel('pressing',['Stand off','Balanced','High press'])}</div>
   <div class="form-row"><label>Width</label>${sel('width',['Narrow','Normal','Wide'])}</div>
   <div class="form-row"><label>Tempo</label>${sel('tempo',['Patient','Normal','Fast'])}</div>
   <div class="form-row"><label>Defensive line</label>${sel('line',['Deep','Normal','High'])}</div>
   <div class="form-row"><label>Passing</label>${sel('passing',['Short','Mixed','Direct'])}</div></div>
   <p class="muted">Changes apply immediately. Formation swaps keep players in the same slot order (GK, defence, midfield, attack).</p>`;
}
function bindTactics(ov,t){ ov.querySelectorAll('[data-tac]').forEach(s=>s.onchange=()=>{ const k=s.dataset.tac; if(RUN) TR.Match.dropShout(RUN.M,t.side); t.tac[k]= k==='formation'? s.value : +s.value; }); }
function shoutsHtml(M,t){
  const sh=TR.Match.SHOUTS, cur=t.shout; const left=cur? Math.max(1,Math.ceil((cur.until-M.gameSec)/60)):0;
  const switcher = RUN.o.mode==='watch' ? `<div class="mgr-sw">Managing <b>${esc(t.name)}</b> <button data-mgr="1">Switch to ${esc(M.teams[1-t.side].name)}</button></div>` : '';
  return `${switcher}<p class="muted">Shouts change your team's approach straight away for 5 match minutes, then your own tactics return. ${cur?`<b class="hot">Active: ${sh[cur.id].name} (${left} min left)</b> <button data-shout="">Cancel</button>`:'No shout active.'}</p>
   <div class="shouts">${Object.keys(sh).map(k=>`<button data-shout="${k}" class="${cur&&cur.id===k?'on':''}"><b>${sh[k].name}</b><span>${sh[k].desc}</span></button>`).join('')}</div>`;
}
function bindShouts(ov,M,t){
  ov.querySelectorAll('[data-shout]').forEach(b=>b.onclick=()=>{ const k=b.dataset.shout; if(k) TR.Match.setShout(M,t.side,k); else TR.Match.clearShout(M,t.side,true); showMenu('shouts'); });
  const sw=ov.querySelector('[data-mgr]'); if(sw) sw.onclick=()=>{ RUN.mgr=M.managed=1-t.side; showMenu('shouts'); };
}
function halftime(){ if(!RUN) return; RUN.paused=true; TR.Audio.stopCrowd(); showMenu('main'); }
function fulltime(res){
  const R_=RUN; if(!R_||R_.done) return; R_.done=true; R_.paused=true; R_.result=res; const M=R_.M; const ov=R_.ov; ov.style.display='flex';
  const ps=res.ps; const rows=s=>M.teams[s].players.concat(M.teams[s].gone).map(mp=>({mp,r:ps[mp.p.id]})).filter(x=>x.r).sort((a,b)=>b.r.rating-a.r.rating).map(x=>`<tr><td>${esc(x.mp.p.last)}</td><td>${TR.Match.slotOf(M.teams[s],x.mp)[0]}</td><td><b>${x.r.rating.toFixed(1)}</b></td><td>${x.r.goals?'&#9917;'.repeat(x.r.goals):''}${x.r.assists?' A'+x.r.assists:''}</td></tr>`).join('');
  const motm = res.motm && TR.Game && TR.Game.players ? TR.Game.players[res.motm] : null;
  let motmName=''; for(const t of M.teams) for(const mp of t.players.concat(t.gone)) if(mp.p.id===res.motm) motmName=mp.p.first+' '+mp.p.last;
  ov.innerHTML = `<div class="m-panel"><h2>Full time</h2>${header(M)}${res.pens?`<div class="pens">Penalties: ${res.pens.h} - ${res.pens.a}</div>`:''}${scorersHtml(M)}
   <div class="two">${statsTable(M)}<div><h4>Player of the match: ${esc(motmName)}</h4><div class="two"><table class="grid">${rows(0)}</table><table class="grid">${rows(1)}</table></div></div></div>
   <div class="m-actions"><button class="primary" data-a="done">Continue</button></div></div>`;
  ov.querySelector('[data-a=done]').onclick=()=>finish(res);
}
function simRest(){
  const R_=RUN; if(!R_) return; const M=R_.M;
  if(M.state==='full'){ return; }
  // quick-sim remaining minutes with current players
  const nowMin=Math.floor(M.gameSec/60);
  const mk=t=>({players:TR.Match.active(t).map(mp=>mp.p), bench:t.bench, tac:t.tac});
  const sim=TR.Sim.simulate(mk(M.home), mk(M.away), {noSubs:[true,true]});
  for(const e of sim.events){ if(e.type!=='goal' || e.min<=nowMin) continue; const t=M.teams[e.team]; t.score++; const mp=t.players.find(m=>m.p.id===e.pid); if(mp) mp.ms.goals++; const amp=e.assist&&t.players.find(m=>m.p.id===e.assist); if(amp) amp.ms.assists++; M.events.push(Object.assign({},e)); }
  const frac=Math.max(0,(90-nowMin)/90); [M.home,M.away].forEach((t,i)=>{ const ss=sim.stats[i]; t.stats.shots+=Math.round(ss.shots*frac); t.stats.onT+=Math.round(ss.onT*frac); t.stats.corners+=Math.round(ss.corners*frac); }); if(M.possT[0]+M.possT[1]<5){ M.possT=[sim.stats[0].poss,sim.stats[1].poss]; }
  M.gameSec=5400; M.half=2; M.state='play'; R_.paused=false; R_.ov.style.display='none';
  for(const t of M.teams) for(const mp of TR.Match.active(t)) mp.energy=Math.max(0.3, mp.energy-0.15*(90-nowMin)/90);
  const e=M.events; M.state='full'; M.finished=true; TR.Audio.stopCrowd();
  for(const t of M.teams) for(const mp of TR.Match.active(t)) mp.ms.mins=(M.gameSec-mp.onAt)/60;
  fulltime(TR.Match.result(M));
}
function finish(res){
  const R_=RUN; if(!R_) return; cancelAnimationFrame(R_.raf); window.removeEventListener('resize', R_.onResize); if(R_.use3d) TR.R3.stop();
  R_.layer.style.display='none'; R_.layer.innerHTML=''; TR.Input.active=false; TR.Audio.stopCrowd(); RUN=null;
  if(R_.o.onDone) R_.o.onDone(res);
}
// ================= human v human: the viewer =================
// Both managers see the same 3D match through this viewer. The engine runs on the room host (online.js, "Hv"); the host streams
// frames (TR.R3.snap format, ~12/s) which are interpolated here, plus a slow info message (stats, line-ups) for the Manage panel.
// In Play mode this viewer also reads the keyboard/touch/gamepad and relays the input to the host.
let HV=null;
const HV_ACT=['pass','shoot','through','lob','skill','sw','sprint'], HV_DELAY=0.2;
function hvCreate(o){ // headless engine for a human v human match (called on the room host)
  const clash = TR.World.colDist(o.home.kit.home.shirt, o.away.kit.home.shirt) < 160;
  const hs = matchSide(o.home, o.players, o.homeLU, 'home', o.homeTac, o.homeDuties);
  const as = matchSide(o.away, o.players, o.awayLU, clash?'away':'home', o.awayTac, o.awayDuties);
  if(TR.World.colDist(hs.kit.shirt, as.kit.shirt)<120) as.kit = Object.assign({}, as.kit, {shirt:'#f2f2f2', shorts:'#1b1b1b', socks:'#f2f2f2'});
  const M=TR.Match.create({home:hs, away:as, userSide:null, difficulty:1, halfLen:o.halfLen||240, needWinner:o.needWinner, sound:false, onHalf:o.onHalf, onEnd:o.onEnd});
  TR.Match.multi(M,[false,false]); M.autoSwitch=true; return M;
}
function hvStart(o){ // o:{fx, side, mode, info, mgr:[name,name], send(msg), onClose(end), resume}
  hvStop(true); TR.Audio.resume();
  const layer=document.getElementById('matchLayer'); layer.innerHTML=''; layer.style.display='block'; layer.classList.add('hv');
  const ov=document.createElement('div'); ov.className='m-overlay'; ov.style.display='none'; const bar=document.createElement('div'); bar.className='m-topbar';
  HV={ o, layer, ov, bar, side:o.side, mode:o.mode, inf:null, frames:[], rt:null, last:performance.now(), raf:0, rtt:0, rttN:0, slow:0, lag:0, done:false, end:null, tab:'main', sel:{out:null,inn:null}, pend:{p:0,r:0,rh:{}}, lastKey:'', lastSend:0, seenK:null, goal:false, crowdT:0, def:false, htShown:false, fr:null };
  const use3d=(TR.Settings||{}).render3d!==false && TR.R3 && TR.R3.available();
  HV.use3d = !!(use3d && TR.R3.start(layer, o.info, {mySide:o.side, noReplay:true}));
  if(!HV.use3d){ const fb=document.createElement('div'); fb.className='hv-fallback'; fb.innerHTML='<div class="hv-fb-score"></div><div class="hv-fb-comm"></div><p class="muted">3D is not available in this browser, so the match is shown as a scoreboard. Everything else works.</p>'; layer.appendChild(fb); HV.fb=fb; }
  layer.appendChild(ov); layer.appendChild(bar);
  bar.innerHTML=`<span class="hv-chip" data-chip></span><button data-a="manage" class="mgr">Manage<span class="esc"> (Esc)</span></button>`;
  bar.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.a==='manage') hvMenu(HV.tab||'main'); b.blur(); };
  ov.onclick=e=>{ if(e.target===ov) hvCloseMenu(); };
  HV.raf=requestAnimationFrame(hvLoop);
  HV.inT=setInterval(hvInput, 33); HV.pingT=setInterval(()=>hvSend({k:'ping', ts:performance.now()}), 1000);
  hvChip();
  if(o.mode==='play'){ TR.Input.active=true; if(!TR.Settings.seenControls){ TR.Settings.seenControls=true; TR.saveSettings&&TR.saveSettings(); hvMenu('controls'); } }
  return HV;
}
function hvSend(msg){ const H=HV; if(!H) return; const m=Object.assign({fx:H.o.fx}, msg); if(H.lag>0) setTimeout(()=>{ if(HV===H) H.o.send(m); }, H.lag); else H.o.send(m); }
function hvChip(){ const H=HV; if(!H) return; const c=H.bar.querySelector('[data-chip]'); if(!c) return; const me=H.o.mgr&&H.o.mgr[H.side]; const nm=H.mode==='play'?'PLAY':'WATCH + MANAGE';
  c.textContent=`${nm}${H.rtt?` \u00b7 ${Math.round(H.rtt)} ms`:''}`; c.className='hv-chip'+(H.mode==='play'?' play':'')+(H.rtt>250?' bad':''); c.title=me?('You are managing '+(H.inf?H.inf.teams[H.side].name:'')):''; }
function hvStop(silent){ const H=HV; if(!H) return; HV=null; cancelAnimationFrame(H.raf); clearInterval(H.inT); clearInterval(H.pingT);
  if(H.use3d){ try{ TR.R3.stop(); }catch(e){} } H.layer.style.display='none'; H.layer.innerHTML=''; H.layer.classList.remove('hv'); TR.Input.active=false; TR.Audio.stopCrowd(); }
function hvLoop(now){ const H=HV; if(!H) return; let dt=Math.min(0.1,(now-H.last)/1000); H.last=now;
  const F=H.frames; if(F.length){ const lf=F[F.length-1]; if(H.rt==null) H.rt=lf.t-HV_DELAY; H.rt+=dt; const err=(lf.t-HV_DELAY)-H.rt; if(Math.abs(err)>0.6) H.rt=lf.t-HV_DELAY; else H.rt+=err*Math.min(1,dt*1.2);
    const t=Math.min(H.rt,lf.t); while(F.length>3 && F[1].t<t-0.4) F.shift();
    const fr = F.length>1? (TR.R3.interpFrame(F,t)||lf) : lf; H.fr=fr;
    const ow=fr.b[6]; const q= ow>=0? fr.p.find(r=>r[0]===ow) : null; H.def = !!(q && q[1]!==H.side);
    if(H.use3d){ try{ TR.R3.render(fr, dt); }catch(e){ console.error('3D render failed', e); } }
    else if(H.fb){ H.fb.firstChild.textContent=`${H.o.info.teams[0].short} ${fr.sc[0]} - ${fr.sc[1]} ${H.o.info.teams[1].short}   ${fr.clk}`; H.fb.children[1].textContent=(fr.cm||[]).map(c=>c[0]).join('  ');  }
    // sounds from the stream
    if(fr.k && fr.k[0]!==H.seenK){ if(H.seenK!=null && fr.k[2]!=='tackle') TR.Audio.kick(Math.min(1,Math.hypot(fr.b[3],fr.b[4])/30)); H.seenK=fr.k[0]; }
    if(fr.s==='goal'){ if(!H.goal){ H.goal=true; TR.Audio.roar(1); } } else H.goal=false;
    H.crowdT-=dt; if(H.crowdT<=0){ H.crowdT=0.3; const nearG=Math.min(fr.b[0],105-fr.b[0]); TR.Audio.setCrowd(Math.max(0,Math.min(1,1-nearG/50))*0.7); }
  }
  H.raf=requestAnimationFrame(hvLoop); }
// ---- input relay (Play mode)
function hvInput(){ const H=HV; if(!H||H.mode!=='play'||H.done) return; const I=TR.Input; I.active=true; I.poll(0.033);
  if(I.s.pause.pressed){ if(H.ov.style.display==='flex') hvCloseMenu(); else hvMenu(H.tab||'main'); }
  const menu=H.ov.style.display==='flex'; let D=0;
  HV_ACT.forEach((a,i)=>{ const s=I.s[a]; if(menu){ return; } if(s.down) D|=1<<i; if(s.pressed) H.pend.p|=1<<i; if(s.released){ H.pend.r|=1<<i; H.pend.rh[a]=+s.relHeld.toFixed(2); } });
  const ax=menu?0:+I.ax.toFixed(2), ay=menu?0:+I.ay.toFixed(2); const key=ax+','+ay+','+D+','+H.pend.p+','+H.pend.r, now=performance.now();
  if(key!==H.lastKey || now-H.lastSend>150){ hvSend({k:'in', ax, ay, d:D, p:H.pend.p, r:H.pend.r, rh:H.pend.rh}); H.pend={p:0,r:0,rh:{}}; H.lastKey=ax+','+ay+','+D+',0,0'; H.lastSend=now; } }
function hvRecv(m){ const H=HV; if(!H||!m||m.fx!==H.o.fx) return;
  if(m.k==='f'){ const F=H.frames; if(!F.length || m.f.t>=F[F.length-1].t) F.push(m.f); }
  else if(m.k==='inf'){ H.inf=m.inf; hvChip(); if(H.done) return; const open=H.ov.style.display==='flex';
    if(m.inf.st==='halftime'){ if(!H.htShown){ H.htShown=true; hvMenu('main'); } else if(open && (H.tab==='main'||(H.tab==='subs'&&!H.sel.out&&!H.sel.inn))) hvMenu(H.tab); }
    else { if(H.htShown){ H.htShown=false; hvCloseMenu(); } if(open && H.tab==='main') hvMenu('main'); } }
  else if(m.k==='pong'){ const r=performance.now()-m.ts; H.rtt=H.rtt? H.rtt*0.6+r*0.4 : r; hvChip();
    if(H.mode==='play' && H.rtt>250){ if(++H.slow>=3){ H.slow=0; hvSend({k:'mode', mode:'watch', why:'lag'}); } } else H.slow=0; }
  else if(m.k==='mode'){ H.mode=m.mode; hvChip(); TR.Input.active=false; H.pend={p:0,r:0,rh:{}}; if(m.text) TR.UI.toast(m.text); }
  else if(m.k==='toast'){ TR.UI.toast(m.text); }
  else if(m.k==='end'){ H.done=true; H.end=m; H.inf=m.inf; hvFull(); }
}
function hvLite(inf){ const T=inf.teams; return {home:{name:T[0].name, kit:{shirt:T[0].kit}, score:inf.sc[0], stats:T[0].stats}, away:{name:T[1].name, kit:{shirt:T[1].kit}, score:inf.sc[1], stats:T[1].stats}, possT:inf.possT, events:inf.ev, gameSec:inf.gs, half:inf.half}; }
function hvCloseMenu(){ const H=HV; if(!H) return; H.ov.style.display='none'; }
function hvMenu(tab){ const H=HV; if(!H) return; const inf=H.inf; const ov=H.ov; H.tab=tab; ov.style.display='flex';
  if(!inf){ ov.innerHTML='<div class="m-panel"><p class="muted">Waiting for the match data...</p><div class="m-actions"><button data-a="close">Close</button></div></div>'; ov.querySelector('[data-a=close]').onclick=hvCloseMenu; return; }
  const L=hvLite(inf), T=inf.teams[H.side], side=H.side; const ht=inf.st==='halftime';
  const tabs=[['main','Match'],['subs','Substitutions'],['tactics','Tactics'],['shouts','Shouts'],['controls','Controls'],['settings','Settings']];
  let body='';
  if(tab==='main'){ body=header(L)+scorersHtml(L)+statsTable(L)+`<p class="muted">${inf.mode&&inf.mode[side]==='play'?'Play mode: you control the player nearest the ball for '+esc(T.name)+'. ':'Watch + manage: the match plays itself. '}You can still make substitutions, shout and change tactics. The match does not pause for either manager.</p>`+(ht?`<p class="hot">Half-time. ${inf.hr[side]?'Waiting for the other manager.':'Make your changes, then start the second half.'}</p>`:''); }
  if(tab==='subs'){ const on=T.on.map(r=>`<tr data-out="${r[0]}" class="${H.sel.out===r[0]?'on':''}"><td>${r[1]}</td><td>${esc(r[2])}${r[5]?' <span class="inj">INJ</span>':''}${r[6]?' <span class="card"></span>':''}</td><td>${r[3]}</td><td><div class="bar"><i style="width:${r[4]}%;background:${r[4]>60?'#4fd17a':r[4]>40?'#ffcf3d':'#ff5a4d'}"></i></div></td></tr>`).join('');
    const bn=T.bench.map(r=>`<tr data-in="${r[0]}" class="${H.sel.inn===r[0]?'on':''}"><td>${r[1]}</td><td>${esc(r[2])}</td><td>${r[3]}</td><td>${r[4]}%</td></tr>`).join('');
    body=`<p class="muted">Subs left: <b>${T.subsLeft}</b>. Click a player on the pitch, then a bench player.</p><div class="two"><table class="grid sel"><tr><th>Pos</th><th>On pitch</th><th>Ovr</th><th>Energy</th></tr>${on}</table><table class="grid sel"><tr><th>Pos</th><th>Bench</th><th>Ovr</th><th>Fit</th></tr>${bn||'<tr><td colspan=4>No one left</td></tr>'}</table></div><div class="m-actions"><button data-sub="1" class="primary">Make substitution</button></div>`; }
  if(tab==='tactics') body=tacticsHtml({tac:T.tac});
  if(tab==='shouts'){ const sh=TR.Match.SHOUTS, cur=T.shout; body=`<p class="muted">Shouts change your team's approach straight away for 5 match minutes. ${cur?`<b class="hot">Active: ${sh[cur.id].name} (${cur.left} min left)</b> <button data-shout="">Cancel</button>`:'No shout active.'}</p><div class="shouts">${Object.keys(sh).map(k=>`<button data-shout="${k}" class="${cur&&cur.id===k?'on':''}"><b>${sh[k].name}</b><span>${sh[k].desc}</span></button>`).join('')}</div>`; }
  if(tab==='controls') body=CONTROLS_HTML;
  if(tab==='settings') body=`<div class="form-row"><label>Camera</label><select data-set="zoom"><option value=0>Close</option><option value=1>Normal</option><option value=2>Wide</option></select></div><div class="form-row"><label>Sound</label><select data-set="sound"><option value=1>On</option><option value=0>Off</option></select></div>`
    +(H.use3d?`<div class="form-row"><label>3D graphics quality</label><select data-set="quality"><option value="auto">Auto</option><option value="low">Low</option><option value="mid">Medium</option><option value="high">High</option><option value="ultra">Ultra</option></select></div>`:'');
  ov.innerHTML=`<div class="m-panel"><div class="m-tabs">${tabs.map(t=>`<button class="${t[0]===tab?'on':''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div><div class="m-body">${body}</div>
    <div class="m-actions">${ht&&!inf.hr[side]?`<button class="primary" data-a="second">Start second half</button>`:''}<button data-a="close" class="${ht&&!inf.hr[side]?'':'primary'}">Back to the match (Esc)</button></div></div>`;
  ov.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>hvMenu(b.dataset.tab));
  ov.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{ const a=b.dataset.a; if(a==='close') hvCloseMenu(); if(a==='second'){ hvSend({k:'ht'}); b.disabled=true; b.textContent='Waiting for the other manager...'; } });
  if(tab==='subs'){ ov.querySelectorAll('[data-out]').forEach(r=>r.onclick=()=>{ ov.querySelectorAll('[data-out]').forEach(x=>x.classList.remove('on')); r.classList.add('on'); H.sel.out=+r.dataset.out; });
    ov.querySelectorAll('[data-in]').forEach(r=>r.onclick=()=>{ ov.querySelectorAll('[data-in]').forEach(x=>x.classList.remove('on')); r.classList.add('on'); H.sel.inn=+r.dataset.in; });
    ov.querySelector('[data-sub]').onclick=()=>{ if(H.sel.out==null||H.sel.inn==null) return; hvSend({k:'cmd', c:'sub', out:H.sel.out, inn:H.sel.inn}); H.sel={out:null,inn:null}; }; }
  if(tab==='tactics') ov.querySelectorAll('[data-tac]').forEach(s=>s.onchange=()=>{ const k=s.dataset.tac; hvSend({k:'cmd', c:'tac', key:k, val:k==='formation'? s.value : +s.value}); });
  if(tab==='shouts') ov.querySelectorAll('[data-shout]').forEach(b=>b.onclick=()=>hvSend({k:'cmd', c:'shout', id:b.dataset.shout}));
  if(tab==='settings'){ const S=TR.Settings; ov.querySelector('[data-set=zoom]').value=S.zoom==null?1:S.zoom; ov.querySelector('[data-set=sound]').value=TR.Audio.on?1:0; const qs=ov.querySelector('[data-set=quality]'); if(qs) qs.value=S.quality||'auto';
    ov.querySelectorAll('[data-set]').forEach(s=>s.onchange=()=>{ if(s.dataset.set==='quality'){ TR.R3.setQualitySetting(s.value); return; } const v=+s.value; if(s.dataset.set==='zoom'){ TR.Render.Rn.zoomLv=v; S.zoom=v; } if(s.dataset.set==='sound'){ S.sound=!!v; TR.Audio.setOn(!!v); } TR.saveSettings&&TR.saveSettings(); }); }
}
function hvFull(){ const H=HV; if(!H||!H.end) return; const e=H.end, inf=e.inf, L=hvLite(inf), ov=H.ov; ov.style.display='flex'; TR.Audio.stopCrowd();
  const rows=s=>e.rt[s].map(r=>`<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td><b>${r[2].toFixed(1)}</b></td><td>${r[3]?'&#9917;'.repeat(r[3]):''}${r[4]?' A'+r[4]:''}</td></tr>`).join('');
  ov.innerHTML=`<div class="m-panel"><h2>Full time</h2>${header(L)}${e.res.pens?`<div class="pens">Penalties: ${e.res.pens.h} - ${e.res.pens.a}</div>`:''}${scorersHtml(L)}
   <div class="two">${statsTable(L)}<div><h4>Player of the match: ${esc(e.motm||'')}</h4><div class="two"><table class="grid">${rows(0)}</table><table class="grid">${rows(1)}</table></div></div></div>
   <div class="m-actions"><button class="primary" data-a="done">Continue</button></div></div>`;
  ov.querySelector('[data-a=done]').onclick=()=>{ const o=H.o; hvStop(); if(o.onClose) o.onClose(e); }; }
function hvLeave(){ const H=HV; if(!H) return; const o=H.o; hvStop(); if(o.onClose) o.onClose(null); }
TR.MatchUI={start, CONTROLS_HTML, get running(){return RUN;}, hvCreate, hvStart, hvRecv, hvStop: hvLeave, hvSetLag(ms){ if(HV) HV.lag=ms; },
  get hv(){ return HV; }, get hvRun(){ const H=HV; return H&&H.mode==='play'&&!H.done? {o:{mode:'play'}, paused:H.ov.style.display==='flex', done:H.done, def:H.def} : null; } };
})();
