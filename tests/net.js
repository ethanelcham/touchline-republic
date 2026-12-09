// net layer tests on the loopback transport (no signalling server): node tests/net.js
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path = require('path');
(async () => {
  const file = path.join(__dirname, '..', 'TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b = await chromium.launch({ channel: 'msedge' }); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.goto('file:///' + file); await p.waitForTimeout(300);
  const out = await p.evaluate(async () => {
    localStorage.clear(); const C = TR.Career, N = TR.Net, O = TR.Online; const fails = []; const log = [];
    const ok = (c, m) => { if (!c) fails.push(m); };
    const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 4000)) { try { if (fn()) return true; } catch (e) {} await new Promise(r => setTimeout(r, 15)); } fails.push('timeout: ' + (what || fn.toString().slice(0, 80))); return false; };
    const g = () => C.G;
    // ---- host
    const code = await O.createRoom({ name: 'Alice', clubId: 20, transport: 'loopback', seed: 4242, roomName: 'Test league', throttleMs: 20, awayAfterMs: 700 });
    const host = O.net;
    ok(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code), 'room code format ' + code);
    ok(N.validCode(code) && N.normCode(code.toLowerCase() + ' ') === code, 'code normalise');
    ok(!!N.Loopback.hubs[code], 'hub registered'); ok(g().mp && g().humans.host.isHost, 'host career is mp');
    const mkc = (name, extra) => new N.Client(Object.assign({ transport: 'loopback', code, name, token: 'token-' + name + '-0123456789', storage: null, retryMs: 40, maxRetries: 6 }, extra || {}));
    const bob = mkc('Bob'), cara = mkc('Cara'); const T0 = Date.now(); const oc = N.Loopback; cara.on('status', s => log.push('cara ' + s + ' @' + (Date.now() - T0)));
    const wb = await bob.connect(), wc = await cara.connect();
    ok(wb.hid && wc.hid && wb.hid !== wc.hid && !wb.rejoined, 'welcome hids');
    await until(() => bob.raw.clubs && cara.raw.clubs && bob.raw.humans, 4000, 'initial state');
    ok(Object.keys(bob.raw.humans).join() === 'host', 'only host human before claims');
    ok(bob.members.length === 3 || (await until(() => bob.members.length === 3, 1000, 'members meta')), 'members list');
    // commands before claiming a club are refused
    let r = await bob.cmd({ t: 'ready' }); ok(!r.ok, 'cmd without club refused');
    r = await bob.cmd({ t: 'bogus' }); ok(!r.ok, 'unknown cmd refused');
    // ---- club pick
    const free = C.freeClubs(); ok(free.indexOf(20) < 0 && free.length === 47, 'free clubs excludes host club');
    r = await bob.claim(21); ok(r.ok, 'bob claim: ' + JSON.stringify(r));
    r = await cara.claim(21); ok(!r.ok, 'cara cannot take bob club');
    r = await cara.claim(5); ok(r.ok, 'cara claim');
    await until(() => cara.raw.humans && Object.keys(cara.raw.humans).length === 3, 3000, 'state has 3 humans');
    ok(g().humans[wb.hid].clubId === 21 && g().humans[wc.hid].clubId === 5, 'host state has both clubs');
    ok(C.humanIds().length === 3, '3 humans');
    r = await bob.claim(7); ok(!r.ok, 'second claim refused');
    // ---- ready gating
    const w0 = g().week, st0 = g().stage;
    C.applyCommand('host', { t: 'ready' });
    r = await bob.cmd({ t: 'ready' }); ok(r.ok, 'bob ready'); await new Promise(r => setTimeout(r, 120));
    ok(g().week === w0 && g().stage === st0 && !g().pendingDay, 'week gated while cara not ready');
    await until(() => bob.raw.humans[wb.hid].ready === true && bob.raw.humans[wc.hid].ready === false, 2000, 'ready flags synced to client');
    ok(C.waitingFor().join() === wc.hid, 'waiting for cara: ' + C.waitingFor());
    // force (client may not, host may)
    r = await bob.cmd({ t: 'forceAdvance' }); ok(!r.ok, 'client cannot force: ' + JSON.stringify(r));
    await new Promise(r => setTimeout(r, 80)); ok(g().week === w0 && g().stage === st0 && !g().pendingDay, 'still gated after client force attempt');
    O.forceContinue();
    ok(g().stage !== st0 || g().week !== w0 || !!g().pendingDay, 'host force moved the game on (stage ' + g().stage + ' pd ' + JSON.stringify(g().pendingDay) + ')');
    // finish matches: everyone sims their fixture through commands
    const playOut = async () => { let guard = 0; while (g().pendingDay && guard++ < 6) { const day = g().pendingDay; const fx = g().fixtures.filter(f => f.week === day.week && f.day === day.day && !f.res && (C.humanOf(f.h) || C.humanOf(f.a)));
        for (const f of fx) { const hid = C.humanOf(f.h) || C.humanOf(f.a); if (hid === 'host') { C.applyCommand('host', { t: 'simMatch', fixture: f.id }); } }
        for (const f of g().fixtures.filter(f => f.week === day.week && f.day === day.day && !f.res)) { for (const [cl, cli] of [[wb, bob], [wc, cara]]) { if (C.humanOf(f.h) === cl.hid || C.humanOf(f.a) === cl.hid) { const rr = await cli.cmd({ t: 'simMatch', fixture: f.id }); if (!rr.ok && !/already|Nothing/.test(rr.msg || '')) fails.push('simMatch ' + JSON.stringify(rr)); } } }
        await new Promise(r => setTimeout(r, 60)); } };
    await playOut();
    ok(!g().pendingDay, 'match day cleared');
    // ---- full ready cycle through to next week, driver advances by itself when the last ready is remote
    let guard = 0; const wk = g().week;
    while (g().week === wk && guard++ < 6) { C.applyCommand('host', { t: 'ready' }); await bob.cmd({ t: 'ready' }); await cara.cmd({ t: 'ready' }); await new Promise(r => setTimeout(r, 80)); await playOut(); }
    ok(g().week === wk + 1, 'week advanced by ready flow: ' + wk + ' -> ' + g().week);
    await until(() => bob.raw.week === wk + 1 || (bob.raw.humans && bob.raw.humans[wb.hid] && bob.seq > 0 && JSON.stringify(bob.raw.week) === String(wk + 1)), 3000, 'clients got the new week');
    ok(Object.values(g().humans).every(h => h.ready === false), 'ready flags reset for the new week');
    // ---- human v human transfer offer
    const target = C.squad(C.club(g().humans[wc.hid].clubId)).slice().sort((a, b) => a.wage - b.wage)[0];
    r = await bob.cmd({ t: 'offer', kind: 'transfer', pid: target.id, fee: 2e6 }); ok(r.ok && r.pending && r.offerId, 'h2h offer pending ' + JSON.stringify(r));
    await until(() => cara.raw.offers && cara.raw.offers.some(o => o.id === r.offerId && o.status === 'pending'), 3000, 'cara sees offer');
    const rr = await cara.cmd({ t: 'respond', offerId: r.offerId, action: 'accept' }); ok(rr.ok, 'cara accept ' + JSON.stringify(rr));
    ok(C.P(target.id).clubId === g().humans[wb.hid].clubId, 'player moved to bob club');
    await until(() => bob.raw.players && bob.raw.players[target.id] && bob.raw.players[target.id].clubId === g().humans[wb.hid].clubId, 3000, 'bob sees transfer');
    r = await cara.cmd({ t: 'respond', offerId: 99999999, action: 'accept' }); ok(!r.ok, 'unknown offer fails');
    // ---- chat + feed
    const got = []; cara.on('chat', m => got.push(m)); bob.say('hello Cara'); await until(() => got.some(m => m.text === 'hello Cara' && m.from === 'Bob'), 2000, 'chat delivered');
    O.sendChat('host here'); await until(() => got.some(m => m.text === 'host here'), 2000, 'host chat delivered');
    bob.say('x'.repeat(900)); await new Promise(r => setTimeout(r, 80)); ok(host.chat[host.chat.length - 1].text.length <= 300, 'chat clipped');
    ok(g().feed.length > 0 && cara.raw.feed && cara.raw.feed.length > 0, 'feed reaches clients');
    // ---- disconnect + auto reconnect (same token -> same hid and club)
    const bseq = bob.seq; N.Loopback.conns.filter(c => true).forEach(c => c.close());
    await until(() => bob.status === 'reconnecting' || bob.status === 'online', 1500, 'bob notices drop');
    await until(() => bob.status === 'online' && cara.status === 'online' && bob.hid === wb.hid, 4000, 'both reconnect');
    ok(bob.hid === wb.hid && g().humans[wb.hid].clubId === 21, 'bob reconnect keeps hid and club');
    await until(() => bob.raw.humans && bob.raw.humans[wb.hid], 2000, 'state after reconnect');
    ok(!g().humans[wb.hid].away, 'short drop does not mark away');
    // ---- leave -> away after timeout -> rejoin (this is what a page reload does)
    const wkA = g().week; log.push('bob.leave @' + (Date.now() - T0)); bob.leave(false); await until(() => !host.members[wb.hid].connected, 1500, 'bob offline on host');
    C.applyCommand('host', { t: 'ready' }); r = await cara.cmd({ t: 'ready' }); ok(r.ok, 'cara ready after reconnect ' + JSON.stringify(r) + cara.status);
    ok(C.waitingFor().indexOf(wb.hid) >= 0, 'offline player still blocks until timeout'); 
    await until(() => g().humans[wb.hid].away === true, 3000, 'bob marked away after timeout ' + JSON.stringify(Object.assign({}, host.members[wb.hid], {conn: !!host.members[wb.hid].conn})));
    ok(g().humans[wb.hid].clubId === 21 && !!host.members[wb.hid], 'away, not removed');
    await until(() => g().week > wkA || !!g().pendingDay, 2000, 'game moves on once the away player no longer blocks ' + JSON.stringify({wkA, wk: g().week, st: g().stage, pd: g().pendingDay, wf: C.waitingFor(), h: Object.values(g().humans).map(h => [h.hid, h.ready, h.away])}));
    await playOut();
    const bob2 = mkc('Bob'); const w2 = await bob2.connect();
    ok(w2.hid === wb.hid && w2.rejoined && w2.hasClub, 'rejoin gets same hid + club ' + JSON.stringify([w2.hid, w2.rejoined, w2.hasClub]));
    await until(() => !g().humans[wb.hid].away, 2000, 'away cleared on rejoin'); await until(() => bob2.raw.humans && bob2.raw.humans[wb.hid] && bob2.raw.humans[wb.hid].away === false, 2000, 'rejoined client has state');
    ok(bob2.raw.humans[wb.hid].clubId === 21, 'rejoined client sees its club');
    r = await bob2.cmd({ t: 'unready' }); ok(r.ok, 'rejoined client can command');
    // ---- lock, kick, ban
    host.lock(true); const dan = mkc('Dan'); let denied = null; try { await dan.connect(); } catch (e) { denied = e.message; } ok(/locked/.test(denied || ''), 'locked room denies new player: ' + denied);
    host.lock(false); const dan2 = mkc('Dan'); const wd = await dan2.connect(); ok(!!wd.hid, 'unlocked: dan joins'); r = await dan2.claim(9); ok(r.ok, 'dan claims'); ok(C.humanIds().length === 4, '4 humans');
    let kicked = null; dan2.on('kicked', m => kicked = m); host.kick(wd.hid, true);
    await until(() => kicked, 1500, 'dan told he is kicked'); ok(!g().humans[wd.hid] && C.freeClubs().indexOf(9) >= 0, 'kick frees the club and removes the human');
    const dan3 = mkc('Dan'); denied = null; try { await dan3.connect(); } catch (e) { denied = e.message; } ok(/removed/.test(denied || ''), 'banned token denied: ' + denied);
    // takeover of dan's old club by a new player mid-save
    const eve = mkc('Eve'); await eve.connect(); r = await eve.claim(9); ok(r.ok, 'new manager takes the freed club mid-save');
    // wrong game version / bad code
    let bad = null; try { await new N.Client({ transport: 'loopback', code: 'ZZZZZZ', name: 'X', token: 'abcdefgh12345', storage: null }).connect(); } catch (e) { bad = e.message; } ok(/No room/.test(bad || ''), 'unknown room code error: ' + bad);
    // state size info
    const sz = JSON.stringify(g().clubs).length + JSON.stringify(g().players).length;
    // host closes
    O.leave(); ok(C.humanIds().length === 1, 'host leaving the room drops remote humans'); await new Promise(r => setTimeout(r, 150)); ok(!N.Loopback.hubs[code], 'hub closed');
    return { fails, log, code, stateKB: Math.round(sz / 1024), week: g().week };
  });
  console.log(JSON.stringify(out));
  console.log('FAILS:', out.fails.length ? out.fails : 'none'); console.log('ERRORS:', errs.length ? errs : 'none');
  await b.close(); process.exit(out.fails.length || errs.length ? 1 : 0);
})();
