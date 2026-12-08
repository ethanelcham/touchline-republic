// simulated human: runs at goal, shoots, passes, presses. node userbot.js [n] [difficulty]
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path = require('path');
(async () => {
  const n = +process.argv[2] || 2, diff = process.argv[3]==null?1:+process.argv[3];
  const file = path.join(__dirname, '..', process.argv[4]||'TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack||'').split('\n').slice(1,3).join(' ')));
  await page.goto('file:///' + file); await page.waitForTimeout(300);
  const res = await page.evaluate(([n,diff]) => {
    const W = TR.World.generate(20261126); const out = [];
    const mk=()=>{ const s={}; ['pass','shoot','through','lob','skill','sw','sprint','pause'].forEach(a => s[a] = { down:false, pressed:false, released:false, held:0, relHeld:0 }); return {s,ax:0,ay:0}; };
    for (let k = 0; k < n; k++) {
      const h = W.clubs[k], a = W.clubs[k+8];
      const side = (c) => { const lu = TR.World.pickLineup(c, W.players); return { id:c.id, name:c.name, short:c.short, kit:c.kit.home, tac:c.tac, players: lu.xi.map(i=>W.players[i]), bench: lu.bench.map(i=>W.players[i]) }; };
      const M = TR.Match.create({ home: side(h), away: side(a), userSide: 0, difficulty: diff, halfLen: 240, sound: false });
      let steps=0, charge=0, rnd=0; const inp=mk();
      while (!M.finished && steps < 60*60*12) {
        const S=inp.s; for(const a in S){ S[a].pressed=false; S[a].released=false; }
        const cp=M.cp, b=M.ball, t=M.teams[0];
        if(M.state==='restart'||M.state==='kickoff'){ if(M.restart&&M.restart.side===0&&M.restart.ready&&M.restart.readyT>0.5){ S.pass.pressed=true; inp.ax=t.dir; inp.ay=0; } }
        else if(cp){
          const gx = t.dir>0?105:0; const has=b.owner===cp;
          if(has){ const dx=gx-cp.x, dy=34-cp.y, d=Math.hypot(dx,dy); inp.ax=dx/d; inp.ay=dy/d*0.8; S.sprint.down=d>25;
            if(d<22){ if(!S.shoot.down){ S.shoot.down=true; S.shoot.held=0; charge=0.35+Math.random()*0.5; } S.shoot.held+=TR.Match.DT; if(S.shoot.held>=charge){ S.shoot.down=false; S.shoot.released=true; S.shoot.relHeld=S.shoot.held; } }
            else { const op=TR.Match.active(M.away).some(q=>Math.hypot(q.x-cp.x,q.y-cp.y)<2.2); if(op && Math.random()<0.08){ S.pass.pressed=true; } }
          } else { S.shoot.down=false; const dx=b.x-cp.x, dy=b.y-cp.y, d=Math.hypot(dx,dy)||1; inp.ax=dx/d; inp.ay=dy/d; S.sprint.down=d>4; S.through.down = !!(b.owner && b.owner.team!==t); if(S.through.down) S.through.held+=TR.Match.DT; else S.through.held=0; }
        }
        TR.Match.step(M, TR.Match.DT, inp); steps++;
        if (M.state === 'halftime') TR.Match.startSecondHalf(M);
      }
      const r = TR.Match.result(M);
      out.push({ vs: h.name+' v '+a.name, score: r.hs+'-'+r.as, shots: r.stats[0].shots+' / '+r.stats[1].shots, onT: r.stats[0].onT+' / '+r.stats[1].onT, poss: r.stats[0].poss, pass: r.stats[0].passOk+'/'+r.stats[0].passes+' v '+r.stats[1].passOk+'/'+r.stats[1].passes, fouls:r.stats[0].fouls+'/'+r.stats[1].fouls, tackles:r.stats[0].tackles+'/'+r.stats[1].tackles, ev: M.events.filter(e=>e.type==='goal'||e.type==='red'||e.type==='pen').map(e=>e.min+' '+e.type+(e.team)+' '+(e.name||'')).join(', ') });
    }
    return out;
  }, [n,diff]);
  console.log(JSON.stringify(res, null, 1)); console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await browser.close();
})();
