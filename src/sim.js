// ---------- sim.js : quick-sim match engine ----------
'use strict';
(function(){
const {R,clamp}=TR; const D=TR.Data;
// team: {players:[11 player objs in slot order], bench:[], tac, formation}
function cond(p){ return (0.78+0.22*(p.fit==null?100:p.fit)/100) * (0.93+0.14*(p.mor==null?70:p.mor)/100) * (0.97 + 0.03*(p.sharp==null?80:p.sharp)/100); }
function strength(team){
  const F=D.FORMATIONS[team.tac.formation]||D.FORMATIONS['4-4-2'];
  let att=0,na=0,mid=0,nm=0,def=0,nd=0,gk=40;
  team.players.forEach((p,i)=>{ const pos=F[i][0]; const ov=D.overall(p,pos)*cond(p) - (p.pos!==pos && !(compat(p.pos,pos))?8:0);
    if(pos==='GK') gk=ov; else if(pos==='CB'||pos==='FB'){def+=ov;nd++;} else if(pos==='DM'||pos==='CM'){mid+=ov;nm++; if(pos==='DM'){def+=ov*0.5;nd+=0.5;}} else {att+=ov;na++; if(pos==='AM'){mid+=ov*0.5;nm+=0.5;}} });
  att=na?att/na:40; mid=nm?mid/nm:40; def=nd?def/nd:40;
  const m=team.tac.mentality-3, pr=team.tac.pressing-2;
  att*= 1+m*0.035; def*=1-m*0.03; mid*=1+pr*0.02;
  if(team.players.length<11){ const k=team.players.length/11; att*=k; mid*=k; def*=k; }
  return {att,mid,def,gk, fatigue: pr*0.04 + (team.tac.tempo-2)*0.02};
}
function compat(a,b){ const g={CB:['FB','DM'],FB:['CB','W'],DM:['CM','CB'],CM:['DM','AM'],AM:['CM','W','ST'],W:['AM','FB','ST'],ST:['AM','W'],GK:[]}; return (g[a]||[]).includes(b); }
function poissonLam(a, d, mid, midO, home){ const r = Math.pow(a/(d*0.97), 2.6) * Math.pow(mid/midO, 1.1); return clamp(1.32*r*(home?1.12:0.9), 0.15, 5.5); }
function simulate(home, away, opts){
  opts=opts||{};
  const sh=strength(home), sa=strength(away);
  const lh=poissonLam(sh.att, (sa.def*0.75+sa.gk*0.25), sh.mid, sa.mid, !opts.neutral), la=poissonLam(sa.att,(sh.def*0.75+sh.gk*0.25), sa.mid, sh.mid, false);
  const teams=[home,away], lam=[lh,la];
  const events=[]; const score=[0,0]; const ps={}; const stats=[{shots:0,onT:0,corners:0,yel:0,red:0,poss:0,fouls:0},{shots:0,onT:0,corners:0,yel:0,red:0,poss:0,fouls:0}];
  const F=t=>D.FORMATIONS[t.tac.formation]||D.FORMATIONS['4-4-2'];
  teams.forEach((t,side)=>t.players.forEach((p,i)=>{ ps[p.id]={pid:p.id,team:side,rating:0,goals:0,assists:0,yel:0,red:0,mins:90,pos:F(t)[i][0],energy:1,injured:false,clean:false,saves:0,shots:0}; }));
  const on=[home.players.slice(), away.players.slice()];
  const posW={ST:3.2,W:2.4,AM:2.6,CM:1.3,DM:0.6,FB:0.45,CB:0.55,GK:0};
  for(let min=1;min<=90;min++){
    for(let s=0;s<2;s++){
      const t=teams[s];
      const pG = lam[s]/90 * (on[s].length/11) * (on[1-s].length<11? 1.25:1);
      if(R.chance(pG*3.2)){ stats[s].shots++; if(R.chance(0.42)) stats[s].onT++; }
      if(R.chance(pG)){
        score[s]++;
        const sc=R.weighted(on[s], p=>(posW[ps[p.id].pos]||1)*Math.pow(p.a.sho/50,1.5)*(p.a.cmp/60));
        const as=R.chance(0.72)? R.weighted(on[s].filter(p=>p!==sc), p=>(p.a.pas+p.a.vis)/2*(ps[p.id].pos==='GK'?0.05:1)) : null;
        ps[sc.id].goals++; if(as) ps[as.id].assists++;
        stats[s].onT++; stats[s].shots++;
        events.push({type:'goal',team:s,min,pid:sc.id,name:sc.last,assist:as?as.id:null,aname:as?as.last:null});
      }
      if(R.chance(0.022)){ const p=R.weighted(on[s], p=>(100-p.a.tck/2)*(ps[p.id].pos==='GK'?0.1:1)); if(ps[p.id].yel===1 && R.chance(0.15)){ ps[p.id].red=1; stats[s].red++; events.push({type:'red',team:s,min,pid:p.id,name:p.last}); on[s]=on[s].filter(x=>x!==p); ps[p.id].mins=min; } else if(!ps[p.id].yel){ ps[p.id].yel=1; stats[s].yel++; events.push({type:'yellow',team:s,min,pid:p.id,name:p.last}); } }
      if(R.chance(0.0008)){ const p=R.pick(on[s]); if(p){ ps[p.id].red=1; stats[s].red++; events.push({type:'red',team:s,min,pid:p.id,name:p.last}); on[s]=on[s].filter(x=>x!==p); ps[p.id].mins=min; } }
      if(R.chance(0.0014)){ const p=R.pick(on[s]); if(p && !ps[p.id].injured){ ps[p.id].injured=true; events.push({type:'inj',team:s,min,pid:p.id,name:p.last}); } }
      if(R.chance(0.055)) stats[s].corners++;
    }
  }
  // auto subs for AI teams (stats only)
  teams.forEach((t,s)=>{ if(opts.noSubs && opts.noSubs[s]) return; const bench=(t.bench||[]).filter(p=>!p.inj).slice(); let n=0;
    for(const p of t.players.slice().reverse()){ if(n>=3||!bench.length) break; const pp=ps[p.id]; if(pp.pos==='GK'||pp.red) continue; if(pp.injured || (p.fit<85&&R.chance(0.6)) || R.chance(0.3)){ const pos=pp.pos; bench.sort((a,b)=>D.overall(b,pos)-D.overall(a,pos)); const sub=bench.shift(); const m=R.i(55,85); pp.mins=m; ps[sub.id]={pid:sub.id,team:s,rating:0,goals:0,assists:0,yel:0,red:0,mins:90-m,pos,energy:1,injured:false,clean:false,saves:0,shots:0}; events.push({type:'sub',team:s,min:m,pid:sub.id,out:p.id,name:sub.last,oname:p.last}); n++; } } });
  const tot = sh.mid+sa.mid; stats[0].poss=Math.round(clamp(50+(sh.mid-sa.mid)*1.4+ (home.tac.passing===1?4:0) - (away.tac.passing===1?4:0),28,72)); stats[1].poss=100-stats[0].poss;
  // ratings
  let motm=null,best=0;
  for(const k in ps){ const p=ps[k]; const s=p.team, gf=score[s], ga=score[1-s];
    let r=6.4+(gf>ga?0.35:gf<ga?-0.35:0)+p.goals*1.0+p.assists*0.55-p.yel*0.25-p.red*1.5+R.gauss(0,0.45);
    if(['GK','CB','FB'].includes(p.pos)){ r+= ga===0?0.55:-0.22*ga; p.clean=ga===0; if(p.pos==='GK') p.saves=Math.max(0,stats[1-s].onT-ga); }
    if(p.mins<30) r=6.0+(r-6.4)*0.5;
    p.rating=Math.round(clamp(r,4,10)*10)/10; if(p.rating>best){best=p.rating;motm=+k;}
  }
  events.sort((a,b)=>a.min-b.min);
  const res={hs:score[0],as:score[1],events,ps,motm,stats,played:false};
  if(opts.needWinner && score[0]===score[1]) res.pens=shootout(home.players,away.players);
  return res;
}
function shootout(hp, ap){
  const gkOf=ps=>ps.find(p=>p.pos==='GK')||ps[0];
  const takers=ps=>ps.filter(p=>p.pos!=='GK').sort((a,b)=>(b.a.sho+b.a.cmp)-(a.a.sho+a.a.cmp));
  const T=[takers(hp),takers(ap)], K=[gkOf(hp),gkOf(ap)]; const sc=[0,0]; const log=[[],[]];
  for(let i=0;i<30;i++){ for(let s=0;s<2;s++){ const tk=T[s][i%T[s].length]; const p=clamp(0.74+(tk.a.sho+tk.a.cmp-100)/400-(K[1-s].a.gk-60)/300,0.45,0.93); const g=R.chance(p); if(g)sc[s]++; log[s].push(g); }
    if(i<5){ const left=4-i; if(sc[0]>sc[1]+left||sc[1]>sc[0]+left) break; } else if(sc[0]!==sc[1]) break; }
  return {h:sc[0],a:sc[1],log};
}
TR.Sim={simulate,strength,shootout,compat};
})();
