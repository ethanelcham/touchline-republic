// node tests/storeui.js : browser smoke: new career -> advance -> slot saved -> reload -> Load game from slot list
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright'); const path=require('path'); const assert=require('assert');
(async()=>{ const file=path.join(__dirname,'..','TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b=await chromium.launch({channel:'msedge'}); const p=await b.newPage({viewport:{width:1366,height:768}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); }); p.on('dialog',d=>d.accept('Slot A'));
  await p.goto('file:///'+file); await p.evaluate(()=>localStorage.clear()); await p.evaluate(()=>new Promise(r=>{const q=indexedDB.deleteDatabase('touchline_republic'); q.onsuccess=q.onerror=q.onblocked=r;})); await p.reload(); await p.waitForTimeout(300);
  await p.click('text=New career'); await p.click('[data-ncd="1"]'); await p.click('#ncList tr[data-nc] >> nth=2'); await p.click('#ncGo'); await p.waitForTimeout(300);
  await p.click('#btnCont'); await p.waitForTimeout(400);
  const wk=await p.evaluate(()=>TR.Career.G.week+':'+TR.Career.G.stage);
  await p.click('[data-nav="club"]'); await p.click('[data-s="slots"]'); await p.waitForTimeout(300);
  await p.click('[data-k="new"]'); await p.waitForTimeout(400);
  const n=await p.evaluate(()=>TR.Store.list().then(l=>l.map(e=>e.id+'/'+e.name)));
  console.log('backend',await p.evaluate(()=>TR.Store.backendName),'slots',n.join(', ')); assert(n.length>=2);
  await p.evaluate(()=>{TR.Career.deleteSave();}); await p.reload(); await p.waitForTimeout(400);
  assert(!(await p.$('text=Continue career')),'save should be gone');
  await p.click('text=Load game'); await p.waitForTimeout(300); await p.screenshot({path:path.join(__dirname,'s_slots.png')});
  await p.click('button[data-k="load"][data-id="auto"]'); await p.waitForTimeout(500);
  const wk2=await p.evaluate(()=>TR.Career.G.week+':'+TR.Career.G.stage); assert.equal(wk,wk2); assert(await p.$('#btnCont'));
  console.log('reload ok',wk2,'errors',errs); await b.close(); process.exit(errs.length?1:0); })().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
