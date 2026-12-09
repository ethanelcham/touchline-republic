// Online save mirrors end-to-end (real PeerJS + real Firebase). Host plays a week -> guest has a mirror -> host closes ->
// guest re-hosts from the mirror (week/clubs match) -> third player joins the resumed room -> export/import of the league file -> cloud copy.
// Run: python build.py && node tests/mirrors.js
const { chromium } = require('C:/Jarvis/tools/browser/node_modules/playwright');
const path = require('path'), http = require('http'), fs = require('fs'); const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d); } }); });
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
const wf = async (p, fn, arg, ms = 25000, what) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch (e) { fails.push('timeout ' + (what || '')); console.log('FAIL timeout', what); return false; } };
const hscroll = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1);
const stamp = p => p.evaluate(() => { const g = TR.Career.G; return JSON.stringify({ y: g.year, w: g.week, st: g.stage, clubs: g.clubs.map(c => c.name).sort().join('|'), humans: Object.values(g.humans).map(h => h.name + ':' + g.clubs.find(c => c.id === h.clubId).name).sort() }); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const file = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ channel: 'msedge', args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const mk = async (name, vw, vh) => { const c = await b.newContext({ viewport: { width: vw, height: vh }, acceptDownloads: true }); await c.addInitScript(() => { window.TR_MIRROR_OPTS = { localMs: 300, weekMs: 100, noCloud: true }; });
    const p = await c.newPage(); p.errs = []; p.ctx = c; p.on('pageerror', e => p.errs.push(name + ' ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errs.push(name + ' console ' + m.text()); }); p.on('dialog', d => d.accept());
    await p.goto(file); await p.waitForTimeout(500); p.nm = name; return p; };
  const H = await mk('host', 1366, 768), B = await mk('bob', 390, 844);
  // ---- host creates, bob joins and takes a club
  await H.click('[data-a=online]'); await H.click('[data-t=create]'); await H.fill('#crName', 'Alice'); await H.fill('#crRoom', 'Mirror league'); await H.click('#crList tr[data-c]'); await H.click('#crGo');
  ok(await wf(H, () => document.querySelector('#olCodeTxt') && /^[A-Z0-9]{5,6}$/.test(document.querySelector('#olCodeTxt').textContent), null, 30000, 'room code'), 'host created room');
  const code = await H.$eval('#olCodeTxt', e => e.textContent); console.log('room', code);
  await B.click('[data-a=online]'); await B.fill('#olName', 'Bob'); await B.fill('#olCode', code); await B.click('#olGo');
  ok(await wf(B, () => document.querySelector('#olobby') && getComputedStyle(document.querySelector('#olobby')).display !== 'none', null, 30000, 'bob lobby'), 'bob joined');
  await B.click('[data-sec=clubs]').catch(() => { }); const t = await B.$('[data-tab=clubs]'); if (t) await t.click(); await B.click('[data-take]');
  ok(await wf(B, () => !!document.querySelector('#onbar'), null, 20000, 'bob in game'), 'bob took a club');
  await wf(H, () => TR.Career.humanIds().length === 2, null, 15000, 'host sees 2');
  // ---- host plays a week
  if (await H.isVisible('#olobby')) await H.click('#olEnter');
  const w0 = await H.evaluate(() => TR.Career.G.week + ':' + TR.Career.G.stage);
  await H.click('#btnCont'); await B.click('#btnCont');
  ok(await wf(H, s => TR.Career.G.week + ':' + TR.Career.G.stage !== s, w0, 20000, 'host advance'), 'week advanced');
  const hostStamp = await stamp(H); const hw = JSON.parse(hostStamp);
  ok(await wf(B, s => { const g = TR.Career.G; return g.week === s.w && g.year === s.y && g.stage === s.st; }, hw, 20000, 'bob synced'), 'bob state synced to week ' + hw.w);
  // ---- mirrors appear in both IndexedDBs
  ok(await wf(H, w => TR.Mirror.list().then(l => { window.__l = l; return l.some(x => x.role === 'host' && x.room === TR.Online.code && x.week === w); }) && window.__l && window.__l.some(x => x.role === 'host' && x.week === w), hw.w, 15000, 'host local save'), 'host local IndexedDB copy has week ' + hw.w);
  ok(await wf(B, w => TR.Mirror.list().then(l => { window.__l = l; return 1; }) && window.__l && window.__l.some(x => x.role === 'mirror' && x.week === w), hw.w, 15000, 'bob mirror'), 'guest IndexedDB mirror has week ' + hw.w);
  const mir = await B.evaluate(() => TR.Mirror.list()); const m0 = mir.find(x => x.role === 'mirror'); console.log('mirror:', JSON.stringify(m0).slice(0, 300));
  ok(m0.room === code && m0.humans.length === 2, 'mirror lists room code and both managers (' + m0.clubs + ')');
  // ---- cloud copy of the host league (real Firebase)
  const cloud = await H.evaluate(async () => { if (!TR.Cloud.enabled()) return { off: true }; const code = TR.Online.code; const okk = await TR.Mirror.saveCloudNow(); const l = await TR.Mirror.listCloud(); const e = l.find(x => x.room === code); if (!e) return { okk, found: false, err: TR.Mirror.status.cloudErr }; const j = JSON.parse(await TR.Mirror.loadJson(e)); const r = { okk, found: true, week: j.week, e }; await TR.Cloud.removeRoom(code); return r; });
  ok(!cloud.off && cloud.okk && cloud.found && cloud.week === hw.w, 'cloud copy saved, listed and read back (week ' + cloud.week + ') ' + (cloud.err || ''));
  // ---- export file from the lobby
  if (!(await B.isVisible('#olobby'))) await B.click('#obLobby'); const pt = await B.$('[data-tab=players]'); if (pt) await pt.click();
  const [dl] = await Promise.all([B.waitForEvent('download'), B.click('#olExport')]); const exp = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  ok(exp.fmt === 'trsave' && exp.meta.room === code && exp.meta.week === hw.w, 'guest exported a league file (' + dl.suggestedFilename() + ')');
  // ---- host closes (page and storage gone), bob reloads to prove the mirror survives
  await H.ctx.close(); await B.waitForTimeout(500); await B.evaluate(() => TR.Online.forgetLast()); await B.reload(); await B.waitForTimeout(800);
  ok(await B.evaluate(() => TR.Mirror.list().then(l => l.some(x => x.role === 'mirror'))), 'mirror survives host closing and a page reload');
  // ---- bob re-hosts from the mirror
  await B.click('[data-a=online]'); await B.click('#olSaves'); ok(await wf(B, () => document.querySelectorAll('.sv-row').length > 0, null, 10000, 'rows'), 'saved leagues list shows the mirror');
  const rowTxt = await B.$eval('.sv-row', e => e.textContent.replace(/\s+/g, ' ')); console.log('row:', rowTxt.slice(0, 220));
  ok(rowTxt.includes(code) && rowTxt.includes('week ' + hw.w) && /Mirror copy/.test(rowTxt), 'row shows room code, week and mirror source');
  ok(!(await hscroll(B)), 'no horizontal scroll in the saves list at 390px');
  const bobClub = hw.humans.find(x => x.startsWith('Bob:')); ok((await B.$eval('.sv-row select', e => e.options[e.selectedIndex].textContent)).includes('Bob'), 'defaults to hosting as Bob');
  await B.click('.sv-row [data-a=resume]');
  ok(await wf(B, () => document.querySelector('#olCodeTxt') && /^[A-Z0-9]{5,6}$/.test(document.querySelector('#olCodeTxt').textContent), null, 40000, 'resumed room'), 'bob re-hosted: lobby shows a room code');
  const code2 = await B.$eval('#olCodeTxt', e => e.textContent); console.log('resumed room', code2, code2 === code ? '(same code)' : '(new code)');
  const bs = JSON.parse(await stamp(B));
  ok(bs.w === hw.w && bs.y === hw.y && bs.st === hw.st, 'resumed week matches (' + bs.y + ' wk ' + bs.w + ')');
  ok(bs.clubs === hw.clubs, 'all clubs match');
  ok(bs.humans.length === 1 && bs.humans[0] === bobClub, 'bob hosts his own club: ' + bs.humans.join(','));
  ok(await B.evaluate(() => TR.Online.role === 'host' && TR.Career.G.humans.host && TR.Career.G.humans.host.isHost && TR.Career.me().id === TR.Career.G.humans.host.clubId), 'bob is the host human with his club');
  // ---- a new player joins the resumed room and sees the same week
  const D = await mk('dan', 1366, 768); await D.click('[data-a=online]'); await D.fill('#olName', 'Dan'); await D.fill('#olCode', code2); await D.click('#olGo');
  ok(await wf(D, () => document.querySelector('#olobby') && getComputedStyle(document.querySelector('#olobby')).display !== 'none' && TR.Career.G, null, 40000, 'dan lobby'), 'dan joined the resumed room');
  ok(await wf(D, s => TR.Career.G.week === s.w && TR.Career.G.year === s.y, hw, 15000, 'dan week'), 'dan sees the same week');
  // ---- import the exported league file into a fresh browser
  const E = await mk('eve', 1366, 768); const tmp = path.join(__dirname, '_exp.json'); fs.writeFileSync(tmp, JSON.stringify(exp));
  await E.click('[data-a=online]'); await E.click('#olSaves'); const [fc] = await Promise.all([E.waitForEvent('filechooser'), E.click('#svImport')]); await fc.setFiles(tmp);
  ok(await wf(E, () => document.querySelectorAll('.sv-row').length === 1, null, 10000, 'import row'), 'import lists the league file');
  const it = await E.$eval('.sv-row', e => e.textContent.replace(/\s+/g, ' ')); ok(it.includes(code) && it.includes('week ' + hw.w), 'imported row: ' + it.slice(0, 120));
  await E.selectOption('.sv-row select', 'host').catch(() => { }); await E.click('.sv-row [data-a=resume]');
  ok(await wf(E, () => document.querySelector('#olCodeTxt'), null, 40000, 'eve hosts'), 'imported league can be hosted'); fs.unlinkSync(tmp);
  const es = JSON.parse(await stamp(E)); ok(es.w === hw.w && es.clubs === hw.clubs, 'imported league week and clubs match');
  for (const p of [B, D, E]) if (p.errs.length) { fails.push('errors ' + p.errs.join(' ; ')); console.log('ERR', p.errs.join('\n')); }
  console.log(fails.length ? 'FAILED ' + fails.length : 'ALL PASS'); await b.close(); srv.close(); process.exit(fails.length ? 1 : 0);
})();
