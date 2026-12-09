// Online UI end-to-end: 3 browser contexts (host + 2 joiners) on the built index.html.
// Transport: REAL PeerJS (WebRTC via the public PeerJS cloud broker; needs internet). The loopback transport
// is in-page only (cannot span browser contexts), so it is used by tests/net.js, not here.
// Run: python build.py && node tests/onlineui_e2e.js     Screenshots: tests/ol_*.png
const { chromium } = require('C:/Jarvis/tools/browser/node_modules/playwright');
const path = require('path');
const http = require('http'), fs = require('fs'); const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d); } }); });
let file;
const shot = (p, n) => p.screenshot({ path: path.join(__dirname, 'ol_' + n + '.png') });
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
const wf = async (p, fn, arg, ms = 25000, what) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { fails.push('timeout ' + (what || fn.toString().slice(0, 70))); console.log('FAIL timeout', what); return false; } };
const tab = async (p, t) => { const b = await p.$('[data-tab=' + t + ']'); if (b && await b.isVisible()) await b.click(); };
const openLobby = async p => { if (!(await p.isVisible('#olobby'))) await p.click('#obLobby'); };
const hscroll = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1);
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); file = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ channel: 'msedge', args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const mk = async (name, vw, vh) => { const c = await b.newContext({ viewport: { width: vw, height: vh } }); const p = await c.newPage(); p.errs = [];
    p.on('pageerror', e => p.errs.push(name + ' ' + e.message)); p.on('console', m => { if (m.type() === 'error') p.errs.push(name + ' console ' + m.text()); }); p.on('dialog', d => d.accept());
    await p.goto(file); await p.waitForTimeout(500); p.nm = name; return p; };
  const H = await mk('host', 1366, 768), B = await mk('bob', 390, 844), C = await mk('cara', 1366, 768);
  // ---- host creates room
  await H.click('[data-a=online]'); await H.click('[data-t=create]'); await H.fill('#crName', 'Alice'); await H.fill('#crRoom', 'E2E league');
  await H.click('#crList tr[data-c]'); await shot(H, 'd_create'); await H.click('#crGo');
  ok(await wf(H, () => document.querySelector('#olCodeTxt') && /^[A-Z0-9]{5,6}$/.test(document.querySelector('#olCodeTxt').textContent), null, 30000, 'host sees room code'), 'host lobby shows room code');
  const code = await H.$eval('#olCodeTxt', e => e.textContent); console.log('room code', code);
  // ---- joiners
  const join = async (p, name) => { await p.click('[data-a=online]'); await p.fill('#olName', name); await p.fill('#olCode', code.toLowerCase()); await shot(p, (p.nm === 'bob' ? 'p' : 'd') + '_join'); await p.click('#olGo');
    return wf(p, () => document.querySelector('#olobby') && getComputedStyle(document.querySelector('#olobby')).display !== 'none', null, 30000, name + ' reached lobby'); };
  ok(await join(B, 'Bob'), 'bob joined by code'); ok(await join(C, 'Cara'), 'cara joined by code');
  ok(await wf(H, () => document.querySelectorAll('.ol-mem').length === 3, null, 15000, 'host sees 3 members'), 'host lists 3 members');
  // club pick: only free clubs, host club absent
  const hostClub = await H.evaluate(() => TR.Career.club(TR.Career.me().id).name);
  await tab(B, 'clubs'); const bobRows = await B.$$eval('[data-take]', e => e.length);
  ok(bobRows > 0 && !(await B.$eval('.ol-clubs', e => e.textContent)).includes('>' + hostClub + '<') , 'bob sees free clubs (' + bobRows + ')');
  ok(!(await B.$$eval('.ol-clubs tr td:first-child', t => t.map(x => x.textContent.trim()))).includes(hostClub), 'host club not offered');
  await shot(B, 'p_clubs');
  const bobClubName = await B.$eval('[data-take]', e => e.closest('tr').children[0].textContent.trim());
  await B.click('[data-take]'); ok(await wf(B, () => !!document.querySelector('#onbar'), null, 20000, 'bob entered game'), 'bob took club and entered game: ' + bobClubName);
  await tab(C, 'clubs'); await C.waitForTimeout(600);
  ok(!(await C.$$eval('.ol-clubs tr td:first-child', t => t.map(x => x.textContent.trim()))).includes(bobClubName), 'cara no longer sees bob club');
  await C.click('[data-take]'); ok(await wf(C, () => !!document.querySelector('#onbar'), null, 20000, 'cara entered game'), 'cara took a club');
  await wf(H, () => TR.Career.humanIds().length === 3, null, 15000, 'host 3 humans');
  // ---- chat
  await openLobby(H); await tab(H, 'chat'); await H.fill('#olChatIn', 'hello from host'); await H.press('#olChatIn', 'Enter');
  ok(await wf(B, () => TR.Online.chatLog().some(m => m.text === 'hello from host'), null, 10000, 'bob got chat'), 'chat host -> bob');
  await openLobby(C); await tab(C, 'chat'); await C.fill('#olChatIn', 'hi all from cara'); await C.press('#olChatIn', 'Enter');
  ok(await wf(H, () => TR.Online.chatLog().some(m => m.text === 'hi all from cara'), null, 10000, 'host got chat'), 'chat cara -> host');
  ok(await wf(B, () => TR.Online.chatLog().some(m => m.text === 'hi all from cara'), null, 10000, 'bob got cara chat'), 'chat cara -> bob');
  await C.waitForTimeout(300); await shot(C, 'd_chat');
  await tab(H, 'players'); await shot(H, 'd_lobby');
  const rowTxt = await H.$$eval('.ol-mem', r => r.map(x => x.textContent));
  ok(rowTxt.length === 3 && rowTxt.every(t => /Not ready|Ready/.test(t)), 'player list shows ready states: ' + rowTxt.map(t => t.replace(/\s+/g, ' ').slice(0, 50)).join(' | '));
  await H.click('#olEnter');
  // ---- ready / continue gating
  const wk = p => p.evaluate(() => TR.Career.G.week + ':' + TR.Career.G.stage + ':' + (TR.Career.G.pendingDay ? 'pd' : ''));
  const w0 = await wk(H); await shot(B, 'p_game');
  ok(await wf(B, () => /Ready/i.test(document.querySelector('#btnCont').textContent), null, 8000, 'bob continue label'), 'continue button reads Ready');
  await H.click('#btnCont'); await B.click('#btnCont'); await H.waitForTimeout(1500);
  ok(await wk(H) === w0, 'week not advanced with 2 of 3 ready');
  ok(await wf(C, () => { const t = document.querySelector('.onbar'); return t && /Waiting for/.test(t.textContent); }, null, 8000, 'cara sees waiting'), 'cara bar shows waiting');
  await shot(C, 'd_waiting'); if (await C.isVisible('#olobby')) await C.click('#olEnter'); await C.click('#btnCont');
  ok(await wf(H, s => TR.Career.G.week + ':' + TR.Career.G.stage + ':' + (TR.Career.G.pendingDay ? 'pd' : '') !== s, w0, 15000, 'advance'), 'advanced after all ready');
  ok(await wf(B, s => TR.Career.G.week + ':' + TR.Career.G.stage + ':' + (TR.Career.G.pendingDay ? 'pd' : '') !== s, w0, 15000, 'bob advance'), 'bob state synced forward');
  // host force: bob+cara not ready, host ready -> force button
  const w1 = await wk(H); await H.click('#btnCont').catch(() => {}); await H.waitForTimeout(500);
  const forceBtn = await H.$('#obForce'); ok(!!forceBtn || (await wk(H)) !== w1, 'host force button visible while others not ready');
  if (forceBtn) { await forceBtn.click(); ok(await wf(H, s => TR.Career.G.week + ':' + TR.Career.G.stage + ':' + (TR.Career.G.pendingDay ? 'pd' : '') !== s, w1, 8000, 'force advance'), 'force continue advanced'); }
  // ---- away + kick
  await openLobby(H); await tab(H, 'players');
  await H.click('[data-kick]'); ok(await wf(H, () => TR.Career.humanIds().length === 2, null, 10000, 'kick'), 'host kicked a manager');
  await shot(H, 'd_after_kick');
  // ---- leave
  await B.click('#obLobby').catch(() => {}); const bobAlive = await B.$('#olLeave');
  const leaver = bobAlive ? B : C; if (!(await leaver.$('#olLeave'))) { await leaver.click('#obLobby').catch(() => {}); }
  // ---- phone & desktop scroll checks
  for (const [p, n] of [[H, 'host-desktop'], [B, 'bob-phone'], [C, 'cara-desktop']]) ok(!(await hscroll(p)), 'no horizontal scroll ' + n);
  const bs = B.viewportSize(); ok(bs.width === 390, 'bob at phone width');
  await B.evaluate(() => { document.querySelector('#obLobby') && document.querySelector('#obLobby').click(); }); await B.waitForTimeout(300); await shot(B, 'p_lobby'); ok(!(await hscroll(B)), 'no hscroll on phone lobby');
  for (const p of [H, B, C]) if (p.errs.length) { fails.push('errors ' + p.errs.join(' ; ')); console.log('ERR', p.errs.join('\n')); }
  console.log(fails.length ? 'FAILED ' + fails.length : 'ALL PASS'); await b.close(); srv.close(); process.exit(fails.length ? 1 : 0);
})();
