// ---------- career.js : career state, calendar, fixtures, cup, transfers, finances, youth, board, seasons ----------
'use strict';
(function(){
const {R,clamp,fmtMoney}=TR; const D=TR.Data, Wd=TR.World;
const KEY='tr_career_v1';
let G=null;
const STATE_VERSION=3; // 2 = v1/v2 single+perspective model, 3 = multi-manager (ready/away/isHost/hvh/commands)
const CUP_WEEKS={1:9,2:13,3:18,4:23,5:28,6:36}; // round -> week (1 prelim,2 R32,3 R16,4 QF,5 SF,6 Final)
const CUP_NAMES={1:'Preliminary round',2:'Round of 32',3:'Round of 16',4:'Quarter-final',5:'Semi-final',6:'Final'};
const LEAGUE_START=6, SEASON_WEEKS=37;
const WINDOWS=[[1,5],[20,23]];
const INJ=['hamstring strain','twisted ankle','calf strain','knee ligament damage','groin strain','bruised ribs','thigh strain','concussion','back spasm','broken toe','shoulder knock','torn hamstring'];

// ---------- helpers ----------
const club=id=>G.clubs.find(c=>c.id===id);
const P=id=>G.players[id];
const me=()=>club(G.userClubId);
function dateOf(week, day){ // day 0=Mon..6=Sun; season starts Mon 6 Jul of G.year
  const d=new Date(Date.UTC(G.year,6,6)); d.setUTCDate(d.getUTCDate()+(week-1)*7+(day||0)); return d; }
function fmtDate(d){ return d.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}); }
function windowOpen(){ return WINDOWS.some(w=>G.week>=w[0]&&G.week<=w[1]); }
function squad(c){ return c.squad.map(id=>G.players[id]).filter(Boolean); }
function wageBill(c){ return squad(c).reduce((s,p)=>s+(p.onLoanFrom&&p.loanWagePct!=null? p.wage*p.loanWagePct/100 : p.wage),0); }
function say(subj, body, opts){ const m=Object.assign({id:TR.uid(), week:G.week, season:G.year, subj, body, read:false, from:'Club secretary'}, opts||{}); G.inbox.unshift(m); if(G.inbox.length>250) G.inbox.length=250; return m; }
function news(txt){ G.news.unshift({week:G.week, season:G.year, txt}); if(G.news.length>120) G.news.length=120; }

// ---------- humans (multi-manager) ----------
// Per-human fields live in G.humans[hid]. The perspective human (G.persp) also has them loaded into the legacy
// top-level fields (G.userClubId, G.fin, ...) which share references with the record; syncPersp() writes back
// any top-level reassignments (G.fin = {...}, G.sacked = true, ...).
const LEG={userClubId:'clubId', manager:'manager', fin:'fin', board:'board', scouting:'scouting', inbox:'inbox', shortlist:'shortlist', training:'training', sacked:'sacked', jobOffers:'jobOffers'};
function syncPersp(){ if(!G||!G.humans||!G.persp||!G.humans[G.persp]) return; const h=G.humans[G.persp]; for(const k in LEG) h[LEG[k]]=G[k]===undefined?null:G[k]; }
function loadPersp(hid){ const h=G.humans[hid]; for(const k in LEG) G[k]=h[LEG[k]]; G.persp=hid; }
function setPerspective(hid){ if(!G||!G.humans||!G.humans[hid]) throw new Error('unknown human '+hid); if(hid===G.persp) return G; syncPersp(); loadPersp(hid); return G; }
function withHuman(hid, fn){ if(!G.humans[hid]) return undefined; if(hid===G.persp) return fn(); const prev=G.persp; setPerspective(hid); try{ return fn(); } finally { if(G.humans[prev]) setPerspective(prev); } }
function hv(hid,k){ return hid===G.persp? G[k] : G.humans[hid][LEG[k]]; }
function humanIds(){ return G&&G.humans? Object.keys(G.humans) : []; }
function activeHumans(){ return humanIds().filter(h=>!hv(h,'sacked')); }
function humanOf(cid){ if(cid==null||!G||!G.humans) return null; for(const h in G.humans){ if(hv(h,'userClubId')===cid && !hv(h,'sacked')) return h; } return null; }
function humanClubIds(){ return activeHumans().map(h=>hv(h,'userClubId')); }
function humanMap(){ const m={}; for(const h of activeHumans()) m[hv(h,'userClubId')]=h; return m; }
function freeClubs(){ const hc=new Set(humanClubIds()); return G.clubs.filter(c=>!hc.has(c.id)).map(c=>c.id); }
function human(hid){ syncPersp(); return G.humans[hid||G.persp]||null; }
function sayTo(hid, subj, body, opts){ if(!hid||!G.humans[hid]) return null; return withHuman(hid, ()=>say(subj, body, opts)); }
function feed(txt, hid){ if(!G.feed) G.feed=[]; G.feed.unshift({week:G.week, season:G.year, txt, hid:hid||null}); if(G.feed.length>200) G.feed.length=200; }
function mgrName(hid){ const h=G.humans[hid]||(G.retired&&G.retired[hid]); return h? (h.name||'A manager') : 'A manager'; }

// ---------- new career ----------
function humanBase(hid, name, isHost){ return {hid, name:name||'The Gaffer', ready:false, away:false, awayWeeks:0, joinedWeek:G?G.week:1, isHost:!!isHost}; }
function newCareer(o){
  const W=Wd.generate(o.seed||20261126); const hid=o.hid||'local';
  G={ v:STATE_VERSION, version:STATE_VERSION, year:2026, week:1, stage:'mid', userClubId:o.clubId, manager:{name:o.name||'The Gaffer', joined:2026, rep:o.mrep||40, games:0, w:0,d:0,l:0, trophies:[], clubs:[o.clubId]},
    clubs:W.clubs, players:W.players, free:W.free, fixtures:[], cup:{round:0, alive:[], ties:[]}, inbox:[], news:[], history:[], transfers:[],
    training:{focus:'balanced', intensity:2, indiv:{}}, scouting:{known:{}, assign:[], budget:0, reports:[]}, shortlist:[], fin:null, board:null, difficulty:o.difficulty==null?1:o.difficulty, halfLen:o.halfLen||240, sacked:false, jobOffers:null, uid:0, settings:{},
    humans:{}, persp:hid, retired:{}, offers:[], feed:[], mp:!!o.mp, pendingDay:null };
  G.humans[hid]=humanBase(hid, o.name||'The Gaffer', true);
  for(const c of G.clubs){ c.lineup=null; c.duties=new Array(11).fill('S'); c.points=0; }
  for(const p of Object.values(G.players)) initStats(p);
  const u=me(); u.lineup=Wd.pickLineup(u,G.players);
  setupSeason(true);
  welcomeMsg();
  syncPersp(); if(G.mp) feed(`${G.manager.name} takes charge of ${u.name}.`, hid);
  save(); return G;
}
function welcomeMsg(){ const u=me();
  say(`Welcome to ${u.name}`, `<p>The board of ${u.name} welcomes you as the new manager.</p><p>${u.name} play at ${u.stadium} (capacity ${u.cap.toLocaleString()}). The club was founded in ${u.founded} and are known as ${u.nick}.</p><p><b>Board expectation:</b> ${G.board.expectText}.</p><p>Your transfer budget is <b>${fmtMoney(G.fin.transferBudget)}</b> and the weekly wage budget is <b>${fmtMoney(G.fin.wageBudget)}</b>. The transfer window is open until the end of pre-season (week 5) and again in January.</p><p>Set your tactics, check the squad and press <b>Continue</b> to move through the season. On match days you can play the game yourself, watch it, or quick-sim it.</p>`, {from:'Chairman'}); }
function initStats(p){ p.stats={apps:0,goals:0,assists:0,ratSum:0,clean:0,yel:0,red:0,motm:0,mins:0}; if(!p.career) p.career={apps:0,goals:0}; if(!p.form) p.form=[]; if(p.fit==null) p.fit=100; if(p.susp==null) p.susp=0; }

// ---------- season setup ----------
function roundRobin(ids){ const n=ids.length; const arr=ids.slice(); const rounds=[];
  for(let r=0;r<n-1;r++){ const pairs=[]; for(let i=0;i<n/2;i++){ const a=arr[i], b=arr[n-1-i]; pairs.push(r%2===0? [a,b]:[b,a]); } rounds.push(pairs); arr.splice(1,0,arr.pop()); }
  return rounds; }
function setupSeason(first){
  G.fixtures=[]; G.week=1; G.stage='mid';
  for(let d=0;d<3;d++){
    const ids=R.shuffle(G.clubs.filter(c=>c.div===d).map(c=>c.id));
    const rr=roundRobin(ids); const all=rr.concat(rr.map(r=>r.map(([a,b])=>[b,a])));
    all.forEach((pairs,i)=>pairs.forEach(([h,a])=>G.fixtures.push({id:TR.uid(), week:LEAGUE_START+i, day:5, comp:'L', div:d, h, a, res:null})));
  }
  // cup prelim: div 1 + 2
  const lower=R.shuffle(G.clubs.filter(c=>c.div>0).map(c=>c.id));
  G.cup={round:1, alive:G.clubs.map(c=>c.id), ties:[], winners:[], log:{}};
  for(let i=0;i<lower.length;i+=2) G.fixtures.push({id:TR.uid(), week:CUP_WEEKS[1], day:2, comp:'C', round:1, h:lower[i], a:lower[i+1], res:null});
  // board + finances, per human
  for(const hid of activeHumans()) withHuman(hid, ()=>setupHumanSeason(first));
  const hm=humanMap();
  for(const c of G.clubs){ if(!hm[c.id]) c.tac.formation = c.tac.formation||'4-4-2'; c.form=[]; }
  for(const p of Object.values(G.players)) p.ovS=D.overall(p);
}
// board expectation, budgets and squad knowledge for the current perspective human (also used when a human joins mid-season)
function setupHumanSeason(first){
  const u=me();
  const divClubs=G.clubs.filter(c=>c.div===u.div).map(c=>({c, s:Wd.clubStrength(c,G.players)})).sort((a,b)=>b.s-a.s);
  const rank=divClubs.findIndex(x=>x.c===u)+1;
  let target, expectText;
  if(u.div===0){ if(rank<=2){target=2;expectText='Challenge for the Premier Division title (top 2)';} else if(rank<=6){target=6;expectText='Finish in the top half (top 6)';} else if(rank<=11){target=11;expectText='A comfortable mid-table finish (11th or better)';} else {target=14;expectText='Avoid relegation (14th or better)';} }
  else { if(rank<=3){target=2;expectText='Win promotion (top 2)';} else if(rank<=7){target=6;expectText='Push for promotion (top 6)';} else if(rank<=12){target=11;expectText='Mid-table (11th or better)';} else {target=14;expectText='Avoid relegation (14th or better)';} }
  const prevConf = G.board? G.board.conf : 60;
  G.board={target, expectText, conf: first?60: clamp(prevConf*0.5+35,30,80), predicted:rank, warned:false};
  const bill=wageBill(u);
  const prevSeasonFin = G.fin;
  G.fin={ transferBudget: Math.max(0, Math.round(u.balance*(first?0.35:0.4)/10000)*10000), wageBudget: Math.round(bill*1.08/100)*100, inc:{gate:0,tv:0,spons:0,prize:0,sales:0}, exp:{wages:0,fees:0,scout:0,facil:0}, hist: [] , ticket:[6,9,14][2-u.div] };
  if(prevSeasonFin && prevSeasonFin.hist) G.fin.hist = prevSeasonFin.hist.slice(-60);
  // knowledge: own squad full
  for(const id of u.squad) G.scouting.known[id]=100;
}
// ---------- standings ----------
function table(div){
  const rows={}; for(const c of G.clubs.filter(c=>c.div===div)) rows[c.id]={id:c.id,p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  for(const f of G.fixtures){ if(f.comp!=='L'||f.div!==div||!f.res) continue; const h=rows[f.h], a=rows[f.a]; if(!h||!a) continue; const {hs,as}=f.res;
    h.p++; a.p++; h.gf+=hs; h.ga+=as; a.gf+=as; a.ga+=hs;
    if(hs>as){ h.w++; a.l++; h.pts+=3; h.form.push('W'); a.form.push('L'); } else if(hs<as){ a.w++; h.l++; a.pts+=3; h.form.push('L'); a.form.push('W'); } else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('D'); a.form.push('D'); } }
  return Object.values(rows).sort((x,y)=> y.pts-x.pts || (y.gf-y.ga)-(x.gf-x.ga) || y.gf-x.gf || club(x.id).name.localeCompare(club(y.id).name));
}
function position(cid){ const c=club(cid); return table(c.div).findIndex(r=>r.id===cid)+1; }

