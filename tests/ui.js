const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path=require('path');
(async()=>{ const file=path.join(__dirname,'..',process.argv[2]||'TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b=await chromium.launch({channel:'msedge'}); const p=await b.newPage({viewport:{width:1366,height:768}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message+' | '+(e.stack||'').split('\n').slice(1,3).join(' '))); p.on('console',m=>{ if(m.type()==='error') errs.push('console '+m.text()); });
  p.on('dialog', d=>d.accept());
  await p.goto('file:///'+file); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.click('text=New career'); await p.waitForTimeout(300);
  await p.click('[data-ncd="1"]'); await p.click('#ncList tr[data-nc] >> nth=2'); await p.screenshot({path:path.join(__dirname,'u_new.png')});
  await p.click('#ncGo'); await p.waitForTimeout(300);
  const shots=['home','squad','tactics','transfers','finances','tables','club','training','inbox'];
  for(const s of shots){ await p.click(`[data-nav="${s}"]`); await p.waitForTimeout(200); await p.screenshot({path:path.join(__dirname,'u_'+s+'.png')}); }
  await p.click('[data-nav="squad"]'); await p.click('#view table a[data-pid] >> nth=0'); await p.waitForTimeout(200); await p.screenshot({path:path.join(__dirname,'u_player.png')}); await p.click('.modal-bg [data-x]');
  for(let i=0;i<8;i++){ await p.click('#btnCont'); await p.waitForTimeout(150); const md=await p.$('text=How do you want to play it?'); if(md){ await p.screenshot({path:path.join(__dirname,'u_matchday.png')}); await p.click('button[data-a="sim"]'); await p.waitForTimeout(200); await p.screenshot({path:path.join(__dirname,'u_result.png')}); await p.click('.modal-bg [data-x]'); } }
  await p.click('[data-nav="home"]'); await p.screenshot({path:path.join(__dirname,'u_home2.png')});
  // play a real match from career quickly: next matchday -> play, then sim rest
  for(let i=0;i<6;i++){ await p.click('#btnCont'); await p.waitForTimeout(150); const md=await p.$('text=How do you want to play it?'); if(md){ await p.click('button[data-a="play"]'); await p.waitForTimeout(800); const ctl=await p.$('text=Resume (Esc)'); if(ctl) await p.click('text=Resume (Esc)'); await p.waitForTimeout(3000); await p.screenshot({path:path.join(__dirname,'u_live.png')}); await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.click('text=Quick-sim the rest'); await p.waitForTimeout(300); await p.screenshot({path:path.join(__dirname,'u_ft.png')}); await p.click('.m-overlay button[data-a=done]'); await p.waitForTimeout(300); await p.screenshot({path:path.join(__dirname,'u_after.png')}); break; } }
  console.log('ERRORS:',errs.length?errs.join('\n'):'none'); await b.close(); })();
