// node tests/store.js : save format round trip with mocked storage (no browser)
const S=require('../src/store.js'); const assert=require('assert');
const g={year:2026,week:7,userClubId:3,persp:'local',clubs:[{id:3,name:'Test Rovers',div:1}],players:{a:{id:'a'}},manager:{name:'Tester'},humans:{local:{clubId:3}}};
const js=JSON.stringify(g);
(async()=>{
  for(const [nm,be] of [['mem',S.memBackend()],['ls',(()=>{ const m=new Map(); return S.lsBackend({get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}); })()]]){
    const st=S.create(be);
    const meta=await st.saveJson('auto',js,'Autosave'); assert.equal(meta.club,'Test Rovers'); assert.equal(meta.week,7);
    assert.equal(await st.loadJson('auto'),js);
    for(let i=0;i<20;i++){ g.week=i; await new Promise(r=>setTimeout(r,2)); await st.saveJson('s'+i,JSON.stringify(g),'n'+i); }
    const l=await st.list(); assert(l.length<=S.MAX_SLOTS+1,'slot cap '+l.length); assert(l.some(e=>e.id==='auto')); assert.equal(l[0].id,'s19');
    await st.remove('s19'); assert(!(await st.list()).some(e=>e.id==='s19'));
    const imp=await st.importText(S.pack(js,'x','y'),'imp1'); assert.equal(imp.meta.club,'Test Rovers');
    const imp2=await st.importText(js,'imp2'); assert.equal(imp2.json,js);
    let bad=0; for(const t of ['{}','not json','{"fmt":"trsave","v":99,"data":"{}"}']){ try{ await st.importText(t); }catch(e){ bad++; } } assert.equal(bad,3);
    console.log('ok',nm);
  }
  console.log('store tests passed');
})().catch(e=>{ console.error('FAIL',e); process.exit(1); });
