// ---------- touch.js : on-screen controls for phones (virtual stick + buttons) -> TR.Input.virt ----------
'use strict';
(function(){
if(typeof document==='undefined') return;
const V=()=>TR.Input.virt;
const isTouch=()=>{ const s=TR.Settings&&TR.Settings.touchControls; if(s===true||s==='on') return true; if(s===false||s==='off') return false;
  return (window.matchMedia&&matchMedia('(pointer:coarse)').matches) || 'ontouchstart' in window || navigator.maxTouchPoints>0; };
let root=null, stick=null, knob=null, btns={}, shown=false, ctx='', stickId=null, sx=0, sy=0;
const R=58; // stick radius px
const BTN=[ // name, action, css class
  ['shoot','shoot','b-shoot'], ['pass','pass','b-pass'], ['through','through','b-through'], ['lob','lob','b-lob'],
  ['sprint','sprint','b-sprint'], ['sw','sw','b-sw'], ['skill','skill','b-skill']];
const LABEL={ att:{shoot:'Shoot',pass:'Pass',through:'Through',lob:'Lob',sprint:'Sprint',sw:'Switch',skill:'Skill'},
              def:{shoot:'Slide',pass:'Switch',through:'Press',lob:'Lob',sprint:'Sprint',sw:'Switch',skill:'Skill'} };
function build(){
  root=document.createElement('div'); root.id='touchUI'; root.setAttribute('aria-label','Touch controls');
  root.innerHTML='<div class="t-zone" id="tZone"><div class="t-base" id="tBase"><div class="t-knob" id="tKnob"></div></div></div><div class="t-btns" id="tBtns"></div><button class="t-pause" id="tPause" aria-label="Pause">II</button>';
  document.body.appendChild(root);
  stick=root.querySelector('#tBase'); knob=root.querySelector('#tKnob');
  const zone=root.querySelector('#tZone'), bx=root.querySelector('#tBtns');
  for(const [n,a,c] of BTN){ const b=document.createElement('button'); b.className='t-btn '+c; b.dataset.a=a; b.type='button'; b.textContent=LABEL.att[n]; bx.appendChild(b); btns[a]=b; hold(b,a); }
  hold(root.querySelector('#tPause'),'pause');
  // virtual stick: floating origin where the thumb lands in the left zone; multitouch-safe via pointer ids
  zone.addEventListener('pointerdown',e=>{ if(stickId!==null) return; e.preventDefault(); stickId=e.pointerId; zone.setPointerCapture(e.pointerId);
    const r=zone.getBoundingClientRect(); sx=e.clientX; sy=e.clientY; stick.style.left=(sx-r.left)+'px'; stick.style.top=(sy-r.top)+'px'; stick.classList.add('on'); move(e); });
  zone.addEventListener('pointermove',e=>{ if(e.pointerId===stickId){ e.preventDefault(); move(e); } });
  const end=e=>{ if(e.pointerId!==stickId) return; stickId=null; V().x=0; V().y=0; stick.classList.remove('on'); knob.style.transform=''; };
  zone.addEventListener('pointerup',end); zone.addEventListener('pointercancel',end); zone.addEventListener('lostpointercapture',end);
  root.addEventListener('contextmenu',e=>e.preventDefault());
}
function move(e){ let dx=e.clientX-sx, dy=e.clientY-sy; const m=Math.hypot(dx,dy); if(m>R){ dx=dx/m*R; dy=dy/m*R; }
  knob.style.transform=`translate(${dx}px,${dy}px)`; const f=Math.hypot(dx,dy)/R; const dz=0.18;
  if(f<dz){ V().x=0; V().y=0; } else { const k=(f-dz)/(1-dz)/f; V().x=dx/R*k; V().y=dy/R*k; } }
function hold(b,a){ const ids=new Set(); let t0=0;
  b.addEventListener('pointerdown',e=>{ e.preventDefault(); b.setPointerCapture(e.pointerId); ids.add(e.pointerId); t0=performance.now(); V()[a]=true; b.classList.add('down'); });
  const up=e=>{ if(!ids.delete(e.pointerId)) return; if(ids.size) return; const wait=Math.max(0,70-(performance.now()-t0)); // keep a quick tap alive for at least one poll
    setTimeout(()=>{ if(!ids.size){ V()[a]=false; b.classList.remove('down'); } },wait); };
  b.addEventListener('pointerup',up); b.addEventListener('pointercancel',up); b.addEventListener('lostpointercapture',up);
  b.addEventListener('contextmenu',e=>e.preventDefault()); }
function clearAll(){ const v=V(); v.x=v.y=0; for(const k in v) if(typeof v[k]==='boolean') v[k]=false; stickId=null; if(stick){ stick.classList.remove('on'); knob.style.transform=''; } if(root) root.querySelectorAll('.down').forEach(b=>b.classList.remove('down')); }
function setShown(on){ if(on===shown) return; if(on&&!root) build(); shown=on; if(root) root.style.display=on?'block':'none'; if(!on) clearAll(); document.body.classList.toggle('touch-on',on); }
function tick(){ const run=TR.MatchUI&&(TR.MatchUI.running||TR.MatchUI.hvRun);
  const on=!!(run && run.o && run.o.mode==='play' && !run.paused && !run.done && TR.Input.active && isTouch());
  setShown(on);
  if(on){ const M=run.M, cp=M&&M.cp, o=M&&M.ball&&M.ball.owner; const c=(run.def!=null? run.def : (cp&&o&&o.team!==cp.team))?'def':'att';
    if(c!==ctx){ ctx=c; for(const [n,a] of BTN) btns[a].textContent=LABEL[c][n]; root.classList.toggle('defending',c==='def'); } }
  setTimeout(tick, on?100:300); }
window.addEventListener('blur',clearAll);
window.addEventListener('load',()=>setTimeout(tick,300));
TR.Touch={ get shown(){return shown;}, isTouch, clear:clearAll };
})();
