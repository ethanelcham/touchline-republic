// headless bot matches: node botmatch.js [n] [file]
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path = require('path');
(async () => {
  const n = +process.argv[2] || 3;
  const file = process.argv[3] || path.join(__dirname, '..', 'TouchlineRepublic_dev.html');
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,4).join('\n')));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto('file:///' + file.split(String.fromCharCode(92)).join('/'));
  await page.waitForTimeout(500);
  const res = await page.evaluate((n) => {
    const W = TR.World.generate(20261126); const out = [];
    const inp = { s: {}, ax: 0, ay: 0 }; ['pass','shoot','through','lob','skill','sw','sprint','pause'].forEach(a => inp.s[a] = { down:false, pressed:false, released:false, held:0 });
    for (let k = 0; k < n; k++) {
      const h = W.clubs[k*2], a = W.clubs[k*2+1];
      const side = (c) => { const lu = TR.World.pickLineup(c, W.players); return { id:c.id, name:c.name, short:c.short, kit:c.kit.home, tac:c.tac, players: lu.xi.map(i=>W.players[i]), bench: lu.bench.map(i=>W.players[i]) }; };
      const M = TR.Match.create({ home: side(h), away: side(a), userSide: null, difficulty: 1, halfLen: 240, sound: false });
      let steps = 0, states = {}; let t0 = performance.now();
      while (!M.finished && steps < 60*60*12) { TR.Match.step(M, TR.Match.DT, inp); steps++; states[M.state] = (states[M.state]||0)+1; if (M.state === 'halftime') TR.Match.startSecondHalf(M); }
      const r = TR.Match.result(M);
      out.push({ score: r.hs + '-' + r.as, steps, ms: Math.round(performance.now()-t0), states, dbg:M.dbg, ev: M.events.filter(e=>e.type!=='foul').map(e=>e.min+' '+e.type+' '+(e.name||'')).join(', ') });
    }
    return out;
  }, n);
  console.log(JSON.stringify(res, null, 1));
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await browser.close();
})();