// ---------- lineups ----------
function validateUserLineup(){
  const u=me(); if(!u.lineup){ u.lineup=Wd.pickLineup(u,G.players); return []; }
  const issues=[]; const avail=p=>p && p.clubId===u.id && !p.inj && !(p.susp>0);
  u.lineup.xi = u.lineup.xi.map(id=> (G.players[id] && G.players[id].clubId===u.id)? id : null);
  u.lineup.xi.forEach((id,i)=>{ const p=G.players[id]; if(!p) issues.push({slot:i, msg:'Empty slot'}); else if(!avail(p)) issues.push({slot:i, pid:id, msg:`${p.last} is ${p.inj?'injured':'suspended'}`}); });
  u.lineup.bench = u.lineup.bench.filter(id=>avail(G.players[id]) && !u.lineup.xi.includes(id));
  return issues;
}
function autoFixLineup(){ const u=me(); const F=D.FORMATIONS[u.tac.formation]; const used=new Set(u.lineup.xi.filter(id=>{const p=G.players[id]; return p&&p.clubId===u.id&&!p.inj&&!(p.susp>0);}));
  u.lineup.xi=u.lineup.xi.map((id,i)=>{ const p=G.players[id]; if(p&&p.clubId===u.id&&!p.inj&&!(p.susp>0)) return id; const pos=F[i][0];
    const cand=squad(u).filter(q=>!used.has(q.id)&&!q.inj&&!(q.susp>0)&&((pos==='GK')===(q.pos==='GK'))).sort((a,b)=>D.overall(b,pos)-D.overall(a,pos))[0]; if(cand){ used.add(cand.id); u.lineup.bench=u.lineup.bench.filter(x=>x!==cand.id); return cand.id; } return null; });
  const bench=squad(u).filter(q=>!used.has(q.id)&&!q.inj&&!(q.susp>0)&&!u.lineup.bench.includes(q.id)).sort((a,b)=>D.overall(b)-D.overall(a));
  while(u.lineup.bench.length<9 && bench.length) u.lineup.bench.push(bench.shift().id);
}
function lineupFor(c){ const hid=humanOf(c.id); if(hid) return withHuman(hid, ()=>{ validateUserLineup(); autoFixLineup(); return {xi:c.lineup.xi.filter(Boolean), bench:c.lineup.bench.slice(0,9)}; }); return Wd.pickLineup(c,G.players); }
function aiTactics(c, oppC){ // light adaptation
  const t=Object.assign({},c.tac); if(!oppC) return t; const s1=Wd.clubStrength(c,G.players), s2=Wd.clubStrength(oppC,G.players);
  if(s1-s2>4) t.mentality=Math.min(5,c.tac.mentality+1); else if(s2-s1>4) t.mentality=Math.max(1,c.tac.mentality-1); return t; }

// ---------- advancing ----------
function nextUserFixture(){ return G.fixtures.filter(f=>!f.res && (f.h===G.userClubId||f.a===G.userClubId)).sort((a,b)=>a.week-b.week||a.day-b.day)[0]; }
function markHvh(){ for(const f of G.fixtures) if(f.week===G.week){ const v=!!(humanOf(f.h)&&humanOf(f.a)); if(v) f.hvh=true; else delete f.hvh; } }
function resetReady(){ for(const hid of humanIds()) G.humans[hid].ready=false; }
// ---------- ready / continue gating ----------
function waitingFor(){ return activeHumans().filter(h=>!G.humans[h].away && !G.humans[h].ready); }
function canAdvance(){ return waitingFor().length===0; }
// the multi-manager continue: blocked until everybody (not away) is ready, unless forced by the host
function tryAdvance(o){ o=o||{}; if(!o.force && !canAdvance()) return {waiting:true, waitingFor:waitingFor()}; return advance(); }
function setReady(hid, on){ const h=G.humans[hid]; if(!h) return false; h.ready=on!==false; return true; }
function fixturesThisWeek(){ return G.fixtures.filter(f=>f.week===G.week); }
function dayFixtures(day){ return fixturesThisWeek().filter(f=>f.day===day); }
function stageDay(){ return G.stage==='mid'? 2 : G.stage==='wkd'? 5 : null; }
function isHumanFx(f){ return !!(humanOf(f.h)||humanOf(f.a)); }
function needsHumanPlay(f){ return [f.h,f.a].some(cid=>{ const h=humanOf(cid); return h && !G.humans[h].away; }); }
function pendingHuman(day){ return dayFixtures(day).filter(f=>!f.res && isHumanFx(f)); }
function simHolidayFixtures(day){ for(const f of dayFixtures(day)) if(!f.res && isHumanFx(f) && !needsHumanPlay(f)) playSim(f); }
function persFx(list){ return list.find(f=>humanOf(f.h)===G.persp||humanOf(f.a)===G.persp)||null; }
// sim every remaining fixture of the day, handle the cup round, move the stage on
function completeDay(day){
  for(const f of dayFixtures(day)) if(!f.res) playSim(f);
  const cupF=dayFixtures(day).find(f=>f.comp==='C');
  if(day===2 && cupF) afterCupRound(cupF.round);
  G.stage = day===2? 'wkd' : 'end'; G.pendingDay=null;
}
// advance until a day with a human fixture or the end of one week.
// returns {matchday:<perspective human's fixture or null>, matchdays:[all unplayed fixtures that day involving a human]} or {week:true} / {seasonEnd:true} / {sacked:true}
function advance(){
  if(G.sacked && !G.mp && humanIds().length<=1) return {sacked:true};
  for(let guard=0; guard<4; guard++){
    const day=stageDay();
    if(day){
      markHvh();
      simHolidayFixtures(day);
      const pend=pendingHuman(day);
      if(pend.length){ G.pendingDay={week:G.week, day}; return {matchday:persFx(pend), matchdays:pend}; }
      completeDay(day);
      continue;
    }
    if(G.stage==='end'){
      // cup final played at weekend of week 36 handled as day 5 cup fixture
      const cupW = fixturesThisWeek().filter(f=>f.comp==='C' && f.day===5);
      if(cupW.length && cupW.every(f=>f.res)) afterCupRound(cupW[0].round);
      weekly(); resetReady();
      if(G.week>=SEASON_WEEKS){ seasonEnd(); save(); return {seasonEnd:true}; }
      G.week++; G.stage='mid'; save(); return {week:true};
    }
  }
  return {week:true};
}
function fxById(f){ const id=f&&typeof f==='object'? f.id : f; return G.fixtures.find(x=>x.id===id)||null; }
// apply the result of one human fixture; completes the day when every human fixture of the day has a result
function finishHumanMatch(f, res){
  f=fxById(f); if(!f) return {ok:false, msg:'Unknown fixture.'};
  if(f.res) return {ok:false, msg:'That match has already been played.', dayComplete:dayComplete()};
  applyResult(f, res);
  let done=false;
  if(f.week===G.week && stageDay()===f.day){ simHolidayFixtures(f.day); if(!pendingHuman(f.day).length){ completeDay(f.day); done=true; } }
  save(); return {ok:true, dayComplete:done};
}
function finishUserMatch(f, res){ return finishHumanMatch(f, res); }
function dayComplete(){ return !G.pendingDay; }
// quick-sim a human fixture with both clubs' saved line-ups/tactics, then finish it like a played match
function simHumanMatch(f){
  f=fxById(f); if(!f||f.res) return {ok:false, msg:'Nothing to sim.'};
  const h=club(f.h), a=club(f.a); const res=TR.Sim.simulate(simTeam(h,a), simTeam(a,h), {needWinner:f.comp==='C', neutral:f.comp==='C'&&f.round===6});
  const r=finishHumanMatch(f,res); r.fixture=f; return r; }
function simTeam(c, oppC){ const lu=lineupFor(c); return {players:lu.xi.map(id=>G.players[id]), bench:lu.bench.map(id=>G.players[id]), tac: humanOf(c.id)? c.tac : aiTactics(c,oppC), lu}; }
function playSim(f){ const h=club(f.h), a=club(f.a); const th=simTeam(h,a), ta=simTeam(a,h); const res=TR.Sim.simulate(th,ta,{needWinner:f.comp==='C', neutral:f.comp==='C'&&f.round===6}); applyResult(f,res); }
function applyResult(f, res){
  f.res={hs:res.hs, as:res.as, pens:res.pens||null, motm:res.motm, ev:(res.events||[]).filter(e=>['goal','red','pen','inj','yellow','sub'].includes(e.type)).map(e=>({t:e.type,s:e.team,m:e.min,n:e.name||'',a:e.aname||null,pid:e.pid})), st:res.stats? res.stats.map(s=>({poss:s.poss,shots:s.shots,onT:s.onT,corners:s.corners||0})):null, played:!!res.played};
  const h=club(f.h), a=club(f.a);
  const hidH=humanOf(f.h), hidA=humanOf(f.a);
  // player updates
  const involved=new Set();
  for(const k in res.ps){ const r=res.ps[k]; const p=G.players[k]; if(!p) continue; involved.add(p.id);
    if(r.mins>0){ p.stats.apps++; p.career.apps++; p.stats.goals+=r.goals; p.career.goals+=r.goals; p.stats.assists+=r.assists; p.stats.ratSum+=r.rating; p.stats.mins+=r.mins; if(r.clean&&r.mins>=60) p.stats.clean++; if(res.motm==p.id) p.stats.motm++;
      p.form.push(r.rating); if(p.form.length>5) p.form.shift();
      const drain = r.energy!=null && res.played ? (1-r.energy)*100*0.9 : r.mins/90*(26-p.a.sta/8);
      p.fit = Math.round(clamp(p.fit - drain*0.85, 25, 100)); p.sharp=clamp((p.sharp||70)+8,0,100);
      p.mor = clamp(p.mor + (r.rating>=7.5?3:r.rating<6?-2:0), 5, 100); }
    if(r.yel){ p.stats.yel++; p.yc=(p.yc||0)+1; if(p.yc%5===0){ p.susp=(p.susp||0)+1; sayTo(humanOf(p.clubId), `${p.last} suspended`, `<p>${p.first} ${p.last} has picked up his ${p.yc}th yellow card of the season and will miss the next match.</p>`,{from:'VFA'}); } }
    if(r.red){ p.stats.red++; const n=R.i(1,3); p.susp=(p.susp||0)+n+1; sayTo(humanOf(p.clubId), `${p.last} sent off`, `<p>${p.first} ${p.last} has been banned for ${n} match${n>1?'es':''} after his red card.</p>`,{from:'VFA'}); }
    if(r.injured && !p.inj){ injure(p, true); }
  }
  // suspensions served
  for(const c of [h,a]) for(const p of squad(c)){ if(p.susp>0 && !involved.has(p.id)) p.susp--; }
  // morale + form for clubs
  const hw=res.hs>res.as || (res.pens&&res.pens.h>res.pens.a), aw=res.as>res.hs || (res.pens&&res.pens.a>res.pens.h);
  for(const [c,win,draw] of [[h,hw,!hw&&!aw],[a,aw,!hw&&!aw]]){ c.form=(c.form||[]); c.form.push(win?'W':draw?'D':'L'); if(c.form.length>6) c.form.shift();
    for(const p of squad(c)){ p.mor=clamp(p.mor+(win?4:draw?0:-4)*(involved.has(p.id)?1:0.5),5,100); } }
  // money: gate to home club
  const att = Math.round(Math.min(h.cap, h.cap*clamp(0.5+h.rep/220+(f.comp==='C'?0.1:0)+((h.form||[]).slice(-3).filter(x=>x==='W').length*0.04)+R.r(-0.05,0.05),0.25,1)));
  f.res.att=att; const ticket=[14,9,6][h.div]; const gate=att*ticket;
  h.balance+=gate; if(f.comp==='C'){ h.balance+=25000; a.balance+=25000; }
  if(hidH) withHuman(hidH, ()=>{ G.fin.inc.gate+=gate; if(f.comp==='C') G.fin.inc.prize+=25000; });
  if(hidA && f.comp==='C') withHuman(hidA, ()=>{ G.fin.inc.prize+=25000; });
  // manager + board (for every human involved)
  for(const [hid,mine] of [[hidH,0],[hidA,1]]) if(hid) withHuman(hid, ()=>{ const gf=mine?res.as:res.hs, ga=mine?res.hs:res.as; const won = mine? aw:hw;
    G.manager.games++; if(gf>ga||won&&gf===ga) G.manager.w++; else if(gf===ga) G.manager.d++; else G.manager.l++;
    const u=me(), o=mine?h:a; const su=Wd.clubStrength(u,G.players), so=Wd.clubStrength(o,G.players);
    const expPts = clamp(1.35 + (su-so)*0.12 + (mine===0?0.25:-0.15), 0.2, 2.6);
    const pts = gf>ga?3:gf===ga?1:0;
    let delta = (pts-expPts)*2.2; if(f.comp==='C'){ delta = won? 2 : -2*(f.round>=3?0.5:1.5); if(won&&f.round===6) delta=20; }
    G.board.conf = clamp(G.board.conf+delta, 0, 100);
  });
  if(hidH||hidA){ const line = `${club(f.h).name} ${res.hs}-${res.as} ${club(f.a).name}${res.pens?` (pens ${res.pens.h}-${res.pens.a})`:''}`;
    news(line); if(hidH&&hidA) feed(`${line} (${mgrName(hidH)} v ${mgrName(hidA)})`, null); }
}
function injure(p, inMatch){ const w = clamp(Math.round(R.r(1,4)*p.prone*(R.chance(0.15)?3:1)),1,20); p.inj=w; p.injName=R.pick(INJ); p.fit=Math.min(p.fit,70);
  sayTo(humanOf(p.clubId), `Injury: ${p.first} ${p.last}`, `<p>${p.first} ${p.last} has suffered a <b>${p.injName}</b> ${inMatch?'in the match':'in training'} and is expected to be out for <b>${w} week${w>1?'s':''}</b>.</p>`,{from:'Physio'}); }
