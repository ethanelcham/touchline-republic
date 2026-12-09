// node tests/quality.js : 3D quality settings (presets, persistence, settings UI, auto step-down with cooldown, touch default). Needs the static server on :8765.
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright'); const path=require('path'); const assert=require('assert');
const URL='http://localhost:8765/index.html';
const ARGS=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
async function startMatch(p, q, mode){
  await p.goto(URL); await p.evaluate(q=>{localStorage.clear(); const s={seenControls:true}; if(q) s.quality=q; localStorage.setItem('tr_settings',JSON.stringify(s));},q); await p.reload(); await p.waitForTimeout(1200);
  await p.click('text=Quick match'); await p.waitForTimeout(300); await p.click(`[data-a="${mode||'watch'}"]`); await p.waitForTimeout(2500);
}
(async()=>{
  const b=await chromium.launch({channel:'msedge',args:ARGS}); const errs=[];
  const watch=p=>{ p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); }); };
  // ---- desktop presets
  let c=await b.newContext({viewport:{width:1280,height:720}}); let p=await c.newPage(); watch(p);
  await startMatch(p,'high'); let s=await p.evaluate(()=>TR.R3.state()); console.log('high',s);
  assert(s.q==='high'&&s.aa&&s.shadows&&s.crowd===s.crowdN&&s.far===600&&s.geo===2&&!s.auto,'high preset');
  await p.evaluate(()=>TR.R3.setQualitySetting('low')); s=await p.evaluate(()=>TR.R3.state()); console.log('low',s);
  assert(s.q==='low'&&!s.shadows&&s.crowd<s.crowdN*0.2&&s.far===260&&s.geo===0&&s.pr<=0.6,'low preset applied live');
  assert((await p.evaluate(()=>JSON.parse(localStorage.tr_settings).quality))==='low','persisted');
  await p.waitForTimeout(1500); await p.screenshot({path:path.join(__dirname,'q_low.png')});
  await p.evaluate(()=>TR.R3.setQualitySetting('mid')); s=await p.evaluate(()=>TR.R3.state()); assert(s.q==='mid'&&s.crowd>s.crowdN*0.6&&s.crowd<s.crowdN,'mid');
  // in-match settings tab has the quality control
  await p.evaluate(()=>TR.MatchUI.running.paused=false); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('[data-tab="settings"]'); await p.selectOption('[data-set="quality"]','high'); s=await p.evaluate(()=>TR.R3.state()); assert(s.q==='high'&&s.shadows,'in-match quality select');
  // a fresh match picks up AA from the saved setting (renderer swap)
  await startMatch(p,'low'); s=await p.evaluate(()=>TR.R3.state()); assert(s.q==='low'&&!s.aa,'low has no AA'); 
  await startMatch(p,'ultra'); s=await p.evaluate(()=>TR.R3.state()); assert(s.q==='ultra'&&s.aa&&s.pr>=1,'ultra AA');
  // ---- settings UI on the title screen
  await p.goto(URL); await p.waitForTimeout(800); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
  await p.click('text=Settings'); await p.selectOption('#sQ','mid'); assert((await p.evaluate(()=>JSON.parse(localStorage.tr_settings).quality))==='mid','settings UI saves'); 
  // ---- auto mode: deterministic synthetic samples (all in one tick so real frames cannot interfere)
  await startMatch(p,null); s=await p.evaluate(()=>TR.R3.state()); console.log('auto desktop start',s); assert(s.auto&&s.q==='high','auto desktop starts high');
  const r=await p.evaluate(()=>{ const R=TR.R3, out={}; const q=()=>R.state().q; const toasts=()=>document.querySelectorAll('#toast div').length;
    document.getElementById('toast').innerHTML=''; const feed=(f,n)=>{ for(let i=0;i<n;i++) R.autoSample(f); };
    feed(60,10); out.healthy=q();                     // good fps: nothing happens
    feed(20,4); out.afterFour=q();                    // 4 slow seconds: not sustained yet
    feed(60,2); feed(20,1); out.dip=q(); feed(60,6);              // a dip with recovery: no change (needs 5 of last 6)
    feed(20,6); out.lowered=q(); out.toast=[...document.querySelectorAll('#toast div')].map(d=>d.textContent);
    feed(20,6); out.cooldown=q();                     // still inside cooldown: no further step
    feed(20,12); out.second=q();                      // after cooldown, sustained: one more step
    feed(20,40); out.floor=q(); feed(60,30); out.noRaise=q(); return out; });
  console.log(r); assert.equal(r.healthy,'high'); assert.equal(r.afterFour,'high'); assert.equal(r.dip,'high'); assert.equal(r.lowered,'mid'); assert(r.toast.includes('Quality lowered for smoother play'),'toast');
  assert.equal(r.cooldown,'mid','cooldown'); assert.equal(r.second,'low'); assert.equal(r.floor,'low'); assert.equal(r.noRaise,'low','never flaps back up');
  await c.close();
  // ---- phone (touch) default is Medium or lower
  c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3}); p=await c.newPage(); watch(p);
  await startMatch(p,null); s=await p.evaluate(()=>TR.R3.state()); console.log('phone auto',s);
  assert(s.touch&&s.auto&&['low','mid'].includes(s.q)&&!s.shadows&&!s.aa,'phone default <= medium'); assert(s.pr<=0.9,'phone pixel ratio capped');
  assert(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),'no h-scroll'); await p.waitForTimeout(1500); await p.screenshot({path:path.join(__dirname,'q_phone.png')});
  await c.close(); console.log('errors',errs); assert(errs.length===0,'console errors'); console.log('QUALITY OK'); await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
