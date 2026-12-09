// ---------- input.js : keyboard + gamepad -> abstract actions ----------
'use strict';
(function(){
const keys = {}; const taps = {};
const MAP = {
  pass:['KeyJ','KeyZ'], shoot:['KeyK','KeyX'], through:['KeyL','KeyC'], lob:['KeyI','KeyV'],
  skill:['KeyU','KeyB'], sw:['KeyQ','Space'], sprint:['ShiftLeft','ShiftRight'], pause:['Escape','KeyP']
};
const ACTIONS = Object.keys(MAP);
const state = {}; ACTIONS.forEach(a=>state[a]={down:false, pressed:false, released:false, held:0});
const V = {x:0,y:0}; ACTIONS.forEach(a=>V[a]=false); // virtual (touch) inputs, written by touch.js
let gpIndex = null, gpName='';
window.addEventListener('keydown', e=>{
  if(TR.Input.active && (e.code.startsWith('Arrow')||e.code==='Space')) e.preventDefault();
  if(!keys[e.code]) taps[e.code]=true; keys[e.code]=true;
});
window.addEventListener('keyup', e=>{ keys[e.code]=false; });
window.addEventListener('blur', ()=>{ for(const k in keys) keys[k]=false; });
window.addEventListener('gamepadconnected', e=>{ gpIndex=e.gamepad.index; gpName=e.gamepad.id; if(TR.UI&&TR.UI.toast) TR.UI.toast('Gamepad connected'); });
window.addEventListener('gamepaddisconnected', ()=>{ gpIndex=null; });
const GP = {pass:[0], shoot:[1], through:[3], lob:[2], skill:[7], sw:[4], sprint:[5,6], pause:[9]};
function poll(dt){
  let gp=null; if(gpIndex!==null && navigator.getGamepads){ gp = navigator.getGamepads()[gpIndex]; }
  for(const a of ACTIONS){
    let d = MAP[a].some(k=>keys[k]||taps[k]);
    if(V[a]) d = true;
    if(gp) d = d || GP[a].some(b=>gp.buttons[b] && gp.buttons[b].pressed);
    const s=state[a]; s.pressed = d && !s.down; s.released = !d && s.down; s.relHeld = s.released ? s.held : 0;
    s.held = d ? s.held + dt : 0; s.down = d;
  }
  let x = (keys.KeyD||keys.ArrowRight?1:0) - (keys.KeyA||keys.ArrowLeft?1:0);
  let y = (keys.KeyS||keys.ArrowDown?1:0) - (keys.KeyW||keys.ArrowUp?1:0);
  if(gp){ const ax=gp.axes[0]||0, ay=gp.axes[1]||0; if(Math.hypot(ax,ay)>0.25){ x=ax; y=ay; }
    if(gp.buttons[15]&&gp.buttons[15].pressed) x=1; if(gp.buttons[14]&&gp.buttons[14].pressed) x=-1; if(gp.buttons[12]&&gp.buttons[12].pressed) y=-1; if(gp.buttons[13]&&gp.buttons[13].pressed) y=1; }
  if(Math.hypot(V.x,V.y)>0.05){ x=V.x; y=V.y; }
  for(const k in taps) delete taps[k];
  const m = Math.hypot(x,y); if(m>1){ x/=m; y/=m; }
  TR.Input.ax=x; TR.Input.ay=y;
}
function clearEdges(){ for(const a of ACTIONS){ state[a].pressed=false; state[a].released=false; } }
TR.Input = { s:state, virt:V, poll, clearEdges, ax:0, ay:0, active:false, keys, get gp(){return gpIndex!==null;} };
})();