function afterCupRound(round){
  const ties=G.fixtures.filter(f=>f.comp==='C'&&f.round===round); if(!ties.length||!ties.every(f=>f.res)) return;
  if(G.cup.round>round) return;
  const winners=ties.map(f=>{ const r=f.res; const hw = r.hs>r.as || (r.hs===r.as && r.pens && r.pens.h>r.pens.a); return hw? f.h : f.a; });
  const losers=ties.map(f=>{ const r=f.res; const hw = r.hs>r.as || (r.hs===r.as && r.pens && r.pens.h>r.pens.a); return hw? f.a : f.h; });
  for(const hid of activeHumans()) withHuman(hid, ()=>{ if(losers.includes(G.userClubId)) say(`Crown Cup exit`, `<p>${me().name} are out of the Crown Cup at the ${CUP_NAMES[round].toLowerCase()} stage.</p>`,{from:'VFA'}); });
  if(round===6){ const w=winners[0]; G.cup.winner=w; G.cup.runnerUp=losers[0]; club(w).balance+=1000000; club(losers[0]).balance+=400000; news(`${club(w).name} win the Crown Cup!`);
    const wh=humanOf(w); if(wh){ feed(`${mgrName(wh)}'s ${club(w).name} win the Crown Cup!`, wh); withHuman(wh, ()=>{ G.fin.inc.prize+=1000000; G.manager.trophies.push(`${G.year}/${(G.year+1)%100} Crown Cup`); G.board.conf=clamp(G.board.conf+15,0,100); say('Crown Cup winners!', `<p>You have won the Crown Cup! The board is delighted and the trophy has been added to the cabinet. Prize money of ${fmtMoney(1000000)} has been paid.</p>`,{from:'Chairman'}); }); }
    G.cup.round=7; return; }
  let pool = winners.slice();
  if(round===1) pool = pool.concat(G.clubs.filter(c=>c.div===0).map(c=>c.id));
  R.shuffle(pool); const nr=round+1; G.cup.round=nr;
  for(let i=0;i<pool.length;i+=2) G.fixtures.push({id:TR.uid(), week:CUP_WEEKS[nr], day: nr===6?5:2, comp:'C', round:nr, h:pool[i], a:pool[i+1], res:null});
  for(const hid of activeHumans()) withHuman(hid, ()=>{
  const mine=G.fixtures.find(f=>f.comp==='C'&&f.round===nr&&(f.h===G.userClubId||f.a===G.userClubId));
  if(mine){ const o=club(mine.h===G.userClubId?mine.a:mine.h); say(`Crown Cup draw: ${CUP_NAMES[nr]}`, `<p>The ${CUP_NAMES[nr].toLowerCase()} draw has been made. ${me().name} will ${mine.h===G.userClubId&&nr<6?'host':'face'} <b>${o.name}</b> (${TR.World.DIV_NAMES[o.div]}) in week ${CUP_WEEKS[nr]}${nr===6?' at the National Stadium':''}.</p>`,{from:'VFA'}); }
  });
}

// ---------- weekly processing ----------
function weekly(){
  const hm=humanMap();
  for(const c of G.clubs){ const hid=hm[c.id]; if(hid) withHuman(hid, ()=>weeklyClub(c,true)); else weeklyClub(c,false); }
  const hs=activeHumans();
  for(const hid of hs) withHuman(hid, weeklyScouting);
  // transfers & AI
  if(windowOpen()){ aiTransfers(); for(const hid of hs) withHuman(hid, ()=>aiBidsForUser()); }
  else for(const hid of hs){ if(R.chance(0.06)) withHuman(hid, ()=>aiBidsForUser(true)); }
  aiFreeAgents();
  // youth intake
  if(G.week===30) youthIntake();
  for(const hid of hs) withHuman(hid, weeklyHuman);
  expireOffers();
  for(const hid of humanIds()){ const h=G.humans[hid]; if(h.away){ h.awayWeeks--; if(h.awayWeeks<=0){ h.away=false; h.awayWeeks=0; sayTo(hid,'Welcome back',`<p>Your holiday is over: you are back in charge of ${clubName(hv(hid,'userClubId'))}.</p>`,{from:'Assistant manager'}); feed(`${h.name} is back from holiday.`,hid); } } }
}
function weeklyClub(c, isU){
    const fac=c.facilities;
    const inten = isU? G.training.intensity : 2; const focus=G.training.focus;
    for(const p of squad(c)){
      if(p.inj>0){ p.inj--; if(p.inj===0 && isU) say(`${p.last} back in training`, `<p>${p.first} ${p.last} has recovered from his ${p.injName}.</p>`,{from:'Physio'}); p.fit=Math.min(p.fit,75); }
      p.fit = clamp(p.fit + [30,24,17][inten-1] + fac, 0, 100);
      p.sharp = clamp((p.sharp||70) - 3, 30, 100);
      // morale drift and playing time
      p.mor = clamp(p.mor + (65-p.mor)*0.06, 5, 100);
      if(!p.inj && R.chance(0.0035*p.prone*[0.6,1,1.7][inten-1])) injure(p,false);
      develop(p, c, isU? focus : 'balanced', inten, isU? G.training.indiv[p.id] : null);
    }
    // AI balance: TV + sponsorship - wages
    const tv=[60000,22000,7000][c.div], spons=Math.round(c.rep*[900,450,200][c.div]);
    const wages=wageBill(c); const facil = c.facilities*3000 + c.youth*2000;
    c.balance += tv + spons - wages - facil;
    if(isU){ G.fin.inc.tv+=tv; G.fin.inc.spons+=spons; G.fin.exp.wages+=wages; G.fin.exp.facil+=facil; }
  }
function weeklyScouting(){
  // scouting
  for(const a of G.scouting.assign){ a.weeks--; }
  const done=G.scouting.assign.filter(a=>a.weeks<=0); G.scouting.assign=G.scouting.assign.filter(a=>a.weeks>0);
  for(const a of done){ if(a.pid){ const p=G.players[a.pid]; if(!p) continue; G.scouting.known[p.id]=100; say(`Scout report: ${p.first} ${p.last}`, scoutReport(p), {from:'Chief scout', pid:p.id}); }
    else if(a.pos){ const list=searchPlayers({pos:a.pos, maxAge:a.maxAge||40, notClub:G.userClubId}).filter(p=>!G.scouting.known[p.id]||G.scouting.known[p.id]<100).map(p=>({p, s:(D.overall(p)+ (p.pot-D.overall(p))*0.5)/Math.max(1,Math.log10(D.valueOf(p)+10))})).sort((x,y)=>y.s-x.s).slice(0,6);
      list.forEach(x=>G.scouting.known[x.p.id]=Math.max(G.scouting.known[x.p.id]||0,75));
      say(`Scouting: best value ${a.pos}s`, `<p>Our scouts have watched ${a.pos==='ST'?'strikers':a.pos+'s'} around the country. These stood out:</p><ul>${list.map(x=>`<li><a href="#" data-pid="${x.p.id}">${x.p.first} ${x.p.last}</a>, ${x.p.age}, ${clubName(x.p.clubId)}, current ${D.overall(x.p)}, value ${fmtMoney(D.valueOf(x.p))}</li>`).join('')}</ul>`,{from:'Chief scout'}); } }
}
function weeklyHuman(){
  const u=me();
  // contract warnings
  if(G.week===26){ const exp=squad(u).filter(p=>p.yrs<=1 && !p.onLoanFrom); if(exp.length) say('Contracts expiring', `<p>These players' contracts end this season. Open a player to offer a new deal, or they will leave for free in the summer:</p><ul>${exp.map(p=>`<li><a href="#" data-pid="${p.id}">${p.first} ${p.last}</a> (${p.pos}, ${p.age}, ovr ${D.overall(p)})</li>`).join('')}</ul>`); }
  // unhappy players
  for(const p of squad(u)){ if(p.mor<25 && !p.unhappyMsg && D.overall(p)>=60){ p.unhappyMsg=true; say(`${p.last} unhappy`, `<p>${p.first} ${p.last} is unhappy with his situation at the club (morale ${Math.round(p.mor)}). More playing time or a new contract would help. If nothing changes he may ask to leave.</p>`,{from:'Assistant manager', pid:p.id}); } if(p.mor>50) p.unhappyMsg=false; }
  // board checks every 4 weeks
  if(G.week>LEAGUE_START+3 && G.week%4===0){ const pos=position(u.id); const t=G.board.target; G.board.conf=clamp(G.board.conf + clamp((t-pos)*0.8,-6,5),0,100);
    if(G.board.conf<25 && !G.board.warned){ G.board.warned=true; say('A word from the board', `<p>The board is concerned about results. We sit ${ordinal(pos)} and the target is ${ordinal(t)} or better. Things must improve quickly.</p>`,{from:'Chairman'}); }
    if(G.board.conf>=35) G.board.warned=false; }
  if(G.board.conf<8 && G.week>12 && !G.humans[G.persp].away && position(u.id) > G.board.target+3){ sack(); }
  // finance history
  G.fin.hist.push({w:G.week, y:G.year, bal:u.balance});
  if(G.fin.hist.length>80) G.fin.hist.shift();
  // pre-season friendlies for sharpness
  if(G.week<LEAGUE_START) for(const p of squad(u)) p.sharp=clamp(p.sharp+6,0,100);
}
function ordinal(n){ const s=['th','st','nd','rd'], v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); }
function clubName(id){ const c=club(id); return c? c.name : 'Free agent'; }
const FOCUS = { balanced:null, attacking:['sho','dri','pas','cmp'], defending:['tck','mrk','hea','str'], physical:['pac','acc','sta','str'], technical:['pas','vis','dri','cmp'], goalkeeping:['gk'] };
function develop(p, c, focus, inten, indiv){
  const ov=D.overall(p); const gap=p.pot-ov; const age=p.age;
  let ageF = age<=19?1.15: age<=21?1.0: age<=23?0.75: age<=26?0.4: age<=29?0.12: -(age-29)*0.22;
  let pts;
  if(ageF>0){ const play = clamp((p.form.length? 0.6:0.3) + (p.stats.mins/(Math.max(1,G.week-LEAGUE_START+1)*90))*0.6, 0.3, 1.2); pts = 0.85*ageF*clamp(gap/6,0,1.3)*(0.75+0.13*inten)*(0.8+c.facilities*0.07)*play; }
  else pts = 0.85*ageF;
  p.dev=(p.dev||0)+pts;
  while(Math.abs(p.dev)>=1){
    const sgn=Math.sign(p.dev); p.dev-=sgn;
    let keys;
    if(sgn<0) keys = R.chance(0.7)? ['pac','acc','sta','str'] : D.ATTRS.filter(k=>k!=='gk');
    else { const w=D.POS_W[p.pos]; keys=Object.keys(w); const f=FOCUS[focus]; if(f && R.chance(0.5)) keys=f.filter(k=>p.pos==='GK'?true:k!=='gk'); if(indiv && R.chance(0.5)) keys=[indiv]; }
    const k=R.pick(keys); p.a[k]=clamp(p.a[k]+sgn,1,99);
  }
}
function scoutReport(p){
  const ov=D.overall(p); const st=n=>'&#9733;'.repeat(Math.max(1,Math.round(n)))+'&#9734;'.repeat(Math.max(0,5-Math.round(n)));
  const u=me(); const myBest = squad(u).filter(q=>q.pos===p.pos).map(q=>D.overall(q)).sort((a,b)=>b-a)[0]||40;
  const curS=clamp((ov-myBest)/4+3,0.5,5), potS=clamp((p.pot-myBest)/4+3,0.5,5);
  const rec = ov>=myBest+2 ? 'Would walk into our first team. Recommend signing.' : p.pot>=myBest+4 && p.age<=22 ? 'One for the future: could become a first-team player.' : ov>=myBest-3 ? 'Decent squad option.' : 'Not good enough for us.';
  return `<p><b>${p.first} ${p.last}</b> (${p.pos}, ${p.age}, ${clubName(p.clubId)})</p><p>Current ability: ${st(curS)}<br>Potential: ${st(potS)}</p><p>Strengths: ${topAttrs(p,3,true)}. Weaknesses: ${topAttrs(p,2,false)}.</p><p>Value about ${fmtMoney(D.valueOf(p))}, earning ${fmtMoney(p.wage)} a week, contract ${p.yrs} more season${p.yrs===1?'':'s'}.</p><p><b>Verdict:</b> ${rec}</p><p><a href="#" data-pid="${p.id}">Open player</a></p>`;
}
function topAttrs(p,n,best){ const ks=D.ATTRS.filter(k=>p.pos==='GK'||k!=='gk').sort((a,b)=>best? p.a[b]-p.a[a] : p.a[a]-p.a[b]).slice(0,n); return ks.map(k=>D.ATTR_NAMES[k].toLowerCase()).join(', '); }

