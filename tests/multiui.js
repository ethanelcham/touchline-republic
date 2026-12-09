// multi-manager UI smoke: node tests/multiui.js  (screenshots to tests/mm_*.png)
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path = require('path');
(async () => {
  const file = path.join(__dirname, '..', 'TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b = await chromium.launch({ channel: 'msedge' });
  for (const [w, h, tag] of [[1366, 768, 'd'], [390, 844, 'p']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
    await p.goto('file:///' + file); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    await p.evaluate(() => { const C = TR.Career; C.newCareer({ clubId: 20, name: 'Alice', hid: 'a', mp: true }); C.addHuman('b', 'Bob', 21); C.setPerspective('a'); while (!C.windowOpen()) break; TR.CareerUI.show(); });
    await p.waitForTimeout(300);
    const label = () => p.$eval('#btnCont', e => e.textContent);
    const r = { l0: await label() };
    await p.click('[data-nav="humans"]'); await p.waitForTimeout(150); await p.screenshot({ path: path.join(__dirname, `mm_${tag}_humans.png`) });
    r.rows = await p.$$eval('#view table tr', t => t.length);
    await p.click('#btnCont'); await p.waitForTimeout(150); r.l1 = await label(); r.week1 = await p.evaluate(() => TR.Career.G.week + TR.Career.G.stage);
    // Bob offers for Alice's player -> shows in Alice's inbox
    await p.evaluate(() => { const C = TR.Career; const pl = C.squad(C.club(20))[5]; C.applyCommand('b', { t: 'offer', kind: 'transfer', pid: pl.id, fee: 900000 }); C.applyCommand('b', { t: 'ready' }); });
    await p.click('[data-nav="inbox"]'); await p.waitForTimeout(150); r.offerBox = await p.$$eval('[data-offer]', e => e.length); await p.screenshot({ path: path.join(__dirname, `mm_${tag}_inbox.png`) });
    await p.click('[data-oa="reject"]'); await p.waitForTimeout(150); r.offerAfter = await p.$$eval('[data-offer]', e => e.length);
    r.hscroll = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    await p.click('#btnCont'); await p.waitForTimeout(200); r.week2 = await p.evaluate(() => TR.Career.G.week + TR.Career.G.stage);
    console.log(tag, JSON.stringify(r), 'ERRORS:', errs.length ? errs.join('\n') : 'none'); await p.close();
  }
  await b.close();
})();
