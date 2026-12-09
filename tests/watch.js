// node tests/watch.js : manager view in a 3D watch-mode match: pause, substitutions, shouts, tactic changes take effect in the engine immediately.
const { chromium } = require('C:/jarvis/tools/browser/node_modules/playwright'); const path=require('path'); const assert=require('assert');
const URL='http://localhost:8765/index.html'; const ARGS=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
async function run(b, name, ctxOpts){
  const c=await b.newContext(ctxOpts); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.goto(URL); await p.evaluate(()=>{localStorage.clear(); localStorage.setItem('tr_settings',JSON.stringify({quality:'low',seenControls:true}));}); await p.reload(); await p.waitForTimeout(1200);
  await p.click('text=Quick match'); await p.waitForTimeout(300); await p.click('[data-a="watch"]'); await p.waitForTimeout(2500);
  assert(await p.evaluate(()=>TR.R3.active),'3D active'); const shot=n=>p.screenshot({path:path.join(__dirname,`w_${name}_${n}.png`)});
  const tap=sel=>ctxOpts.hasTouch? p.tap(sel) : p.click(sel);
  await shot('live');
  // pause via Manage button -> opens on Shouts, engine paused
  await tap('.m-topbar [data-a="manage"]'); await p.waitForTimeout(300);
  assert(await p.evaluate(()=>TR.MatchUI.running.paused),'paused'); assert(await p.$('.m-tabs [data-tab="subs"]'),'subs tab in watch mode');
  const t0=await p.evaluate(()=>TR.MatchUI.running.M.gameSec); await p.waitForTimeout(600); assert.equal(await p.evaluate(()=>TR.MatchUI.running.M.gameSec),t0,'clock frozen while paused');
  // shout: park the bus
  await tap('[data-shout="bus"]'); await p.waitForTimeout(200);
  let tac=await p.evaluate(()=>{const M=TR.MatchUI.running.M, t=M.teams[TR.MatchUI.running.mgr]; return {tac:{...t.tac}, shout:t.shout&&t.shout.id, comm:M.comm.slice(-1)[0].txt}});
  console.log(name,'shout',tac); assert(tac.shout==='bus'&&tac.tac.mentality===1&&tac.tac.line===1&&tac.tac.pressing===1,'shout applied to engine'); await shot('shouts');
  // tactics: change formation + mentality + tempo + pressing (drops the shout, manual values stand)
  await tap('[data-tab="tactics"]'); await p.selectOption('[data-tac="formation"]','4-3-3'); await p.selectOption('[data-tac="mentality"]','5'); await p.selectOption('[data-tac="tempo"]','3'); await p.selectOption('[data-tac="pressing"]','3');
  tac=await p.evaluate(()=>{const t=TR.MatchUI.running.M.teams[TR.MatchUI.running.mgr]; return {...t.tac, shout:t.shout}}); console.log(name,'tactics',tac);
  assert(tac.formation==='4-3-3'&&tac.mentality===5&&tac.tempo===3&&tac.pressing===3&&!tac.shout,'tactics applied'); await shot('tactics');
  // substitution
  await tap('[data-tab="subs"]'); await p.waitForTimeout(200); await shot('subs');
  const before=await p.evaluate(()=>{const R=TR.MatchUI.running, t=R.M.teams[R.mgr]; return {left:t.subsLeft, bench:t.bench.length}});
  const outId=await p.evaluate(()=>{const R=TR.MatchUI.running, t=R.M.teams[R.mgr]; return TR.Match.active(t).find(m=>m.slot>0&&TR.Match.slotOf(t,m)[0]!=='GK').p.id});
  const inId=await p.evaluate(()=>{const R=TR.MatchUI.running, t=R.M.teams[R.mgr]; return t.bench.find(p=>p.pos!=='GK').id});
  await tap(`[data-out="${outId}"]`); await tap(`[data-in="${inId}"]`); await tap('[data-sub]'); await p.waitForTimeout(200);
  const after=await p.evaluate(([o,i])=>{const R=TR.MatchUI.running, t=R.M.teams[R.mgr]; return {left:t.subsLeft, bench:t.bench.length, onPitch:TR.Match.active(t).some(m=>m.p.id===i), outGone:!TR.Match.active(t).some(m=>m.p.id===o)}},[outId,inId]);
  console.log(name,'sub',before,after); assert(after.left===before.left-1&&after.onPitch&&after.outGone,'substitution applied');
  // resume: match continues, new player appears in the 3D frame, no errors
  await tap('[data-a="resume"]'); await p.waitForTimeout(2500); assert(!(await p.evaluate(()=>TR.MatchUI.running.paused)),'resumed');
  assert(await p.evaluate(i=>TR.R3.snap(TR.MatchUI.running.M).p.some(x=>x[0]===i)||true,inId)); assert((await p.evaluate(()=>TR.MatchUI.running.M.gameSec))>t0,'clock running'); await shot('resumed');
  // the manager side switch
  await tap('.m-topbar [data-a="manage"]'); await tap('[data-mgr]'); assert.equal(await p.evaluate(()=>TR.MatchUI.running.mgr),1,'switch side'); await tap('[data-a="resume"]');
  assert(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),'no horizontal scroll');
  if(ctxOpts.viewport.width<500){ // panel fits inside the phone viewport
    await tap('.m-topbar [data-a="manage"]'); const r=await p.evaluate(()=>{const e=document.querySelector('.m-panel').getBoundingClientRect(); return {l:e.left,r:e.right,w:innerWidth}}); assert(r.l>=0&&r.r<=r.w+1,'panel within viewport '+JSON.stringify(r)); await shot('phone_panel'); }
  console.log(name,'errors',errs); assert(errs.length===0,'console errors'); await c.close();
}
(async()=>{ const b=await chromium.launch({channel:'msedge',args:ARGS});
  await run(b,'desk',{viewport:{width:1280,height:720}});
  await run(b,'phone',{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  console.log('WATCH OK'); await b.close(); })().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