// ---------- transfers ----------
function inXI(p){ const c=club(p.clubId); if(!c) return false; const lu=humanOf(c.id)&&c.lineup? c.lineup : Wd.pickLineup(c,G.players); return lu.xi.includes(p.id); }
function askingPrice(p){ const v=D.valueOf(p); const c=club(p.clubId); if(!c) return 0; let k = inXI(p)? 1.35 : 1.0; if(p.listed) k=0.85; if(p.yrs<=1) k*=0.8; if(squad(c).length<=18) k*=1.3; return Math.round(v*k/5000)*5000; }
function wageDemand(p, toClub){ const base=D.wageFor(p); const from=club(p.clubId); const rf = toClub? clamp(1 + ((from?from.rep:40)-toClub.rep)/120, 0.85, 1.3) : 1; return Math.round(base*rf*(p.age>=30?0.9:1)*1.1/10)*10; }
function interested(p, toClub){ const from=club(p.clubId); const ov=D.overall(p); if(!from) return true; if(toClub.rep < from.rep-22 && ov>=60) return false; if(toClub.div>from.div+1) return false; return true; }
// user offer to buy
function makeBid(pid, fee){
  const p=P(pid), u=me(); const from=club(p.clubId);
  if(!windowOpen()) return {ok:false, msg:'The transfer window is closed.'};
  if(!from) return {ok:false,msg:'Free agent: offer a contract instead.'};
  if(fee>G.fin.transferBudget) return {ok:false, msg:`That is over your transfer budget (${fmtMoney(G.fin.transferBudget)}).`};
  const sh=humanOf(from.id); if(sh && sh!==G.persp) return createOffer('transfer', p, fee, null, sh);
  const ask=askingPrice(p);
  if(squad(from).length<=17) return {ok:false, msg:`${from.name} won't sell: their squad is too thin.`};
  if(fee>=ask) return {ok:true, accepted:true, msg:`${from.name} accept your bid of ${fmtMoney(fee)}. Now agree personal terms.`};
  if(fee>=ask*0.75) return {ok:true, counter:ask, msg:`${from.name} reject ${fmtMoney(fee)} but would accept ${fmtMoney(ask)}.`};
  return {ok:false, msg:`${from.name} reject the bid out of hand. They value him at about ${fmtMoney(ask)}.`};
}
function personalTerms(pid, wage, yrs){ const p=P(pid), u=me(); if(!interested(p,u)) return {ok:false, msg:`${p.first} ${p.last} isn't interested in joining ${u.name}.`};
  const dem=wageDemand(p,u); if(wage<dem*0.95) return {ok:false, counter:dem, msg:`${p.last} wants at least ${fmtMoney(dem)} a week.`};
  if(wageBill(u)-(p.clubId===u.id?p.wage:0)+wage > G.fin.wageBudget) return {ok:false, msg:`That would take the wage bill over your budget (${fmtMoney(G.fin.wageBudget)}/wk). Free up wages or move money from the transfer budget.`};
  return {ok:true}; }
function completeTransfer(pid, toId, fee, wage, yrs, loan){
  const p=P(pid); const from=club(p.clubId), to=club(toId);
  if(from){ from.squad=from.squad.filter(x=>x!==pid); from.balance+=fee; if(from.lineup){ from.lineup.xi=from.lineup.xi.map(x=>x===pid?null:x); from.lineup.bench=from.lineup.bench.filter(x=>x!==pid); } }
  else G.free=G.free.filter(x=>x!==pid);
  to.squad.push(pid); to.balance-=fee; p.clubId=toId; p.listed=false; p.loanList=false;
  if(loan){ p.onLoanFrom=from?from.id:null; p.loanWagePct=loan; } else { p.onLoanFrom=null; p.loanWagePct=null; p.wage=wage||p.wage; p.yrs=yrs||p.yrs; }
  p.mor=clamp(p.mor+10,5,100); p.num=0; Wd.assignNumbers(to,G.players);
  const th=humanOf(toId), fh=from? humanOf(from.id) : null;
  if(th) withHuman(th, ()=>{ G.fin.transferBudget-=fee; G.fin.exp.fees+=fee; G.scouting.known[pid]=100; if(to.lineup) to.lineup.bench.push(pid); });
  if(fh) withHuman(fh, ()=>{ G.fin.transferBudget+=Math.round(fee*0.8); G.fin.inc.sales+=fee; });
  G.transfers.unshift({season:G.year, week:G.week, pid, name:p.first+' '+p.last, from:from?from.id:null, to:toId, fee, loan:!!loan});
  news(`${loan?'Loan':'Transfer'}: ${p.first} ${p.last} ${from?'from '+from.name:'(free agent)'} to ${to.name}${loan?'':fee?' for '+fmtMoney(fee):' on a free'}.`);
}
function loanRequest(pid, pct){ const p=P(pid), u=me(), from=club(p.clubId); if(!windowOpen()) return {ok:false,msg:'The transfer window is closed.'}; if(!from) return {ok:false,msg:'Free agents sign permanently.'};
  const sh=humanOf(from.id); if(sh && sh!==G.persp){ if(wageBill(u)+p.wage*pct/100 > G.fin.wageBudget) return {ok:false,msg:'Not enough room in the wage budget.'}; return createOffer('loan', p, 0, pct, sh); }
  if(inXI(p) && !p.loanList) return {ok:false, msg:`${from.name} won't loan out a first-team player.`};
  if(!interested(p,u)) return {ok:false, msg:`${p.last} doesn't want to join ${u.name}.`};
  const need = p.loanList? 50 : 75; if(pct<need) return {ok:false, counter:need, msg:`${from.name} want you to pay at least ${need}% of his wages.`};
  if(wageBill(u)+p.wage*pct/100 > G.fin.wageBudget) return {ok:false,msg:'Not enough room in the wage budget.'};
  completeTransfer(pid, u.id, 0, 0, 0, pct); return {ok:true, msg:`${p.first} ${p.last} joins on loan until the end of the season.`}; }
function signFree(pid, wage, yrs){ const r=personalTerms(pid,wage,yrs); if(!r.ok) return r; completeTransfer(pid, G.userClubId, 0, wage, yrs, 0); return {ok:true,msg:'Signed.'}; }
function renewContract(pid, wage, yrs){ const p=P(pid); const dem=Math.round(D.wageFor(p)*(p.mor<40?1.25:1.05)*(p.age>=31?0.9:1)/10)*10; if(p.mor<20) return {ok:false,msg:`${p.last} refuses to talk about a new contract.`};
  if(wage<dem*0.95) return {ok:false, counter:dem, msg:`${p.last} wants ${fmtMoney(dem)} a week.`}; if(p.age>=32 && yrs>2) return {ok:false,msg:'At his age he only expects up to 2 years. Offer fewer years.'};
  if(wageBill(me())-p.wage+wage>G.fin.wageBudget) return {ok:false,msg:'That would break the wage budget.'};
  p.wage=wage; p.yrs=yrs; p.mor=clamp(p.mor+12,5,100); return {ok:true,msg:`${p.last} signs a new ${yrs}-year deal at ${fmtMoney(wage)}/wk.`}; }
function releasePlayer(pid){ const p=P(pid), u=me(); const cost=Math.round(p.wage*52*p.yrs*0.5); if(u.balance<cost) return {ok:false,msg:'Not enough money to pay him off.'};
  u.balance-=cost; G.fin.exp.fees+=cost; u.squad=u.squad.filter(x=>x!==pid); if(u.lineup){ u.lineup.xi=u.lineup.xi.map(x=>x===pid?null:x); u.lineup.bench=u.lineup.bench.filter(x=>x!==pid); }
  if(p.onLoanFrom){ const c=club(p.onLoanFrom); c.squad.push(pid); p.clubId=c.id; p.onLoanFrom=null; return {ok:true,msg:`${p.last} returns to ${c.name}.`}; }
  p.clubId=null; G.free.push(pid); p.yrs=0; return {ok:true,msg:`${p.last} released (pay-off ${fmtMoney(cost)}).`}; }
function aiNeed(c){ // weakest position relative to formation
  const lu=Wd.pickLineup(c,G.players); const F=D.FORMATIONS[c.tac.formation]; let worst=null,ws=1e9; lu.xi.forEach((id,i)=>{ const p=G.players[id]; const s=p?D.overall(p,F[i][0]):0; if(s<ws){ws=s;worst=F[i][0];} }); return {pos:worst, ovr:ws}; }
