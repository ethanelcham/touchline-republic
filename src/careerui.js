// ---------- careerui.js : management screens ----------
'use strict';
(function(){
const {esc,fmtMoney,clamp,R}=TR; const D=TR.Data; const C=()=>TR.Career; const G=()=>TR.Career.G;
let view='home', sub={}; let sortKey={}; let sel={slot:null};
const NAV0=[['home','Home'],['inbox','Inbox'],['squad','Squad'],['tactics','Tactics'],['training','Training'],['fixtures','Fixtures'],['tables','Tables'],['cup','Crown Cup'],['transfers','Transfers'],['finances','Finances'],['club','Club'],['stats','Stats']];
const isMulti=()=>C().activeHumans().length>1;
const NAV=()=>isMulti()? NAV0.concat([['humans','Managers']]) : NAV0;
const DIVS=()=>TR.World.DIV_NAMES;
const posTag=p=>`<span class="pos p${p}">${p}</span>`;
const kitSw=c=>`<span class="kit" style="background:${c.kit.home.shirt};border-color:${c.kit.home.shorts}"></span>`;
const pl=p=>`<a href="#" data-pid="${p.id}">${esc(p.first[0]+'. '+p.last)}</a>`;
const cl=id=>{ const c=C().club(id); return c? `<a href="#" data-cid="${c.id}">${esc(c.name)}</a>` : '<span class="muted">Free agent</span>'; };
function attClass(v){ return v<40?'a1':v<55?'a2':v<68?'a3':v<80?'a4':'a5'; }
function spread(p){ const k=C().knowledge(p); return k>=100?0:Math.round((100-k)/7); }
function attCell(p,k){ const v=p.a[k], s=spread(p); if(!s) return `<span class="att ${attClass(v)}">${v}</span>`; const lo=clamp(v-Math.round(s*((p.id*13+k.length)%5)/4),1,99); return `<span class="att ${attClass(v)}" style="opacity:.75">${lo}-${clamp(lo+s,1,99)}</span>`; }
function ovrCell(p,pos){ const v=D.overall(p,pos), s=spread(p); if(!s) return `<span class="att ${attClass(v)}">${v}</span>`; const lo=v-Math.round(s*(p.id%5)/4); return `<span class="att ${attClass(v)}" style="opacity:.75">${lo}-${lo+s}</span>`; }
function potStars(p){ const k=C().knowledge(p); if(k<70) return '<span class="muted">?</span>'; const n=clamp(Math.round((p.pot-35)/12),1,5); return '<span style="color:#ffcf3d">'+'&#9733;'.repeat(n)+'</span><span class="muted">'+'&#9733;'.repeat(5-n)+'</span>'; }
function formCell(p){ if(!p.form||!p.form.length) return '<span class="muted">-</span>'; const a=p.form.reduce((s,x)=>s+x,0)/p.form.length; return `<span class="${a>=7.2?'good':a<6.3?'bad':''}">${a.toFixed(1)}</span>`; }
function bar(v,col){ return `<div class="bar"><i style="width:${clamp(v,0,100)}%;background:${col||(v>70?'#4fd17a':v>45?'#ffcf3d':'#ff5a4d')}"></i></div>`; }
function status(p){ const s=[]; if(p.inj>0) s.push(`<span class="inj" title="${esc(p.injName)}">INJ ${p.inj}w</span>`); if(p.susp>0) s.push(`<span class="inj" style="background:#4a3a1a;color:#ffd27a">SUS ${p.susp}</span>`); if(p.listed) s.push('<span class="pill">Listed</span>'); if(p.loanList) s.push('<span class="pill">Loan list</span>'); if(p.onLoanFrom) s.push('<span class="pill">On loan</span>'); if(p.age<=18) s.push('<span class="pill">Youth</span>'); return s.join(' '); }
function sortRows(rows, key, cols){ const k=sortKey[key]; if(!k) return rows; const c=cols[k.col]; if(!c||!c.v) return rows; return rows.slice().sort((a,b)=>{ const x=c.v(a), y=c.v(b); return (x>y?1:x<y?-1:0)*(k.dir); }); }
function tableHtml(key, rows, cols, rowAttr){ // cols: [{h, v (sort value), f (html), n (numeric)}]
  const sorted=sortRows(rows,key,cols);
  return `<table class="grid sel" data-sort="${key}"><tr>${cols.map((c,i)=>`<th class="${c.n?'n':''}" data-col="${i}">${c.h}${sortKey[key]&&sortKey[key].col===i?(sortKey[key].dir>0?' &#9650;':' &#9660;'):''}</th>`).join('')}</tr>${sorted.map(r=>`<tr ${rowAttr?rowAttr(r):''}>${cols.map(c=>`<td class="${c.n?'n':''}">${c.f(r)}</td>`).join('')}</tr>`).join('')}</table>`; }
function bindSort(el){ el.querySelectorAll('table[data-sort] th').forEach(th=>th.onclick=()=>{ const key=th.closest('table').dataset.sort, col=+th.dataset.col; const cur=sortKey[key]; sortKey[key]={col, dir: cur&&cur.col===col? -cur.dir : -1}; render(); }); }

// ---------- shell ----------
function show(){ document.getElementById('title').style.display='none'; document.getElementById('app').style.display='flex'; render(); }
function shell(){
  const g=G(), u=C().me(); const unread=g.inbox.filter(m=>!m.read).length;
  document.getElementById('side').innerHTML = `<div class="brand"><b>TOUCHLINE REPUBLIC</b><span>${esc(g.manager.name)}</span></div>
    <div class="club">${kitSw(u)}<div><b>${esc(u.name)}</b><div class="muted">${DIVS()[u.div]}</div></div></div>
    <nav>${NAV().map(n=>`<a class="${view===n[0]?'on':''}" data-nav="${n[0]}">${n[1]}${n[0]==='inbox'&&unread?`<span class="badge">${unread}</span>`:''}</a>`).join('')}</nav>
    <div class="cont"><button class="primary" id="btnCont">${contLabel()}</button></div>`;
  const day = g.stage==='mid'?0:g.stage==='wkd'?3:6;
  document.getElementById('topbar').innerHTML = `<span class="date">${C().fmtDate(C().dateOf(g.week,day))}</span><span class="muted">Season ${g.year}/${(g.year+1)%100}, week ${g.week}</span>
    ${C().windowOpen()?'<span class="pill" style="border-color:#21c7a8;color:#21c7a8">Transfer window open</span>':''}<span class="sp"></span>
    <span>Balance <b>${fmtMoney(u.balance)}</b></span><span>Board <b class="${g.board.conf<30?'bad':g.board.conf>65?'good':''}">${Math.round(g.board.conf)}%</b></span><button class="small" id="btnMenu">Menu</button>`;
  document.querySelectorAll('[data-nav]').forEach(a=>a.onclick=()=>{ view=a.dataset.nav; TR.Audio.click(); render(); });
  document.getElementById('btnCont').onclick=cont;
  document.getElementById('btnMenu').onclick=()=>{ const m=TR.UI.modal(`<h2>Menu</h2><div class="m-actions" style="justify-content:flex-start;flex-wrap:wrap"><button data-m="save">Save now</button><button data-m="export">Export save file</button><button data-m="settings">Settings</button><button data-m="controls">Match controls</button><button data-m="title" class="danger">Save and quit to title</button></div>`);
    m.el.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{ const a=b.dataset.m; if(a==='save'){ C().save(); TR.UI.toast('Saved'); } if(a==='export') C().exportSave(); if(a==='settings'){ m.close(); TR.UI.settingsModal(); } if(a==='controls'){ m.close(); TR.UI.modal('<h2>Controls</h2>'+TR.MatchUI.CONTROLS_HTML); } if(a==='title'){ C().save(); m.close(); TR.UI.title(); } }); };
}
function contLabel(){ const g=G(); if(isMulti() && !g.pendingDay){ const me_=g.humans[g.persp]; if(!me_.ready && !me_.away) return 'Ready &#10003;'; const w=C().waitingFor().filter(h=>h!==g.persp); if(w.length) return 'Waiting for '+esc(w.map(h=>g.humans[h].name).join(', ')); } if(g.sacked) return 'Job offers'; const f=C().nextUserFixture(); if(f && f.week===g.week && ((g.stage==='mid'&&f.day===2)||(g.stage!=='end'&&f.day===5))) return 'Match day &#9654;'; return 'Continue &#9654;'; }
function render(){
  if(!G()) return; shell(); const v=document.getElementById('view');
  const fn={humans:humansView,home,inbox,squad,tactics,training,fixtures,tables,cup,transfers,finances,club:clubView,stats}[view]||home;
  v.innerHTML=fn(); bindSort(v); bindCommon(v); if(binders[view]) binders[view](v);
}
function bindCommon(el){ el.querySelectorAll('[data-pid]').forEach(a=>a.onclick=e=>{ e.preventDefault(); e.stopPropagation(); playerModal(+a.dataset.pid); });
  el.querySelectorAll('[data-cid]').forEach(a=>a.onclick=e=>{ e.preventDefault(); e.stopPropagation(); clubModal(+a.dataset.cid); });
  el.querySelectorAll('[data-fx]').forEach(a=>a.onclick=e=>{ e.preventDefault(); e.stopPropagation(); reportModal(+a.dataset.fx); }); }
const binders={};

// ---------- continue / match day ----------
function cont(){
  const g=G(); TR.Audio.resume();
  if(g.sacked){ sackedModal(); return; }
  const issues=C().validateUserLineup();
  if(isMulti() && !g.pendingDay){
    const me_=g.humans[g.persp]; if(!me_.ready) C().applyCommand(g.persp,{t:'ready'});
    if(!C().canAdvance()){ render(); TR.UI.toast('Waiting for '+C().waitingFor().map(h=>g.humans[h].name).join(', ')); return; }
  }
  const r=C().advance();
  if(!r.matchday && r.matchdays && r.matchdays.length){ render(); TR.UI.toast('Waiting for the other managers to finish their matches'); return; }
  if(r.matchday){ matchdayModal(r.matchday); render(); return; }
  if(r.seasonEnd){ render(); seasonModal(); return; }
  if(r.sacked||g.sacked){ render(); sackedModal(); return; }
  render();
  const unreadImportant=g.inbox.filter(m=>!m.read && m.week===g.week-1 && (m.bid||m.from==='Chairman')); if(unreadImportant.length) TR.UI.toast(`${unreadImportant.length} important message${unreadImportant.length>1?'s':''} in your inbox`);
}
function oppInfo(c){ const pos=C().position(c.id); const t=C().table(c.div).find(r=>r.id===c.id); return `${C().ordinal(pos)} in ${DIVS()[c.div]}, form ${(c.form||[]).slice(-5).map(x=>`<span class="f${x}" style="display:inline-block;width:16px;text-align:center;border-radius:2px;color:#000;font-weight:700;font-size:11px;margin-right:1px">${x}</span>`).join('')||'-'}`; }
function compName(f){ return f.comp==='L'? DIVS()[f.div] : 'Crown Cup, '+C().CUP_NAMES[f.round]; }
function matchdayModal(f){
  const g=G(); const h=C().club(f.h), a=C().club(f.a); const home=f.h===g.userClubId; const opp=home?a:h;
  const issues=C().validateUserLineup();
  const u=C().me(); const lu=u.lineup; const F=D.FORMATIONS[u.tac.formation];
  const xi=lu.xi.map((id,i)=>{ const p=g.players[id]; return p? `<tr><td>${posTag(F[i][0])}</td><td>${pl(p)}</td><td>${D.overall(p,F[i][0])}</td><td>${bar(p.fit)}</td><td>${status(p)}</td></tr>` : `<tr><td>${posTag(F[i][0])}</td><td class="bad">Empty</td><td></td><td></td><td></td></tr>`; }).join('');
  const m=TR.UI.modal(`<h2>Match day: ${esc(compName(f))}</h2><div class="muted">${C().fmtDate(C().dateOf(f.week,f.day))}, ${f.comp==='C'&&f.round===6?'National Stadium':esc(h.stadium)}</div>
   <div class="m-score">${kitSw(h)} ${esc(h.name)} <b>v</b> ${esc(a.name)} ${kitSw(a)}</div>
   <div class="two"><div><h4>Opponent</h4><p>${esc(opp.name)}: ${oppInfo(opp)}</p><p class="muted">Strength ${Math.round(TR.World.clubStrength(opp,g.players))} v yours ${Math.round(TR.World.clubStrength(u,g.players))}. Usual shape ${opp.tac.formation}.</p>
     ${issues.length?`<div class="news" style="border-color:#ff5a4d"><b>Team problems:</b><br>${issues.map(i=>esc(i.msg)).join('<br>')}<br><button class="small" data-a="fix">Fix automatically</button></div>`:''}
     <h4 style="margin-top:12px">How do you want to play it?</h4>
     <div class="m-actions" style="justify-content:flex-start"><button class="primary" data-a="play">Play the match</button><button data-a="hl">Watch highlights</button><button data-a="watch">Watch full</button><button data-a="sim">Quick sim</button></div>
     <p class="muted">Difficulty: ${['Amateur','Pro','World Class'][TR.Settings.difficulty]}, ${Math.round(TR.Settings.halfLen/60)} min halves (change in Menu, Settings).</p>
     <p><a href="#" data-a="tactics">Change tactics or line-up first</a></p></div>
     <div><h4>Your XI (${esc(u.tac.formation)})</h4><table class="grid">${xi}</table></div></div>`);
  const go=mode=>{ C().validateUserLineup(); C().autoFixLineup(); m.close(); startMatch(f, mode); };
  m.el.querySelectorAll('[data-a]').forEach(b=>b.onclick=e=>{ e.preventDefault(); const a=b.dataset.a; if(a==='fix'){ C().autoFixLineup(); m.close(); matchdayModal(f); } if(a==='play') go('play'); if(a==='watch') go('watch'); if(a==='hl') go('highlights'); if(a==='sim') go('sim'); if(a==='tactics'){ m.close(); view='tactics'; render(); } });
}
function startMatch(f, mode){
  const g=G(); const h=C().club(f.h), a=C().club(f.a); const userHome=f.h===g.userClubId;
  const luH=C().lineupFor(h), luA=C().lineupFor(a);
  const tacH = userHome? h.tac : C().aiTactics(h,a), tacA = userHome? C().aiTactics(a,h) : a.tac;
  if(mode==='sim'){
    const mk=(c,lu,tac)=>({players:lu.xi.map(id=>g.players[id]), bench:lu.bench.map(id=>g.players[id]), tac});
    const res=TR.Sim.simulate(mk(h,luH,tacH), mk(a,luA,tacA), {needWinner:f.comp==='C', neutral:f.comp==='C'&&f.round===6});
    C().finishUserMatch(f,res); render(); resultModal(f); return;
  }
  const lu=x=>({xi:x.xi.slice(), bench:x.bench.slice()});
  TR.MatchUI.start({home:h, away:a, players:g.players, homeLU:lu(luH), awayLU:lu(luA), homeTac:tacH, awayTac:tacA, homeDuties:userHome?h.duties:null, awayDuties:userHome?null:a.duties,
    userSide: userHome?0:1, mode, difficulty:TR.Settings.difficulty, halfLen:TR.Settings.halfLen, needWinner:f.comp==='C',
    onDone: res=>{ C().finishUserMatch(f,res); render(); resultModal(f); } });
}
function resultModal(f){
  const g=G(); const h=C().club(f.h), a=C().club(f.a); const r=f.res; if(!r) return;
  const mine=f.h===g.userClubId?0:1; const gf=mine?r.as:r.hs, ga=mine?r.hs:r.as; const won=gf>ga||(gf===ga&&r.pens&&(mine?r.pens.a>r.pens.h:r.pens.h>r.pens.a));
  TR.UI.modal(`<h2>${won?'Victory':gf===ga?'Draw':'Defeat'}</h2>${reportHtml(f)}`);
}
function reportHtml(f){
  const g=G(); const h=C().club(f.h), a=C().club(f.a); const r=f.res;
  const ev=s=>r.ev.filter(e=>e.s===s && (e.t==='goal'||e.t==='red')).map(e=>`<div>${e.t==='red'?'<span class="card red"></span>':'&#9917;'} ${esc(e.n)} ${e.m}'${e.a?` <span class="muted">(${esc(e.a)})</span>`:''}</div>`).join('');
  const motm=r.motm&&g.players[r.motm];
  const st=r.st? `<table class="mstats"><tr><td>${r.st[0].poss}%</td><td class="lbl">Possession</td><td>${r.st[1].poss}%</td></tr><tr><td>${r.st[0].shots}</td><td class="lbl">Shots</td><td>${r.st[1].shots}</td></tr><tr><td>${r.st[0].onT}</td><td class="lbl">On target</td><td>${r.st[1].onT}</td></tr></table>`:'';
  return `<div class="muted">${esc(compName(f))}, ${C().fmtDate(C().dateOf(f.week,f.day))}${r.att?`, attendance ${r.att.toLocaleString()}`:''}${r.played?', played':''}</div>
   <div class="m-score">${kitSw(h)} ${esc(h.name)} <b>${r.hs} - ${r.as}</b> ${esc(a.name)} ${kitSw(a)}</div>${r.pens?`<div class="pens">${r.pens.h>r.pens.a?esc(h.name):esc(a.name)} win ${Math.max(r.pens.h,r.pens.a)}-${Math.min(r.pens.h,r.pens.a)} on penalties</div>`:''}
   <div class="scorers"><div>${ev(0)}</div><div>${ev(1)}</div></div>${st}${motm?`<p>Player of the match: ${pl(motm)} (${esc(C().clubName(motm.clubId))})</p>`:''}`;
}
function reportModal(fid){ const f=G().fixtures.find(x=>x.id===fid); if(!f||!f.res) return; const m=TR.UI.modal(reportHtml(f)); bindCommon(m.el); }

// ---------- HOME ----------
function humansPanel(){
  const g=G(); const me_=g.humans[g.persp];
  const rows=C().humanIds().map(h=>{ const r=g.humans[h]; const cid=C().human(h).clubId; const state=r.sacked?'<span class="muted">Without a club</span>':r.away?`<span class="pill">On holiday (${r.awayWeeks} wk)</span>`:r.ready?'<b class="good">Ready</b>':'<span class="muted">Not ready</span>';
    return `<tr class="${h===g.persp?'me':''}"><td>${esc(r.name)}${r.isHost?' <span class="muted">(host)</span>':''}${h===g.persp?' <span class="muted">(you)</span>':''}</td><td>${cid!=null?cl(cid):'-'}</td><td>${state}</td></tr>`; }).join('');
  return `<div class="card-p"><h3>Managers</h3><table class="grid"><tr><th>Manager</th><th>Club</th><th>Status</th></tr>${rows}</table>
    <div class="m-actions" style="justify-content:flex-start;flex-wrap:wrap;margin-top:8px">${me_.away?'<button data-hu="back">Back from holiday</button>':'<label class="muted" for="hWk">Holiday weeks</label><input id="hWk" type="number" min="1" max="30" value="3" style="width:70px"><button data-hu="holiday">Go on holiday</button>'}${me_.isHost?'<button class="danger" data-hu="force">Force continue</button>':''}</div>
    <p class="muted">The game moves on when every manager who is not on holiday is ready. Your assistant looks after the club while you are away.</p></div>`;
}
function humansView(){ return humansPanel(); }
binders.humans=el=>{ el.querySelectorAll('[data-hu]').forEach(b=>b.onclick=()=>{ const g=G(); const a=b.dataset.hu; let r;
  if(a==='holiday') r=C().applyCommand(g.persp,{t:'holiday',weeks:+el.querySelector('#hWk').value||3});
  else if(a==='back') r=C().applyCommand(g.persp,{t:'back'});
  else { r=C().applyCommand(g.persp,{t:'forceAdvance'}); if(r.matchday){ matchdayModal(r.matchday); } }
  if(r&&r.msg) TR.UI.toast(r.msg); C().save(); render(); }); };
function home(){
  const g=G(), u=C().me(); const nf=C().nextUserFixture();
  const t=C().table(u.div); const idx=t.findIndex(r=>r.id===u.id); const from=clamp(idx-3,0,Math.max(0,t.length-7));
  const snip=t.slice(from,from+7).map((r,i)=>`<tr class="${r.id===u.id?'me':''}"><td>${from+i+1}</td><td>${cl(r.id)}</td><td class="n">${r.p}</td><td class="n">${r.gf-r.ga}</td><td class="n"><b>${r.pts}</b></td></tr>`).join('');
  const last=g.fixtures.filter(f=>f.res&&(f.h===u.id||f.a===u.id)).sort((a,b)=>b.week-a.week||b.day-a.day).slice(0,5);
  const sq=C().squad(u); const inj=sq.filter(p=>p.inj>0), sus=sq.filter(p=>p.susp>0), tired=sq.filter(p=>p.fit<70&&!p.inj);
  const nfo = nf? (()=>{ const o=C().club(nf.h===u.id?nf.a:nf.h); return `<h3>Next match</h3><div style="font-size:16px;margin:6px 0">${kitSw(o)} <b>${esc(o.name)}</b> (${nf.h===u.id?'home':'away'})</div><div class="muted">${esc(compName(nf))}, ${C().fmtDate(C().dateOf(nf.week,nf.day))}</div><p>${oppInfo(o)}</p>`; })() : '<h3>Next match</h3><p class="muted">No fixtures left this season.</p>';
  const tut = g.tutDone? '' : `<div class="card-p" style="border-color:#21c7a8;margin-bottom:12px"><h3>Getting started</h3><ol style="margin:4px 0 8px 18px;padding:0;line-height:1.6">
    <li><b>Inbox</b>: read the chairman's welcome; it has your budget and the board's target.</li>
    <li><b>Tactics</b>: pick a formation and your XI (click a shirt, then a player). Duties D/S/A and the team instructions change how your players behave in the live match.</li>
    <li><b>Transfers</b>: the window is open until week 5. Unscouted players show ranges; send scouts for exact numbers.</li>
    <li><b>Continue</b> moves the calendar on a week. On match days choose <b>Play</b> (you control the player nearest the ball), <b>Watch highlights</b> or <b>Quick sim</b>.</li>
    <li>Keep the board's confidence up. The game autosaves; export from <b>Club</b> to keep a copy.</li></ol><button class="small primary" data-a="tutdone">Got it</button></div>`;
  return `${tut}<div class="cards">
   <div class="card-p">${nfo}</div>
   <div class="card-p"><h3>Board</h3><p>${esc(g.board.expectText)}</p>${bar(g.board.conf, g.board.conf<30?'#ff5a4d':g.board.conf<55?'#ffcf3d':'#4fd17a')}<p class="muted">Confidence ${Math.round(g.board.conf)}%. Pre-season prediction: ${C().ordinal(g.board.predicted)}.</p>
     <div class="kpi"><div><span>Position</span><b>${C().ordinal(idx+1)}</b></div><div><span>Transfer budget</span><b>${fmtMoney(g.fin.transferBudget)}</b></div><div><span>Wages</span><b>${fmtMoney(C().wageBill(u))}<small class="muted"> / ${fmtMoney(g.fin.wageBudget)}</small></b></div></div></div>
   <div class="card-p"><h3>${DIVS()[u.div]}</h3><table class="grid"><tr><th>#</th><th>Club</th><th class="n">P</th><th class="n">GD</th><th class="n">Pts</th></tr>${snip}</table></div>
   <div class="card-p"><h3>Recent results</h3>${last.length?`<table class="grid">${last.map(f=>{ const mine=f.h===u.id; const gf=mine?f.res.hs:f.res.as, ga=mine?f.res.as:f.res.hs; const o=C().club(mine?f.a:f.h); const res=gf>ga?'W':gf<ga?'L':'D'; return `<tr><td><span class="f${res}" style="display:inline-block;width:16px;text-align:center;color:#000;border-radius:2px;font-weight:700">${res}</span></td><td>${mine?'H':'A'}</td><td>${esc(o.name)}</td><td><a href="#" data-fx="${f.id}">${gf}-${ga}</a></td><td class="muted">${f.comp==='C'?'Cup':''}</td></tr>`; }).join('')}</table>`:'<p class="muted">No matches yet.</p>'}</div>
   <div class="card-p"><h3>Squad status</h3>${inj.length||sus.length||tired.length?'':'<p class="muted">Everyone is fit and available.</p>'}${inj.map(p=>`<div>${pl(p)} <span class="inj">${esc(p.injName)}, ${p.inj}w</span></div>`).join('')}${sus.map(p=>`<div>${pl(p)} suspended (${p.susp})</div>`).join('')}${tired.length?`<div class="muted" style="margin-top:6px">Tired: ${tired.map(p=>pl(p)+' '+p.fit+'%').join(', ')}</div>`:''}</div>
   <div class="card-p"><h3>News</h3>${g.news.slice(0,8).map(n=>`<div class="news">${esc(n.txt)}</div>`).join('')||'<p class="muted">Quiet so far.</p>'}</div></div>`;
}
// ---------- INBOX ----------
function offersBox(){
  const g=G(), list=C().pendingOffersFor(g.persp); if(!list.length) return '';
  const nm=hid=>esc((g.humans[hid]||{}).name||'A manager');
  return `<div class="card-p" style="margin-bottom:10px"><h3>Offers waiting for you</h3>${list.map(o=>{ const p=g.players[o.pid]; const seller=o.toHid===g.persp; const fee=o.status==='countered'? o.counterFee : o.fee;
    const what=o.kind==='loan'? `loan, ${o.wagePct}% of wages` : fmtMoney(fee);
    return `<div style="padding:6px 0;border-top:1px solid var(--line)" data-offer="${o.id}"><b>${p?esc(p.first+' '+p.last):'Player'}</b> (${esc(C().clubName(o.fromClub))} from ${esc(C().clubName(o.toClub))}): ${what}<div class="muted">${seller?`From ${nm(o.fromHid)}`:`Counter-offer from ${nm(o.toHid)}`}; lapses at the end of the week</div>
      <div class="m-actions" style="justify-content:flex-start">${seller?`<button class="primary" data-oa="accept">Accept</button><button data-oa="reject">Reject</button>${o.kind==='transfer'?`<input type="number" class="ctr" value="${Math.round(o.fee*1.25/5000)*5000}" step="5000" style="width:120px" aria-label="Counter fee"><button data-oa="counter">Counter</button>`:''}`:`<button class="primary" data-oa="accept">Accept counter</button><button data-oa="withdraw">Withdraw</button>`}</div></div>`; }).join('')}</div>`;
}
function inbox(){
  const g=G(); const cur=g.inbox.find(m=>m.id===sub.msg)||g.inbox[0]; if(cur) cur.read=true;
  return offersBox()+`<div class="inbox"><div class="list">${g.inbox.map(m=>`<div class="m ${m.read?'':'unread'} ${cur&&m.id===cur.id?'on':''}" data-msg="${m.id}"><b>${esc(m.subj)}</b><div class="muted">${esc(m.from)} &middot; ${m.season}/${(m.season+1)%100} wk ${m.week}</div></div>`).join('')||'<p class="muted" style="padding:10px">Empty.</p>'}</div>
   <div class="read">${cur?`<h2>${esc(cur.subj)}</h2><div class="muted">From ${esc(cur.from)}</div><div>${cur.body}</div>${cur.bid?bidActions(cur):''}`:''}</div></div>`;
}
function bidActions(m){ if(m.bid.done) return `<p class="muted">Outcome: ${esc(m.bid.result||'closed')}</p>`; return `<div class="m-actions" style="justify-content:flex-start"><button class="primary" data-bid="accept">Accept</button><button data-bid="reject">Reject</button><input type="number" id="ctrFee" value="${Math.round(m.bid.fee*1.25/5000)*5000}" step="5000" style="width:130px"><button data-bid="counter">Counter-offer</button></div>`; }
binders.home=el=>{ const b=el.querySelector('[data-a=tutdone]'); if(b) b.onclick=()=>{ G().tutDone=true; C().save(); render(); }; };
binders.inbox=el=>{ el.querySelectorAll('[data-offer]').forEach(box=>box.querySelectorAll('[data-oa]').forEach(b=>b.onclick=()=>{ const ctr=box.querySelector('.ctr'); const r=C().applyCommand(G().persp,{t:'respond', offerId:+box.dataset.offer, action:b.dataset.oa, fee:ctr?+ctr.value:0}); TR.UI.toast(r.msg||(r.ok?'Done':'Not possible')); C().save(); render(); }));
  el.querySelectorAll('[data-msg]').forEach(d=>d.onclick=()=>{ sub.msg=+d.dataset.msg; render(); });
  el.querySelectorAll('[data-bid]').forEach(b=>b.onclick=()=>{ const g=G(); const cur=g.inbox.find(m=>m.id===sub.msg)||g.inbox[0]; const r=C().answerBid(cur.id,b.dataset.bid, +(el.querySelector('#ctrFee')||{}).value); TR.UI.toast(r.msg); C().save(); render(); }); };

// ---------- SQUAD ----------
const SQCOLS=[
  {h:'#',v:p=>p.num,f:p=>p.num,n:1},{h:'Name',v:p=>p.last,f:p=>pl(p)},{h:'Pos',v:p=>D.POSITIONS.indexOf(p.pos),f:p=>posTag(p.pos)},{h:'Age',v:p=>p.age,f:p=>p.age,n:1},
  {h:'Ovr',v:p=>D.overall(p),f:p=>ovrCell(p),n:1},{h:'Pot',v:p=>p.pot,f:p=>potStars(p)},{h:'Fit',v:p=>p.fit,f:p=>bar(p.fit)},{h:'Morale',v:p=>p.mor,f:p=>bar(p.mor,p.mor>65?'#4fd17a':p.mor>40?'#ffcf3d':'#ff5a4d')},
  {h:'Form',v:p=>p.form.length?p.form.reduce((a,b)=>a+b,0)/p.form.length:0,f:formCell,n:1},{h:'Apps',v:p=>p.stats.apps,f:p=>p.stats.apps,n:1},{h:'Gls',v:p=>p.stats.goals,f:p=>p.stats.goals,n:1},{h:'Ast',v:p=>p.stats.assists,f:p=>p.stats.assists,n:1},
  {h:'Avg',v:p=>p.stats.apps?p.stats.ratSum/p.stats.apps:0,f:p=>p.stats.apps?(p.stats.ratSum/p.stats.apps).toFixed(2):'-',n:1},{h:'Value',v:p=>D.valueOf(p),f:p=>fmtMoney(D.valueOf(p)),n:1},{h:'Wage',v:p=>p.wage,f:p=>fmtMoney(p.wage),n:1},{h:'Yrs',v:p=>p.yrs,f:p=>p.onLoanFrom?'loan':p.yrs,n:1},{h:'Status',f:status}];
function squad(){ const u=C().me(); const sq=C().squad(u); const lu=u.lineup||{xi:[],bench:[]};
  if(!sortKey.squad) sortKey.squad={col:3,dir:1};
  return `<div class="flex"><h2 class="grow">Squad (${sq.length})</h2><span class="muted">Click a column to sort, a name for the player screen. XI = starting line-up, B = bench.</span></div>
   ${tableHtml('squad', sq, [{h:'',v:p=>lu.xi.includes(p.id)?0:lu.bench.includes(p.id)?1:2,f:p=>lu.xi.includes(p.id)?'<b class="good">XI</b>':lu.bench.includes(p.id)?'<span class="warn">B</span>':''}].concat(SQCOLS))}`; }

// ---------- TACTICS ----------
const TAC_OPTS={mentality:['Very defensive','Defensive','Balanced','Attacking','All-out attack'],pressing:['Stand off','Balanced','High press'],width:['Narrow','Normal','Wide'],tempo:['Patient','Normal','Fast'],line:['Deep','Normal','High'],passing:['Short','Mixed','Direct']};
const TAC_HELP={mentality:'How far up the pitch the team plays and how readily it shoots.',pressing:'How many players close down the ball and how high.',width:'How wide the team spreads when it has the ball.',tempo:'How quickly players release the ball.',line:'Height of the back line.',passing:'Short keeps the ball, direct goes forward early.'};
function tactics(){
  const g=G(), u=C().me(); C().validateUserLineup(); const lu=u.lineup; const F=D.FORMATIONS[u.tac.formation];
  const dots=F.map((s,i)=>{ const p=g.players[lu.xi[i]]; const top=clamp(92-s[1]*118,4,92), left=clamp(s[2]*100,8,92); const d=u.duties[i]||'S';
    return `<div class="dot ${sel.slot===i?'sel':''}" data-slot="${i}" style="top:${top}%;left:${left}%">${p?esc(p.last):'<span class="bad">empty</span>'}<small>${s[0]} ${p?D.overall(p,s[0]):''} ${i>0?`<b data-duty="${i}" title="Duty: Defend / Support / Attack. Click to change">${d}</b>`:''}</small></div>`; }).join('');
  const slotPos = sel.slot!=null? F[sel.slot][0] : null;
  const sq=C().squad(u).slice().sort((a,b)=> slotPos? D.overall(b,slotPos)-D.overall(a,slotPos) : D.POSITIONS.indexOf(a.pos)-D.POSITIONS.indexOf(b.pos));
  const rows=sq.map(p=>{ const inXI=lu.xi.indexOf(p.id), inB=lu.bench.includes(p.id); return `<tr data-pick="${p.id}" class="${inXI>=0?'me':''}"><td>${inXI>=0?'<b class="good">XI</b>':inB?'<span class="warn">B</span>':''}</td><td>${posTag(p.pos)}</td><td>${pl(p)}</td><td class="n">${slotPos?ovrCell(p,slotPos):ovrCell(p)}</td><td>${bar(p.fit)}</td><td>${formCell(p)}</td><td>${status(p)}</td><td>${inXI<0?`<button class="small" data-bench="${p.id}">${inB?'Unbench':'Bench'}</button>`:''}</td></tr>`; }).join('');
  const sel_=(k)=>`<div class="form-row"><label title="${TAC_HELP[k]}">${k[0].toUpperCase()+k.slice(1)}</label><select data-tac="${k}">${TAC_OPTS[k].map((o,i)=>`<option value="${i+1}" ${u.tac[k]===i+1?'selected':''}>${o}</option>`).join('')}</select></div>`;
  return `<div class="flex"><div style="width:380px"><div class="form-row"><label>Formation</label><select data-tac="formation">${Object.keys(D.FORMATIONS).map(f=>`<option ${u.tac.formation===f?'selected':''}>${f}</option>`).join('')}</select><button class="small" data-a="best">Pick best XI</button></div>
     <div class="pitch-mini">${dots}</div><p class="muted">Click a shirt, then a player on the right to put him there (swaps if needed). The letter is his duty: D defend, S support, A attack. Bench: ${lu.bench.length}/9.</p>
     <h4>Team instructions</h4>${Object.keys(TAC_OPTS).map(sel_).join('')}
     <h4>Penalty taker</h4><select data-pen>${['<option value="">Auto (best finisher)</option>'].concat(lu.xi.map(id=>g.players[id]).filter(Boolean).map(p=>`<option value="${p.id}" ${u.penTaker===p.id?'selected':''}>${esc(p.last)}</option>`)).join('')}</select></div>
   <div class="grow"><h3>${sel.slot!=null?`Choose a player for ${F[sel.slot][0]} (sorted by rating there)`:'Squad'}</h3><div class="scroll" style="max-height:78vh"><table class="grid sel"><tr><th></th><th>Pos</th><th>Name</th><th class="n">${slotPos?slotPos+' rating':'Ovr'}</th><th>Fit</th><th>Form</th><th>Status</th><th></th></tr>${rows}</table></div></div></div>`;
}
binders.tactics=el=>{ const u=C().me(); const lu=u.lineup;
  el.querySelectorAll('[data-slot]').forEach(d=>d.onclick=e=>{ if(e.target.dataset.duty!==undefined) return; const i=+d.dataset.slot; sel.slot= sel.slot===i? null : i; render(); });
  el.querySelectorAll('[data-duty]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const i=+b.dataset.duty; const cyc={D:'S',S:'A',A:'D'}; u.duties[i]=cyc[u.duties[i]||'S']; C().save(); render(); });
  el.querySelectorAll('[data-pick]').forEach(r=>r.onclick=e=>{ if(e.target.closest('button')||e.target.closest('a')) return; if(sel.slot==null){ TR.UI.toast('Click a shirt on the pitch first'); return; }
    const pid=+r.dataset.pick; const p=G().players[pid]; const cur=lu.xi[sel.slot]; const at=lu.xi.indexOf(pid);
    if(at>=0){ lu.xi[at]=cur; } else { lu.bench=lu.bench.filter(x=>x!==pid); if(cur && lu.bench.length<9) lu.bench.push(cur); }
    lu.xi[sel.slot]=pid; sel.slot=null; C().save(); render(); });
  el.querySelectorAll('[data-bench]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const pid=+b.dataset.bench; if(lu.bench.includes(pid)) lu.bench=lu.bench.filter(x=>x!==pid); else if(lu.bench.length<9) lu.bench.push(pid); else TR.UI.toast('Bench is full (9)'); C().save(); render(); });
  el.querySelectorAll('[data-tac]').forEach(s=>s.onchange=()=>{ const k=s.dataset.tac; u.tac[k]= k==='formation'? s.value : +s.value; C().save(); render(); });
  const pen=el.querySelector('[data-pen]'); if(pen) pen.onchange=()=>{ u.penTaker= pen.value? +pen.value : null; C().save(); };
  const best=el.querySelector('[data-a=best]'); if(best) best.onclick=()=>{ u.lineup=TR.World.pickLineup(u,G().players); C().save(); render(); };
};

// ---------- TRAINING ----------
function training(){ const g=G(), u=C().me(); const sq=C().squad(u).sort((a,b)=>a.age-b.age);
  const opts=['','pac','acc','sta','str','pas','vis','sho','dri','tck','mrk','hea','cmp','gk'];
  return `<div class="flex"><div style="width:360px" class="card-p"><h3>Team training</h3>
   <div class="form-row"><label>Focus</label><select id="trF">${Object.keys(C().FOCUS).map(f=>`<option ${g.training.focus===f?'selected':''}>${f}</option>`).join('')}</select></div>
   <div class="form-row"><label>Intensity</label><select id="trI"><option value=1>Light</option><option value=2>Normal</option><option value=3>Heavy</option></select></div>
   <p class="muted">Heavier training speeds up development but players recover less fitness between matches and pick up more injuries. Facilities level ${u.facilities}/5 adds to recovery and growth.</p>
   <p class="muted">Young players with high potential grow fastest, especially when they play. Players decline from about 30, physically first.</p></div>
   <div class="grow"><h3>Individual focus</h3><table class="grid"><tr><th>Name</th><th>Pos</th><th>Age</th><th>Ovr</th><th>Since season start</th><th>Pot</th><th>Extra focus</th></tr>
   ${sq.map(p=>{ const d=D.overall(p)-(p.ovS||D.overall(p)); return `<tr><td>${pl(p)}</td><td>${posTag(p.pos)}</td><td>${p.age}</td><td>${ovrCell(p)}</td><td class="${d>0?'good':d<0?'bad':'muted'}">${d>0?'+':''}${d}</td><td>${potStars(p)}</td><td><select data-ind="${p.id}">${opts.map(k=>`<option value="${k}" ${(g.training.indiv[p.id]||'')===k?'selected':''}>${k?D.ATTR_NAMES[k]:'None'}</option>`).join('')}</select></td></tr>`; }).join('')}</table></div></div>`; }
binders.training=el=>{ const g=G(); el.querySelector('#trI').value=g.training.intensity; el.querySelector('#trF').onchange=e=>{ g.training.focus=e.target.value; C().save(); }; el.querySelector('#trI').onchange=e=>{ g.training.intensity=+e.target.value; C().save(); };
  el.querySelectorAll('[data-ind]').forEach(s=>s.onchange=()=>{ if(s.value) g.training.indiv[s.dataset.ind]=s.value; else delete g.training.indiv[s.dataset.ind]; C().save(); }); };

// ---------- FIXTURES ----------
function fixtures(){ const g=G(), u=C().me(); const fx=g.fixtures.filter(f=>f.h===u.id||f.a===u.id).sort((a,b)=>a.week-b.week||a.day-b.day);
  return `<h2>Fixtures and results ${g.year}/${(g.year+1)%100}</h2><table class="grid"><tr><th>Date</th><th>Competition</th><th></th><th>Opponent</th><th>Result</th><th></th></tr>${fx.map(f=>{ const mine=f.h===u.id; const o=C().club(mine?f.a:f.h); let res='', cls='';
    if(f.res){ const gf=mine?f.res.hs:f.res.as, ga=mine?f.res.as:f.res.hs; cls=gf>ga?'good':gf<ga?'bad':''; if(f.res.pens){ const pw=mine?f.res.pens.h>f.res.pens.a:f.res.pens.a>f.res.pens.h; cls=pw?'good':'bad'; } res=`<a href="#" data-fx="${f.id}" class="${cls}">${gf}-${ga}${f.res.pens?' (p)':''}</a>`; }
    return `<tr><td>${C().fmtDate(C().dateOf(f.week,f.day))}</td><td>${esc(compName(f))}</td><td>${mine?'H':'A'}</td><td>${kitSw(o)} ${cl(o.id)}</td><td>${res}</td><td class="muted">${f.res&&f.res.played?'played':''}</td></tr>`; }).join('')}</table>`; }

// ---------- TABLES ----------
function tables(){ const g=G(); const d=sub.div==null? C().me().div : sub.div; const t=C().table(d);
  const md = sub.md || (()=>{ const played=g.fixtures.filter(f=>f.comp==='L'&&f.div===d&&f.res); return played.length? Math.max(...played.map(f=>f.week)) : C().LEAGUE_START; })();
  const rs=g.fixtures.filter(f=>f.comp==='L'&&f.div===d&&f.week===md);
  return `<div class="tabs">${[0,1,2].map(i=>`<button class="${i===d?'on':''}" data-div="${i}">${DIVS()[i]}</button>`).join('')}</div>
   <div class="flex"><div class="grow"><table class="grid"><tr><th>#</th><th>Club</th><th class="n">P</th><th class="n">W</th><th class="n">D</th><th class="n">L</th><th class="n">GF</th><th class="n">GA</th><th class="n">GD</th><th class="n">Pts</th><th>Form</th></tr>
   ${t.map((r,i)=>{ const zone = (d>0&&i<2)?'border-left:3px solid #4fd17a':(d<2&&i>=t.length-2)?'border-left:3px solid #ff5a4d':''; return `<tr class="${r.id===g.userClubId?'me':''}"><td style="${zone}">${i+1}</td><td>${kitSw(C().club(r.id))} ${cl(r.id)}</td><td class="n">${r.p}</td><td class="n">${r.w}</td><td class="n">${r.d}</td><td class="n">${r.l}</td><td class="n">${r.gf}</td><td class="n">${r.ga}</td><td class="n">${r.gf-r.ga}</td><td class="n"><b>${r.pts}</b></td><td class="form">${r.form.slice(-5).map(x=>`<span class="f${x}">${x}</span>`).join('')}</td></tr>`; }).join('')}</table>
   <p class="muted">${d>0?'Top 2 promoted. ':''}${d<2?'Bottom 2 relegated.':''}</p></div>
   <div style="width:340px" class="card-p"><div class="form-row"><label style="min-width:60px">Round</label><select id="mdSel">${Array.from({length:30},(_,i)=>i+C().LEAGUE_START).map(w=>`<option value="${w}" ${w===md?'selected':''}>Matchday ${w-C().LEAGUE_START+1}</option>`).join('')}</select></div>
   <table class="grid">${rs.map(f=>`<tr><td>${esc(C().club(f.h).name)}</td><td>${f.res?`<a href="#" data-fx="${f.id}">${f.res.hs}-${f.res.as}</a>`:'v'}</td><td>${esc(C().club(f.a).name)}</td></tr>`).join('')}</table></div></div>`; }
binders.tables=el=>{ el.querySelectorAll('[data-div]').forEach(b=>b.onclick=()=>{ sub.div=+b.dataset.div; sub.md=null; render(); }); el.querySelector('#mdSel').onchange=e=>{ sub.md=+e.target.value; render(); }; };

// ---------- CUP ----------
function cup(){ const g=G(); let html=`<h2>Crown Cup ${g.year}/${(g.year+1)%100}</h2>${g.cup.winner?`<p>Winners: <b>${esc(C().club(g.cup.winner).name)}</b></p>`:''}`;
  for(let r=6;r>=1;r--){ const ties=g.fixtures.filter(f=>f.comp==='C'&&f.round===r); if(!ties.length) continue;
    html+=`<h3>${C().CUP_NAMES[r]} <span class="muted" style="font-size:12px">week ${C().CUP_WEEKS[r]}</span></h3><table class="grid" style="max-width:700px">${ties.map(f=>`<tr class="${f.h===g.userClubId||f.a===g.userClubId?'me':''}"><td>${esc(C().club(f.h).name)} <span class="muted">${['P','1','2'][C().club(f.h).div]}</span></td><td>${f.res?`<a href="#" data-fx="${f.id}">${f.res.hs}-${f.res.as}${f.res.pens?` (${f.res.pens.h}-${f.res.pens.a}p)`:''}</a>`:'v'}</td><td>${esc(C().club(f.a).name)} <span class="muted">${['P','1','2'][C().club(f.a).div]}</span></td></tr>`).join('')}</table>`; }
  return html+`<p class="muted">All 48 clubs enter. First and Second Division clubs play a preliminary round, then the Premier Division joins in the round of 32. Draws go to penalties. Final at the National Stadium.</p>`; }

// ---------- TRANSFERS ----------
function transfers(){ const g=G(); const tab=sub.tt||'search'; const tabs=[['search','Search'],['shortlist','Shortlist ('+g.shortlist.length+')'],['scouting','Scouting'],['offers','Offers'],['history','History']];
  let body='';
  if(tab==='search'){ const f=sub.filt||(sub.filt={pos:'',maxAge:'',minOvr:'',maxVal:'',div:'',free:false,listed:false,name:''});
    body=`<div class="flex" style="flex-wrap:wrap;gap:8px;margin-bottom:8px"><input id="fName" placeholder="Name" value="${esc(f.name)}" style="width:130px"><select id="fPos"><option value="">Any position</option>${D.POSITIONS.map(p=>`<option ${f.pos===p?'selected':''}>${p}</option>`).join('')}</select>
     <select id="fDiv"><option value="">Any division</option>${[0,1,2].map(d=>`<option value="${d}" ${f.div===String(d)?'selected':''}>${DIVS()[d]}</option>`).join('')}</select>
     <input id="fAge" type="number" placeholder="Max age" value="${f.maxAge}" style="width:90px"><input id="fOvr" type="number" placeholder="Min ovr" value="${f.minOvr}" style="width:90px"><input id="fVal" type="number" placeholder="Max value" value="${f.maxVal}" style="width:110px">
     <label><input type="checkbox" id="fFree" ${f.free?'checked':''}> Free agents</label><label><input type="checkbox" id="fList" ${f.listed?'checked':''}> Listed only</label><button class="primary" id="fGo">Search</button></div>`;
    const res=C().searchPlayers({pos:f.pos, maxAge:+f.maxAge||0, minOvr:+f.minOvr||0, maxVal:+f.maxVal||0, div:f.div, free:f.free, listed:f.listed, name:f.name, notClub:g.userClubId}).sort((a,b)=>D.overall(b)-D.overall(a)).slice(0,150);
    body+=playerList('tsearch',res); }
  if(tab==='shortlist') body=playerList('tshort', g.shortlist.map(id=>g.players[id]).filter(Boolean));
  if(tab==='scouting'){ body=`<div class="card-p" style="max-width:700px"><h3>Scouts (${g.scouting.assign.length}/4 busy)</h3>${g.scouting.assign.map(a=>`<div>${a.pid?`Watching ${pl(g.players[a.pid])}`:`Searching for ${a.pos}s${a.maxAge?` aged ${a.maxAge} or under`:''}`}: ${a.weeks} week${a.weeks>1?'s':''} left</div>`).join('')||'<p class="muted">All scouts available.</p>'}
     <h4 style="margin-top:10px">Send scouts to find</h4><div class="form-row"><select id="spPos">${D.POSITIONS.map(p=>`<option>${p}</option>`).join('')}</select><select id="spAge"><option value="">Any age</option><option value="21">21 or under</option><option value="24">24 or under</option><option value="29">29 or under</option></select><button class="primary" id="spGo">Start search</button></div>
     <p class="muted">Players you have not scouted show attribute ranges instead of exact numbers. Scout a player from his screen for a full report (2 weeks). Players in your own division are partly known.</p></div>`; }
  if(tab==='offers'){ const bids=g.inbox.filter(m=>m.bid); body=bids.length? `<table class="grid"><tr><th>Week</th><th>Player</th><th>Club</th><th>Fee</th><th>Status</th></tr>${bids.map(m=>`<tr><td>${m.season}/${(m.season+1)%100} wk ${m.week}</td><td>${g.players[m.bid.pid]?pl(g.players[m.bid.pid]):'-'}</td><td>${cl(m.bid.club)}</td><td>${fmtMoney(m.bid.fee)}</td><td>${m.bid.done?esc(m.bid.result||'closed'):`<a href="#" data-openmsg="${m.id}">Respond</a>`}</td></tr>`).join('')}</table>` : '<p class="muted">No offers for your players yet. Transfer-list a player to attract bids.</p>'; }
  if(tab==='history') body=`<table class="grid"><tr><th>When</th><th>Player</th><th>From</th><th>To</th><th class="n">Fee</th></tr>${g.transfers.slice(0,200).map(t=>`<tr class="${t.to===g.userClubId||t.from===g.userClubId?'me':''}"><td>${t.season}/${(t.season+1)%100} wk ${t.week}</td><td>${g.players[t.pid]?pl(g.players[t.pid]):esc(t.name)}</td><td>${t.from?esc(C().clubName(t.from)):'Free'}</td><td>${esc(C().clubName(t.to))}</td><td class="n">${t.loan?'Loan':t.fee?fmtMoney(t.fee):'Free'}</td></tr>`).join('')}</table>`;
  return `<div class="flex"><h2 class="grow">Transfers</h2><span class="${C().windowOpen()?'good':'muted'}">${C().windowOpen()?'Window open':'Window closed (opens weeks 1-5 and 20-23). Free agents can be signed any time.'}</span><span>Budget <b>${fmtMoney(g.fin.transferBudget)}</b></span></div>
   <div class="tabs">${tabs.map(t=>`<button class="${t[0]===tab?'on':''}" data-tt="${t[0]}">${t[1]}</button>`).join('')}</div>${body}`; }
function playerList(key, list){ return tableHtml(key, list, [{h:'Name',v:p=>p.last,f:pl},{h:'Pos',v:p=>D.POSITIONS.indexOf(p.pos),f:p=>posTag(p.pos)},{h:'Age',v:p=>p.age,f:p=>p.age,n:1},{h:'Club',v:p=>C().clubName(p.clubId),f:p=>cl(p.clubId)},{h:'Ovr',v:p=>D.overall(p),f:p=>ovrCell(p),n:1},{h:'Pot',v:p=>p.pot,f:potStars},{h:'Value',v:p=>D.valueOf(p),f:p=>fmtMoney(D.valueOf(p)),n:1},{h:'Wage',v:p=>p.wage,f:p=>fmtMoney(p.wage),n:1},{h:'Contract',v:p=>p.yrs,f:p=>p.clubId?p.yrs+' yr':'-',n:1},{h:'Known',v:p=>C().knowledge(p),f:p=>C().knowledge(p)+'%',n:1},{h:'',f:status}]); }
binders.transfers=el=>{ const g=G(); el.querySelectorAll('[data-tt]').forEach(b=>b.onclick=()=>{ sub.tt=b.dataset.tt; render(); });
  const go=el.querySelector('#fGo'); if(go) go.onclick=()=>{ sub.filt={name:el.querySelector('#fName').value, pos:el.querySelector('#fPos').value, div:el.querySelector('#fDiv').value, maxAge:el.querySelector('#fAge').value, minOvr:el.querySelector('#fOvr').value, maxVal:el.querySelector('#fVal').value, free:el.querySelector('#fFree').checked, listed:el.querySelector('#fList').checked}; render(); };
  const sp=el.querySelector('#spGo'); if(sp) sp.onclick=()=>{ const r=C().scoutPos(el.querySelector('#spPos').value, +el.querySelector('#spAge').value||0); TR.UI.toast(r.msg); C().save(); render(); };
  el.querySelectorAll('[data-openmsg]').forEach(a=>a.onclick=e=>{ e.preventDefault(); sub.msg=+a.dataset.openmsg; view='inbox'; render(); }); };

// ---------- FINANCES ----------
function finances(){ const g=G(), u=C().me(); const f=g.fin; const inc=f.inc, ex=f.exp; const ti=Object.values(inc).reduce((a,b)=>a+b,0), te=Object.values(ex).reduce((a,b)=>a+b,0);
  const hist=f.hist.slice(-10).reverse();
  return `<h2>Finances</h2><div class="kpi"><div><span>Balance</span><b>${fmtMoney(u.balance)}</b></div><div><span>Transfer budget</span><b>${fmtMoney(f.transferBudget)}</b></div><div><span>Wage bill / week</span><b>${fmtMoney(C().wageBill(u))}</b></div><div><span>Wage budget / week</span><b>${fmtMoney(f.wageBudget)}</b></div><div><span>Season result so far</span><b class="${ti-te>=0?'good':'bad'}">${fmtMoney(ti-te)}</b></div></div>
   <div class="cards" style="margin-top:12px"><div class="card-p"><h3>Income this season</h3><table class="grid"><tr><td>Gate receipts</td><td class="n">${fmtMoney(inc.gate)}</td></tr><tr><td>TV money</td><td class="n">${fmtMoney(inc.tv)}</td></tr><tr><td>Sponsorship</td><td class="n">${fmtMoney(inc.spons)}</td></tr><tr><td>Prize money</td><td class="n">${fmtMoney(inc.prize)}</td></tr><tr><td>Player sales</td><td class="n">${fmtMoney(inc.sales)}</td></tr><tr><td><b>Total</b></td><td class="n"><b>${fmtMoney(ti)}</b></td></tr></table></div>
   <div class="card-p"><h3>Spending this season</h3><table class="grid"><tr><td>Wages</td><td class="n">${fmtMoney(ex.wages)}</td></tr><tr><td>Transfer fees and pay-offs</td><td class="n">${fmtMoney(ex.fees)}</td></tr><tr><td>Scouting</td><td class="n">${fmtMoney(ex.scout)}</td></tr><tr><td>Facilities and academy</td><td class="n">${fmtMoney(ex.facil)}</td></tr><tr><td><b>Total</b></td><td class="n"><b>${fmtMoney(te)}</b></td></tr></table></div>
   <div class="card-p"><h3>Adjust budgets</h3><p class="muted">Move money between the transfer budget and the weekly wage budget (40 crowns of transfer budget = 1 crown a week in wages).</p><div class="form-row"><input type="number" id="mvAmt" value="100000" step="10000" style="width:140px"><button id="mvW">To wages</button><button id="mvT">To transfers</button></div></div>
   <div class="card-p"><h3>Balance, recent weeks</h3><table class="grid">${hist.map(h=>`<tr><td>${h.y}/${(h.y+1)%100} week ${h.w}</td><td class="n">${fmtMoney(h.bal)}</td></tr>`).join('')||'<tr><td class="muted">No history yet</td></tr>'}</table></div></div>
   <p class="muted">Ticket price ${f.ticket} cr, stadium capacity ${u.cap.toLocaleString()}. Home crowds grow with reputation and good form; cup ties bring extra prize money.</p>`; }
binders.finances=el=>{ const amt=()=>+el.querySelector('#mvAmt').value||0; el.querySelector('#mvW').onclick=()=>{ if(!C().moveBudget(true,amt())) TR.UI.toast('Not enough transfer budget'); C().save(); render(); }; el.querySelector('#mvT').onclick=()=>{ if(!C().moveBudget(false,amt())) TR.UI.toast('Wage budget would fall below the current wage bill'); C().save(); render(); }; };

// ---------- CLUB ----------
function clubView(){ const g=G(), u=C().me(); const m=g.manager;
  return `<h2>${kitSw(u)} ${esc(u.name)}</h2><div class="cards"><div class="card-p"><h3>Club</h3><p>${esc(u.nick)}, founded ${u.founded}. ${esc(u.stadium)} (${u.cap.toLocaleString()}). Reputation ${u.rep}/100.</p>
    <div class="form-row"><label>Training facilities</label><b>${u.facilities}/5</b><button class="small" data-up="facilities">Upgrade</button></div><div class="form-row"><label>Youth academy</label><b>${u.youth}/5</b><button class="small" data-up="youth">Upgrade</button></div><p class="muted">Upgrades need board approval (confidence 45%+) and money in the bank. Better facilities improve development and recovery; a better academy brings better youth intakes every March (week 30).</p></div>
   <div class="card-p"><h3>Manager: ${esc(m.name)}</h3><p>Matches ${m.games}: ${m.w} won, ${m.d} drawn, ${m.l} lost (${m.games?Math.round(m.w/m.games*100):0}% wins).</p><p>Clubs: ${m.clubs.map(id=>esc(C().clubName(id))).join(', ')}</p><h4>Honours</h4>${m.trophies.map(t=>`<div>&#127942; ${esc(t)}</div>`).join('')||'<p class="muted">None yet.</p>'}</div>
   <div class="card-p"><h3>Save</h3><p class="muted">The career autosaves to this browser every week. Export a copy to keep it safe or move it to another PC.</p><div class="m-actions" style="justify-content:flex-start;flex-wrap:wrap"><button data-s="save">Save now</button><button data-s="slots">Saved games</button><button data-s="export">Export save file</button><button data-s="import">Import save file</button><button class="danger" data-s="delete">Delete career</button></div><input type="file" id="impFile2" accept=".json" style="display:none"></div>
   ${g.sacked&&g.jobOffers?`<div class="card-p"><h3>Job offers</h3>${g.jobOffers.map(id=>`<div class="form-row">${esc(C().clubName(id))} (${DIVS()[C().club(id).div]}) <button class="small primary" data-job="${id}">Accept</button></div>`).join('')}</div>`:''}
   <div class="card-p"><h3>History</h3>${g.history.length?`<table class="grid"><tr><th>Season</th><th>Your finish</th><th>Champions</th><th>Cup</th></tr>${g.history.map(h=>`<tr><td>${h.season}/${(h.season+1)%100}</td><td>${C().ordinal(h.userPos)} (${DIVS()[h.userDiv]})</td><td>${esc(C().clubName(h.champions[0]))}</td><td>${h.cup?esc(C().clubName(h.cup)):'-'}</td></tr>`).join('')}</table>`:'<p class="muted">First season in progress.</p>'}</div></div>`; }
binders.club=el=>{ el.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{ const r=C().upgrade(b.dataset.up); TR.UI.toast(r.msg); C().save(); render(); });
  el.querySelectorAll('[data-job]').forEach(b=>b.onclick=()=>{ C().takeJob(+b.dataset.job); view='home'; render(); });
  el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{ const a=b.dataset.s; if(a==='save'){ C().save(); TR.UI.toast('Saved'); } if(a==='slots') TR.Store.slotsModal('career', ()=>{ view='home'; render(); }); if(a==='export') C().exportSave(); if(a==='import'){ const f=el.querySelector('#impFile2'); f.onchange=()=>{ const r=new FileReader(); r.onload=()=>{ try{ C().importSave(r.result); TR.UI.toast('Imported'); render(); }catch(e){ alert('Not a valid save file.'); } }; r.readAsText(f.files[0]); }; f.click(); }
    if(a==='delete' && confirm('Delete this career for good? Export it first if you might want it back.')){ C().deleteSave(); TR.UI.title(); } }); };

// ---------- STATS ----------
function stats(){ const g=G(); const d=sub.sdiv==null? C().me().div : sub.sdiv; const ps=Object.values(g.players).filter(p=>p.clubId && C().club(p.clubId).div===d && p.stats.apps>0);
  const top=(f,n)=>ps.slice().sort((a,b)=>f(b)-f(a)).slice(0,n);
  const list=(arr,f,lbl)=>`<table class="grid"><tr><th>Player</th><th>Club</th><th class="n">${lbl}</th><th class="n">Apps</th></tr>${arr.map(p=>`<tr class="${p.clubId===g.userClubId?'me':''}"><td>${pl(p)}</td><td>${esc(C().clubName(p.clubId))}</td><td class="n"><b>${f(p)}</b></td><td class="n">${p.stats.apps}</td></tr>`).join('')}</table>`;
  const avg=p=>p.stats.apps>=Math.max(3,Math.floor((g.week-C().LEAGUE_START)/3))?+(p.stats.ratSum/p.stats.apps).toFixed(2):0;
  return `<div class="tabs">${[0,1,2].map(i=>`<button class="${i===d?'on':''}" data-sdiv="${i}">${DIVS()[i]}</button>`).join('')}</div>
   <div class="cards"><div class="card-p"><h3>Top scorers</h3>${list(top(p=>p.stats.goals,12),p=>p.stats.goals,'Goals')}</div><div class="card-p"><h3>Assists</h3>${list(top(p=>p.stats.assists,12),p=>p.stats.assists,'Assists')}</div><div class="card-p"><h3>Average rating</h3>${list(top(avg,12),avg,'Avg')}</div><div class="card-p"><h3>Clean sheets</h3>${list(top(p=>p.pos==='GK'?p.stats.clean:0,8),p=>p.stats.clean,'CS')}</div>
   <div class="card-p"><h3>Past awards</h3>${g.history.map(h=>`<p><b>${h.season}/${(h.season+1)%100}</b><br>${h.awards.map(a=>`${DIVS()[a.div]}: top scorer ${a.top?esc(a.top.name)+' ('+a.top.goals+')':'-'}; player of the season ${a.pots?esc(a.pots.name):'-'}; young player ${a.young?esc(a.young.name):'-'}`).join('<br>')}</p>`).join('')||'<p class="muted">Awarded at the end of each season.</p>'}</div></div>`; }
binders.stats=el=>el.querySelectorAll('[data-sdiv]').forEach(b=>b.onclick=()=>{ sub.sdiv=+b.dataset.sdiv; render(); });

// ---------- PLAYER MODAL ----------
function playerModal(pid){
  const g=G(); const p=g.players[pid]; if(!p){ TR.UI.toast('That player has retired.'); return; } const u=C().me(); const mine=p.clubId===u.id; const k=C().knowledge(p);
  const groups=[['Physical',['pac','acc','sta','str']],['Technical',['pas','vis','sho','dri','hea']],['Defending / mental',['tck','mrk','cmp','gk']]];
  const posR=D.POSITIONS.map(pos=>`<span style="margin-right:8px">${posTag(pos)} ${ovrCell(p,pos)}</span>`).join('');
  const st=p.stats; const short=g.shortlist.includes(p.id);
  let actions='';
  if(mine){ actions=`<div class="m-actions" style="justify-content:flex-start;flex-wrap:wrap">${p.onLoanFrom?'<button data-pa="release">End loan early</button>':`<button data-pa="renew">Offer new contract</button><button data-pa="list">${p.listed?'Remove from transfer list':'Transfer list'}</button><button data-pa="loanlist">${p.loanList?'Remove from loan list':'Make available for loan'}</button><button class="danger" data-pa="release">Release (pay ${fmtMoney(Math.round(p.wage*52*p.yrs*0.5))})</button>`}</div>`; }
  else if(!p.clubId){ actions=`<div class="m-actions" style="justify-content:flex-start"><button class="primary" data-pa="free">Offer contract</button><button data-pa="short">${short?'Remove from shortlist':'Shortlist'}</button></div>`; }
  else { actions=`<div class="m-actions" style="justify-content:flex-start;flex-wrap:wrap"><button class="primary" data-pa="bid">Make transfer bid</button><button data-pa="loan">Ask about a loan</button><button data-pa="scout">Scout him</button><button data-pa="short">${short?'Remove from shortlist':'Shortlist'}</button></div>`; }
  const m=TR.UI.modal(`<div class="flex"><div class="grow"><h2>${p.num?p.num+'. ':''}${esc(p.first+' '+p.last)} ${posTag(p.pos)}</h2>
    <div class="muted">${p.age} years old, ${esc(p.nat)}, ${p.foot==='L'?'left':'right'}-footed, ${p.clubId?cl(p.clubId):'free agent'}${p.onLoanFrom?` (on loan from ${esc(C().clubName(p.onLoanFrom))})`:''}</div></div>
    <div class="kpi"><div><span>Overall</span><b>${ovrCell(p)}</b></div><div><span>Potential</span><b>${potStars(p)}</b></div><div><span>Value</span><b>${fmtMoney(D.valueOf(p))}</b></div><div><span>Wage</span><b>${fmtMoney(p.wage)}</b></div><div><span>Contract</span><b>${p.clubId?p.yrs+' yr':'-'}</b></div></div></div>
    ${k<100?`<p class="warn">Scouting knowledge ${k}%: numbers shown as ranges. Scout him for exact figures.</p>`:''}
    <div class="two" style="margin-top:10px"><div>${groups.map(gr=>`<h4>${gr[0]}</h4><div class="attrs">${gr[1].map(a=>`<div><span>${D.ATTR_NAMES[a]}</span>${attCell(p,a)}</div>`).join('')}</div>`).join('')}</div>
    <div><h4>Ratings by position</h4><div style="line-height:2">${posR}</div>
     <h4>Condition</h4><div class="form-row"><label>Fitness</label>${bar(p.fit)} ${p.fit}%</div><div class="form-row"><label>Morale</label>${bar(p.mor,p.mor>65?'#4fd17a':p.mor>40?'#ffcf3d':'#ff5a4d')} ${Math.round(p.mor)}</div><div class="form-row"><label>Form (last 5)</label>${p.form.map(r=>`<span class="att ${r>=7.2?'a4':r<6.3?'a1':'a3'}">${r.toFixed(1)}</span>`).join(' ')||'-'}</div><div>${status(p)}</div>
     <h4>This season</h4><p>${st.apps} apps, ${st.goals} goals, ${st.assists} assists${st.apps?`, average ${(st.ratSum/st.apps).toFixed(2)}`:''}${st.clean?`, ${st.clean} clean sheets`:''}${st.motm?`, ${st.motm}x player of the match`:''}. Career: ${p.career.apps} apps, ${p.career.goals} goals.</p>
     ${p.hist&&p.hist.length?`<h4>History</h4><table class="grid">${p.hist.slice().reverse().map(h=>`<tr><td>${h.s}/${(h.s+1)%100}</td><td>${esc(C().clubName(h.c))}</td><td class="n">${h.apps} apps</td><td class="n">${h.g} gls</td><td class="n">${h.r}</td></tr>`).join('')}</table>`:''}</div></div>
    ${actions}<div id="pForm"></div>`);
  bindCommon(m.el);
  const form=m.el.querySelector('#pForm'); const done=r=>{ TR.UI.toast(r.msg); C().save(); if(r.ok){ m.close(); render(); } };
  const termsForm=(fee)=>{ const dem=C().wageDemand(p,u); form.innerHTML=`<div class="card-p" style="margin-top:10px"><h3>Personal terms</h3><p class="muted">${esc(p.last)} is looking for around ${fmtMoney(dem)} a week. Wage room: ${fmtMoney(g.fin.wageBudget-C().wageBill(u))}/wk.</p><div class="form-row"><label>Weekly wage</label><input type="number" id="tW" value="${dem}" step="50"></div><div class="form-row"><label>Years</label><select id="tY"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></div><button class="primary" id="tGo">Offer terms</button></div>`;
    form.querySelector('#tGo').onclick=()=>{ const w=+form.querySelector('#tW').value, y=+form.querySelector('#tY').value; if(fee==null){ done(C().signFree(p.id,w,y)); return; } const r=C().personalTerms(p.id,w,y); if(!r.ok){ TR.UI.toast(r.msg); return; } C().completeTransfer(p.id,u.id,fee,w,y,0); done({ok:true,msg:`${p.first} ${p.last} signs for ${fmtMoney(fee)}!`}); }; };
  m.el.querySelectorAll('[data-pa]').forEach(b=>b.onclick=()=>{ const a=b.dataset.pa;
    if(a==='short'){ if(short) g.shortlist=g.shortlist.filter(x=>x!==p.id); else g.shortlist.push(p.id); C().save(); m.close(); render(); playerModal(pid); }
    if(a==='scout') done(C().scout(p.id));
    if(a==='list'){ p.listed=!p.listed; if(p.listed) p.mor=clamp(p.mor-8,5,100); C().save(); m.close(); render(); }
    if(a==='loanlist'){ p.loanList=!p.loanList; C().save(); m.close(); render(); }
    if(a==='release'){ if(confirm(p.onLoanFrom?'Send him back to his club?':`Release ${p.last}? You pay half his remaining contract.`)) done(C().releasePlayer(p.id)); }
    if(a==='free') termsForm(null);
    if(a==='renew'){ const dem=Math.round(D.wageFor(p)*1.05/10)*10; form.innerHTML=`<div class="card-p" style="margin-top:10px"><h3>New contract</h3><div class="form-row"><label>Weekly wage</label><input type="number" id="rW" value="${Math.max(p.wage,dem)}" step="50"></div><div class="form-row"><label>Years</label><select id="rY"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></div><button class="primary" id="rGo">Offer</button></div>`;
      form.querySelector('#rGo').onclick=()=>done(C().renewContract(p.id,+form.querySelector('#rW').value,+form.querySelector('#rY').value)); }
    if(a==='bid'){ const ask=Math.round(D.valueOf(p)/5000)*5000; form.innerHTML=`<div class="card-p" style="margin-top:10px"><h3>Transfer bid</h3><p class="muted">Estimated value ${fmtMoney(D.valueOf(p))}. Your budget ${fmtMoney(g.fin.transferBudget)}.</p><div class="form-row"><label>Fee</label><input type="number" id="bF" value="${ask}" step="5000"></div><button class="primary" id="bGo">Submit bid</button></div>`;
      form.querySelector('#bGo').onclick=()=>{ const fee=+form.querySelector('#bF').value; const r=C().makeBid(p.id,fee); TR.UI.toast(r.msg); if(r.accepted) termsForm(fee); else if(r.counter){ form.querySelector('#bF').value=r.counter; } }; }
    if(a==='loan'){ form.innerHTML=`<div class="card-p" style="margin-top:10px"><h3>Loan until end of season</h3><div class="form-row"><label>You pay of his wage</label><select id="lP"><option>25</option><option selected>50</option><option>75</option><option>100</option></select> %</div><button class="primary" id="lGo">Ask</button></div>`;
      form.querySelector('#lGo').onclick=()=>{ const r=C().loanRequest(p.id,+form.querySelector('#lP').value); if(r.counter) form.querySelector('#lP').value=r.counter; done(r); }; }
  });
}
function clubModal(cid){ const g=G(); const c=C().club(cid); const sq=C().squad(c).sort((a,b)=>D.POSITIONS.indexOf(a.pos)-D.POSITIONS.indexOf(b.pos));
  const m=TR.UI.modal(`<h2>${kitSw(c)} ${esc(c.name)}</h2><p class="muted">${DIVS()[c.div]}, ${C().ordinal(C().position(c.id))}. ${esc(c.nick)}, ${esc(c.stadium)} (${c.cap.toLocaleString()}). Reputation ${c.rep}. Usual formation ${c.tac.formation}. Squad strength ${Math.round(TR.World.clubStrength(c,g.players))}.</p>${playerList('club'+cid, sq)}`); bindCommon(m.el);
  m.el.querySelectorAll('table[data-sort] th').forEach(th=>th.onclick=()=>{ const key=th.closest('table').dataset.sort, col=+th.dataset.col; const cur=sortKey[key]; sortKey[key]={col,dir:cur&&cur.col===col?-cur.dir:-1}; m.close(); clubModal(cid); }); }
function seasonModal(){ const g=G(); const h=g.history[0]; if(!h) return; const m=TR.UI.modal(`<h2>Season ${h.season}/${(h.season+1)%100} complete</h2><p>${esc(h.verdict)}</p><p><b>Champions:</b> ${h.champions.map((id,d)=>`${DIVS()[d]}: ${esc(C().clubName(id))}`).join('; ')}<br><b>Crown Cup:</b> ${h.cup?esc(C().clubName(h.cup)):'-'}</p>
   <p><b>Promoted:</b> ${h.promoted.map(a=>a.map(id=>esc(C().clubName(id))).join(', ')).join(' | ')}<br><b>Relegated:</b> ${h.relegated.map(a=>a.map(id=>esc(C().clubName(id))).join(', ')).join(' | ')}</p>
   <h4>Awards</h4>${h.awards.map(a=>`<div>${DIVS()[a.div]}: top scorer ${a.top?esc(a.top.name)+' ('+a.top.goals+')':'-'}, player of the season ${a.pots?esc(a.pots.name)+' ('+a.pots.avg+')':'-'}, young player ${a.young?esc(a.young.name):'-'}</div>`).join('')}
   <p class="muted">Players have aged a year, contracts have run down and the new season's fixtures are out. Check the inbox.</p>`); }
function sackedModal(){ const g=G(); const m=TR.UI.modal(`<h2>Sacked</h2><p>The board has let you go.</p>${g.jobOffers&&g.jobOffers.length?`<p>These clubs want to talk:</p>${g.jobOffers.map(id=>`<div class="form-row">${esc(C().clubName(id))} (${DIVS()[C().club(id).div]}) <button class="small primary" data-job="${id}">Take the job</button></div>`).join('')}`:'<p>No offers have come in.</p>'}<div class="m-actions"><button data-a="title">Back to title</button></div>`);
  m.el.querySelectorAll('[data-job]').forEach(b=>b.onclick=()=>{ C().takeJob(+b.dataset.job); m.close(); view='home'; render(); }); m.el.querySelector('[data-a=title]').onclick=()=>{ m.close(); TR.UI.title(); }; }

// ---------- NEW CAREER ----------
function newCareer(){
  if(C().hasSave() && !confirm('Starting a new career replaces the one saved in this browser. Continue?')) return;
  const W=TR.World.generate(20261126);
  const rows=d=>W.clubs.filter(c=>c.div===d).map(c=>({c,s:TR.World.clubStrength(c,W.players)})).sort((a,b)=>b.s-a.s);
  const m=TR.UI.modal(`<h2>New career</h2><div class="form-row"><label>Your name</label><input id="ncName" value="${esc(TR.Settings.mgr||'')}" placeholder="Manager name"></div>
   <div class="form-row"><label>Difficulty</label><select id="ncDiff"><option value=0>Amateur</option><option value=1 selected>Pro</option><option value=2>World Class</option></select><span class="muted">Affects the AI in played matches.</span></div>
   <div class="tabs">${[0,1,2].map(d=>`<button data-ncd="${d}" class="${d===0?'on':''}">${TR.World.DIV_NAMES[d]}</button>`).join('')}</div><div id="ncList" class="scroll"></div>
   <div class="m-actions"><button class="primary" id="ncGo" disabled>Start career</button></div>`);
  let chosen=null;
  const list=d=>{ m.el.querySelector('#ncList').innerHTML=`<table class="grid sel"><tr><th>Club</th><th>Nickname</th><th class="n">Strength</th><th class="n">Rep</th><th class="n">Balance</th><th>Stadium</th><th>Challenge</th></tr>${rows(d).map((r,i)=>`<tr data-nc="${r.c.id}" class="${chosen===r.c.id?'on':''}"><td>${kitSw(r.c)} ${esc(r.c.name)}</td><td class="muted">${esc(r.c.nick)}</td><td class="n">${Math.round(r.s)}</td><td class="n">${r.c.rep}</td><td class="n">${fmtMoney(r.c.balance)}</td><td>${esc(r.c.stadium)}</td><td>${i<3?(d===0?'Title favourite':'Promotion favourite'):i<8?'Mid-table':'Underdog'}</td></tr>`).join('')}</table>`;
    m.el.querySelectorAll('[data-nc]').forEach(r=>r.onclick=()=>{ chosen=+r.dataset.nc; m.el.querySelectorAll('[data-nc]').forEach(x=>x.classList.toggle('on',+x.dataset.nc===chosen)); m.el.querySelector('#ncGo').disabled=false; }); };
  list(0); m.el.querySelectorAll('[data-ncd]').forEach(b=>b.onclick=()=>{ m.el.querySelectorAll('[data-ncd]').forEach(x=>x.classList.remove('on')); b.classList.add('on'); list(+b.dataset.ncd); });
  m.el.querySelector('#ncGo').onclick=()=>{ const name=m.el.querySelector('#ncName').value.trim()||'The Gaffer'; TR.Settings.mgr=name; TR.Settings.difficulty=+m.el.querySelector('#ncDiff').value; TR.saveSettings();
    C().newCareer({clubId:chosen, name, difficulty:TR.Settings.difficulty}); m.close(); view='home'; sub={}; show(); };
}
function load(){ try{ C().load(); }catch(e){ alert('The saved career could not be loaded.'); return; } view='home'; sub={}; show(); if(G().sacked) sackedModal(); }
TR.CareerUI={show, render, newCareer, load, playerModal, matchdayModal, resultModal, get view(){ return view; }, setView(v){ view=v; sub={}; }};
})();
