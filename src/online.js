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
  const g=G(); if(g.pendingDay){ const f=O.myPendingFixture(); if(f){ const key=`${g.year}-${g.week}-${g.pendingDay.day}-${f.id}`; if(!shown[key]){ shown[key]=1; setTimeout(()=>{ if(matchActive()||!G().pendingDay) return; if(f.hvh && f.a===C0().me().id) O.waitModal(f); else if(TR.CareerUI.matchdayModal) TR.CareerUI.matchdayModal(f); },50); } } } };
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
  C.advance=function(){ const r=orig.advance.apply(C,arguments); dirty(); setTimeout(()=>O.uiSync(),0); return r; };
  C.finishUserMatch=function(){ const r=orig.finishUserMatch.apply(C,arguments); dirty(); return r; };
  C.applyCommand=function(){ const r=orig.applyCommand.apply(C,arguments); dirty(); return r; }; }
function removeHooks(){ if(!orig) return; const C=C0(); for(const k of ['save','advance','finishUserMatch','applyCommand']) C[k]=orig[k]; orig=null; }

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
O._startHost=async function(o){
  installHostHooks(); O.role='host'; O.hid='host'; O.status='connecting';
  const net=O.net=new Net.Host({ transport:o.transport||'peer', game:hostAdapter(), name:o.name, hostHid:'host', roomName:o.roomName||(o.name+"'s league"), code:o.code, throttleMs:o.throttleMs, awayAfterMs:o.awayAfterMs });
  if(o.members) net.restoreMembers(o.members);
  net.on('members',()=>{ lsSet('tlr_members_'+net.room.code, net.exportMembers()); O.emit('members'); O.emit('change'); });
  net.on('chat',m=>O.emit('chat',m)); net.on('broadcast',()=>O.emit('change'));
  net.on('command',()=>{ O.emit('change'); }); net.on('claim',()=>{ O.emit('members'); });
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
  net.on('state',()=>applyRemoteState());
  net.on('meta',()=>{ O.emit('members'); O.emit('change'); }); net.on('chat',m=>O.emit('chat',m));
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
})();