function aiTransfers(){
  const n=R.i(2,5); const hm=humanMap();
  for(let k=0;k<n;k++){
    const buyer=R.pick(G.clubs.filter(c=>!hm[c.id] && c.balance>200000));
    if(!buyer) break; const need=aiNeed(buyer);
    const pool=Object.values(G.players).filter(p=>p.pos===need.pos && p.clubId!==buyer.id && !hm[p.clubId] && D.overall(p)>need.ovr+2 && !p.onLoanFrom && (!p.clubId || club(p.clubId).rep<=buyer.rep+5));
    if(!pool.length) continue; const p=R.pick(pool.sort((a,b)=>D.valueOf(a)-D.valueOf(b)).slice(0,8));
    const fee = p.clubId? askingPrice(p) : 0; if(fee>buyer.balance*0.5) continue;
    if(p.clubId && squad(club(p.clubId)).length<=19) continue;
    completeTransfer(p.id, buyer.id, fee, wageDemand(p,buyer), R.i(1,4), 0);
    while(squad(buyer).length>28){ const worst=squad(buyer).sort((a,b)=>D.overall(a)-D.overall(b))[0]; buyer.squad=buyer.squad.filter(x=>x!==worst.id); worst.clubId=null; G.free.push(worst.id); }
  }
}
function aiBidsForUser(outsideWindow){
  const u=me(); const sq=squad(u).filter(p=>!p.onLoanFrom);
  const cand=sq.filter(p=>p.listed || R.chance(0.04*(D.overall(p)/60)));
  for(const p of cand){
    if(outsideWindow && !p.listed) continue;
    if(!R.chance(p.listed?0.45:0.25)) continue;
    const hm=humanMap(); const buyers=G.clubs.filter(c=>c.id!==u.id && !hm[c.id] && c.balance>D.valueOf(p)*0.9 && aiNeed(c).ovr < D.overall(p));
    if(!buyers.length) continue; const b=R.pick(buyers);
    const fee=Math.round(D.valueOf(p)*R.r(p.listed?0.75:0.9, p.listed?1.05:1.3)/5000)*5000;
    if(G.inbox.some(m=>m.bid && m.bid.pid===p.id && !m.bid.done)) continue;
    say(`Bid for ${p.last}: ${fmtMoney(fee)}`, `<p><b>${b.name}</b> (${TR.World.DIV_NAMES[b.div]}) have offered <b>${fmtMoney(fee)}</b> for ${p.first} ${p.last} (${p.pos}, ${p.age}, ovr ${D.overall(p)}, value ${fmtMoney(D.valueOf(p))}).</p>${outsideWindow?'<p>The window is closed, so if you accept he will move when it reopens... the VFA has granted a special registration, so the deal can go through now.</p>':''}`, {from:b.name, bid:{pid:p.id, club:b.id, fee, done:false}});
  }
}
function answerBid(msgId, action, counterFee){
  const m=G.inbox.find(x=>x.id===msgId); if(!m||!m.bid||m.bid.done) return {ok:false,msg:'This offer is no longer open.'};
  const p=P(m.bid.pid); const b=club(m.bid.club);
  if(p.clubId!==G.userClubId){ m.bid.done=true; return {ok:false,msg:'He is no longer at the club.'}; }
  if(action==='reject'){ m.bid.done=true; m.bid.result='Rejected'; p.mor=clamp(p.mor-(p.listed?6:2),5,100); return {ok:true,msg:'Bid rejected.'}; }
  if(action==='accept'){ m.bid.done=true; m.bid.result='Accepted'; completeTransfer(p.id, b.id, m.bid.fee, wageDemand(p,b), R.i(2,4), 0); return {ok:true,msg:`${p.last} joins ${b.name} for ${fmtMoney(m.bid.fee)}.`}; }
  if(action==='counter'){ const max=D.valueOf(p)*R.r(1.1,1.45); if(counterFee<=max && b.balance>counterFee){ m.bid.done=true; m.bid.result='Accepted counter'; completeTransfer(p.id,b.id,counterFee,wageDemand(p,b),R.i(2,4),0); return {ok:true,msg:`${b.name} agree to pay ${fmtMoney(counterFee)}. ${p.last} has left.`}; } m.bid.done=true; m.bid.result='Talks ended'; return {ok:false,msg:`${b.name} walk away from the deal.`}; }
}
function aiFreeAgents(){ const hm=humanMap(); for(const c of G.clubs){ if(hm[c.id]||c.id===G.userClubId) continue; if(squad(c).length>=22) continue; const need=aiNeed(c); const fa=G.free.map(id=>G.players[id]).filter(p=>p.pos===need.pos||R.chance(0.2)).sort((a,b)=>D.overall(b)-D.overall(a))[0]; if(fa) completeTransfer(fa.id, c.id, 0, D.wageFor(fa), R.i(1,2), 0); } }
// ---------- human v human offers ----------
function offerWeekIdx(season, week){ return season*100+week; }
function offerLabel(o){ const p=P(o.pid); const nm=p? p.first+' '+p.last : 'the player'; return o.kind==='loan'? `a loan for ${nm} (${o.wagePct}% of his wages)` : `${nm} for ${fmtMoney(o.status==='countered'? o.counterFee : o.fee)}`; }
function createOffer(kind, p, fee, wagePct, sellerHid){
  const buyerHid=G.persp, buyerClub=G.userClubId, sellerClub=p.clubId;
  if(G.offers.some(o=>o.pid===p.id && o.fromHid===buyerHid && (o.status==='pending'||o.status==='countered'))) return {ok:false, msg:'You already have an offer on the table for him.'};
  const o={id:TR.uid(), kind, pid:p.id, fee:fee||0, wagePct:wagePct==null?null:wagePct, fromHid:buyerHid, toHid:sellerHid, fromClub:buyerClub, toClub:sellerClub, status:'pending', counterFee:null, week:G.week, season:G.year, wk:offerWeekIdx(G.year,G.week)};
  G.offers.unshift(o); if(G.offers.length>150) G.offers=G.offers.filter((x,i)=>i<100||x.status==='pending'||x.status==='countered');
  const bName=club(buyerClub).name, sName=club(sellerClub).name, who=mgrName(buyerHid);
  sayTo(sellerHid, kind==='loan'? `Loan request for ${p.last}` : `Bid for ${p.last}: ${fmtMoney(fee)}`,
    `<p><b>${bName}</b> (${TR.World.DIV_NAMES[club(buyerClub).div]}, managed by ${who}) ${kind==='loan'? `want to take ${p.first} ${p.last} on loan until the end of the season, paying <b>${wagePct}%</b> of his wages` : `have offered <b>${fmtMoney(fee)}</b> for ${p.first} ${p.last}`} (${p.pos}, ${p.age}, ovr ${D.overall(p)}, value ${fmtMoney(D.valueOf(p))}).</p><p>The offer lapses at the end of this week if it is not answered.</p>`,
    {from:bName, offer:o.id, pid:p.id});
  say(kind==='loan'? `Loan request sent: ${p.last}` : `Bid sent: ${p.last}`, `<p>Your ${kind==='loan'?'loan request':'bid'} for ${offerLabel(o)} has been sent to ${mgrName(sellerHid)}, manager of ${sName}. You will hear back in your inbox.</p>`, {from:'Chief executive', offer:o.id, pid:p.id});
  if(G.humans[sellerHid].away){ // the seller's assistant answers while he is on holiday: only a clear overpay is accepted
    const good=kind==='transfer' && fee>=D.valueOf(p)*1.3 && squad(club(sellerClub)).length>18;
    const r=respondOffer(o.id, sellerHid, good?'accept':'reject'); r.offerId=o.id; r.assistant=true; r.msg=`${mgrName(sellerHid)} is on holiday; his assistant ${good?'accepted':'turned down'} the offer. ${r.msg||''}`; return r; }
  return {ok:true, pending:true, offerId:o.id, msg:`Offer sent to ${mgrName(sellerHid)} (${sName}). Waiting for a reply.`};
}
function notifyBoth(o, subj, body){ for(const hid of [o.fromHid,o.toHid]) sayTo(hid, subj, body, {from:'Chief executive', offer:o.id, pid:o.pid}); }
// hid = the human answering. seller: accept|reject|counter ; buyer: accept (a counter) | withdraw
function respondOffer(offerId, hid, action, counterFee){
  const o=(G.offers||[]).find(x=>x.id===offerId); if(!o) return {ok:false, msg:'Offer not found.'};
  if(o.status!=='pending' && o.status!=='countered') return {ok:false, msg:'This offer is no longer open.'};
  const p=P(o.pid); const isSeller=hid===o.toHid, isBuyer=hid===o.fromHid;
  if(!isSeller && !isBuyer) return {ok:false, msg:'You are not part of this deal.'};
  if(!p || p.clubId!==o.toClub || humanOf(o.toClub)!==o.toHid || humanOf(o.fromClub)!==o.fromHid){ o.status='withdrawn'; notifyBoth(o, 'Deal off', `<p>The deal for ${p?p.first+' '+p.last:'the player'} is off: circumstances have changed (the player or a manager has moved on).</p>`); return {ok:false, msg:'The deal is no longer possible.'}; }
  const bName=club(o.fromClub).name, sName=club(o.toClub).name;
  if(isSeller && o.status==='pending'){
    if(action==='reject'){ o.status='rejected'; sayTo(o.fromHid, `Offer rejected: ${p.last}`, `<p>${mgrName(o.toHid)} (${sName}) has rejected your offer: ${offerLabel(o)}.</p>`, {from:sName, offer:o.id, pid:p.id}); p.mor=clamp(p.mor-(p.listed?6:2),5,100); return {ok:true, msg:'Offer rejected.'}; }
    if(action==='counter'){ if(o.kind!=='transfer') return {ok:false, msg:'Loan requests can only be accepted or rejected.'}; const cf=Math.round(+counterFee||0); if(!(cf>0)) return {ok:false, msg:'Enter a counter-offer fee.'};
      o.status='countered'; o.counterFee=cf; sayTo(o.fromHid, `Counter-offer: ${p.last} for ${fmtMoney(cf)}`, `<p>${mgrName(o.toHid)} (${sName}) turned down ${fmtMoney(o.fee)} for ${p.first} ${p.last} but would sell him for <b>${fmtMoney(cf)}</b>. Accept or withdraw.</p>`, {from:sName, offer:o.id, pid:p.id}); return {ok:true, msg:`Counter-offer of ${fmtMoney(cf)} sent to ${mgrName(o.fromHid)}.`}; }
    if(action==='accept') return executeOffer(o, o.fee);
  }
  if(isBuyer){
    if(action==='withdraw'){ o.status='withdrawn'; sayTo(o.toHid, `Offer withdrawn: ${p.last}`, `<p>${mgrName(o.fromHid)} (${bName}) has withdrawn the offer: ${offerLabel(o)}.</p>`, {from:bName, offer:o.id, pid:p.id}); return {ok:true, msg:'Offer withdrawn.'}; }
    if(action==='accept' && o.status==='countered') return executeOffer(o, o.counterFee);
  }
  return {ok:false, msg:'That action is not available for this offer.'};
}
function executeOffer(o, fee){
  const p=P(o.pid); const buyer=club(o.fromClub), seller=club(o.toClub); const nm=`${p.first} ${p.last}`;
  const fail=(msg)=>{ o.status='failed'; o.failMsg=msg; notifyBoth(o, `Deal collapsed: ${p.last}`, `<p>The deal for ${nm} (${buyer.name} from ${seller.name}) has collapsed: ${msg}</p>`); return {ok:false, msg}; };
  if(!windowOpen()){ o.status='expired'; o.failMsg='The transfer window is closed.'; notifyBoth(o, `Deal off: ${p.last}`, `<p>The deal for ${nm} could not go through: the transfer window is closed.</p>`); return {ok:false, msg:'The transfer window is closed.'}; }
  const bf=withHuman(o.fromHid, ()=>({tb:G.fin.transferBudget, room:G.fin.wageBudget-wageBill(me())}));
  if(fee>bf.tb) return fail(`${buyer.name} cannot afford ${fmtMoney(fee)} (transfer budget ${fmtMoney(bf.tb)}).`);
  if(o.kind==='loan'){ const w=p.wage*o.wagePct/100; if(w>bf.room) return fail(`${buyer.name} do not have room in their wage budget for his loan wages (${fmtMoney(Math.round(w))}/wk).`);
    o.status='accepted'; completeTransfer(p.id, buyer.id, 0, 0, 0, o.wagePct); }
  else { const wage=wageDemand(p,buyer); if(wage>bf.room) return fail(`${p.last} wants ${fmtMoney(wage)} a week and ${buyer.name} cannot fit that into their wage budget.`);
    o.status='accepted'; o.fee=fee; completeTransfer(p.id, buyer.id, fee, wage, 3, 0); }
  o.status='completed'; o.doneWeek=G.week;
  const what=o.kind==='loan'? `joins ${buyer.name} on loan from ${seller.name} (${o.wagePct}% wages)` : `joins ${buyer.name} from ${seller.name} for ${fmtMoney(fee)}`;
  sayTo(o.fromHid, `Signed: ${nm}`, `<p>Deal done: ${nm} ${what}. Personal terms were agreed${o.kind==='loan'?'':` at ${fmtMoney(p.wage)} a week on a 3-year contract`}.</p>`, {from:'Chief executive', offer:o.id, pid:p.id});
  sayTo(o.toHid, `Sold: ${nm}`, `<p>Deal done: ${nm} ${what}.${o.kind==='loan'?'':` ${fmtMoney(fee)} has been paid to the club.`}</p>`, {from:'Chief executive', offer:o.id, pid:p.id});
  feed(`${o.kind==='loan'?'Loan':'Transfer'} between managers: ${nm} ${what} (${mgrName(o.toHid)} to ${mgrName(o.fromHid)}).`, o.fromHid);
  return {ok:true, msg:`${nm} ${what}.`};
}
function expireOffers(){ if(!G.offers) return; const now=offerWeekIdx(G.year,G.week);
  for(const o of G.offers){ if(o.status!=='pending'&&o.status!=='countered') continue; // every open offer lapses at the weekly advance
    {  o.status='expired'; const p=P(o.pid); notifyBoth(o, `Offer expired${p?': '+p.last:''}`, `<p>The offer (${offerLabel(o)}) between ${clubName(o.fromClub)} and ${clubName(o.toClub)} has expired without a deal.</p>`); } } }
