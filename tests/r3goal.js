// wait for a goal in watch mode (8x), capture celebration + replay
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright');
const path=require('path');
(async()=>{
  const W=+process.argv[2]||1366,H=+process.argv[3]||768; const out=path.join(__dirname,'..','screenshots');
  const b=await chromium.launch({channel:'msedge',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:W,height:H}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/index.html'); await p.evaluate(()=>{localStorage.clear(); localStorage.setItem('tr_settings',JSON.stringify({quality:'low',seenControls:true}));}); await p.reload(); await p.waitForTimeout(1500);
  await p.click('text=Quick match'); await p.click('[data-a="watch"]'); await p.waitForTimeout(1500); await p.click('[data-s="8"]');
  let got=false, shots=0;
  for(let i=0;i<400&&shots<4;i++){ await p.waitForTimeout(500);
    const st=await p.evaluate(()=>({busy:TR.R3.busy, sc:document.querySelector('.r3-sb .sc')?.textContent, fl:document.querySelector('.r3-flash')?.style.display}));
    if(!got && st.fl==='block'){ got=true; await p.screenshot({path:path.join(out,`goal_celebrate_${W}.png`)}); console.log('goal',st); }
    if(st.busy){ await p.waitForTimeout(1200); await p.screenshot({path:path.join(out,`goal_replay_${W}_${shots}.png`)}); shots++; console.log('replay',st);
      if(shots==2){ await p.click('[data-skip]'); await p.waitForTimeout(500); console.log('after skip busy=',await p.evaluate(()=>TR.R3.busy)); } else await p.waitForTimeout(2500); }
    if(shots>=2 && !st.busy) break;
  }
  console.log('errors',errs.slice(0,5)); await b.close();
})();
