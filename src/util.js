// ---------- util.js : rng + helpers ----------
'use strict';
const TR = window.TR = window.TR || {};

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
let _rng = mulberry32(Date.now() & 0xffffffff);
const R = {
  seed(s){ _rng = mulberry32(s>>>0); },
  f(){ return _rng(); },
  r(a,b){ return a + (b-a)*_rng(); },
  i(a,b){ return Math.floor(a + (b-a+1)*_rng()); },
  pick(arr){ return arr[Math.floor(_rng()*arr.length)]; },
  chance(p){ return _rng() < p; },
  gauss(m=0,s=1){ let u=0,v=0; while(!u)u=_rng(); while(!v)v=_rng(); return m + s*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); },
  shuffle(a){ for(let i=a.length-1;i>0;i--){const j=Math.floor(_rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; },
  weighted(items, wfn){ let tot=0; const w=items.map(x=>{const v=Math.max(0,wfn(x)); tot+=v; return v;}); let r=_rng()*tot; for(let i=0;i<items.length;i++){ r-=w[i]; if(r<=0) return items[i]; } return items[items.length-1]; }
};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const dist=(ax,ay,bx,by)=>Math.hypot(ax-bx,ay-by);
const fmtMoney=v=>{ const s=v<0?'-':''; v=Math.abs(v); if(v>=1e6) return s+(v/1e6).toFixed(v>=1e7?1:2)+'M cr'; if(v>=1e3) return s+Math.round(v/1e3)+'K cr'; return s+Math.round(v)+' cr'; };
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let _uid = 1;
const uid=()=> (_uid++);
const setUid=v=>{_uid=v;}; const getUid=()=>_uid;
Object.assign(TR,{R,clamp,lerp,dist,fmtMoney,esc,uid,setUid,getUid,mulberry32});
