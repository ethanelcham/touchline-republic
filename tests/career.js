// headless career: plays N seasons with quick-sim, reports errors and sanity stats
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path=require('path');
(async()=>{
  const seasons=+process.argv[2]||1;
  const file=path.join(__dirname,'..',process.argv[3]||'TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b=await chromium.launch({channel:'msedge'}); const p=await b.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message+' | '+(e.stack||'').split('\n').slice(1,3).join(' '))); p.on('console',m=>{ if(m.type()==='error') errs.push('console '+m.text()); });
  await p.goto('file:///'+file); await p.waitForTimeout(300);
  const out=await p.evaluate(async (seasons)=>{
    localStorage.clear(); const C=TR.Career; const log=[];
    C.newCareer({clubId:20, name:'Test'});
    const g=()=>C.G; let n=0;
    const t0=performance.now();
    for(let s=0;s<seasons;s++){
      let guard=0; const y=g().year;
      while(g().year===y && guard++<200){
        const r=C.advance();
        if(r.matchday){ const f=r.matchday; const h=C.club(f.h), a=C.club(f.a); const lh=C.lineupFor(h), la=C.lineupFor(a); const mk=(lu,tac)=>({players:lu.xi.map(id=>g().players[id]),bench:lu.bench.map(id=>g().players[id]),tac});
          const res=TR.Sim.simulate(mk(lh,h.tac),mk(la,a.tac),{needWinner:f.comp==='C'}); C.finishUserMatch(f,res); n++; }
        if(r.sacked){ log.push('sacked week '+g().week); C.takeJob(g().jobOffers[0]); }
      }
      const h=g().history[0]; const u=C.me();
      const goals=g().history.length? null:null;
      log.push({season:h.season, userPos:h.userPos, div:h.userDiv, champs:h.champions.map(id=>C.clubName(id)), cup:C.clubName(h.cup), balance:u.balance, squad:u.squad.length, conf:g().board.conf, top:h.awards.map(a=>a.top&&a.top.name+' '+a.top.goals), players:Object.keys(g().players).length, free:g().free.length, transfers:g().transfers.filter(t=>t.season===h.season).length, inbox:g().inbox.length, avgSquad:Math.round(g().clubs.reduce((s,c)=>s+c.squad.length,0)/48), avgOvr:Math.round(g().clubs.filter(c=>c.div===0).reduce((s,c)=>s+TR.World.clubStrength(c,g().players),0)/16), avgOvr2:Math.round(g().clubs.filter(c=>c.div===2).reduce((s,c)=>s+TR.World.clubStrength(c,g().players),0)/16), richest:Math.max(...g().clubs.map(c=>c.balance)), poorest:Math.min(...g().clubs.map(c=>c.balance))});
    }
    const t=C.table(0); const gpg=g().fixtures.filter(f=>f.res&&f.comp==='L').reduce((s,f)=>s+f.res.hs+f.res.as,0)/g().fixtures.filter(f=>f.res&&f.comp==='L').length;
    log.push({userMatches:n, ms:Math.round(performance.now()-t0), saveKB:Math.round(JSON.stringify(g()).length/1024), goalsPerGameNewSeason:gpg});
    return log;
  }, seasons);
  console.log(JSON.stringify(out,null,1)); console.log('ERRORS:',errs.length?errs.slice(0,10).join('\n'):'none');
  await b.close();
})();
