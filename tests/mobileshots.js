// node tests/mobileshots.js [outprefix] : career UI screenshots at phone portrait + landscape; reports horizontal overflow
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright'); const path=require('path');
(async()=>{ const file=path.join(__dirname,'..','TouchlineRepublic_dev.html').split(String.fromCharCode(92)).join('/');
  const b=await chromium.launch({channel:'msedge'});
  for(const [nm,w,h] of [['p',390,844],['l',844,390]]){
    const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,deviceScaleFactor:1}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept('x'));
    await p.goto('file:///'+file); await p.waitForTimeout(300); await p.screenshot({path:path.join(__dirname,`m_${nm}_title.png`)});
    await p.tap('text=New career'); await p.waitForTimeout(300); await p.screenshot({path:path.join(__dirname,`m_${nm}_new.png`)});
    await p.tap('[data-ncd="1"]'); await p.tap('#ncList tr[data-nc] >> nth=2'); await p.tap('#ncGo'); await p.waitForTimeout(400);
    for(const s of ['home','squad','tactics','transfers','finances','tables','club','training','inbox','fixtures']){ const n=await p.$(`[data-nav="${s}"]`); if(!n) continue; await n.evaluate(e=>e.scrollIntoView({inline:'center'})); await n.tap(); await p.waitForTimeout(200); await p.screenshot({path:path.join(__dirname,`m_${nm}_${s}.png`)});
      const ov=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); if(ov>0) console.log(nm,s,'page overflow',ov); }
    await p.tap('#btnCont'); await p.waitForTimeout(400); await p.screenshot({path:path.join(__dirname,`m_${nm}_cont.png`)});
    console.log(nm,'errors',errs); await c.close(); }
  await b.close(); })();