function pendingOffersFor(hid){ hid=hid||G.persp; return (G.offers||[]).filter(o=>(o.status==='pending'&&o.toHid===hid)||(o.status==='countered'&&o.fromHid===hid)); }
function offersFor(hid){ hid=hid||G.persp; return (G.offers||[]).filter(o=>o.fromHid===hid||o.toHid===hid); }
function searchPlayers(f){
  const out=[]; for(const id in G.players){ const p=G.players[id]; if(f.notClub && p.clubId===f.notClub) continue; if(f.club!=null && p.clubId!==f.club) continue;
    if(f.pos && p.pos!==f.pos) continue; if(f.maxAge && p.age>f.maxAge) continue; if(f.minAge && p.age<f.minAge) continue;
    if(f.free && p.clubId) continue; if(f.listed && !(p.listed||p.loanList)) continue; if(f.div!=null && f.div!=='' && (!p.clubId || club(p.clubId).div!==+f.div)) continue;
    if(f.maxVal && D.valueOf(p)>f.maxVal) continue; if(f.name && !(p.first+' '+p.last).toLowerCase().includes(f.name.toLowerCase())) continue;
    if(f.minOvr){ const k=knowledge(p); const est=D.overall(p) + (k<100? Math.round((p.id%7-3)*(100-k)/40):0); if(est<f.minOvr) continue; }
    out.push(p); }
  return out; }
function knowledge(p){ if(p.clubId===G.userClubId) return 100; const k=G.scouting.known[p.id]; if(k!=null) return k; const c=club(p.clubId); if(!c) return 30; return c.div===me().div? 45 : 20; }
function scout(pid){ const cost=[5000,3500,2000][me().div]; if(G.scouting.assign.some(a=>a.pid===pid)) return {ok:false,msg:'Already being scouted.'}; if(G.scouting.assign.length>=4) return {ok:false,msg:'All 4 scouts are busy.'}; me().balance-=cost; G.fin.exp.scout+=cost; G.scouting.assign.push({pid, weeks:2}); return {ok:true,msg:`Scout sent (cost ${fmtMoney(cost)}). Report in 2 weeks.`}; }
function scoutPos(pos,maxAge){ const cost=[12000,8000,5000][me().div]; if(G.scouting.assign.length>=4) return {ok:false,msg:'All 4 scouts are busy.'}; me().balance-=cost; G.fin.exp.scout+=cost; G.scouting.assign.push({pos,maxAge,weeks:3}); return {ok:true,msg:`Scouts are searching for ${pos}s (cost ${fmtMoney(cost)}). Report in 3 weeks.`}; }

// ---------- youth ----------
function youthIntake(){
  const hm=humanMap();
  for(const c of G.clubs){
    const hid=hm[c.id], isU=!!hid; const n=isU? 3+Math.floor(c.youth/2)+R.i(0,1) : R.i(1,3);
    const base=[44,38,33][c.div]+c.youth*2.5; const got=[];
    for(let i=0;i<n;i++){ const p=D.makePlayer(R.pick(['GK','CB','CB','FB','DM','CM','CM','AM','W','W','ST','ST']), base+R.gauss(0,4), R.i(16,17)); p.pot=clamp(D.overall(p)+R.i(10,32)+c.youth*2,0,95); if(R.chance(0.04+c.youth*0.01)) p.pot=clamp(p.pot+R.i(8,14),0,96);
      p.wage=Math.round(D.wageFor(p)*0.5/10)*10; p.yrs=3; p.clubId=c.id; initStats(p); G.players[p.id]=p; c.squad.push(p.id); got.push(p); }
    Wd.assignNumbers(c,G.players);
    if(isU) withHuman(hid, ()=>{ got.forEach(p=>G.scouting.known[p.id]=100); say('Youth intake', `<p>This year's youth intake has joined the squad:</p><ul>${got.map(p=>`<li><a href="#" data-pid="${p.id}">${p.first} ${p.last}</a>, ${p.age}, ${p.pos}. Current ${D.overall(p)}, the youth coach rates his potential ${p.pot>=75?'<b>very highly</b>':p.pot>=65?'highly':p.pot>=55?'as decent':'as limited'}.</li>`).join('')}</ul><p>Release the ones you don't want from their player screen.</p>`,{from:'Head of youth'}); });
    else while(squad(c).length>30){ const w=squad(c).sort((a,b)=>D.overall(a)-D.overall(b))[0]; c.squad=c.squad.filter(x=>x!==w.id); w.clubId=null; G.free.push(w.id); }
  }
}

// ---------- board / sacking ----------
function sack(){ G.sacked=true; const u=me(); const hm=humanMap();
  const offers=R.shuffle(G.clubs.filter(c=>c.id!==u.id && !hm[c.id] && c.rep<u.rep-5)).slice(0,3).map(c=>c.id);
  G.jobOffers=offers; if(u.lineup) u.lineup=null;
  if(G.offers) for(const o of G.offers) if((o.status==='pending'||o.status==='countered') && (o.fromHid===G.persp||o.toHid===G.persp)) o.status='withdrawn';
  if(G.mp||humanIds().length>1) feed(`${G.manager.name} has been sacked by ${u.name}.`, G.persp);
  say('You have been sacked', `<p>The board of ${u.name} has decided to end your time as manager. Thank you for your efforts.</p><p>${offers.length?'A few clubs have been in touch about the job openings: see the Club screen.':''}</p>`,{from:'Chairman'}); save(); }
function takeJob(cid){ const c=club(cid); if(!c) return {ok:false, msg:'Unknown club.'}; const oh=humanOf(cid); if(oh && oh!==G.persp) return {ok:false, msg:`${c.name} already have a manager.`}; G.userClubId=cid; G.sacked=false; G.manager.clubs.push(cid); G.jobOffers=null; c.lineup=Wd.pickLineup(c,G.players); c.duties=c.duties||new Array(11).fill('S');
  const divClubs=G.clubs.filter(x=>x.div===c.div).map(x=>({c:x, s:Wd.clubStrength(x,G.players)})).sort((a,b)=>b.s-a.s); const rank=divClubs.findIndex(x=>x.c===c)+1;
  G.board={target:Math.min(14,rank+2), expectText:`Finish ${ordinal(Math.min(14,rank+2))} or better`, conf:55, predicted:rank, warned:false};
  G.fin.transferBudget=Math.round(c.balance*0.3/10000)*10000; G.fin.wageBudget=Math.round(wageBill(c)*1.08/100)*100; G.fin.inc={gate:0,tv:0,spons:0,prize:0,sales:0}; G.fin.exp={wages:0,fees:0,scout:0,facil:0}; G.fin.hist=[];
  for(const id of c.squad) G.scouting.known[id]=100;
  say(`Welcome to ${c.name}`, `<p>You are the new manager of ${c.name}. The board wants: <b>${G.board.expectText}</b>.</p>`,{from:'Chairman'});
  syncPersp(); if(G.mp||humanIds().length>1) feed(`${G.manager.name} takes over at ${c.name}.`, G.persp); save(); return {ok:true, msg:`Welcome to ${c.name}.`}; }

