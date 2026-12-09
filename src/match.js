// ---------- match.js : playable match engine (fixed 60 Hz) ----------
'use strict';
(function(){
const {R,clamp,lerp} = TR;
const PL=105, PW=68, GY1=34-3.66, GY2=34+3.66, GH=2.44, G=9.81, DT=1/60;
const BOXD=16.5, BOXY1=34-20.16, BOXY2=34+20.16;
const hyp=Math.hypot;

const DIFF = { // AI multipliers
  0:{react:0.55, err:1.5, uerr:0.7, tackle:-0.10, assist:1.0, name:'Amateur'},
  1:{react:0.32, err:1.0, uerr:1.0, tackle:0.0, assist:0.7, name:'Pro'},
  2:{react:0.18, err:0.7, uerr:1.15, tackle:0.08, assist:0.45, name:'World Class'}
};

function mkMP(p,t,slot){
  return {p, team:t, slot, x:0,y:0,vx:0,vy:0, face:t.dir>0?0:Math.PI, energy: clamp((p.fit==null?100:p.fit)/100,0.35,1),
    state:'run', st:0, cool:0, tx:0,ty:0, yellow:0, off:false, injured:false, stride:0, decT:0.3, run:0, evade:0, skillCool:0, tackCool:0,
    onAt:0, ms:{goals:0,assists:0,shots:0,onT:0,passes:0,passOk:0,tackles:0,inter:0,saves:0,fouls:0,keyp:0,yel:0,red:0,conc:0,mins:0,rating:6.0}};
}
function mkTeam(src, side){
  const t = {side, id:src.id, name:src.name, short:src.short||src.name.slice(0,3).toUpperCase(), kit:src.kit,
    tac:Object.assign({formation:'4-4-2',mentality:3,pressing:2,width:2,tempo:2,line:2,passing:2}, src.tac||{}),
    duties:(src.duties||[]).slice(), players:[], bench:(src.bench||[]).slice(), subsLeft:5, subLog:[], score:0, dir: side===0?1:-1,
    stats:{shots:0,onT:0,poss:0,passes:0,passOk:0,fouls:0,corners:0,yel:0,red:0,tackles:0,saves:0,offs:0}, gone:[], penId:src.penTaker||null };
  src.players.forEach((p,i)=> t.players.push(mkMP(p,t,i)));
  return t;
}
// multi-user support (human v human): M.users=[bool,bool] marks human-controlled sides, M.ctl[side] holds each side's control state
// (cp, swCool, queued, ...). Single-user play keeps using M itself as the control state (C(M,side) === M) so nothing changes there.
const isU=(M,s)=> M.users? !!M.users[s] : M.user===s;
const anyU=M=> M.users? (M.users[0]||M.users[1]) : M.user!==null;
const C=(M,s)=> M.ctl? M.ctl[s] : M;
const inpOf=(inp,s)=> inp&&inp.by? inp.by[s] : inp;
function mkCtl(){ return {cp:null, swCool:0, queued:null, power:0, charging:null, pendingSwitch:null, aimX:0, aimY:0}; }
function multi(M, users){ M.users=users||[false,false]; M.ctl=[mkCtl(),mkCtl()]; M.mgd=[true,true]; M.user=null; return M; }
const ax=(t,x)=> t.dir>0? x : PL-x;            // attack-frame x (0 = own goal line)
const goalX=t=> t.dir>0? PL : 0;
const ownGX=t=> t.dir>0? 0 : PL;
const at=(mp,k)=> mp.p.a[k] * (0.82 + 0.18*mp.energy) * (0.94 + 0.12*((mp.p.mor==null?70:mp.p.mor)/100));
function maxSpeed(mp, sprint){ const pac = mp.p.a.pac; let v = 5.0 + pac*0.042; v *= (0.8 + 0.2*mp.energy); if(!sprint) v*=0.74; if(mp.injured) v*=0.55; return v; }
function accel(mp){ return 9 + mp.p.a.acc*0.09; }

function create(o){
  const M = { home:mkTeam(o.home,0), away:mkTeam(o.away,1), user:o.userSide==null?null:o.userSide, diff:DIFF[o.difficulty==null?1:o.difficulty], diffLv:o.difficulty==null?1:o.difficulty,
    halfLen:o.halfLen||300, gameSec:0, half:1, state:'kickoff', added:0, t:0, ball:{x:52.5,y:34,z:0,vx:0,vy:0,vz:0,owner:null,last:null,lastTeam:null,cool:null,coolT:0,offRecv:null,passer:null,passT:0,shot:false,shotBy:null,spin:0,rot:0,target:null},
    events:[], comm:[], restart:null, cp:null, swCool:0, queued:null, power:0, charging:null, celebrate:0, onEnd:o.onEnd||null, onHalf:o.onHalf||null,
    cup:!!o.cup, needWinner:!!o.needWinner, speed:1, possT:[0,0], lastPossTeam:0, sound:o.sound!==false, autoSwitch:true, highlight:[], finished:false, aimX:0, aimY:0, flash:null, dbg:{rs:{},ok:0,int:0,out:0,kt:{}} };
  M.teams=[M.home,M.away];
  M.gameScale = 2700 / M.halfLen;
  for(const t of M.teams) placeShape(M,t,true);
  setupRestart(M,'kickoff',0,52.5,34);
  say(M, `${M.home.name} v ${M.away.name}. ${M.home.name} get us under way.`, 1);
  return M;
}
function say(M, txt, imp){ M.comm.push({t:M.gameSec, txt, imp:imp||0}); if(M.comm.length>30) M.comm.shift(); }
function minuteStr(M){ const m=Math.floor(M.gameSec/60); const base=M.half===1?45:90; return m>=base? `${base}+${m-base+1}'` : `${m+1}'`; }
function opp(M,t){ return t===M.home?M.away:M.home; }
function active(t){ return t.players.filter(p=>!p.off); }
function addEvent(M,e){ e.min=Math.min(Math.floor(M.gameSec/60)+1, M.half===1?45+5:90+8); e.half=M.half; M.events.push(e); }

// ---------------- formation / shape ----------------
function slotOf(t,mp){ const F=TR.Data.FORMATIONS[t.tac.formation]||TR.Data.FORMATIONS['4-4-2']; return F[mp.slot] || F[F.length-1]; }
function shapeTarget(M,t,mp,phaseAtt){
  const s = slotOf(t,mp); const pos=s[0]; let sx=s[1], sy=s[2];
  const b=M.ball; const bx = ax(t,b.x)/PL, byn = t.dir>0? b.y/PW : 1-b.y/PW;
  const tac=t.tac; const ment=(tac.mentality-3), line=(tac.line-2);
  const duty = t.duties[mp.slot]||'S';
  let L, c;
  if(phaseAtt){ L = 0.56 + ment*0.02; c = clamp(0.24 + bx*0.62 + ment*0.035 + line*0.02, 0.3, 0.74); }
  else { L = 0.40 - line*0.03; c = clamp(0.12 + bx*0.56 + ment*0.025 + line*0.04, 0.24, 0.64); }
  let nx = c + (sx-0.44)*(L/0.48);
  if(duty==='A') nx += phaseAtt? 0.06 : 0.02; else if(duty==='D') nx -= phaseAtt? 0.06 : 0.02;
  const wid = phaseAtt? [0.82,1.0,1.12][tac.width-1] : [0.66,0.76,0.86][tac.width-1];
  let ny = 0.5 + (sy-0.5)*wid + (byn-0.5)*(phaseAtt?0.18:0.32);
  if(!phaseAtt){ // defenders never ahead of the ball by much, never deep in the net
    if(pos==='CB'||pos==='FB') nx = Math.min(nx, bx - 0.04 + (pos==='FB'?0.03:0));
    nx = Math.max(nx, 0.07);
  }
  nx = clamp(nx, 0.05, 0.93); ny = clamp(ny, 0.04, 0.96);
  let wx = t.dir>0? nx*PL : PL-nx*PL; let wy = t.dir>0? ny*PW : PW-ny*PW;
  return [wx, wy, pos];
}
function placeShape(M,t,snap){
  for(const mp of active(t)){ if(mp.slot===0){ mp.tx=ownGX(t)+t.dir*1; mp.ty=34; } else { const [x,y]=shapeTarget(M,t,mp,false); mp.tx=x; mp.ty=y; } if(snap){ mp.x=mp.tx; mp.y=mp.ty; } }
}
// second-last defender line (attack frame of attacking team t)
function offsideLine(M,t){ const o=opp(M,t); const xs=active(o).map(p=>ax(t,p.x)).sort((a,b)=>b-a); const l=xs.length>1?xs[1]:PL; return Math.max(l, Math.max(ax(t,M.ball.x), PL/2)); }

// ---------------- restarts ----------------
function setupRestart(M,type,side,x,y,extra){
  const t=M.teams[side], o=opp(M,t), b=M.ball;
  M.state = type==='kickoff'?'kickoff':'restart';
  b.x=x; b.y=y; b.z=0; b.vx=b.vy=b.vz=0; b.owner=null; b.shot=false; b.offRecv=null; b.target=null;
  M.restart = {type, side, x, y, t:0, taker:null, ready:false, extra:extra||{}}; M.dbg.rs[type]=(M.dbg.rs[type]||0)+1;
  for(const c of (M.ctl||[M])){ c.queued=null; c.charging=null; c.power=0; }
  if(M.gameSec>3300) for(const tt of M.teams){ if(M.gameSec-(tt.lastSubCheck||0)>480){ tt.lastSubCheck=M.gameSec; aiSubs(M,tt); } else if(tt.players.some(q=>q.injured&&!q.off)) aiSubs(M,tt); }
  // positions
  const atk = type!=='goalkick';
  for(const tt of M.teams){
    const isT = tt===t;
    for(const mp of active(tt)){
      mp.state='run'; mp.st=0; mp.run=0;
      if(mp.slot===0){ mp.tx=ownGX(tt)+tt.dir*(type==='goalkick'&&isT?5.5:1.2); mp.ty=34; continue; }
      const [sx,sy,pos] = shapeTarget(M,tt,mp, isT? atk : false); mp.tx=sx; mp.ty=sy;
      if(type==='kickoff'){ // own half, outside circle
        const lim = PL/2 - tt.dir*1.0; mp.tx = tt.dir>0? Math.min(mp.tx, lim) : Math.max(mp.tx, lim);
        const d=hyp(mp.tx-52.5, mp.ty-34); if(!isT && d<10){ const k=10/(d||1); mp.tx=52.5+(mp.tx-52.5)*k; mp.ty=34+(mp.ty-34)*k; mp.tx = tt.dir>0? Math.min(mp.tx, lim):Math.max(mp.tx,lim); }
      }
    }
  }
  // corner: attackers into box, defenders mark
  if(type==='corner' || (type==='freekick' && Math.abs(ax(t,x)-PL) < 40 && ax(t,x) > 70)){
    const gx=goalX(t); const ats=active(t).filter(p=>p.slot!==0).sort((a,b)=>a.p.a.hea<b.p.a.hea?1:-1);
    const spots=[[11,30],[8,36],[13,40],[6,33],[16,34],[20,26]];
    ats.slice(0,type==='corner'?5:4).forEach((mp,i)=>{ const s=spots[i]; mp.tx=gx - t.dir*s[0]; mp.ty=s[1]+R.r(-1.5,1.5); });
    const dfs=active(o).filter(p=>p.slot!==0).sort((a,b)=>a.p.a.mrk<b.p.a.mrk?1:-1);
    dfs.slice(0,6).forEach((mp,i)=>{ const s=spots[i%spots.length]; mp.tx=gx - t.dir*(s[0]-1.2); mp.ty=s[1]+0.8; });
  }
  if(type==='penalty'){
    const gx=goalX(t);
    for(const tt of M.teams) for(const mp of active(tt)){ if(mp.slot===0 && tt===o){ mp.tx=gx; mp.ty=34; continue; }
      if(Math.abs(mp.tx-gx)<20){ mp.tx = gx - t.dir*R.r(20,24); } }
  }
  // wall for free kicks near goal
  if(type==='freekick'){
    const gx=goalX(t), d=hyp(gx-x, 34-y);
    if(d<32){ const ux=(gx-x)/d, uy=(34-y)/d; const n = d<22?4:3; const dfs=active(o).filter(p=>p.slot!==0).sort((a,b)=>hyp(a.x-x,a.y-y)-hyp(b.x-x,b.y-y)).slice(0,n);
      dfs.forEach((mp,i)=>{ const off=(i-(n-1)/2)*0.75; mp.tx = x+ux*9.15 - uy*off; mp.ty=y+uy*9.15+ux*off; mp.wall=true; }); }
  }
  // keep opponents 9m away
  for(const mp of active(o)){ if(mp.wall||mp.slot===0) continue; const d=hyp(mp.tx-x,mp.ty-y); if(d<9.2){ const k=9.2/(d||1); mp.tx=x+(mp.tx-x)*k; mp.ty=y+(mp.ty-y)*k; } }
  // taker
  let taker;
  if(type==='goalkick') taker = t.players[0].off? active(t)[0] : t.players[0];
  else if(type==='penalty'){ taker = active(t).find(q=>q.p.id===t.penId) || active(t).filter(p=>p.slot!==0).sort((a,b)=>(b.p.a.sho+b.p.a.cmp)-(a.p.a.sho+a.p.a.cmp))[0]; }
  else if(type==='corner'||type==='freekick'){ const pool=active(t).filter(p=>p.slot!==0); const d0=pool.slice().sort((a,b)=>hyp(a.x-x,a.y-y)-hyp(b.x-x,b.y-y));
    const best=pool.slice().sort((a,b)=>(b.p.a.pas+b.p.a.vis)-(a.p.a.pas+a.p.a.vis))[0]; taker = (type==='corner'||Math.abs(ax(t,x)-PL)<35)? best : d0[0]; }
  else taker = active(t).filter(p=>p.slot!==0).sort((a,b)=>hyp(a.tx-x,a.ty-y)-hyp(b.tx-x,b.ty-y))[0];
  const back = t.dir; // stand behind ball
  if(type==='throw'){ taker.tx=x; taker.ty=y<1?-0.4:PW+0.4; }
  else if(type==='kickoff'){ taker.tx=x-back*0.6; taker.ty=y; const mate=active(t).filter(p=>p!==taker&&p.slot!==0).sort((a,b)=>hyp(a.tx-x,a.ty-y)-hyp(b.tx-x,b.ty-y))[0]; if(mate){ mate.tx=x-back*1.5; mate.ty=y+6; } }
  else { const gx=goalX(t); const d=hyp(gx-x,34-y)||1; taker.tx=x-(gx-x)/d*1.2; taker.ty=y-(34-y)/d*1.2; if(type==='corner'){ taker.tx = x + (x<1?-1:1)*0.8; taker.ty = y + (y<1?-0.8:0.8); } }
  M.restart.taker=taker;
  if(isU(M,side)) setCP(M, taker, side);
  for(const mp of active(o)) mp.wall = mp.wall||false;
}
function setCP(M,mp,side){ if(!mp) return; C(M,side==null?mp.team.side:side).cp=mp; }

function takeRestart(M, kind, dirx, diry, power){
  const rs=M.restart, b=M.ball, mp=rs.taker, t=mp.team;
  b.x=rs.x; b.y=rs.y; b.z= rs.type==='throw'?1.8:0; b.owner=mp; M.state='play'; mp.x=rs.x-(dirx||0)*0.5; mp.y=rs.y-(diry||0)*0.5;
  for(const tt of M.teams) for(const p of tt.players) p.wall=false;
  const was=rs.type; M.restart=null; b.owner=null;
  if(was==='penalty'){ shootBall(M, mp, power==null?0.75:power, diry, true); return; }
  if(was==='throw'){ const tgt = pickPassTarget(M, mp, dirx, diry, 'pass', 22); if(tgt) passTo(M, mp, tgt, 'throw'); else { kick(M, mp, (dirx||t.dir)*11, (diry||0)*11, 3, 'throw'); } return; }
  if(was==='kickoff'){ const tgt=pickPassTarget(M,mp, dirx||-t.dir, diry||0,'pass',30) ; if(tgt) passTo(M,mp,tgt,'pass'); else kick(M,mp,-t.dir*9,0,0,'pass'); return; }
  if(kind==='shoot'){ shootBall(M, mp, power==null?0.7:power, diry, false); return; }
  if(kind==='lob' || was==='corner'){ const tgt = pickPassTarget(M, mp, dirx, diry, 'lob', 60); if(tgt) lobTo(M, mp, tgt.x, tgt.y, tgt); else lobTo(M, mp, goalX(t)-t.dir*9, 34, null); return; }
  if(kind==='through'){ const tgt=pickPassTarget(M,mp,dirx,diry,'through',45); if(tgt) throughTo(M,mp,tgt); else passDir(M,mp,dirx,diry); return; }
  const tgt = pickPassTarget(M, mp, dirx, diry, 'pass', was==='goalkick'?60:45);
  if(tgt){ const d=hyp(tgt.x-mp.x,tgt.y-mp.y); if(d>34) lobTo(M,mp,tgt.x,tgt.y,tgt); else passTo(M,mp,tgt,'pass'); } else passDir(M,mp,dirx||t.dir,diry||0);
}

// ---------------- ball actions ----------------
function kick(M, mp, vx, vy, vz, type){
  const b=M.ball; M.kickT=M.t; b.owner=null; b.vx=vx; b.vy=vy; b.vz=vz; b.z=Math.max(b.z,0.05); b.last=mp; b.lastTeam=mp.team; b.cool=mp; b.coolT=0.28; b.shot=false; b.target=null;
  b.spin = (R.f()-0.5)*0.6; mp.cool=0.25; M.lastPossTeam=mp.team.side;
  if(M.sound) TR.Audio.kick(clamp(hyp(vx,vy)/30,0,1));
  b.kickType=type;
}
function errAng(M, mp, attr, base){ const pres = pressure(M,mp); const e = base * (1.25 - at(mp,attr)/100) * (1 + pres*0.8) * (isAI(M,mp)? M.diff.err : M.diff.uerr); return R.gauss(0, e); }
function isAI(M,mp){ return !isU(M,mp.team.side); }
function pressure(M,mp){ const o=opp(M,mp.team); let m=99; for(const q of active(o)){ const d=hyp(q.x-mp.x,q.y-mp.y); if(d<m) m=d; } return clamp(1-(m-0.8)/3.5,0,1); }
function rot(x,y,a){ const c=Math.cos(a),s=Math.sin(a); return [x*c-y*s, x*s+y*c]; }
const FRIC=0.55, CDEC=1.2;
function passSpeedFor(d){ return clamp(FRIC*d + 9 + CDEC*d/15, 9, 32); }
function markOffside(M, passer, recv){
  const t=passer.team, b=M.ball; if(!recv) { b.offRecv=null; return; }
  const rx=ax(t,recv.x); const line=offsideLine(M,t);
  b.offRecv = (rx > line+0.3 && rx > PL/2 && rx > ax(t,b.x)) ? recv : null;
}
function passTo(M, mp, recv, type){
  const b=M.ball; const d=hyp(recv.x-b.x, recv.y-b.y);
  let v=passSpeedFor(d); const tt=d/(v*0.8); let tx=recv.x+recv.vx*tt*0.85, ty=recv.y+recv.vy*tt*0.85;
  const dd=hyp(tx-b.x,ty-b.y)||1; v=passSpeedFor(dd);
  let ux=(tx-b.x)/dd, uy=(ty-b.y)/dd; [ux,uy]=rot(ux,uy, errAng(M,mp,'pas',0.09) + 0);
  v *= 1 + R.gauss(0, 0.05*(1.3-at(mp,'pas')/100));
  if(type==='throw') v=Math.min(v,16);
  markOffside(M, mp, recv);
  kick(M, mp, ux*v, uy*v, type==='throw'?1.5: (d>25?1.2:0), type);
  b.target={x:tx,y:ty,recv}; b.passer=mp; b.passT=0;
  mp.ms.passes++; mp.team.stats.passes++;
  recv.wait=dd/(v*0.7)+0.6;
  if(isU(M,mp.team.side)) C(M,mp.team.side).pendingSwitch = recv;
}
function throughTo(M, mp, recv){
  const b=M.ball, t=mp.team; const gx=goalX(t);
  // lead into space toward goal / run direction
  let dx = recv.vx, dy=recv.vy; const sp=hyp(dx,dy);
  let lx = t.dir, ly = (34-recv.y)/40; if(sp>2){ lx=lx*0.6 + dx/sp*0.4; ly=ly*0.6+dy/sp*0.4; }
  const ln=hyp(lx,ly)||1; lx/=ln; ly/=ln;
  const lead = 6 + at(recv,'pac')/18;
  let tx=clamp(recv.x+lx*lead, 1, PL-1), ty=clamp(recv.y+ly*lead, 2, PW-2);
  if(Math.abs(tx-gx)<4) tx = gx - t.dir*5;
  const d=hyp(tx-b.x,ty-b.y)||1; let v=clamp(FRIC*d+3.5+CDEC*d/14,8,30);
  let ux=(tx-b.x)/d, uy=(ty-b.y)/d; [ux,uy]=rot(ux,uy, errAng(M,mp,'vis',0.08));
  markOffside(M, mp, recv);
  kick(M, mp, ux*v, uy*v, 0, 'through'); b.target={x:tx,y:ty,recv}; b.passer=mp; b.passT=0;
  recv.run=2.0; recv.runTx=tx; recv.runTy=ty; recv.wait=1.6; mp.ms.passes++; mp.team.stats.passes++;
  if(isU(M,mp.team.side)) C(M,mp.team.side).pendingSwitch = recv;
}
function lobTo(M, mp, tx, ty, recv){
  const b=M.ball; let d=hyp(tx-b.x,ty-b.y)||1;
  if(recv){ const T0=0.7+d/24; tx+=recv.vx*T0*0.6; ty+=recv.vy*T0*0.6; d=hyp(tx-b.x,ty-b.y)||1; }
  const T = 0.75 + d/24; const vh = d/T * 1.06; const vz = G*T/2;
  let ux=(tx-b.x)/d, uy=(ty-b.y)/d; [ux,uy]=rot(ux,uy, errAng(M,mp,'pas',0.07));
  const pe = 1 + R.gauss(0, 0.06*(1.3-at(mp,'pas')/100));
  if(recv) markOffside(M, mp, recv); else b.offRecv=null;
  kick(M, mp, ux*vh*pe, uy*vh*pe, vz*pe, 'lob'); b.target={x:tx,y:ty,recv}; b.passer=mp; b.passT=0;
  mp.ms.passes++; mp.team.stats.passes++; if(recv){ recv.wait=T+0.8; if(isU(M,mp.team.side)) C(M,mp.team.side).pendingSwitch=recv; }
}
function passDir(M, mp, dx, dy){ const d=hyp(dx,dy)||1; kick(M,mp,dx/d*14,dy/d*14,0,'pass'); M.ball.offRecv=null; mp.ms.passes++; mp.team.stats.passes++; }

function pickPassTarget(M, mp, dx, dy, kind, maxD){
  const t=mp.team, b=M.ball; let best=null, bs=-1e9;
  let dl=hyp(dx||0,dy||0); let ux,uy; if(dl<0.2){ ux=Math.cos(mp.face); uy=Math.sin(mp.face); dl=0; } else { ux=dx/dl; uy=dy/dl; }
  for(const q of active(t)){ if(q===mp) continue; const rx=q.x-b.x, ry=q.y-b.y; const d=hyp(rx,ry); if(d<3 || d>maxD) continue;
    const cos=(rx*ux+ry*uy)/d; if(cos < (kind==='lob'?0.55:0.62)) continue;
    let s = cos*3 - Math.abs(d-(kind==='lob'?25:15))*0.03;
    s -= laneRisk(M, t, b.x,b.y, q.x,q.y)*(kind==='lob'?0.3:1.4);
    if(kind==='through') s += (ax(t,q.x)-ax(t,b.x))*0.05;
    if(q.slot===0) s-=1.5;
    if(s>bs){ bs=s; best=q; }
  }
  return best;
}
function laneRisk(M,t,x1,y1,x2,y2){
  const o=opp(M,t); const dx=x2-x1, dy=y2-y1, L2=dx*dx+dy*dy||1; let risk=0;
  for(const q of active(o)){ let u=((q.x-x1)*dx+(q.y-y1)*dy)/L2; if(u<0.05||u>1.05) continue; u=Math.min(u,1); const px=x1+dx*u, py=y1+dy*u; const m=hyp(q.x-px,q.y-py);
    const reach = 0.9 + u*Math.sqrt(L2)*0.07; const r = clamp(1-(m-reach*0.4)/(reach*1.6),0,1); if(r>risk) risk=r; }
  return risk;
}
function shootBall(M, mp, power, aimY, isPen){
  const t=mp.team, b=M.ball; const gx=goalX(t);
  // aim: corner chosen by input (aimY -1..1) else far post-ish
  let ty;
  if(aimY && Math.abs(aimY)>0.25) ty = 34 + Math.sign(aimY)*R.r(2.0,3.2) * (t.dir>0?1:1);
  else ty = 34 + (b.y<34? 1:-1)*R.r(0.5,3.0);
  const dist=hyp(gx-b.x, ty-b.y)||1;
  const pw = clamp(power,0.05,1);
  let v = (13 + pw*19) * (0.72 + at(mp,'sho')/350) ; if(isPen) v=Math.max(v,20);
  let ux=(gx-b.x)/dist, uy=(ty-b.y)/dist;
  const eBase = isPen? 0.04 : 0.085 + Math.max(0,dist-10)*0.003;
  const over = pw>0.9? (pw-0.9)*6 : 0;
  [ux,uy]=rot(ux,uy, errAng(M,mp,'sho',eBase) + R.gauss(0,errAng(M,mp,'cmp',0.02)));
  const T = dist / (v*0.92);
  let vz = (0.15 + pw*pw*0.5 + over) * G*T/2 + R.r(0,1.2) + (isPen?0:Math.max(0,dist-18)*0.04);
  if(b.z>0.6) vz += 1.0;
  kick(M, mp, ux*v, uy*v, vz, 'shot'); b.shot=true; b.shotBy=mp; b.offRecv=null; b.target=null;
  mp.ms.shots++; t.stats.shots++; b.shotDist=dist;
  const xg = clamp(0.5/(1+dist*dist/90),0.02,0.8); b.shotXg=xg;
  if(isPen) say(M, `${mp.p.last} steps up...`, 1); else say(M, R.pick([`${mp.p.last} shoots!`, `${mp.p.last} lets fly!`, `Strike from ${mp.p.last}!`, `${mp.p.last} goes for goal!`]), 1);
  if(M.sound && dist<25) TR.Audio.setCrowd(0.85);
}

// ---------------- player movement ----------------
function steer(mp, tx, ty, sprint, dt, arrive){
  const dx=tx-mp.x, dy=ty-mp.y, d=hyp(dx,dy); let vmax=maxSpeed(mp,sprint);
  let dvx=0, dvy=0;
  if(d>0.15){ const slow = arrive? clamp(d/2.2,0.12,1):1; dvx=dx/d*vmax*slow; dvy=dy/d*vmax*slow; }
  applyVel(mp, dvx, dvy, dt);
}
function applyVel(mp, dvx, dvy, dt){
  const a=accel(mp)*dt; let ex=dvx-mp.vx, ey=dvy-mp.vy; const e=hyp(ex,ey); if(e>a){ ex*=a/e; ey*=a/e; }
  mp.vx+=ex; mp.vy+=ey; const sp=hyp(mp.vx,mp.vy);
  if(sp>0.4){ const want=Math.atan2(mp.vy,mp.vx); let df=want-mp.face; while(df>Math.PI)df-=2*Math.PI; while(df<-Math.PI)df+=2*Math.PI; mp.face += df*clamp(dt*10,0,1); }
}
function face(mp, x, y){ mp.face=Math.atan2(y-mp.y, x-mp.x); }

// ---------------- AI ----------------
function teamPhase(M,t){ const b=M.ball; if(b.owner) return b.owner.team===t; if(b.lastTeam) return b.lastTeam===t && b.kickType!=='shot'; return false; }
function predictPath(M){ // ball positions at 0,0.25..2.5s (numerical, matches ballStep)
  const b=M.ball; const pts=[]; let x=b.x,y=b.y,z=b.z,vx=b.vx,vy=b.vy,vz=b.vz; const h=1/40;
  for(let k=0;k<=100;k++){ if(k%10===0) pts.push([x,y,z]); 
    if(z>0||vz>0){ vz-=G*h; z+=vz*h; if(z<=0){ z=0; if(vz<-1.8){ vz=-vz*0.48; vx*=0.82; vy*=0.82; } else vz=0; } }
    else { const sp=hyp(vx,vy); if(sp>0){ const ns=Math.max(0,sp*Math.exp(-FRIC*h)-CDEC*h); vx*=ns/sp; vy*=ns/sp; } }
    x+=vx*h; y+=vy*h; }
  return pts; // index i -> time i*0.25
}
function predictBall(M, s){ const b=M.ball; if(b.owner) return [b.x,b.y]; const P=M._path||(M._path=predictPath(M)); const i=clamp(s/0.25,0,P.length-1); const i0=Math.floor(i), i1=Math.min(P.length-1,i0+1), f=i-i0; return [lerp(P[i0][0],P[i1][0],f), lerp(P[i0][1],P[i1][1],f)]; }
function reachTime(M, mp){ const P=M._path; let tt=1e9;
  for(let k=0;k<P.length;k++){ const s=k*0.25; const [px,py,pz]=P[k]; if(px<-1||px>PL+1||py<-1||py>PW+1) break; const d=hyp(px-mp.x,py-mp.y); const need=d/maxSpeed(mp,true)+0.1; if(need<=s && pz<2.4){ tt=s; break; } }
  if(tt===1e9){ const L=P[P.length-1]; tt=2.5+hyp(L[0]-mp.x,L[1]-mp.y)/maxSpeed(mp,true); }
  return tt; }
function chooseChasers(M){
  const b=M.ball; const res=[null,null];
  if(b.owner) return res;
  M._path=predictPath(M);
  const best=[null,null], bt=[1e9,1e9];
  for(const t of M.teams) for(const mp of active(t)){
    if(mp.state==='down') continue;
    if(mp.slot===0 && !inOwnBox(t, b.x, b.y, 2)) continue;
    let tt=reachTime(M,mp); if(b.target && b.target.recv===mp) tt-=0.35;
    if(tt<bt[t.side]){ bt[t.side]=tt; best[t.side]=mp; }
  }
  const pt = b.lastTeam ? b.lastTeam.side : 0;
  res[pt]=best[pt];
  const ot=1-pt; const react = (isU(M,ot)? 0.1 : 0.12+M.diff.react*0.5);
  if(M.t-(M.kickT||0) < react) res[ot]=M.prevChasers?M.prevChasers[ot]:null;
  else if(!b.target || bt[ot] < bt[pt]+0.45) res[ot]=best[ot];
  return res;
}
function inOwnBox(t,x,y,m){ m=m||0; const a=ax(t,x); return a<=BOXD+m && y>=BOXY1-m && y<=BOXY2+m; }
function inBoxOf(t,x,y){ const a=ax(t,x); return a>=PL-BOXD && y>=BOXY1 && y<=BOXY2; } // attacking box of t

function aiTeam(M, t, dt, chasers){
  const b=M.ball, o=opp(M,t), att=teamPhase(M,t);
  const carrier=b.owner; const press = t.tac.pressing;
  // defensive assignments
  let pressers=[];
  if(carrier && carrier.team===o && carrier.slot!==0){
    const ds = active(t).filter(p=>p.slot!==0 && p.state!=='down').sort((a,c)=>hyp(a.x-carrier.x,a.y-carrier.y)-hyp(c.x-carrier.x,c.y-carrier.y));
    const cx = ax(t, carrier.x); // carrier position in t's frame (low = near t's goal)
    const n = press===3 ? 2 : press===2 ? (cx<60?2:1) : (cx<40?2:1);
    pressers = ds.slice(0,n);
  }
  for(const mp of active(t)){
    if(isU(M,t.side) && mp===C(M,t.side).cp) continue;
    if(mp.state==='down'||mp.state==='slide') continue;
    if(mp.slot===0){ aiKeeper(M,mp,dt); continue; }
    if(carrier===mp){ aiCarrier(M,mp,dt); continue; }
    let tx,ty,sprint=false,arrive=true;
    const ch = chasers[t.side];
    if(ch===mp){ const tt = hyp(b.x-mp.x,b.y-mp.y)/maxSpeed(mp,true); const [px,py]=predictBall(M, Math.min(tt,1.5)); tx=px; ty=py; sprint=true; arrive=false; if(b.target&&b.target.recv===mp && hyp(b.target.x-mp.x,b.target.y-mp.y)<hyp(px-mp.x,py-mp.y)+1){ tx=b.target.x; ty=b.target.y; } }
    else if(pressers.includes(mp)){
      const i=pressers.indexOf(mp); const og=ownGX(t);
      const aggressive = press>=2 || ax(t,carrier.x)<35;
      if(i===0){ const back = aggressive?0.6:3.0; const d=hyp(og-carrier.x,34-carrier.y)||1; tx=carrier.x+(og-carrier.x)/d*back + carrier.vx*0.25; ty=carrier.y+(34-carrier.y)/d*back + carrier.vy*0.25; sprint = hyp(tx-mp.x,ty-mp.y)>3; arrive=false;
        aiTackle(M, mp, carrier, dt); }
      else { const d=hyp(og-carrier.x,34-carrier.y)||1; tx=carrier.x+(og-carrier.x)/d*5; ty=carrier.y+(34-carrier.y)/d*5; sprint=press===3; }
    } else {
      let [sx,sy,pos]=shapeTarget(M,t,mp,att); tx=sx; ty=sy;
      if(att){
        // offside discipline + runs
        const line=offsideLine(M,t);
        if(mp.run>0 && mp.runTx!=null){ tx=mp.runTx; ty=mp.runTy; sprint=true; arrive=false; }
        else {
          if(ax(t,tx) > line-0.6) tx = t.dir>0? line-0.6 : PL-(line-0.6);
          if(carrier && carrier.team===t && (pos==='ST'||pos==='W'||pos==='AM'||(t.duties[mp.slot]==='A')) && mp.runCool<=0 && R.chance(dt*0.5*(0.6+t.tac.mentality*0.2))){
            mp.run=1.8; mp.runCool=4; const fx=ax(t,mp.x)+R.r(10,18); mp.runTx = t.dir>0? Math.min(fx,PL-6) : Math.max(PL-fx,6); mp.runTy=clamp(mp.y+(34-mp.y)*0.3+R.r(-5,5),6,PW-6);
          }
          // support carrier
          if(carrier && carrier.team===t){ const d=hyp(carrier.x-mp.x,carrier.y-mp.y); if(d<22 && d>4){ tx=lerp(tx, carrier.x, 0.12); ty=lerp(ty,carrier.y,0.12); } if(d<5){ tx += (mp.x-carrier.x)*0.8; ty += (mp.y-carrier.y)*0.8; } }
        }
      } else {
        // goal-side marking of nearest attacker in zone
        let best=null,bd=9; for(const q of active(o)){ if(q.slot===0) continue; const d=hyp(q.x-tx,q.y-ty); if(d<bd){bd=d;best=q;} }
        if(best){ const og=ownGX(t); const d=hyp(og-best.x,34-best.y)||1; const mx=best.x+(og-best.x)/d*1.6, my=best.y+(34-best.y)/d*1.6; const w = t.tac.pressing===3?0.75:0.6; tx=lerp(tx,mx,w); ty=lerp(ty,my,w); }
        sprint = hyp(tx-mp.x,ty-mp.y) > 8;
      }
    }
    if(mp.wait>0 && b.target && b.target.recv===mp && !b.owner){ const tt=reachTime(M,mp); const [px,py]=predictBall(M,Math.min(tt,2.5)); tx=px; ty=py; sprint=true; arrive=false; }
    steer(mp,tx,ty,sprint,dt,arrive);
  }
}
function aiTackle(M, mp, carrier, dt){
  mp.tackCool-=dt; if(mp.tackCool>0) return;
  const d=hyp(carrier.x-mp.x, carrier.y-mp.y);
  if(d<1.5){ mp.tackCool = 0.55 + R.r(0,0.5) + (isU(M,carrier.team.side) ? M.diff.react : 0.2); standTackle(M, mp, carrier); }
  else if(d<3.2 && R.chance(0.04) && ax(mp.team, carrier.x) < 40){ mp.tackCool=1.5; slide(M, mp, Math.atan2(carrier.y+carrier.vy*0.3-mp.y, carrier.x+carrier.vx*0.3-mp.x)); }
}
function standTackle(M, mp, carrier){
  const d=hyp(carrier.x-mp.x, carrier.y-mp.y); if(d>1.7) return false;
  const bonus = isAI(M,mp)? M.diff.tackle : 0.05;
  let p = 0.34 + (at(mp,'tck') - at(carrier,'dri'))/130 + bonus + (carrier.evade>0?-0.3:0) + (hyp(carrier.vx,carrier.vy)>7?0.08:0);
  // from behind?
  const behind = Math.cos(carrier.face)*(mp.x-carrier.x)+Math.sin(carrier.face)*(mp.y-carrier.y) < -0.3;
  if(R.chance(clamp(p,0.08,0.85))){
    mp.ms.tackles++; mp.team.stats.tackles++;
    if(behind && R.chance(0.12)) { foul(M, mp, carrier, false); return true; }
    const b=M.ball; b.owner=null; b.last=mp; b.lastTeam=mp.team; b.vx = (b.x-carrier.x)*1.5 + Math.cos(mp.face+Math.PI)*-2 + R.r(-2,2); b.vy=(b.y-carrier.y)*1.5 + R.r(-2,2); b.vz=0; b.cool=carrier; b.coolT=0.4; b.target=null;
    if(R.chance(0.55+at(mp,'tck')/300)){ b.owner=mp; b.vx=b.vy=0; M.lastPossTeam=mp.team.side; }
    carrier.cool=0.4; if(M.sound) TR.Audio.kick(0.3);
    if(R.chance(0.3)) say(M, `Good tackle by ${mp.p.last}.`);
    return true;
  } else { mp.st=0.35; mp.state='stumble'; if(R.chance(0.025+(behind?0.06:0))) { foul(M,mp,carrier,false); return true; } return false; }
}
function slide(M, mp, ang){
  if(mp.state==='slide'||mp.state==='down') return;
  mp.state='slide'; mp.st=0.55; mp.face=ang; const v=maxSpeed(mp,true)*1.05+1.5; mp.vx=Math.cos(ang)*v; mp.vy=Math.sin(ang)*v; mp.slideHit=false;
}
function slideUpdate(M, mp, dt){
  mp.vx*=Math.pow(0.2,dt); mp.vy*=Math.pow(0.2,dt); mp.x+=mp.vx*dt; mp.y+=mp.vy*dt; mp.st-=dt;
  const b=M.ball;
  if(!mp.slideHit && b.z<0.8){
    const fx=mp.x+Math.cos(mp.face)*0.7, fy=mp.y+Math.sin(mp.face)*0.7;
    const dB=hyp(b.x-fx,b.y-fy);
    const car=b.owner;
    if(dB<1.15 && (!car || car.team!==mp.team)){
      mp.slideHit=true;
      let foulP = 0.1*(1.2-at(mp,'tck')/100);
      if(car){ const dot=Math.cos(car.face)*Math.cos(mp.face)+Math.sin(car.face)*Math.sin(mp.face); if(dot>0.55) foulP+=0.35; }
      if(car && R.chance(foulP)){ foul(M, mp, car, true); return; }
      b.owner=null; const v=6+R.r(0,4); b.vx=Math.cos(mp.face)*v+R.r(-2,2); b.vy=Math.sin(mp.face)*v+R.r(-2,2); b.vz=R.r(0,1.5); b.last=mp; b.lastTeam=mp.team; b.cool=car||null; b.coolT=0.35; b.target=null;
      if(car){ car.cool=0.4; mp.ms.tackles++; mp.team.stats.tackles++; } else mp.ms.inter++;
      if(M.sound) TR.Audio.kick(0.4);
    } else if(car && car.team!==mp.team && hyp(car.x-mp.x,car.y-mp.y)<0.9 && dB>1.15){ mp.slideHit=true; foul(M, mp, car, true); return; }
  }
  if(mp.st<=0){ mp.state='down'; mp.st=0.6; }
}
function foul(M, by, on, slideFoul){
  const t=by.team, v=on.team; t.stats.fouls++; by.ms.fouls++;
  if(M.sound) TR.Audio.whistle('short');
  const x=on.x, y=on.y; on.state='down'; on.st=0.9;
  // cards
  let yP = slideFoul? 0.32 : 0.1; let rP = slideFoul? 0.03 : 0.004;
  const lastMan = ax(v,x) > PL-30 && active(t).filter(p=>p.slot!==0 && ax(v,p.x)>ax(v,x)).length<=1;
  if(lastMan) rP += 0.35;
  if(R.chance(rP)) card(M, by, 'red'); else if(R.chance(yP)) card(M, by, 'yellow');
  if(R.chance(0.03*on.p.prone)) { on.injured=true; say(M, `${on.p.last} is hurt and will need treatment.`, 1); }
  addEvent(M,{type:'foul', team:t.side, pid:by.p.id});
  if(inBoxOf(v, x, y)){ say(M, `PENALTY! ${by.p.last} brings down ${on.p.last}!`, 2); addEvent(M,{type:'pen', team:v.side}); setupRestart(M,'penalty', v.side, goalX(v) - v.dir*11, 34); }
  else { say(M, `Free kick. ${by.p.last} fouls ${on.p.last}.`); setupRestart(M,'freekick', v.side, clamp(x,1,PL-1), clamp(y,1,PW-1)); }
}
function card(M, mp, col){
  const t=mp.team;
  if(col==='yellow'){ mp.yellow++; mp.ms.yel++; t.stats.yel++; addEvent(M,{type:'yellow',team:t.side,pid:mp.p.id,name:mp.p.last});
    if(mp.yellow>=2){ say(M, `Second yellow! ${mp.p.last} is sent off!`, 2); sendOff(M,mp); } else say(M, `Yellow card for ${mp.p.last}.`, 1); }
  else { mp.ms.red++; t.stats.red++; say(M, `RED CARD! ${mp.p.last} is off!`, 2); sendOff(M,mp); }
  M.flash={txt: col==='yellow'&&mp.yellow<2? 'YELLOW CARD':'RED CARD', col: col==='yellow'&&mp.yellow<2?'#ffd02a':'#e8322f', t:2, sub:mp.p.first+' '+mp.p.last};
}
function sendOff(M,mp){ mp.off=true; mp.ms.red=1; addEvent(M,{type:'red',team:mp.team.side,pid:mp.p.id,name:mp.p.last}); mp.x=-50; mp.team.gone.push(mp); for(const c of (M.ctl||[M])) if(c.cp===mp) c.cp=nearestTo(M, mp.team, M.ball.x, M.ball.y, null); if(M.ball.owner===mp) M.ball.owner=null; }
function nearestTo(M,t,x,y,ex){ let b=null,bd=1e9; for(const q of active(t)){ if(q===ex||q.slot===0) continue; const d=hyp(q.x-x,q.y-y); if(d<bd){bd=d;b=q;} } return b; }

function shotQuality(M, mp){
  const t=mp.team, gx=goalX(t); const a1=Math.atan2(GY1-mp.y, gx-mp.x), a2=Math.atan2(GY2-mp.y, gx-mp.x);
  let ang=Math.abs(a2-a1); if(ang>Math.PI) ang=2*Math.PI-ang;
  const d=hyp(gx-mp.x,34-mp.y);
  let block=0; for(const q of active(opp(M,t))){ if(q.slot===0) continue; const qd=hyp(q.x-mp.x,q.y-mp.y); if(qd>d) continue; const qa=Math.atan2(q.y-mp.y,q.x-mp.x); const lo=Math.min(a1,a2)-0.08, hi=Math.max(a1,a2)+0.08; if(qa>lo&&qa<hi && qd<12) block++; }
  return {q: ang*Math.pow(0.7,block) * (d<30?1:0.3), d};
}
function aiCarrier(M, mp, dt){
  const t=mp.team, b=M.ball, gx=goalX(t);
  mp.decT -= dt;
  const pres=pressure(M,mp);
  // default: dribble toward goal avoiding opponents
  let dx=gx-mp.x, dy=(34-mp.y)*0.6; let dl=hyp(dx,dy)||1; dx/=dl; dy/=dl;
  if(ax(t,mp.x) < 70 && (slotOf(t,mp)[0]==='W'||slotOf(t,mp)[0]==='FB')){ dx=t.dir; dy=(mp.y<34?-0.15:0.15); }
  for(const q of active(opp(M,t))){ const rx=mp.x-q.x, ry=mp.y-q.y, d=hyp(rx,ry); if(d<6 && d>0.01){ const ahead = (q.x-mp.x)*dx+(q.y-mp.y)*dy > 0; const w=(ahead?1.6:0.6)*(6-d)/6; dx+=rx/d*w; dy+=ry/d*w; } }
  if(mp.y<4) dy+=0.8; if(mp.y>PW-4) dy-=0.8; if(ax(t,mp.x)>PL-3) dx-=t.dir*0.8;
  dl=hyp(dx,dy)||1; dx/=dl; dy/=dl;
  const spaceAhead = !active(opp(M,t)).some(q=>{ const rx=q.x-mp.x, ry=q.y-mp.y; const d=hyp(rx,ry); return d<5 && (rx*t.dir)>-0.5; });
  const sprint = spaceAhead && mp.energy>0.35 && ax(t,mp.x)<PL-14;
  applyVel(mp, dx*maxSpeed(mp,sprint)*0.92, dy*maxSpeed(mp,sprint)*0.92, dt);
  if(mp.decT>0) return;
  const react = isAI(M,mp)? M.diff.react : 0.25;
  mp.decT = [0.55,0.35,0.22][t.tac.tempo-1] + R.r(0,0.25) + react*0.5;
  if(mp.firstTouch>0) return;
  // ---- options ----
  const opts=[];
  const sq=shotQuality(M,mp); const ment=t.tac.mentality;
  const shootTh = 0.42 - ment*0.03;
  if(sq.d<30){ let s = sq.q - shootTh + (sq.d<11?0.4:0) + at(mp,'sho')/600 + R.gauss(0,0.06); if(sq.d>22) s -= (1-at(mp,'sho')/100)*0.3; opts.push({k:'shoot',s}); }
  const passStyle=t.tac.passing; // 1 short, 2 mixed, 3 direct
  for(const q of active(t)){ if(q===mp) continue; const d=hyp(q.x-mp.x,q.y-mp.y); if(d<4||d>55) continue;
    const prog=(ax(t,q.x)-ax(t,mp.x));
    let open=99; for(const z of active(opp(M,t))){ const zd=hyp(z.x-q.x,z.y-q.y); if(zd<open) open=zd; }
    const risk=laneRisk(M,t,mp.x,mp.y,q.x,q.y);
    const offs = ax(t,q.x) > offsideLine(M,t)+0.2 && ax(t,q.x)>PL/2;
    if(offs) continue;
    const ground = d<33;
    let s = prog*(0.008+ment*0.0025+(passStyle-1)*0.003) + Math.min(open,7)*0.05 - risk*(ground?2.0:0.7) - (d>28?(d-28)*(passStyle===3?0.006:0.02):0) - (q.slot===0?0.6:0) + (inBoxOf(t,q.x,q.y)?0.18:0) + R.gauss(0,0.07) - 0.12;
    if(pres>0.6) s+=0.1;
    if(!ground) s-=0.12;
    opts.push({k: ground?'pass':'lob', q, s});
    // through ball for runners
    if((q.run>0 || hyp(q.vx,q.vy)>5) && prog>8){ const tr = Math.max(laneRisk(M,t,mp.x,mp.y,q.x+t.dir*8,q.y), laneRisk(M,t,q.x,q.y,q.x+t.dir*9,q.y)); let s2 = prog*0.015 - 0.1 - tr*1.8 + at(mp,'vis')/400 + R.gauss(0,0.08); opts.push({k:'through',q,s:s2}); }
  }
  // cross from wide areas
  if(ax(t,mp.x) > PL-28 && (mp.y<BOXY1+4 || mp.y>BOXY2-4)){ const inBox=active(t).filter(q=>q!==mp && inBoxOf(t,q.x,q.y)); if(inBox.length){ const tq=R.pick(inBox); opts.push({k:'cross',q:tq,s:0.2+inBox.length*0.1+R.gauss(0,0.1)}); } }
  let dribS = (spaceAhead?0.18:-0.1) + at(mp,'dri')/450 - pres*0.35 + (t.tac.tempo===1?-0.05:0) ;
  opts.push({k:'dribble',s:dribS});
  opts.sort((a,c)=>c.s-a.s); const o=opts[0];
  if(pres>0.75 && o.k==='dribble' && at(mp,'dri')>62 && mp.skillCool<=0 && R.chance(0.4)){ doSkill(M, mp, R.chance(0.5)?1:-1); return; }
  if(o.k==='shoot'){ face(mp,gx,34); const p=clamp(0.55+sq.d/50+R.r(-0.1,0.15),0.3,0.95); shootBall(M,mp,p, R.r(-1,1), false); }
  else if(o.k==='pass') passTo(M,mp,o.q,'pass');
  else if(o.k==='lob') lobTo(M,mp,o.q.x,o.q.y,o.q);
  else if(o.k==='through') throughTo(M,mp,o.q);
  else if(o.k==='cross') lobTo(M,mp,goalX(t)-t.dir*R.r(5,11), clamp(o.q.y+R.r(-3,3),BOXY1+8,BOXY2-8), o.q);
}
function doSkill(M, mp, side){
  if(mp.skillCool>0) return; mp.skillCool=1.1; mp.evade=0.55;
  const a = mp.face + side*Math.PI/2*0.9; const v=maxSpeed(mp,true)*0.95; mp.vx=Math.cos(a)*v; mp.vy=Math.sin(a)*v; mp.face=a; mp.spinFx=0.4;
  // nearby defenders lose balance depending on dribbling
  for(const q of active(opp(M,mp.team))){ if(hyp(q.x-mp.x,q.y-mp.y)<2.5 && R.chance(at(mp,'dri')/140)) { q.state='stumble'; q.st=0.45; } }
}
function aiKeeper(M, mp, dt){
  const t=mp.team, b=M.ball, og=ownGX(t);
  if(b.owner===mp){ // distribute
    mp.hold=(mp.hold||0)+dt; mp.vx*=0.8; mp.vy*=0.8;
    if(mp.hold>1.4){ mp.hold=0;
      const outs=active(t).filter(q=>q!==mp).map(q=>({q, s: Math.min(9,(function(){let m=99; for(const z of active(opp(M,t))){const d=hyp(z.x-q.x,z.y-q.y); if(d<m)m=d;} return m;})())*0.1 + (ax(t,q.x)>50?0.2:0) - laneRisk(M,t,mp.x,mp.y,q.x,q.y) + R.r(0,0.3)})).sort((a,c)=>c.s-a.s);
      const q=outs[0].q; const d=hyp(q.x-mp.x,q.y-mp.y); if(d>30||outs[0].s<0.2) lobTo(M,mp,q.x,q.y,q); else passTo(M,mp,q,'pass');
    }
    return;
  }
  mp.hold=0;
  // shot incoming? dive
  if(b.shot && b.lastTeam!==t && ((og===0&&b.vx<0)||(og===PL&&b.vx>0))){
    const tt=(mp.x-b.x)/(b.vx||1e-6); if(tt>0 && tt<1.5){ const py=b.y+b.vy*tt, pz=b.z+b.vz*tt-0.5*G*tt*tt;
      if(!mp.react){ mp.react = clamp(0.3 - at(mp,'gk')/450, 0.05, 0.3) + (isAI(M,mp)?0:0.03); }
      mp.react-=dt; if(mp.react<=0){ const reach = 1.4 + at(mp,'gk')/55; const dy=clamp(py-mp.y, -reach, reach); const spd = 5 + at(mp,'gk')/18;
        mp.vy = clamp(dy/Math.max(tt,0.12), -spd, spd); mp.vx = 0; mp.y+=mp.vy*dt; mp.diving = Math.abs(dy)>1.2? 0.6 : 0; mp.diveH=pz; }
      return; } }
  mp.react=0;
  // free ball in box: claim it (handled by chasers); else position
  const ch=M._chasers&&M._chasers[t.side];
  if(ch===mp && !b.owner){ const [px,py]=predictBall(M,0.4); steer(mp,px,py,true,dt,false); return; }
  const dB=hyp(b.x-og,b.y-34); const depth=clamp(dB*0.09, 0.6, 5.0);
  const ux=(b.x-og)/(dB||1), uy=(b.y-34)/(dB||1);
  let tx=og+ux*depth, ty=34+uy*depth*1.3; ty=clamp(ty, GY1-0.6, GY2+0.6);
  // rush 1v1
  if(b.owner && b.owner.team!==t && inOwnBox(t,b.x,b.y,0) && dB<14){ const d=hyp(b.owner.x-mp.x,b.owner.y-mp.y); if(d<7){ tx=b.owner.x-ux*1.2; ty=b.owner.y-uy*1.2; } }
  steer(mp,tx,ty, hyp(tx-mp.x,ty-mp.y)>3, dt, true);
  if(mp.diving>0){ mp.diving-=dt; }
}

// ---------------- user control ----------------
function userControl(M, dt, inp0, side){
  const t=M.teams[side], b=M.ball, c=C(M,side), inp=inpOf(inp0,side); let cp=c.cp;
  if(!cp || cp.off){ cp=c.cp=nearestTo(M,t,b.x,b.y,null); }
  if(!cp) return;
  const S=inp.s; const ix=inp.ax, iy=inp.ay; const im=hyp(ix,iy);
  c.swCool-=dt;
  // auto switch to carrier / pass receiver
  if(b.owner && b.owner.team===t && b.owner!==cp && b.owner.slot!==0) { cp=c.cp=b.owner; c.swCool=0.4; }
  if(c.pendingSwitch && b.owner===null){ cp=c.cp=c.pendingSwitch; c.pendingSwitch=null; c.swCool=0.6; }
  if(!b.owner || b.owner.team!==t){
    if(M.autoSwitch && c.swCool<=0){ const ch=M._chasers&&M._chasers[t.side]; let best=ch;
      if(b.owner){ best=nearestTo(M,t,b.owner.x,b.owner.y,null); }
      if(best && best!==cp && best.slot!==0){ const dc=hyp(cp.x-b.x,cp.y-b.y), db=hyp(best.x-b.x,best.y-b.y); if(dc-db>7){ cp=c.cp=best; c.swCool=1.0; } } }
    if(S.pass.pressed && !(b.target&&b.target.recv===cp) && !(b.owner===null && hyp(b.x-cp.x,b.y-cp.y)<3)){ // switch
      const cands=active(t).filter(q=>q!==cp&&q.slot!==0).sort((a,c)=>{ const da=hyp(a.x-b.x,a.y-b.y)+ (ax(t,a.x)>ax(t,b.x)?6:0), dc=hyp(c.x-b.x,c.y-b.y)+(ax(t,c.x)>ax(t,b.x)?6:0); return da-dc; });
      if(cands[0]){ cp=c.cp=cands[0]; c.swCool=1.2; } S.pass.pressed=false;
    }
    if(S.sw.pressed){ const cands=active(t).filter(q=>q!==cp&&q.slot!==0).sort((a,c)=>hyp(a.x-b.x,a.y-b.y)-hyp(c.x-b.x,c.y-b.y)); if(cands[0]){ cp=c.cp=cands[0]; c.swCool=1.2; } }
  }
  if(cp.state==='slide'||cp.state==='down'||cp.state==='stumble') return;
  const has = b.owner===cp;
  const sprint = S.sprint.down && cp.energy>0.08;
  // movement
  if(im>0.1){ const v=maxSpeed(cp,sprint)*(has?0.9:1)*Math.min(1,im*1.2); applyVel(cp, ix/im*v, iy/im*v, dt); if(has) cp.face=Math.atan2(cp.vy||iy,cp.vx||ix); }
  else if(S.through.down && b.owner && b.owner.team!==t){ // press/contain
    const car=b.owner; const og=ownGX(t); const d=hyp(og-car.x,34-car.y)||1; steer(cp, car.x+(og-car.x)/d*0.7, car.y+(34-car.y)/d*0.7, sprint || hyp(car.x-cp.x,car.y-cp.y)>3, dt, false); face(cp, car.x, car.y);
  }
  else applyVel(cp,0,0,dt);
  if(S.through.down && b.owner && b.owner.team!==t && im>0.1){ face(cp,b.owner.x,b.owner.y); }
  // ---- with ball ----
  const dirx = im>0.1? ix : Math.cos(cp.face), diry = im>0.1? iy : Math.sin(cp.face);
  if(has){
    if(S.shoot.down){ c.charging='shoot'; c.power=Math.min(1,S.shoot.held/0.9); }
    if(S.shoot.released && c.charging==='shoot'){ face(cp, goalX(t), 34); shootBall(M, cp, clamp(S.shoot.relHeld/0.9,0.3,1), aimLateral(t, ix, iy), false); c.charging=null; c.power=0; return; }
    if(S.pass.pressed){ const tg=pickPassTarget(M,cp,dirx,diry,'pass',40); if(tg) passTo(M,cp,tg,'pass'); else passDir(M,cp,dirx,diry); return; }
    if(S.through.pressed){ const tg=pickPassTarget(M,cp,dirx,diry,'through',50); if(tg) throughTo(M,cp,tg); else { const d=hyp(dirx,diry)||1; kick(M,cp,dirx/d*18,diry/d*18,0,'through'); M.ball.offRecv=null; } return; }
    if(S.lob.pressed){ const inBoxW = ax(t,cp.x)>PL-30 && (cp.y<BOXY1+4||cp.y>BOXY2-4);
      if(inBoxW && im<0.3){ const inBox=active(t).filter(q=>q!==cp&&inBoxOf(t,q.x,q.y)); const q=inBox.sort((a,c)=>c.p.a.hea-a.p.a.hea)[0]; lobTo(M,cp,goalX(t)-t.dir*R.r(6,10), clamp(q?q.y:34,BOXY1+9,BOXY2-9), q||null); }
      else { const tg=pickPassTarget(M,cp,dirx,diry,'lob',60); if(tg) lobTo(M,cp,tg.x,tg.y,tg); else lobTo(M,cp,cp.x+dirx*25,cp.y+diry*25,null); } return; }
    if(S.skill.pressed){ doSkill(M,cp, (iy*t.dir>0||(im<0.1&&R.chance(.5)))?1:-1); }
  } else {
    // queue first-time actions when ball arriving
    if(S.pass.pressed && b.target && b.target.recv===cp) c.queued={k:'pass',t:0.9};
    if(S.lob.pressed && !b.owner && hyp(b.x-cp.x,b.y-cp.y)<10) c.queued={k:'lob',t:0.9};
    if(S.shoot.down){ c.charging='shoot'; c.power=Math.min(1,S.shoot.held/0.9); }
    if(S.shoot.released){ c.charging=null; c.power=0;
      const free=!b.owner; const near=hyp(b.x-cp.x,b.y-cp.y);
      if(free && near<9 && b.lastTeam===t) c.queued={k:'shoot',t:0.9,p:Math.min(1,S.shoot.relHeld/0.9)};
      else if(b.owner && b.owner.team!==t){ const d=hyp(b.owner.x-cp.x,b.owner.y-cp.y); if(d<5) slide(M,cp,Math.atan2(b.owner.y+b.owner.vy*0.25-cp.y, b.owner.x+b.owner.vx*0.25-cp.x)); else if(im>0.1) slide(M,cp,Math.atan2(iy,ix)); }
      else if(free && near<4) slide(M,cp,Math.atan2(b.y-cp.y,b.x-cp.x));
    }
    if(S.through.down && b.owner && b.owner.team!==t){ cp.tackCool-=dt; if(cp.tackCool<=0 && hyp(b.owner.x-cp.x,b.owner.y-cp.y)<1.5){ cp.tackCool=0.5; standTackle(M,cp,b.owner); } }
  }
}
function aimLateral(t, ix, iy){ // input y -> aim relative to the goal (top/bottom post)
  return Math.abs(iy)>0.3 ? Math.sign(iy) : 0;
}

// ---------------- ball physics + touches ----------------
function ballStep(M, dt){
  const b=M.ball; b.coolT-=dt; if(b.coolT<=0) b.cool=null;
  if(b.owner){
    const o=b.owner; const sp=hyp(o.vx,o.vy); const lead = 0.55 + sp*0.05;
    const tx=o.x+Math.cos(o.face)*lead, ty=o.y+Math.sin(o.face)*lead;
    b.vx=(tx-b.x)/dt*0.35; b.vy=(ty-b.y)/dt*0.35; b.x+= (tx-b.x)*0.35; b.y+=(ty-b.y)*0.35; b.z=0; b.vz=0;
    b.rot += sp*dt*2; return;
  }
  const px=b.x, py=b.y;
  if(b.z>0 || b.vz>0){ b.vz-=G*dt; b.vx*=1-0.12*dt; b.vy*=1-0.12*dt; b.z+=b.vz*dt; b.vx += b.spin*b.vy*dt*0.08; if(b.z<=0){ b.z=0; if(b.vz<-1.8){ b.vz=-b.vz*0.48; b.vx*=0.82; b.vy*=0.82; } else b.vz=0; } }
  else { const sp=hyp(b.vx,b.vy); if(sp>0){ const ns=Math.max(0, sp*Math.exp(-FRIC*dt) - CDEC*dt); b.vx*=ns/sp; b.vy*=ns/sp; } }
  b.x+=b.vx*dt; b.y+=b.vy*dt; b.rot+=hyp(b.vx,b.vy)*dt*2;
  // posts & bar
  for(const gx of [0,PL]){ for(const py0 of [GY1,GY2]){ const d=hyp(b.x-gx,b.y-py0); if(d<0.3 && b.z<GH){ const nx=(b.x-gx)/(d||1), ny=(b.y-py0)/(d||1); const dot=b.vx*nx+b.vy*ny; if(dot<0){ b.vx-=1.7*dot*nx; b.vy-=1.7*dot*ny; b.x=gx+nx*0.31; b.y=py0+ny*0.31; if(M.sound) TR.Audio.post(); say(M,'Off the post!',2); if(M.sound) TR.Audio.groan(); } } }
    if((px-gx)*(b.x-gx)<=0 && b.y>GY1 && b.y<GY2 && Math.abs(b.z-GH)<0.18){ b.vx=-b.vx*0.6; b.vz=-Math.abs(b.vz)*0.5; b.x=gx+(px>gx?0.05:-0.05); if(M.sound) TR.Audio.post(); say(M,'Crashes off the bar!',2); } }
  // blocks by bodies (opponents of last kicker, fast balls)
  const sp=hyp(b.vx,b.vy);
  if(sp>12 && b.z<1.8 && b.last){ for(const q of active(opp(M,b.last.team))){ if(q.slot===0) continue; if(hyp(q.x-b.x,q.y-b.y)<0.55){ if(R.chance(0.6)){ b.vx=-b.vx*0.3+R.r(-4,4); b.vy=-b.vy*0.3+R.r(-4,4); b.vz=R.r(0,3); b.last=q; b.lastTeam=q.team; b.cool=q; b.coolT=0.2; if(b.shot){ say(M,`Blocked by ${q.p.last}!`,1); b.shot=false; q.ms.inter++; } b.offRecv=null; b.target=null; if(M.sound) TR.Audio.kick(0.5); } break; } } }
  // goal line / touchlines
  if(b.x<0 || b.x>PL){ const gx=b.x<0?0:PL; const tt=(gx-px)/((b.x-px)||1e-6); const cy=py+(b.y-py)*tt;
    if(cy>GY1 && cy<GY2 && b.z<GH){ goalScored(M, gx); return; }
    outOfPlay(M,'goalline', gx, cy); return; }
  if(b.y<0||b.y>PW){ outOfPlay(M,'touch', b.x, b.y<0?0:PW); return; }
}
function touches(M, dt){
  const b=M.ball; if(b.owner) return;
  let cands=[];
  for(const t of M.teams) for(const mp of active(t)){
    if(mp===b.cool || mp.state==='down' || mp.state==='slide' || mp.cool>0) continue;
    const d=hyp(b.x-mp.x, b.y-mp.y);
    const isGK = mp.slot===0 && inOwnBox(t,b.x,b.y,0);
    const reachXY = isGK? (mp.diving>0? 1.4+at(mp,'gk')/90 : 1.0) : 0.95;
    const reachZ = isGK? 2.7 : 1.0;
    if(d<reachXY && b.z<reachZ) cands.push({mp,d,kind: isGK?'gk':'foot'});
    else if(!isGK && d<1.05 && b.z>=1.0 && b.z<2.4) cands.push({mp,d,kind:'head'});
  }
  if(!cands.length) return;
  // contest: best by attribute roll
  for(const c of cands){ const a=c.mp.p.a; c.s = (c.kind==='gk'?50: c.kind==='head'? (a.hea+a.str)/2 : (a.dri+a.acc)/2) + R.r(0,40) - c.d*20 + (b.target&&b.target.recv===c.mp?25:0); }
  cands.sort((x,y)=>y.s-x.s); const c=cands[0]; const mp=c.mp, t=mp.team;
  // offside check
  if(b.offRecv){ if(b.offRecv===mp){ say(M, `Flag up. ${mp.p.last} is offside.`, 1); t.stats.offs++; if(M.sound) TR.Audio.whistle('short'); setupRestart(M,'freekick', opp(M,t).side, clamp(mp.x,1,PL-1), clamp(mp.y,1,PW-1)); return; } b.offRecv=null; }
  const sp=hyp(b.vx,b.vy);
  if(c.kind==='gk'){
    if(b.shot && b.lastTeam!==t){ // save attempt
      let p = clamp(0.06 + at(mp,'gk')/120 + ((b.shotDist||16)-12)*0.022 - (sp-20)/35 , 0.1, 0.93);
      if(anyU(M) && !isU(M,t.side)) p = clamp(p + (M.diffLv-1)*0.06, 0.05,0.97);
      if(R.chance(p)){ mp.ms.saves++; t.stats.saves++; const shooter=b.shotBy; if(shooter){ shooter.ms.onT++; shooter.team.stats.onT++; }
        if(sp<21 && R.chance(0.35+at(mp,'gk')/250)){ catchBall(M,mp); say(M, R.pick([`Saved and held by ${mp.p.last}.`,`${mp.p.last} gathers comfortably.`]),1); }
        else { // parry
          const out = t.dir; b.vx = out*R.r(4,9); b.vy = (b.y<34?-1:1)*R.r(4,10); b.vz=R.r(1,4); b.last=mp; b.lastTeam=t; b.cool=mp; b.coolT=0.5; b.shot=false;
          say(M, R.pick([`Great save by ${mp.p.last}!`,`${mp.p.last} pushes it away!`,`What a stop from ${mp.p.last}!`]),2); if(M.sound) TR.Audio.roar(0.4);
        }
        M.highlight.push({min:minuteStr(M), txt:`Save by ${mp.p.last}`});
      } else { b.shot && (b.saveMissed=true); mp.cool=0.5; } // beaten
      return;
    }
    if(sp<26 || R.chance(0.7)){ catchBall(M,mp); return; }
  }
  if(c.kind==='head'){
    header(M, mp); return;
  }
  // foot: control
  const isRecv = b.target && b.target.recv===mp;
  if(sp>16 && !isRecv && R.chance(0.45 - at(mp,'dri')/300)){ // deflection
    b.vx=b.vx*0.25+R.r(-3,3); b.vy=b.vy*0.25+R.r(-3,3); b.vz=R.r(0,2); b.last=mp; b.lastTeam=t; b.cool=mp; b.coolT=0.25; b.shot=false; b.target=null; return; }
  if(b.shot && b.lastTeam!==t){ say(M, `${mp.p.last} gets in the way.`); mp.ms.inter++; }
  const prevTeam=b.lastTeam; const passer=b.passer;
  if(passer){ const k=(b.kickType||'?')+(passer.team===t?'_ok':'_int'); M.dbg.kt[k]=(M.dbg.kt[k]||0)+1; }
  if(passer && passer.team!==t){ const dt0=M.t-M.kickT; const bucket = dt0<0.2?'<0.2s':dt0<0.6?'<0.6s':dt0<1.2?'<1.2s':'>1.2s'; M.dbg.kt['int_'+bucket]=(M.dbg.kt['int_'+bucket]||0)+1; const r=b.target&&b.target.recv; if(r){ const rd=hyp(r.x-b.x,r.y-b.y); const k2='recvDist_'+(rd<2?'<2':rd<5?'<5':'>5'); M.dbg.kt[k2]=(M.dbg.kt[k2]||0)+1; } }
  if(b.lastTeam && b.lastTeam!==t && b.kickType!=='shot' && b.kickType!=='tackle'){ mp.ms.inter++; }
  if(passer && passer.team===t && passer!==mp && (b.kickType==='pass'||b.kickType==='through'||b.kickType==='lob'||b.kickType==='throw')){ passer.ms.passOk++; t.stats.passOk++; mp.lastPasser=passer; mp.lastPassT=M.gameSec; }
  else mp.lastPasser = (prevTeam===t? mp.lastPasser : null);
  b.owner=mp; b.vx=b.vy=b.vz=0; b.z=0; b.shot=false; b.target=null; b.passer=null; b.last=mp; b.lastTeam=t; M.lastPossTeam=t.side; mp.wait=0; mp.run=0;
  mp.firstTouch = 0.12 + (1-at(mp,'dri')/100)*0.25; mp.decT = isAI(M,mp)? M.diff.react*0.6 + 0.1 : 0;
  // queued first-time action
  if(isU(M,t.side) && C(M,t.side).queued && C(M,t.side).queued.t>0){ const cc=C(M,t.side), q=cc.queued; cc.queued=null; cc.cp=mp; const ii=inpOf(M._inp||TR.Input,t.side)||TR.Input;
    const ix=ii.ax, iy=ii.ay; const dirx= hyp(ix,iy)>0.1?ix:Math.cos(mp.face), diry=hyp(ix,iy)>0.1?iy:Math.sin(mp.face);
    if(q.k==='shoot') shootBall(M,mp,q.p||0.7, aimLateral(t,ix,iy), false);
    else if(q.k==='pass'){ const tg=pickPassTarget(M,mp,dirx,diry,'pass',40); if(tg) passTo(M,mp,tg,'pass'); }
    else if(q.k==='lob'){ const tg=pickPassTarget(M,mp,dirx,diry,'lob',55); if(tg) lobTo(M,mp,tg.x,tg.y,tg); }
  }
}
function catchBall(M, mp){ const b=M.ball; b.owner=mp; b.vx=b.vy=b.vz=0; b.z=0; b.shot=false; b.target=null; b.last=mp; b.lastTeam=mp.team; M.lastPossTeam=mp.team.side; mp.hold=0; mp.diving=0; b.offRecv=null; }
function header(M, mp){
  const t=mp.team, b=M.ball, gx=goalX(t);
  const dGoal=hyp(gx-mp.x,34-mp.y);
  if(dGoal<16 && ax(t,mp.x)>PL-18){ // header at goal
    const ty=34+R.r(-3,3); const d=hyp(gx-mp.x,ty-mp.y)||1; let ux=(gx-mp.x)/d, uy=(ty-mp.y)/d; [ux,uy]=rot(ux,uy,errAng(M,mp,'hea',0.12));
    const v=11+at(mp,'hea')/10+at(mp,'str')/20; kick(M,mp,ux*v,uy*v,R.r(-1.5,1.5),'shot'); b.z=Math.max(b.z,1.6); b.shot=true; b.shotBy=mp; mp.ms.shots++; t.stats.shots++; say(M, `${mp.p.last} rises and heads at goal!`, 1); return;
  }
  const own=ownGX(t);
  if(ax(t,mp.x)<30){ // clear
    const ang=Math.atan2(R.r(-0.6,0.6), t.dir); kick(M,mp,Math.cos(ang)*t.dir*15*Math.sign(t.dir)+0,Math.sin(ang)*12, 6,'clear'); b.vx=Math.abs(b.vx)*t.dir; return;
  }
  // flick to teammate
  const tg=pickPassTarget(M,mp, t.dir, 0, 'pass', 22);
  if(tg){ const d=hyp(tg.x-mp.x,tg.y-mp.y)||1; kick(M,mp,(tg.x-mp.x)/d*Math.min(14,d*0.9+4),(tg.y-mp.y)/d*Math.min(14,d*0.9+4),2,'pass'); b.target={x:tg.x,y:tg.y,recv:tg}; markOffside(M,mp,tg); }
  else kick(M,mp,t.dir*10,R.r(-4,4),3,'clear');
}
function goalScored(M, gx){
  const b=M.ball; const scorerTeam = gx===PL? M.teams.find(t=>t.dir>0) : M.teams.find(t=>t.dir<0);
  const conc = opp(M,scorerTeam);
  scorerTeam.score++;
  const scorer=b.last; let og = scorer && scorer.team!==scorerTeam;
  let txt;
  if(og){ txt=`Own goal by ${scorer.p.last}!`; addEvent(M,{type:'goal',team:scorerTeam.side,pid:null,og:scorer.p.id,name:scorer.p.last+' (og)'}); }
  else { scorer.ms.goals++; if(b.shotBy===scorer){ scorer.ms.onT++; scorerTeam.stats.onT++; }
    let assist = scorer.lastPasser && (M.gameSec-scorer.lastPassT)<25 && scorer.lastPasser!==scorer ? scorer.lastPasser : null;
    if(b.passer && b.passer!==scorer && b.passer.team===scorerTeam) assist=b.passer;
    if(assist) assist.ms.assists++;
    addEvent(M,{type:'goal',team:scorerTeam.side,pid:scorer.p.id,name:scorer.p.last,assist:assist?assist.p.id:null,aname:assist?assist.p.last:null});
    txt = `GOAL! ${scorer.p.first} ${scorer.p.last}${assist? ' (assist '+assist.p.last+')':''}!`; }
  for(const p of active(conc)) if(p.slot<=4) p.ms.conc++;
  say(M, txt + ` ${M.home.short} ${M.home.score}-${M.away.score} ${M.away.short}`, 3);
  M.highlight.push({min:minuteStr(M), txt});
  M.flash={txt:'GOAL!', col: scorerTeam.kit.shirt, t:3, sub:(og?'Own goal - ':'')+(scorer?scorer.p.first+' '+scorer.p.last:'')+'  '+minuteStr(M)};
  M.state='goal'; M.celebrate=3.2; M.goalSide=conc.side; b.vx*=0.2; b.vy*=0.2; b.owner=null;
  if(M.sound){ TR.Audio.roar(1); TR.Audio.whistle('short'); }
}
function outOfPlay(M, kind, x, y){
  const b=M.ball; const lt=b.lastTeam||M.home; const o=opp(M,lt); if(b.passer){ const k=(b.kickType||'?')+'_out'; M.dbg.kt[k]=(M.dbg.kt[k]||0)+1; }
  if(M.sound) TR.Audio.whistle('short');
  if(b.shot && b.shotBy){ /* missed shot */ say(M, R.pick(['Wide.','Off target.','Over the bar.','Just wide!']),1); if(M.sound) TR.Audio.groan(); }
  if(kind==='touch'){ setupRestart(M,'throw', o.side, clamp(x,1,PL-1), y<1?0.1:PW-0.1); return; }
  // goal line: which team defends this end?
  const defT = M.teams.find(t=>ownGX(t)===x);
  if(lt===defT){ const cy = y<34?0.3:PW-0.3; o.stats.corners++; say(M, `Corner to ${o.name}.`); setupRestart(M,'corner', o.side, x===0?0.3:PL-0.3, cy); }
  else { setupRestart(M,'goalkick', defT.side, x===0?5.5:PL-5.5, 34+(y<34?-4:4)); }
}

// ---------------- substitutions / tactics ----------------
function makeSub(M, side, outMP, inPlayer){
  const t=M.teams[side]; if(t.subsLeft<=0 || outMP.off) return false;
  const i=t.bench.indexOf(inPlayer); if(i<0) return false;
  t.bench.splice(i,1);
  const np=mkMP(inPlayer,t,outMP.slot); np.x=outMP.x; np.y=outMP.y; np.onAt=M.gameSec;
  outMP.ms.mins = (M.gameSec-outMP.onAt)/60; outMP.subbedOff=true;
  t.gone.push(outMP); t.players[t.players.indexOf(outMP)]=np; t.subsLeft--;
  if(M.ball.owner===outMP) M.ball.owner=np;
  for(const c of (M.ctl||[M])) if(c.cp===outMP) c.cp=np;
  addEvent(M,{type:'sub',team:side,pid:inPlayer.id,out:outMP.p.id,name:inPlayer.last,oname:outMP.p.last});
  say(M, `Substitution ${t.name}: ${inPlayer.last} on for ${outMP.p.last}.`);
  return true;
}
// ---- shouts: temporary tactic overrides the manager can call live (they write straight into t.tac, so the AI reads them on its next decision)
const SHOUTS={
  push:  {name:'Push up',       desc:'Attack, high line, press and quicker tempo', set:{mentality:4, line:3, pressing:3, tempo:3}},
  bus:   {name:'Park the bus',  desc:'Very defensive, deep line, stand off',       set:{mentality:1, line:1, pressing:1, tempo:1}},
  press: {name:'Press hard',    desc:'Win the ball back high up the pitch',        set:{pressing:3, line:3, tempo:3}},
  hold:  {name:'Keep the ball', desc:'Patient short passing',                      set:{tempo:1, passing:1}},
  direct:{name:'Go direct',     desc:'Fast and direct passing',                    set:{passing:3, tempo:3}},
  calm:  {name:'Calm down',     desc:'Balanced approach, normal tempo',            set:{mentality:3, tempo:2, pressing:2}}
};
const SHOUT_SECS=300; // lasts 5 game minutes
function clearShout(M, side, silent){ const t=M.teams[side]; if(!t.shout) return; Object.assign(t.tac, t.shout.base); const nm=SHOUTS[t.shout.id].name; t.shout=null; if(!silent) say(M, `${t.name}: the "${nm}" instruction has run its course.`); }
function setShout(M, side, id){
  const t=M.teams[side], sh=SHOUTS[id]; if(!sh) return false;
  if(t.shout) clearShout(M, side, true);
  const base={}; for(const k in sh.set) base[k]=t.tac[k];
  Object.assign(t.tac, sh.set); t.shout={id, base, until:M.gameSec+SHOUT_SECS};
  say(M, `${t.name} manager shouts: "${sh.name}!"`); return true;
}
// manager changed tactics by hand: the shout (if any) is dropped and the manual values stand
function dropShout(M, side){ const t=M.teams[side]; if(t.shout) t.shout=null; }
function aiSubs(M, t){
  if(isU(M,t.side) || M.managed===t.side || (M.mgd&&M.mgd[t.side]) || t.subsLeft<=0) return;
  const min=M.gameSec/60;
  if(min<55 && !t.players.some(p=>p.injured&&!p.off)) return;
  for(const mp of active(t)){
    if(t.subsLeft<=0) break;
    const need = mp.injured || (min>58 && mp.energy<0.62 && R.chance(0.5)) ;
    if(!need) continue;
    const pos=slotOf(t,mp)[0];
    const cand=t.bench.filter(p=>!p.inj && (pos==='GK')===(p.pos==='GK')).sort((a,b)=>TR.Data.overall(b,pos)-TR.Data.overall(a,pos))[0];
    if(cand) makeSub(M,t.side,mp,cand);
  }
}

// ---------------- main step ----------------
function step(M, dt, inp){
  M.t+=dt;
  if(M.flash){ M.flash.t-=dt; if(M.flash.t<=0) M.flash=null; }
  if(M.state==='halftime'||M.state==='full'||M.state==='paused') return;
  const b=M.ball;
  // clock
  if(M.state!=='goal') M.gameSec += dt*M.gameScale;
  for(const t of M.teams) if(t.shout && M.gameSec>=t.shout.until) clearShout(M, t.side);
  const halfEnd = (M.half===1?2700:5400) + M.added;
  if(M.gameSec>=halfEnd && M.state==='play' && (!b.owner || !inBoxOf(b.owner.team,b.x,b.y)) && !b.shot){ endHalf(M); return; }
  if(M.gameSec>=halfEnd+60) { endHalf(M); return; }
  for(const t of M.teams) for(const mp of active(t)){
    mp.cool-=dt; mp.skillCool-=dt; mp.evade-=dt; if(mp.wait>0) mp.wait-=dt; if(mp.run>0) mp.run-=dt; mp.runCool=(mp.runCool||0)-dt; if(mp.firstTouch>0) mp.firstTouch-=dt; if(mp.spinFx>0) mp.spinFx-=dt;
    const sp=hyp(mp.vx,mp.vy); const spr = sp > maxSpeed(mp,false)*1.05;
    mp.energy = Math.max(0.05, mp.energy - dt*M.gameScale*(0.000035 + (spr?0.00012:0) + sp*0.000004)*(1.45-mp.p.a.sta/100));
    mp.stride += sp*dt*1.6;
    if(mp.state==='down'||mp.state==='stumble'){ mp.st-=dt; mp.vx*=0.9; mp.vy*=0.9; if(mp.st<=0) mp.state='run'; }
  }
  if(M.state==='goal'){ M.celebrate-=dt; for(const t of M.teams) for(const mp of active(t)){ steer(mp,mp.x+(mp.vx||0)*0.1,mp.y,false,dt,true); integrate(mp,dt); }
    if(M.celebrate<=0){ for(const t of M.teams) aiSubs(M,t); setupRestart(M,'kickoff',M.goalSide,52.5,34); } return; }
  if(M.state==='restart'||M.state==='kickoff'){ restartStep(M,dt,inp); return; }
  // play
  M._chasers = chooseChasers(M); M.prevChasers=M._chasers;
  const possT = b.owner? b.owner.team.side : M.lastPossTeam; M.possT[possT]+=dt;
  M._inp=inp; if(M.users){ for(let sd=0;sd<2;sd++) if(M.users[sd]) userControl(M,dt,inp,sd); } else if(M.user!==null) userControl(M,dt,inp,M.user);
  for(const t of M.teams) aiTeam(M,t,dt,M._chasers);
  for(const t of M.teams) for(const mp of active(t)){ if(mp.state==='slide') slideUpdate(M,mp,dt); else integrate(mp,dt); }
  if(M.state!=='play') return;
  separate(M);
  ballStep(M,dt);
  if(M.state!=='play') return;
  touches(M,dt);
  for(const c of (M.ctl||[M])) if(c.queued){ c.queued.t-=dt; if(c.queued.t<=0) c.queued=null; }
  // crowd excitement
  if(M.sound && (Math.floor(M.t*4)!==Math.floor((M.t-dt)*4))){ const near = Math.min(...M.teams.map(t=>Math.abs(goalX(opp(M,t))-b.x))); TR.Audio.setCrowd(clamp(1-near/50,0,1)*0.7); }
  // stamina-based injury very rare
  if(R.chance(dt*0.0006)){ const t=R.pick(M.teams); const mp=R.pick(active(t)); if(mp && R.chance(0.3*mp.p.prone*(1.3-mp.energy))){ mp.injured=true; say(M,`${mp.p.last} pulls up. That looks like a knock.`,1); } }
}
function integrate(mp,dt){ mp.x+=mp.vx*dt; mp.y+=mp.vy*dt; mp.x=clamp(mp.x,-3,PL+3); mp.y=clamp(mp.y,-3,PW+3); }
function separate(M){ const all=[]; for(const t of M.teams) for(const mp of active(t)) all.push(mp);
  for(let i=0;i<all.length;i++) for(let j=i+1;j<all.length;j++){ const a=all[i],c=all[j]; const dx=c.x-a.x, dy=c.y-a.y, d=hyp(dx,dy); if(d<0.75 && d>0.001){ const push=(0.75-d)/2; const sa=a.p.a.str, sc=c.p.a.str; const wa=sc/(sa+sc), wc=sa/(sa+sc); a.x-=dx/d*push*wa*2; a.y-=dy/d*push*wa*2; c.x+=dx/d*push*wc*2; c.y+=dy/d*push*wc*2; } } }
function restartStep(M, dt, inp){
  const rs=M.restart; rs.t+=dt; const b=M.ball;
  let allIn=true;
  for(const t of M.teams) for(const mp of active(t)){
    const d=hyp(mp.tx-mp.x,mp.ty-mp.y);
    if(d>0.3){ allIn=false; const v=Math.min(d/dt, rs.t<0.1? 1e9 : 16); mp.x+=(mp.tx-mp.x)/d*Math.min(d,v*dt); mp.y+=(mp.ty-mp.y)/d*Math.min(d,v*dt); }
    mp.vx=0; mp.vy=0;
    if(mp===rs.taker) face(mp, rs.type==='throw'? 52.5: rs.type==='goalkick'||rs.type==='kickoff' ? mp.x+mp.team.dir*10 : goalX(mp.team), rs.type==='throw'?34:34);
    else face(mp, b.x, b.y);
  }
  if(rs.t<0.8 && !allIn) return;
  if(!rs.ready){ rs.ready=true; rs.readyT=0; if(rs.type==='kickoff' && M.sound) TR.Audio.whistle('short'); M.state = M.state==='kickoff'?'kickoff':'restart'; }
  rs.readyT+=dt;
  const taker=rs.taker, t=taker.team;
  if(isU(M,t.side)){
    const cc=C(M,t.side), ii=inpOf(inp,t.side); cc.cp=taker; const S=ii.s; const ix=ii.ax, iy=ii.ay; const im=hyp(ix,iy);
    cc.aimX=ix; cc.aimY=iy;
    if(rs.readyT<0.25) return;
    const dx = im>0.1? ix : (rs.type==='throw'? (52.5-b.x)/50 : t.dir), dy = im>0.1? iy : (rs.type==='throw'? (34-b.y)/34 : 0);
    if(rs.type==='penalty' || rs.type==='freekick'){
      if(S.shoot.down){ cc.charging='shoot'; cc.power=Math.min(1,S.shoot.held/0.9); }
      if(S.shoot.released){ cc.charging=null; cc.power=0; takeRestart(M,'shoot',dx, rs.type==='penalty'? (Math.abs(iy)>0.3?Math.sign(iy):0) : aimLateral(t,ix,iy), Math.min(1,S.shoot.relHeld/0.9)); return; }
    }
    if(S.pass.pressed){ takeRestart(M,'pass',dx,dy); return; }
    if(S.through.pressed){ takeRestart(M,'through',dx,dy); return; }
    if(S.lob.pressed){ takeRestart(M,'lob',dx,dy); return; }
    if(rs.readyT>(rs.type==='kickoff'||rs.type==='throw'||rs.type==='goalkick'?6:12)){ takeRestart(M,'pass',dx,dy); return; }
  } else {
    const wait = 0.9 + (rs.type==='penalty'?0.6:0) + M.diff.react;
    if(rs.readyT<wait) return;
    if(rs.type==='penalty'){
      // user's keeper: dive by input when the kick happens
      takeRestart(M,'shoot',t.dir,R.pick([-1,1,0,-1,1]),R.r(0.55,0.85)); return; }
    if(rs.type==='freekick'){ const d=hyp(goalX(t)-b.x,34-b.y); if(d<27 && R.chance(0.65)){ takeRestart(M,'shoot',t.dir,R.r(-1,1),R.r(0.6,0.85)); return; } if(ax(t,b.x)>PL-38){ takeRestart(M,'lob',t.dir, (34-b.y)/30); return; } }
    if(rs.type==='corner'){ takeRestart(M,'lob', (goalX(t)-b.x)?Math.sign(goalX(t)-b.x)*-1:0, (34-b.y)/34); return; }
    if(rs.type==='goalkick'){ if(R.chance(0.5)) takeRestart(M,'pass', t.dir, R.r(-1,1)); else takeRestart(M,'lob',t.dir,R.r(-0.5,0.5)); return; }
    takeRestart(M,'pass', rs.type==='throw'? (t.dir*0.7) : t.dir, rs.type==='throw'? (34-b.y)/34 : R.r(-1,1));
  }
}
function endHalf(M){
  if(M.sound) TR.Audio.whistle(M.half===1?'long':'triple');
  for(const t of M.teams) for(const mp of active(t)) mp.ms.mins = (M.gameSec-mp.onAt)/60;
  if(M.half===1){ M.state='halftime'; say(M, `Half-time: ${M.home.name} ${M.home.score}-${M.away.score} ${M.away.name}.`, 2);
    if(M.onHalf) M.onHalf(M); }
  else { M.state='full'; say(M, `Full-time: ${M.home.name} ${M.home.score}-${M.away.score} ${M.away.name}.`, 3); M.finished=true; if(M.sound) TR.Audio.stopCrowd(); if(M.onEnd) M.onEnd(result(M)); }
}
function startSecondHalf(M){
  M.half=2; M.gameSec=2700; M.added=R.i(1,5)*60;
  for(const t of M.teams){ t.dir*=-1; for(const mp of active(t)) mp.energy=Math.min(1,mp.energy+0.08); }
  setupRestart(M,'kickoff',1,52.5,34);
  say(M,'The second half is under way.',1);
}
function rateAll(M){
  const out={};
  for(const t of M.teams){ const o=opp(M,t); const win=t.score>o.score, draw=t.score===o.score;
    for(const mp of t.players.concat(t.gone)){ const s=mp.ms; const pos=slotOf(t,mp)[0];
      let r = 6.2 + (win?0.35:draw?0:-0.35) + s.goals*(pos==='ST'?0.9:1.1) + s.assists*0.6 + s.onT*0.12 + s.tackles*0.12 + s.inter*0.08 + s.saves*0.3 - s.fouls*0.08 - s.yel*0.3 - s.red*1.6;
      if(s.passes>3) r += (s.passOk/s.passes - 0.72)*1.6;
      if(mp.slot<=4 || pos==='CB'||pos==='GK'){ const ga=o.score; r += ga===0?0.6:-0.28*ga; }
      r += R.gauss(0,0.25);
      const mins = mp.subbedOff||mp.off ? s.mins : (M.gameSec-mp.onAt)/60; s.mins=Math.round(clamp(mins,0,90));
      s.rating = Math.round(clamp(r,3.5,10)*10)/10;
      out[mp.p.id] = {pid:mp.p.id, team:t.side, rating:s.rating, goals:s.goals, assists:s.assists, yel:s.yel, red:s.red, mins:s.mins, energy:mp.energy, injured:mp.injured, clean: (pos==='GK'||mp.slot<=4)&&o.score===0, saves:s.saves, shots:s.shots};
    } }
  return out;
}
function result(M){
  const ps=rateAll(M); let motm=null,best=-1; for(const k in ps) if(ps[k].rating>best){best=ps[k].rating;motm=+k;}
  const tot=M.possT[0]+M.possT[1]||1;
  const res = { hs:M.home.score, as:M.away.score, events:M.events, ps, motm, played:true,
    stats:[Object.assign({},M.home.stats,{poss:Math.round(M.possT[0]/tot*100)}), Object.assign({},M.away.stats,{poss:Math.round(M.possT[1]/tot*100)})], highlights:M.highlight };
  if(M.needWinner && res.hs===res.as){ res.pens = TR.Sim.shootout(M.home.players.concat(M.home.gone).map(x=>x.p), M.away.players.concat(M.away.gone).map(x=>x.p)); }
  return res;
}

TR.Match = { multi, SHOUTS, setShout, clearShout, dropShout, create, step, startSecondHalf, makeSub, result, minuteStr, active, slotOf, PL, PW, GY1, GY2, GH, DT, BOXD, BOXY1, BOXY2, at, ax, goalX, opp:(M,t)=>opp(M,t) };
})();
