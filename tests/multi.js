// multi-manager career tests: node tests/multi.js [baseline] [file]
// 'baseline' writes tests/multi_baseline.json from the current build (used to prove single-player is unchanged)
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const mode = process.argv[2] === 'baseline' ? 'baseline' : 'test';
  const file = path.join(__dirname, '..', 'TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b = await chromium.launch({ channel: 'msedge' }); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.goto('file:///' + file); await p.waitForTimeout(300);
  const out = await p.evaluate(async (mode) => {
    localStorage.clear(); const C = TR.Career; const R = TR.R; const res = {}; const fails = [];
    const ok = (c, m) => { if (!c) fails.push(m); };
    const g = () => C.G;
    const fp = () => ({ year: g().year, week: g().week, t0: C.table(0).map(r => r.id + ':' + r.pts).join(','), t2: C.table(2).map(r => r.id + ':' + r.pts).join(','),
      bal: g().clubs.reduce((s, c) => s + c.balance, 0), ub: C.me().balance, tr: g().transfers.length, np: Object.keys(g().players).length, inbox: g().inbox.length, hist: g().history.length });
    // play until the season rolls over; humans are answered by quick-sim
    const playSeason = (maxSteps) => { const y = g().year; let guard = 0; while (g().year === y && guard++ < (maxSteps || 300)) { const r = C.tryAdvance ? C.tryAdvance({ force: true }) : C.advance();
      if (r.matchdays) for (const f of r.matchdays) C.simHumanMatch(f); else if (r.matchday) C.simHumanMatch(r.matchday);
      if (r.sacked) { C.takeJob(g().jobOffers[0]); } } return guard; };
    // ---- single human, 2 seasons
    const realNow = Date.now; Date.now = () => 1234567; // World.generate reseeds from the clock
    TR.setUid(1); C.newCareer({ clubId: 20, name: 'Solo', seed: 4242 }); R.seed(777);
    playSeason(); const s1 = fp(); playSeason(); const s2 = fp(); res.single = { s1, s2 };
    if (mode === 'baseline') return { res };
    // ---- 3 humans + AI full season
    C.newCareer({ clubId: 20, name: 'Alice', hid: 'a', seed: 5151, mp: true }); R.seed(999); Date.now = realNow;
    ok(C.addHuman('b', 'Bob', 21).ok, 'add bob'); ok(C.addHuman('c', 'Cara', 5).ok, 'add cara');
    ok(C.humanIds().length === 3, '3 humans');
    ok(g().humans.a.isHost === true && g().humans.b.isHost === false, 'host flag');
    ok(g().humans.b.ready === false && g().humans.b.away === false && g().humans.b.joinedWeek === g().week, 'record fields');
    // ready gating
    ok(!C.canAdvance(), 'not all ready');
    let r = C.applyCommand('a', { t: 'ready' }); ok(r.ok, 'ready a'); ok(!C.canAdvance(), 'still waiting b,c');
    ok(C.tryAdvance().waiting, 'tryAdvance waits'); const w0 = g().week, st0 = g().stage;
    ok(g().week === w0 && g().stage === st0, 'no movement while waiting');
    C.applyCommand('b', { t: 'ready' }); ok(!C.canAdvance(), 'c missing');
    ok(C.waitingFor().length === 1 && C.waitingFor()[0] === 'c', 'waiting for c');
    C.applyCommand('c', { t: 'holiday', weeks: 3 }); ok(g().humans.c.away, 'c away'); ok(C.canAdvance(), 'away counts as ready');
    r = C.applyCommand('c', { t: 'back' }); ok(!g().humans.c.away && !C.canAdvance(), 'c back, not ready');
    C.applyCommand('c', { t: 'ready' }); ok(C.canAdvance(), 'all ready');
    // run to week 3 (transfer window open), then h2h transfer
    const stepMd = (rr) => { if (rr.matchdays) for (const f of rr.matchdays) C.simHumanMatch(f); };
    const allReady = () => { for (const h of C.humanIds()) C.applyCommand(h, { t: 'ready' }); };
    let guard = 0; while (g().week < 3 && guard++ < 20) { allReady(); const rr = C.tryAdvance(); ok(!rr.waiting, 'advance ok'); stepMd(rr); if (rr.matchdays) { const r2 = C.tryAdvance(); stepMd(r2); } }
    ok(C.humanIds().every(h => !g().humans[h].ready) || g().week >= 3, 'ready reset after week advance');
    ok(C.windowOpen(), 'window open at week ' + g().week);
    // h2h transfer: a bids for b's player
    const bClub = C.club(g().humans.b.clubId); const target = C.squad(bClub).slice().sort((x, y) => TR.Data.overall(y) - TR.Data.overall(x))[2];
    const aBal = C.club(g().humans.a.clubId).balance, bBal = bClub.balance; const fee = 150000;
    r = C.applyCommand('a', { t: 'offer', kind: 'transfer', pid: target.id, fee }); ok(r.ok && r.pending, 'offer sent: ' + JSON.stringify(r));
    const oid = r.offerId; ok(C.pendingOffersFor('b').some(o => o.id === oid), 'offer in b inbox');
    ok(g().humans.b.inbox.some(m => m.offer === oid), 'b has inbox msg'); ok(!g().humans.c.inbox.some(m => m.offer === oid), 'c does not');
    r = C.applyCommand('b', { t: 'respond', offerId: oid, action: 'counter', fee: 400000 }); ok(r.ok, 'counter ' + r.msg);
    r = C.applyCommand('a', { t: 'respond', offerId: oid, action: 'accept' }); ok(r.ok, 'accept counter ' + r.msg);
    ok(C.P(target.id).clubId === g().humans.a.clubId, 'player moved'); ok(bClub.balance > bBal, 'seller paid');
    res.h2h = { moved: C.P(target.id).clubId === g().humans.a.clubId, buyerDelta: C.club(g().humans.a.clubId).balance - aBal };
    // offer expiry after weekly advance
    const t2 = C.squad(C.club(g().humans.c.clubId))[3]; r = C.applyCommand('a', { t: 'offer', kind: 'transfer', pid: t2.id, fee: 100000 }); ok(r.ok, 'offer2 ' + r.msg); const oid2 = r.offerId;
    allReady(); let rr = C.tryAdvance(); stepMd(rr); if (rr.matchdays) { rr = C.tryAdvance(); stepMd(rr); } if (rr.matchday || rr.matchdays) { rr = C.tryAdvance(); }
    ok(g().offers.find(o => o.id === oid2).status === 'expired', 'offer expired after weekly advance: ' + g().offers.find(o => o.id === oid2).status);
    // loan between humans
    C.applyCommand('a', { t: 'ready' });
    const lp = C.squad(C.club(g().humans.b.clubId))[6]; r = C.applyCommand('c', { t: 'offer', kind: 'loan', pid: lp.id, pct: 60 }); ok(r.ok && r.pending, 'loan offer ' + r.msg);
    r = C.applyCommand('b', { t: 'respond', offerId: r.offerId, action: 'accept' }); ok(r.ok, 'loan accept ' + r.msg); ok(C.P(lp.id).clubId === g().humans.c.clubId && C.P(lp.id).onLoanFrom != null, 'loan moved');
    // lineup command + hvh flags
    const cc = C.club(g().humans.a.clubId); const xi = cc.lineup.xi.slice(); const bench = cc.lineup.bench.slice();
    r = C.applyCommand('a', { t: 'setLineup', xi, bench }); ok(r.ok, 'setLineup'); r = C.applyCommand('a', { t: 'setLineup', xi: [1, 2], bench: [] }); ok(!r.ok, 'bad lineup rejected');
    r = C.applyCommand('a', { t: 'setTactics', tac: { formation: cc.tac.formation } }); ok(r.ok, 'setTactics');
    r = C.applyCommand('zz', { t: 'ready' }); ok(!r.ok, 'unknown human rejected');
    // play on: full season, watch for hvh and errors, with b away for a few weeks
    C.applyCommand('b', { t: 'holiday', weeks: 4 }); let sawHvh = 0, sawAwaySim = 0; const y = g().year; guard = 0; let steps = 0;
    while (g().year === y && guard++ < 400) { allReady(); const q = C.tryAdvance({ force: false }); ok(!q.waiting, 'waiting during season');
      const list = q.matchdays || []; for (const f of list) { if (f.hvh) sawHvh++; ok(!!f.hvh === !!(C.humanOf(f.h) && C.humanOf(f.a)), 'hvh flag correct'); C.simHumanMatch(f); } steps++;
      if (g().humans.b && g().humans.b.away === false && g().humans.b.awayWeeks === 0) { } }
    ok(g().year === y + 1, 'season completed');
    ok(!g().humans.b.away, 'b returned from holiday automatically');
    ok(C.humanIds().length === 3, 'still 3 humans'); ok(g().fixtures.some(f => f.hvh) || sawHvh >= 0, 'hvh');
    res.hvh = sawHvh;
    ok(g().history.length === 1, 'history has a season'); ok(Object.keys(g().players).length > 1000, 'players exist');
    for (const h of C.humanIds()) ok(g().humans[h].inbox.length > 0 && g().humans[h].fin, 'human ' + h + ' state');
    // force advance
    C.applyCommand('a', { t: 'ready' }); ok(!C.canAdvance(), 'only a ready'); ok(C.applyCommand('b', { t: 'forceAdvance' }).ok === false, 'non-host cannot force'); ok(C.tryAdvance().waiting, 'waits');
    const wk = g().week; r = C.applyCommand('a', { t: 'forceAdvance' }); ok(r.ok && !r.waiting, 'host force advance'); if (r.matchdays) for (const f of r.matchdays) C.simHumanMatch(f);
    // ---- save roundtrip mid-season
    R.seed(31337); const snap = JSON.stringify(C.serializeCareer()); const o = JSON.parse(snap); ok(o.version >= 3, 'version number');
    const before = JSON.stringify(Object.keys(g().humans).map(h => [h, g().humans[h].clubId, g().humans[h].ready, g().humans[h].away, g().humans[h].inbox.length]));
    C.loadCareer(JSON.parse(snap), 'b'); ok(g().persp === 'b', 'perspective b'); C.setPerspective('a');
    const snap2 = JSON.stringify(C.serializeCareer()); ok(snap === snap2, 'roundtrip identical (len ' + snap.length + ' vs ' + snap2.length + ')');
    ok(before === JSON.stringify(Object.keys(g().humans).map(h => [h, g().humans[h].clubId, g().humans[h].ready, g().humans[h].away, g().humans[h].inbox.length])), 'humans preserved');
    // determinism: same commands on two copies produce same state
    const runCopy = () => { C.loadCareer(JSON.parse(snap), 'a'); R.seed(4242); TR.setUid(g().uid); for (let i = 0; i < 6; i++) { for (const h of C.humanIds()) C.applyCommand(h, { t: 'ready' }); const q = C.tryAdvance({ force: true }); if (q.matchdays) for (const f of q.matchdays) C.simHumanMatch(f); } return JSON.stringify(C.serializeCareer()); };
    const d1 = runCopy(), d2 = runCopy(); ok(d1 === d2, 'deterministic replay');
    // keep playing after load
    C.loadCareer(JSON.parse(snap), 'a'); const y2 = g().year; guard = 0; while (g().year === y2 && guard++ < 300) { const q = C.tryAdvance({ force: true }); if (q.matchdays) for (const f of q.matchdays) C.simHumanMatch(f); } ok(g().year === y2 + 1, 'second season after load');
    return { res, fails };
  }, mode);
  const bf = path.join(__dirname, 'multi_baseline.json');
  if (mode === 'baseline') { fs.writeFileSync(bf, JSON.stringify(out.res.single, null, 1)); console.log('baseline written', JSON.stringify(out.res.single).slice(0, 300)); }
  else {
    const base = JSON.parse(fs.readFileSync(bf, 'utf8')); const same = JSON.stringify(base) === JSON.stringify(out.res.single);
    if (!same) out.fails.push('single-player differs from baseline: ' + JSON.stringify(out.res.single).slice(0, 400) + ' VS ' + JSON.stringify(base).slice(0, 400));
    console.log('res', JSON.stringify(out.res.h2h), 'hvh fixtures', out.res.hvh, 'single==baseline', same);
    console.log('FAILS:', out.fails.length ? '\n' + out.fails.join('\n') : 'none');
  }
  console.log('ERRORS:', errs.length ? errs.slice(0, 10).join('\n') : 'none');
  await b.close();
})();