// ---------- season end ----------
function seasonEnd(){
  const u=me(); const hs=activeHumans(); const summary={season:G.year, tables:[], champions:[], promoted:[], relegated:[], cup:G.cup.winner||null, cupRunner:G.cup.runnerUp||null, awards:[], userPos:position(u.id), userDiv:u.div, humans:{}};
  for(const hid of hs){ const cid=hv(hid,'userClubId'); summary.humans[hid]={name:mgrName(hid), club:cid, pos:position(cid), div:club(cid).div}; }
  const tabs=[0,1,2].map(d=>table(d));
  tabs.forEach((t,d)=>{ summary.tables.push(t.map(r=>({id:r.id,pts:r.pts,gd:r.gf-r.ga}))); summary.champions.push(t[0].id); });
  // prize money
  tabs.forEach((t,d)=>t.forEach((r,i)=>{ const c=club(r.id); const prize=Math.round([3000000,900000,300000][d]*(1-i/20)); c.balance+=prize; const ph=humanOf(c.id); if(ph) withHuman(ph, ()=>{ G.fin.inc.prize+=prize; }); }));
  // awards
  for(let d=0;d<3;d++){ const ps=Object.values(G.players).filter(p=>p.clubId && club(p.clubId).div===d);
    const ts=ps.slice().sort((a,b)=>b.stats.goals-a.stats.goals)[0]; const pl=ps.filter(p=>p.stats.apps>=15).sort((a,b)=>b.stats.ratSum/b.stats.apps-a.stats.ratSum/a.stats.apps)[0];
    const yg=ps.filter(p=>p.stats.apps>=10&&p.age<=21).sort((a,b)=>b.stats.ratSum/b.stats.apps-a.stats.ratSum/a.stats.apps)[0];
    summary.awards.push({div:d, top:ts?{id:ts.id,name:ts.first+' '+ts.last,club:ts.clubId,goals:ts.stats.goals}:null, pots:pl?{id:pl.id,name:pl.first+' '+pl.last,club:pl.clubId,avg:+(pl.stats.ratSum/pl.stats.apps).toFixed(2)}:null, young:yg?{id:yg.id,name:yg.first+' '+yg.last,club:yg.clubId}:null}); }
  // promotion / relegation
  const moves=[]; for(let d=0;d<2;d++){ const down=tabs[d].slice(-2).map(r=>r.id), up=tabs[d+1].slice(0,2).map(r=>r.id); down.forEach(id=>moves.push([id,d+1])); up.forEach(id=>moves.push([id,d])); summary.relegated.push(down); summary.promoted.push(up); }
  // board verdict, per human
  for(const hid of hs) withHuman(hid, ()=>{
  const u=me(); const pos=summary.humans[G.persp].pos; const t=G.board.target; let verdict;
  const champs = tabs[u.div][0].id===u.id; if(champs) G.manager.trophies.push(`${G.year}/${(G.year+1)%100} ${TR.World.DIV_NAMES[u.div]} champions`);
  const promoted = u.div>0 && tabs[u.div].slice(0,2).some(r=>r.id===u.id); const relegated = u.div<2 && tabs[u.div].slice(-2).some(r=>r.id===u.id);
  if(promoted) G.manager.trophies.push(`${G.year}/${(G.year+1)%100} Promoted from ${TR.World.DIV_NAMES[u.div]}`);
  if(pos<=t){ verdict=`The board is pleased: you finished ${ordinal(pos)} against a target of ${ordinal(t)}.`; G.board.conf=clamp(G.board.conf+15,0,100); }
  else { verdict=`The board is disappointed: you finished ${ordinal(pos)} against a target of ${ordinal(t)}.`; G.board.conf=clamp(G.board.conf-(pos-t)*4,0,100); }
  if(relegated) G.board.conf=clamp(G.board.conf-15,0,100);
  summary.humans[hid].verdict=verdict; summary.humans[hid].promoted=promoted; summary.humans[hid].relegated=relegated; summary.humans[hid].champions=champs;
  feed(`${mgrName(hid)}: ${club(G.userClubId).name} finish ${ordinal(pos)} in the ${TR.World.DIV_NAMES[u.div]}${champs?' as champions':promoted?' and win promotion':relegated?' and are relegated':''}.`, hid);
  });
  summary.verdict=(summary.humans[G.persp]&&summary.humans[G.persp].verdict)||''; G.history.unshift(summary);
  for(const [id,d] of moves){ const c=club(id); c.div=d; }
  // reputation drift
  for(const c of G.clubs){ const tgt=[80,60,44][c.div]; const p=tabs.findIndex(tt=>tt.some(r=>r.id===c.id)); c.rep=clamp(Math.round(c.rep+(tgt-c.rep)*0.15+(p>=0? (8-tabs[p].findIndex(r=>r.id===c.id))*0.3:0)),20,98); }
  // players: aging, contracts, retirement, loans
  const retired=[], left=[];
  for(const id in G.players){ const p=G.players[id];
    p.age++; p.yc=0; p.susp=0; p.inj=0; p.fit=100; p.unhappyMsg=false;
    p.hist=p.hist||[]; if(p.stats.apps) p.hist.push({s:G.year, c:p.clubId, apps:p.stats.apps, g:p.stats.goals, r:+(p.stats.ratSum/p.stats.apps).toFixed(2)});
    if(p.hist.length>12) p.hist.shift();
    initStats(p); p.form=[];
    if(p.onLoanFrom){ const from=club(p.onLoanFrom), cur=club(p.clubId); if(cur) cur.squad=cur.squad.filter(x=>x!==p.id); if(from){ from.squad.push(p.id); p.clubId=from.id; } p.onLoanFrom=null; p.loanWagePct=null; if(cur && cur.lineup){ cur.lineup.xi=cur.lineup.xi.map(x=>x===p.id?null:x); cur.lineup.bench=cur.lineup.bench.filter(x=>x!==p.id); } }
    const ovr=D.overall(p);
    const retP = p.age>=38?1 : p.age>=35? 0.45 : p.age>=33? 0.15*(ovr<60?2:1) : 0;
    if(R.chance(retP)){ retired.push(p); continue; }
    if(p.clubId){ p.yrs--; if(p.yrs<=0){ const c=club(p.clubId); if(!humanOf(c.id) && R.chance(0.6) && p.age<33){ p.yrs=R.i(1,3); p.wage=D.wageFor(p); } else { left.push(p); } } }
    p.pot=Math.max(p.pot, ovr);
  }
  for(const p of retired){ const c=club(p.clubId); if(c){ c.squad=c.squad.filter(x=>x!==p.id); if(c.lineup){ c.lineup.xi=c.lineup.xi.map(x=>x===p.id?null:x); c.lineup.bench=c.lineup.bench.filter(x=>x!==p.id);} } else G.free=G.free.filter(x=>x!==p.id); p.retired=true; delete G.players[p.id]; for(const hid of humanIds()) withHuman(hid, ()=>{ delete G.scouting.known[p.id]; }); }
  const leftBy={};
  for(const p of left){ const c=club(p.clubId); if(!c) continue; (leftBy[c.id]=leftBy[c.id]||[]).push(p.first+' '+p.last); c.squad=c.squad.filter(x=>x!==p.id); if(c.lineup){ c.lineup.xi=c.lineup.xi.map(x=>x===p.id?null:x); c.lineup.bench=c.lineup.bench.filter(x=>x!==p.id);} p.clubId=null; p.yrs=0; G.free.push(p.id); }
  // free agent pool upkeep
  G.free=G.free.filter(id=>G.players[id]); while(G.free.length>140){ const id=G.free.shift(); delete G.players[id]; }
  for(let i=0;i<20;i++){ const p=D.makePlayer(R.pick(D.POSITIONS), R.r(35,60)); p.clubId=null; p.yrs=0; initStats(p); G.players[p.id]=p; G.free.push(p.id); }
  // AI clubs refill squads
  const hmE=humanMap();
  for(const c of G.clubs){ if(hmE[c.id]) continue; let guard=0; while(squad(c).length<22 && guard++<10){ const need=aiNeed(c); const q=[48,40,34][c.div]+c.rep*0.12; const fa=G.free.map(id=>G.players[id]).filter(p=>p.pos===need.pos && D.overall(p)>=q-6).sort((a,b)=>D.overall(b)-D.overall(a))[0]; if(fa) completeTransfer(fa.id,c.id,0,D.wageFor(fa),R.i(1,3),0); else { const np=D.makePlayer(need.pos||'CM', q+R.gauss(0,3), R.i(18,24)); np.clubId=c.id; initStats(np); G.players[np.id]=np; c.squad.push(np.id); } } Wd.assignNumbers(c,G.players); c.tac.formation = R.chance(0.15)? R.pick(Object.keys(D.FORMATIONS)) : c.tac.formation; }
  // inbox summary
  for(const hid of hs) withHuman(hid, ()=>{ const u=me(); const sh=summary.humans[hid]; const verdict=sh.verdict; const myLeft=leftBy[sh.club]||[];
  say(`Season ${G.year}/${(G.year+1)%100} review`, `<p>${verdict}</p><p><b>Champions:</b> ${summary.champions.map((id,d)=>`${TR.World.DIV_NAMES[d]}: ${club(id).name}`).join('; ')}.</p><p><b>Crown Cup:</b> ${summary.cup?club(summary.cup).name:'-'}.</p><p><b>Promoted:</b> ${summary.promoted.map(a=>a.map(id=>club(id).name).join(', ')).join(' | ')}<br><b>Relegated:</b> ${summary.relegated.map(a=>a.map(id=>club(id).name).join(', ')).join(' | ')}</p>${myLeft.length?`<p>Out of contract and gone: ${myLeft.join(', ')}.</p>`:''}${retired.length?`<p>${retired.length} players retired across the country.</p>`:''}`,{from:'Chairman'});
  if(u.div!==sh.div) say(u.div<sh.div?'Promoted!':'Relegated', u.div<sh.div? `<p>${u.name} will play in the ${TR.World.DIV_NAMES[u.div]} next season. Congratulations!</p>`:`<p>${u.name} drop to the ${TR.World.DIV_NAMES[u.div]}. The board expects an immediate response.</p>`,{from:'Chairman'});
  });
  G.year++;
  setupSeason(false);
  for(const hid of hs) withHuman(hid, ()=>{
  say('New season', `<p>Welcome to the ${G.year}/${(G.year+1)%100} season. Board expectation: <b>${G.board.expectText}</b>. Transfer budget ${fmtMoney(G.fin.transferBudget)}, wage budget ${fmtMoney(G.fin.wageBudget)}/wk. The window is open until week 5.</p>`,{from:'Chairman'});
  validateUserLineup(); autoFixLineup(); });
}

// ---------- finance helpers ----------
function moveBudget(toWages, amount){ // amount in transfer crowns
  if(toWages){ if(amount>G.fin.transferBudget) return false; G.fin.transferBudget-=amount; G.fin.wageBudget+=Math.round(amount/40); }
  else { const w=Math.round(amount/40); if(G.fin.wageBudget-w < wageBill(me())) return false; G.fin.wageBudget-=w; G.fin.transferBudget+=amount; }
  return true; }
function upgrade(kind){ const u=me(); const lvl=u[kind]; if(lvl>=5) return {ok:false,msg:'Already at the top level.'}; const cost=Math.round((kind==='facilities'?600000:400000)*Math.pow(1.8,lvl-1)); if(u.balance<cost+200000) return {ok:false,msg:`Costs ${fmtMoney(cost)}: the club can't afford it right now.`}; if(G.board.conf<45) return {ok:false,msg:'The board will not approve spending until results improve.'};
  u.balance-=cost; G.fin.exp.facil+=cost; G.fin.transferBudget=Math.max(0,G.fin.transferBudget-cost*0.5); u[kind]++; return {ok:true,msg:`${kind==='facilities'?'Training facilities':'Youth academy'} upgraded to level ${u[kind]} (cost ${fmtMoney(cost)}).`}; }

// ---------- humans: join / leave / holiday ----------
function newHumanRecord(hid, name, clubId){ return Object.assign(humanBase(hid, name, false), {clubId, manager:{name:name||'The Gaffer', joined:G.year, rep:40, games:0, w:0,d:0,l:0, trophies:[], clubs:[clubId]},
  fin:null, board:null, scouting:{known:{}, assign:[], budget:0, reports:[]}, inbox:[], shortlist:[], training:{focus:'balanced', intensity:2, indiv:{}}, sacked:false, jobOffers:null}); }
// join (or take over) a club mid-save. Returns {ok, msg, restored}
function addHuman(hid, name, clubId){
  const c=club(clubId); if(!c) return {ok:false, msg:'Unknown club.'};
  const owner=humanOf(clubId); if(owner && owner!==hid) return {ok:false, msg:`${c.name} are already managed by ${mgrName(owner)}.`};
  if(G.humans[hid]){ if(!hv(hid,'sacked')) return {ok:false, msg:`${mgrName(hid)} is already managing ${clubName(hv(hid,'userClubId'))}.`};
    return withHuman(hid, ()=>takeJob(clubId)); }
  const old=G.retired&&G.retired[hid]; const rec=newHumanRecord(hid, name||(old&&old.name), clubId);
  if(old){ rec.manager=old.manager; if(name) rec.manager.name=name; if(rec.manager.clubs[rec.manager.clubs.length-1]!==clubId) rec.manager.clubs.push(clubId); if(old.training) rec.training=old.training; if(old.inbox) rec.inbox=old.inbox; delete G.retired[hid]; }
  G.humans[hid]=rec;
  withHuman(hid, ()=>{ c.lineup=Wd.pickLineup(c,G.players); c.duties=c.duties||new Array(11).fill('S'); G.board=null; G.fin=null; setupHumanSeason(true); welcomeMsg(); });
  feed(`${rec.name} takes charge of ${c.name}${old?' (back in the game)':''}.`, hid);
  save(); return {ok:true, msg:`${rec.name} is the new manager of ${c.name}.`, restored:!!old};
}
// the club goes back to the AI; the manager record is kept in G.retired for a later addHuman with the same hid
function removeHuman(hid){
  if(!G.humans[hid]) return {ok:false, msg:'No such manager.'};
  const others=humanIds().filter(h=>h!==hid); if(!others.length) return {ok:false, msg:'Cannot remove the last human manager.'};
  if(G.persp===hid) setPerspective(others[0]);
  const rec=G.humans[hid]; const cid=rec.clubId, c=club(cid);
  if(G.offers) for(const o of G.offers) if((o.status==='pending'||o.status==='countered') && (o.fromHid===hid||o.toHid===hid)){ o.status='withdrawn'; const other=o.fromHid===hid? o.toHid : o.fromHid; const p=P(o.pid); sayTo(other, `Deal off${p?': '+p.last:''}`, `<p>${rec.name} has left the game, so the offer (${offerLabel(o)}) is off.</p>`, {from:'Chief executive', offer:o.id}); }
  G.retired=G.retired||{}; G.retired[hid]={hid, name:rec.name, manager:rec.manager, training:rec.training, inbox:(rec.inbox||[]).slice(0,60), left:{season:G.year, week:G.week, clubId:cid}};
  delete G.humans[hid];
  if(c && !rec.sacked){ c.lineup=null; feed(`${rec.name} leaves ${c.name}; the club is back under caretaker (AI) control.`, hid); }
  save(); return {ok:true, msg:`${rec.name} has left the game.`};
}
function setHoliday(hid, on, weeks){ const h=G.humans[hid]; if(!h) return false; h.away=!!on; h.awayWeeks=on? Math.max(1,Math.round(+weeks||4)) : 0; if(on){ h.ready=false; sayTo(hid,'Holiday',`<p>You are away for ${h.awayWeeks} week${h.awayWeeks>1?'s':''}. Your assistant manager will look after ${clubName(h.clubId||hv(hid,'userClubId'))} and you return automatically.</p>`,{from:'Assistant manager'}); feed(`${h.name} goes on holiday for ${h.awayWeeks} week${h.awayWeeks>1?'s':''}.`,hid); } else feed(`${h.name} is back from holiday.`,hid); save(); return true; }

