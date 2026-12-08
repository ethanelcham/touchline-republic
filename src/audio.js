// ---------- audio.js : synthesised crowd, ball and whistle (WebAudio, no files) ----------
'use strict';
(function(){
const A = { ctx:null, on:true, crowdGain:null, crowdFilt:null, excite:0, master:null, vol:0.7 };
function init(){
  if(A.ctx) return;
  try{ A.ctx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ A.ctx=null; return; }
  const c=A.ctx; A.master=c.createGain(); A.master.gain.value=A.vol; A.master.connect(c.destination);
  // crowd: looping noise -> bandpass -> gain
  const len=c.sampleRate*4, buf=c.createBuffer(2,len,c.sampleRate);
  for(let ch=0;ch<2;ch++){ const d=buf.getChannelData(ch); let b0=0,b1=0,b2=0; for(let i=0;i<len;i++){ const w=Math.random()*2-1; b0=.997*b0+w*.03; b1=.985*b1+w*.06; b2=.9*b2+w*.2; d[i]=(b0+b1+b2)*.35*(0.75+0.25*Math.sin(i/c.sampleRate*Math.PI*2*0.37+ch)); } }
  const src=c.createBufferSource(); src.buffer=buf; src.loop=true;
  A.crowdFilt=c.createBiquadFilter(); A.crowdFilt.type='bandpass'; A.crowdFilt.frequency.value=700; A.crowdFilt.Q.value=0.6;
  A.crowdGain=c.createGain(); A.crowdGain.gain.value=0.0;
  src.connect(A.crowdFilt); A.crowdFilt.connect(A.crowdGain); A.crowdGain.connect(A.master); src.start();
  A.noiseBuf = buf;
}
function resume(){ init(); if(A.ctx && A.ctx.state==='suspended') A.ctx.resume(); }
function setCrowd(level){ // 0..1
  if(!A.ctx||!A.on) return; const t=A.ctx.currentTime;
  A.crowdGain.gain.setTargetAtTime(0.12+level*0.5, t, 0.35);
  A.crowdFilt.frequency.setTargetAtTime(600+level*700, t, 0.4);
}
function stopCrowd(){ if(A.ctx&&A.crowdGain) A.crowdGain.gain.setTargetAtTime(0, A.ctx.currentTime, 0.2); }
function kick(power){
  if(!A.ctx||!A.on) return; const c=A.ctx,t=c.currentTime;
  const o=c.createOscillator(), g=c.createGain(); o.type='sine'; o.frequency.setValueAtTime(160+power*60,t); o.frequency.exponentialRampToValueAtTime(45,t+0.09);
  g.gain.setValueAtTime(0.25+power*0.35,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.12); o.connect(g); g.connect(A.master); o.start(t); o.stop(t+0.13);
  const n=c.createBufferSource(); n.buffer=A.noiseBuf; const f=c.createBiquadFilter(); f.type='highpass'; f.frequency.value=2500; const g2=c.createGain();
  g2.gain.setValueAtTime(0.15*power+0.05,t); g2.gain.exponentialRampToValueAtTime(0.001,t+0.04); n.connect(f); f.connect(g2); g2.connect(A.master); n.start(t, Math.random()*2, 0.05);
}
function whistle(type){ // 'short','long','triple'
  if(!A.ctx||!A.on) return; const c=A.ctx; let t=c.currentTime;
  const blasts = type==='triple'?[0.35,0.35,0.9]: type==='long'?[0.9]:[0.28];
  for(const d of blasts){
    const o=c.createOscillator(), o2=c.createOscillator(), lfo=c.createOscillator(), lg=c.createGain(), g=c.createGain();
    o.frequency.value=2900; o2.frequency.value=3150; lfo.frequency.value=38; lg.gain.value=180; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.06,t+0.02); g.gain.setValueAtTime(0.06,t+d-0.04); g.gain.linearRampToValueAtTime(0,t+d);
    o.connect(g); o2.connect(g); g.connect(A.master); [o,o2,lfo].forEach(x=>{x.start(t); x.stop(t+d+0.02);}); t+=d+0.12;
  }
}
function roar(amount){ // goal / big chance
  if(!A.ctx||!A.on) return; const c=A.ctx,t=c.currentTime;
  const n=c.createBufferSource(); n.buffer=A.noiseBuf; const f=c.createBiquadFilter(); f.type='bandpass'; f.frequency.value=900; f.Q.value=0.5; const g=c.createGain();
  const dur=1.2+amount*3; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.5*amount+0.1,t+0.25); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  n.connect(f); f.connect(g); g.connect(A.master); n.start(t, Math.random()*2, dur);
}
function groan(){ if(!A.ctx||!A.on) return; const c=A.ctx,t=c.currentTime; const n=c.createBufferSource(); n.buffer=A.noiseBuf; const f=c.createBiquadFilter(); f.type='lowpass'; f.frequency.setValueAtTime(900,t); f.frequency.linearRampToValueAtTime(300,t+1.2); const g=c.createGain(); g.gain.setValueAtTime(0.0,t); g.gain.linearRampToValueAtTime(0.35,t+0.15); g.gain.exponentialRampToValueAtTime(0.001,t+1.4); n.connect(f); f.connect(g); g.connect(A.master); n.start(t,Math.random()*2,1.5); }
function post(){ if(!A.ctx||!A.on) return; const c=A.ctx,t=c.currentTime; const o=c.createOscillator(),g=c.createGain(); o.type='triangle'; o.frequency.value=520; g.gain.setValueAtTime(0.2,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.5); o.connect(g); g.connect(A.master); o.start(t); o.stop(t+0.5); }
function click(){ if(!A.ctx||!A.on) return; const c=A.ctx,t=c.currentTime; const o=c.createOscillator(),g=c.createGain(); o.frequency.value=880; g.gain.setValueAtTime(0.04,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.05); o.connect(g); g.connect(A.master); o.start(t); o.stop(t+0.06); }
function setOn(v){ A.on=v; if(!v) stopCrowd(); }
TR.Audio = {init,resume,setCrowd,stopCrowd,kick,whistle,roar,groan,post,click,setOn, get on(){return A.on;}};
})();
