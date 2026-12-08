// ---------- world.js : generate the fictional Republic of Valdora ----------
'use strict';
(function(){
const {R,clamp}=TR; const D=TR.Data;
const DIV_NAMES=['Premier Division','First Division','Second Division'];
function hexToRgb(h){ const n=parseInt(h.slice(1),16); return [(n>>16)&255,(n>>8)&255,n&255]; }
function colDist(a,b){ const x=hexToRgb(a), y=hexToRgb(b); return Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]); }
function makeKit(){
  const shirt=R.pick(D.KIT_COLS); let shorts=R.chance(0.5)?'#f2f2f2':R.chance(0.5)?'#1b1b1b':R.pick(D.KIT_COLS);
  let stripe=null; if(R.chance(0.3)){ stripe=R.pick(D.KIT_COLS); if(colDist(stripe,shirt)<120) stripe=null; }
  let alt=R.pick(D.KIT_COLS); while(colDist(alt,shirt)<200) alt=R.pick(D.KIT_COLS);
  const gk=R.pick(['#2de07a','#ff9b1a','#e6e600','#c13cff','#00d1c1']);
  return {home:{shirt,shorts,socks:shorts==='#f2f2f2'?shirt:shorts,stripe,gk}, away:{shirt:alt,shorts:colDist(alt,'#1b1b1b')>200?'#1b1b1b':'#f2f2f2',socks:alt,stripe:null,gk:'#5a5a5a'}};
}
function shortName(town){ return town.replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase(); }
function generate(seed){
  R.seed(seed||20261126);
  const used=new Set(); const clubs=[]; const players={};
  for(let div=0;div<3;div++){
    for(let i=0;i<16;i++){
      const town=D.townName(used); const suf=R.pick(D.SUFFIX);
      const name = R.chance(0.15)? suf==='FC'||suf==='SC'? `${town} ${suf}` : `${suf} ${town}` : `${town} ${suf}`;
      const rep = clamp(Math.round((div===0? 78 : div===1? 60 : 44) + (15-i)*1.25 + R.gauss(0,4)), 25, 95); // reputation 1-100
      const quality = div===0? 56 + (rep-70)*0.45 : div===1? 47 + (rep-55)*0.4 : 39 + (rep-40)*0.4;
      const kit=makeKit();
      const id=clubs.length+1;
      const c={ id, name, town, short:shortName(town), div, rep, kit,
        stadium:`${town.split(' ')[0]} ${R.pick(D.STADIUM)}`, cap: Math.round((div===0? R.i(18,48) : div===1? R.i(8,22) : R.i(3,10))*1000),
        balance: Math.round(Math.pow(rep/50,3)*R.r(1.5,3.0)*1e6/1000)*1000,
        facilities: clamp(Math.round(rep/20+R.gauss(0,0.7)),1,5), youth: clamp(Math.round(rep/22+R.gauss(0,1)),1,5),
        squad:[], tac:{formation:R.pick(Object.keys(D.FORMATIONS)),mentality:R.i(2,4),pressing:R.i(1,3),width:R.i(1,3),tempo:R.i(1,3),line:R.i(1,3),passing:R.i(1,3)}, lineup:null, duties:[],
        founded:R.i(1868,1975), nick:R.pick(['The Gulls','The Iron','The Saints','The Reds','The Blues','The Foxes','The Mariners','The Millers','The Stags','The Hornets','The Owls','The Wolves','The Larks','The Pilots','The Miners','The Ravens'])};
      const sq=D.makeSquad(quality);
      sq.forEach(p=>{ p.clubId=id; players[p.id]=p; c.squad.push(p.id); });
      assignNumbers(c, players);
      clubs.push(c);
    }
  }
  // free agents pool
  const free=[]; for(let i=0;i<60;i++){ const p=D.makePlayer(R.pick(D.POSITIONS), R.r(35,58)); p.clubId=null; p.yrs=0; players[p.id]=p; free.push(p.id); }
  R.seed(Date.now()&0xffffffff);
  return {clubs, players, free};
}
function assignNumbers(c, players){
  const taken=new Set(); const sq=c.squad.map(id=>players[id]);
  const pref={GK:[1,13,23],CB:[4,5,6,15],FB:[2,3,12,22],DM:[6,16,18],CM:[8,14,16,20],AM:[10,19,21],W:[7,11,17,27],ST:[9,19,29,33]};
  for(const p of sq){ if(p.num && !taken.has(p.num)){ taken.add(p.num); continue; } let n=(pref[p.pos]||[]).find(x=>!taken.has(x)); if(!n){ n=2; while(taken.has(n)) n++; } p.num=n; taken.add(n); }
}
// best XI for a formation from available players
function pickLineup(club, players, formation){
  const F=D.FORMATIONS[formation||club.tac.formation]; const avail=club.squad.map(id=>players[id]).filter(p=>!p.inj && !p.susp);
  const used=new Set(); const xi=new Array(F.length).fill(null);
  // order slots: GK, then by scarcity
  const order=F.map((s,i)=>i).sort((a,b)=> (F[a][0]==='GK'?-1:0)-(F[b][0]==='GK'?-1:0));
  for(const i of order){ const pos=F[i][0]; let best=null,bs=-1;
    for(const p of avail){ if(used.has(p.id)) continue; if((pos==='GK')!==(p.pos==='GK')) continue; let s=D.overall(p,pos)*(0.75+0.25*p.fit/100); if(p.pos!==pos) s -= TR.Sim.compat(p.pos,pos)? 4 : 14; if(s>bs){bs=s;best=p;} }
    if(best){ xi[i]=best.id; used.add(best.id); } }
  // fill holes with anyone
  for(let i=0;i<xi.length;i++) if(!xi[i]){ const p=avail.find(p=>!used.has(p.id)) || club.squad.map(id=>players[id]).find(p=>!used.has(p.id)); if(p){ xi[i]=p.id; used.add(p.id);} }
  const bench = avail.filter(p=>!used.has(p.id)).sort((a,b)=>D.overall(b)-D.overall(a));
  // ensure a GK on the bench
  const bgk=bench.find(p=>p.pos==='GK'); const b7=bench.filter(p=>p.pos!=='GK').slice(0,8); if(bgk) b7.unshift(bgk);
  return {xi, bench:b7.map(p=>p.id)};
}
function clubStrength(club, players){ const lu=pickLineup(club,players); const F=D.FORMATIONS[club.tac.formation]; let s=0; lu.xi.forEach((id,i)=>{ if(id) s+=D.overall(players[id],F[i][0]); }); return s/11; }
TR.World={generate,pickLineup,assignNumbers,clubStrength,DIV_NAMES,colDist,makeKit};
})();