// ---------- save ----------
// JSON of the whole state; the legacy top-level per-human fields are omitted (they live in G.humans[G.persp])
function serialize(){ syncPersp(); G.uid=Math.max(G.uid||0, TR.getUid()); return JSON.stringify(G, function(k,v){ return (this===G && Object.prototype.hasOwnProperty.call(LEG,k))? undefined : v; }); }
function save(){ if(!G) return; G.uid=TR.getUid(); syncPersp();
  const hook=TR.Career&&TR.Career.saveHook; if(typeof hook==='function'){ try{ const r=hook(G); return r===undefined? true : r; }catch(e){ console.error('saveHook failed', e); return false; } }
  try{ localStorage.setItem(KEY, serialize()); return true; }catch(e){ console.error('save failed', e); if(TR.UI&&TR.UI.toast) TR.UI.toast('Could not save to browser storage: export your save!'); return false; } }
// plain-object (JSON-safe) copy of the whole multi-manager state, and its inverse
function serializeCareer(){ return JSON.parse(serialize()); }
function loadCareer(obj, hid){ return load(typeof obj==='string'? obj : JSON.parse(JSON.stringify(obj)), hid); }
// ---------- commands: the host applies these (from itself or remote clients) ----------
// Every mutation a human can make is a plain JSON command {t:..., ...}. applyCommand(humanId, cmd) -> {ok, msg, ...}
function applyCommand(hid, cmd){
  if(!G||!G.humans[hid]) return {ok:false, msg:'Unknown manager.'};
  if(!cmd||typeof cmd!=='object'||typeof cmd.t!=='string') return {ok:false, msg:'Bad command.'};
  const H=G.humans[hid];
  const num=v=>+v, isId=v=>Number.isFinite(+v);
  return withHuman(hid, ()=>{
    const u=me(); let r;
    switch(cmd.t){
      case 'ready': H.ready=true; return {ok:true, canAdvance:canAdvance()};
      case 'unready': H.ready=false; return {ok:true};
      case 'holiday': if(!(cmd.weeks>=1)) return {ok:false,msg:'Give a number of weeks.'}; setHoliday(hid,true,Math.min(30,cmd.weeks)); return {ok:true, weeks:H.awayWeeks};
      case 'back': setHoliday(hid,false); return {ok:true};
      case 'forceAdvance': if(!H.isHost) return {ok:false,msg:'Only the host can force the game on.'}; r=advance(); r.ok=true; return r;
      case 'advance': r=tryAdvance(); r.ok=!r.waiting; return r;
      case 'setLineup': { if(!Array.isArray(cmd.xi)||cmd.xi.length!==11) return {ok:false,msg:'The XI needs 11 slots.'};
        const xi=cmd.xi.map(id=>id==null?null:+id), bench=(cmd.bench||[]).map(Number);
        const mine=id=>G.players[id]&&G.players[id].clubId===u.id; if(xi.some(id=>id!=null&&!mine(id))||bench.some(id=>!mine(id))) return {ok:false,msg:'Those players are not at your club.'};
        if(new Set([...xi.filter(x=>x!=null),...bench]).size!==xi.filter(x=>x!=null).length+bench.length) return {ok:false,msg:'A player is listed twice.'};
        u.lineup={xi, bench:bench.slice(0,9)}; if(Array.isArray(cmd.duties)&&cmd.duties.length===11) u.duties=cmd.duties.map(d=>['D','S','A'].includes(d)?d:'S'); return {ok:true}; }
      case 'autoLineup': u.lineup=Wd.pickLineup(u,G.players); return {ok:true};
      case 'setTactics': { if(!cmd.tac||typeof cmd.tac!=='object') return {ok:false,msg:'No tactics.'}; for(const k in cmd.tac){ if(!(k in u.tac)) continue; if(k==='formation'){ if(!D.FORMATIONS[cmd.tac[k]]) return {ok:false,msg:'Unknown formation.'}; u.tac.formation=cmd.tac[k]; } else u.tac[k]=clamp(Math.round(+cmd.tac[k])||1,1,5); } return {ok:true}; }
      case 'setTraining': { const t=G.training; if(cmd.focus!=null){ if(!(cmd.focus in FOCUS)) return {ok:false,msg:'Unknown focus.'}; t.focus=cmd.focus; } if(cmd.intensity!=null) t.intensity=clamp(Math.round(+cmd.intensity)||2,1,3); if(cmd.indiv&&typeof cmd.indiv==='object') t.indiv=cmd.indiv; return {ok:true}; }
      // transfers: offer {kind:'transfer'|'loan', pid, fee | pct}. Against a human seller it becomes a pending offer; against the AI it is the normal bid.
      case 'offer': { if(!P(cmd.pid)) return {ok:false,msg:'Unknown player.'}; return cmd.kind==='loan'? loanRequest(+cmd.pid, num(cmd.pct)) : makeBid(+cmd.pid, num(cmd.fee)); }
      case 'terms': { if(!P(cmd.pid)) return {ok:false,msg:'Unknown player.'}; const p=P(cmd.pid); const from=club(p.clubId); if(from&&humanOf(from.id)) return {ok:false,msg:'Use an offer for a manager-owned club.'}; if(from){ if(!windowOpen()) return {ok:false,msg:'The transfer window is closed.'}; if(num(cmd.fee)>G.fin.transferBudget) return {ok:false,msg:'Over your transfer budget.'}; if(num(cmd.fee)<askingPrice(p)) return {ok:false,msg:'The bid has not been accepted.'}; }
        if(!from) return signFree(p.id,num(cmd.wage),num(cmd.yrs)); r=personalTerms(p.id,num(cmd.wage),num(cmd.yrs)); if(!r.ok) return r; completeTransfer(p.id,u.id,num(cmd.fee),num(cmd.wage),num(cmd.yrs),0); return {ok:true,msg:'Signed.'}; }
      case 'respond': return respondOffer(+cmd.offerId, hid, cmd.action, num(cmd.fee));
      case 'answerBid': return answerBid(+cmd.msgId, cmd.action, num(cmd.fee));
      case 'renew': return renewContract(+cmd.pid, num(cmd.wage), num(cmd.yrs));
      case 'release': if(!P(cmd.pid)||P(cmd.pid).clubId!==u.id) return {ok:false,msg:'Not your player.'}; return releasePlayer(+cmd.pid);
      case 'upgrade': if(cmd.kind!=='facilities'&&cmd.kind!=='academy') return {ok:false,msg:'Unknown upgrade.'}; return upgrade(cmd.kind);
      case 'moveBudget': return {ok:!!moveBudget(!!cmd.toWages, num(cmd.amount))};
      case 'scout': return cmd.pid!=null? scout(+cmd.pid) : scoutPos(String(cmd.pos), num(cmd.maxAge)||0);
      case 'shortlist': { const i=G.shortlist.indexOf(+cmd.pid); if(i>=0) G.shortlist.splice(i,1); else if(P(cmd.pid)) G.shortlist.push(+cmd.pid); return {ok:true}; }
      case 'takeJob': return takeJob(+cmd.clubId);
      // a result played on a client's own screen: the host validates the fixture and applies it
      case 'matchResult': { const f=fxById(cmd.fixture); if(!f||f.res) return {ok:false,msg:'That match has already been played.'}; if(f.h!==u.id&&f.a!==u.id) return {ok:false,msg:'Not your fixture.'};
        const rs=cmd.res; if(!rs||typeof rs!=='object'||!Number.isFinite(+rs.hs)||!Number.isFinite(+rs.as)||!rs.ps||typeof rs.ps!=='object') return {ok:false,msg:'Bad match result.'}; return finishHumanMatch(f, rs); }
      case 'simMatch': { const f=fxById(cmd.fixture); if(!f||f.res) return {ok:false,msg:'Nothing to sim.'}; if(f.h!==u.id&&f.a!==u.id) return {ok:false,msg:'Not your fixture.'}; return simHumanMatch(f); }
      default: return {ok:false, msg:'Unknown command '+cmd.t};
    }
  });
}
// make any v1/v2 object a valid v2 state (v1: no G.humans -> one human 'local')
function normalize(g){
  if(!g.humans || !Object.keys(g.humans).length){ const hid='local'; g.humans={[hid]:{hid, name:(g.manager&&g.manager.name)||'The Gaffer'}}; for(const k in LEG) g.humans[hid][LEG[k]]=g[k]===undefined?null:g[k]; g.persp=hid; }
  if(!g.persp || !g.humans[g.persp]) g.persp=Object.keys(g.humans)[0];
  const h=g.humans[g.persp]; for(const k in LEG){ if(h[LEG[k]]===undefined) h[LEG[k]]=g[k]===undefined?null:g[k]; g[k]=h[LEG[k]]; }
  let hostSeen=false; for(const id in g.humans){ const r=g.humans[id]; r.hid=id; if(r.away==null) r.away=!!r.holiday; delete r.holiday; if(r.awayWeeks==null) r.awayWeeks=r.away?4:0; if(r.ready==null) r.ready=false; if(r.joinedWeek==null) r.joinedWeek=g.week||1; if(r.isHost) hostSeen=true; else r.isHost=false; }
  if(!hostSeen) g.humans[Object.keys(g.humans)[0]].isHost=true;
  g.offers=g.offers||[]; g.feed=g.feed||[]; g.retired=g.retired||{}; if(g.mp==null) g.mp=false; if(g.pendingDay===undefined) g.pendingDay=null; g.v=STATE_VERSION; g.version=STATE_VERSION;
  return g; }
// load(): from localStorage; load(jsonString|object[, hid]): replace the whole state (optionally switch perspective)
function load(src, hid){ let g;
  if(src==null){ const s=localStorage.getItem(KEY); if(!s) return null; g=JSON.parse(s); }
  else g = typeof src==='string'? JSON.parse(src) : src;
  if(!g || !g.clubs || !g.players) throw new Error('bad save');
  G=normalize(g); if(hid && G.humans[hid]) setPerspective(hid); TR.setUid(Math.max(G.uid||0, TR.getUid())); return G; }
function hasSave(){ try{ return !!localStorage.getItem(KEY); }catch(e){ return false; } }
function exportSave(){ save(); const blob=new Blob([serialize()],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`TouchlineRepublic_${me().short}_${G.year}_w${G.week}.json`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},500); }
function importSave(text){ const g=JSON.parse(text); if(!g || !g.clubs || !g.players || !(g.userClubId||g.humans)) throw new Error('bad save'); G=normalize(g); TR.setUid(Math.max(G.uid||0,TR.getUid())); save(); }
function deleteSave(){ localStorage.removeItem(KEY); G=null; }

TR.Career={ get G(){return G;}, serialize, newCareer, load, save, hasSave, exportSave, importSave, deleteSave, advance, finishUserMatch, applyResult, table, position, club, me, squad, wageBill, dateOf, fmtDate, windowOpen,
  nextUserFixture, validateUserLineup, autoFixLineup, lineupFor, aiTactics, makeBid, personalTerms, completeTransfer, loanRequest, signFree, renewContract, releasePlayer, answerBid, searchPlayers, knowledge, scout, scoutPos,
  askingPrice, wageDemand, interested, moveBudget, upgrade, takeJob, ordinal, clubName, CUP_NAMES, CUP_WEEKS, LEAGUE_START, SEASON_WEEKS, FOCUS, scoutReport, seasonEnd, weekly, playSim, inXI,
  // multi-manager
  setPerspective, withHuman, canAdvance, waitingFor, tryAdvance, setReady, applyCommand, serializeCareer, loadCareer, pendingOffersFor, markHvh, STATE_VERSION, P, fixturesThisWeek, humanOf, humanClubIds, humanIds, activeHumans, freeClubs, human, addHuman, removeHuman, setHoliday, feed, serialize,
  finishHumanMatch, simHumanMatch, dayComplete, respondOffer, offersFor, saveHook:null };
})();
