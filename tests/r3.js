// 3D smoke test: node tests/r3.js [watch|play] [width] [height] [quality] [seconds]
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path=require('path');
(async()=>{
  const mode=process.argv[2]||'watch', W=+process.argv[3]||1366, H=+process.argv[4]||768, q=process.argv[5]||'low', secs=+process.argv[6]||20;
  const out=path.join(__dirname,'..','screenshots'); const tag=`${mode}_${W}x${H}_${q}`;
  const b=await chromium.launch({channel:'msedge',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:W,height:H}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message+' | '+(e.stack||'').split('\n').slice(1,3).join(' '))); p.on('console',m=>{ if(m.type()==='error') errs.push('console '+m.text()); });
  await p.goto('http://localhost:8765/index.html'); await p.evaluate(q=>{localStorage.clear(); localStorage.setItem('tr_settings',JSON.stringify({quality:q,seenControls:true}));},q); await p.reload(); await p.waitForTimeout(1500);
  await p.click('text=Quick match'); await p.waitForTimeout(500);
  await p.click(`[data-a="${mode}"]`); await p.waitForTimeout(3000);
  for(let i=0;i<Math.ceil(secs/5);i++){ await p.waitForTimeout(5000); await p.screenshot({path:path.join(out,`${tag}_${i}.png`)});
    console.log(i, await p.evaluate(()=>JSON.stringify({fps:TR.R3.fps,q:TR.R3.quality,cam:TR.R3.camMode,busy:TR.R3.busy,act:TR.R3.active}))); }
  console.log('errors',errs.slice(0,8)); await b.close();
})();
