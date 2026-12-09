// node tests/touch.js : phone landscape quick match, drive stick + buttons with real CDP touches
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright'); const path=require('path'); const assert=require('assert');
(async()=>{ const file=path.join(__dirname,'..','TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b=await chromium.launch({channel:'msedge'}); const c=await b.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///'+file); await p.waitForTimeout(400);
  await p.screenshot({path:path.join(__dirname,'t_title.png')});
  await p.tap('text=Quick match'); await p.waitForTimeout(200); await p.tap('[data-a="play"]'); await p.waitForTimeout(1500);
  const cdp=await c.newCDPSession(p); const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
  if(await p.$('.modal-bg, #matchLayer .ov:visible')){} 
  await p.screenshot({path:path.join(__dirname,'t_match0.png')});
  // dismiss controls pause menu if shown
  const paused=await p.evaluate(()=>TR.MatchUI.running.paused); if(paused){ await p.evaluate(()=>{ const r=TR.MatchUI.running; r.paused=false; r.ov.style.display='none'; r.last=performance.now(); }); await p.waitForTimeout(500); }
  assert(await p.evaluate(()=>TR.Touch.shown),'touch UI shown');
  // stick right + sprint held at the same time (multitouch)
  await T('touchStart',[{x:120,y:300,id:1}]); await T('touchMove',[{x:200,y:300,id:1}]);
  const v=await p.evaluate(()=>({x:TR.Input.virt.x,y:TR.Input.virt.y})); console.log('stick',v); assert(v.x>0.8&&Math.abs(v.y)<0.1);
  const sp=await p.$eval('.b-sprint',e=>{const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}});
  await T('touchStart',[{x:200,y:300,id:1},{x:sp.x,y:sp.y,id:2}]); await p.waitForTimeout(150);
  const s=await p.evaluate(()=>({sp:TR.Input.s.sprint.down,x:TR.Input.ax})); console.log(s); assert(s.sp&&s.x>0.8);
  await p.screenshot({path:path.join(__dirname,'t_match1.png')});
  await T('touchEnd',[]); await p.waitForTimeout(500);
  const rel=await p.evaluate(()=>({sp:TR.Input.s.sprint.down,vx:TR.Input.virt.x,vs:TR.Input.virt.sprint})); console.log(rel); assert(!rel.sp&&rel.vx===0,'released');
  await p.tap('.b-pass'); await p.tap('.b-shoot'); await p.waitForTimeout(300);
  await p.tap('#tPause'); await p.waitForTimeout(400); assert(await p.evaluate(()=>TR.MatchUI.running.paused),'pause button'); await p.screenshot({path:path.join(__dirname,'t_pause.png')});
  const hs=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth); assert(!hs,'no horizontal scroll');
  console.log('errors',errs); await b.close(); process.exit(errs.length?1:0); })().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
