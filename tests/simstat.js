const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path=require('path');
(async()=>{ const file=path.join(__dirname,'..','TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b=await chromium.launch({channel:'msedge'}); const p=await b.newPage(); await p.goto('file:///'+file);
  const r=await p.evaluate(()=>{ const W=TR.World.generate(1); let g=0,h=0,d=0,a=0,n=0; const sc={}; const posG={};
    for(let div=0;div<3;div++){ const cl=W.clubs.filter(c=>c.div===div); for(const x of cl) for(const y of cl){ if(x===y) continue; const mk=c=>{const lu=TR.World.pickLineup(c,W.players); return {players:lu.xi.map(i=>W.players[i]),bench:lu.bench.map(i=>W.players[i]),tac:c.tac};};
      const r=TR.Sim.simulate(mk(x),mk(y)); n++; g+=r.hs+r.as; if(r.hs>r.as)h++; else if(r.hs<r.as)a++; else d++; for(const e of r.events) if(e.type==='goal'){ sc[e.pid]=(sc[e.pid]||0)+1; const pp=r.ps[e.pid].pos; posG[pp]=(posG[pp]||0)+1; } } }
    const top=Object.values(sc).sort((a,b)=>b-a).slice(0,5);
    return {n, gpg:(g/n).toFixed(2), home:(h/n*100).toFixed(0), draw:(d/n*100).toFixed(0), away:(a/n*100).toFixed(0), topScorersPerSeasonEquivalent:top, posG}; });
  console.log(JSON.stringify(r)); await b.close(); })();
