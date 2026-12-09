// ---------- render3d.js : Three.js 3D match renderer (stadium, crowd, low-poly players, ball, nets, cameras, replays, HUD) ----------
// The engine (match.js) stays the simulation core. Everything here draws a compact "frame" (TR.R3.snap(M)),
// so the same renderer draws live matches, goal replays and frames streamed from an online opponent.
'use strict';
(function(){
const {clamp,lerp}=TR; const hyp=Math.hypot;
const PL=105, PW=68, GH=2.44, GW=7.32;
const SKIN=['#f1c9a5','#d9a27a','#b57a4f','#8a5634','#5e3a22','#f5d6bb'];
const HAIR=['#1a1410','#3b2a1a','#6b4a2a','#d8b56a','#111111','#8c3b1c'];
const QUALITY={
  low:  {pr:0.6,  aa:false, shadows:false, crowd:0.14, tex:1024, geo:0, ball:[10,8],  far:260, fogN:90,  fogF:230, label:'LOW'},
  mid:  {pr:0.9,  aa:false, shadows:false, crowd:0.65,tex:2048, geo:1, ball:[16,12], far:380, fogN:140, fogF:340, label:'MID'},
  high: {pr:1.25, aa:true,  shadows:true,  sm:1024, crowd:1, tex:2048, geo:2, ball:[20,14], far:600, fogN:160, fogF:420, label:'HIGH'},
  ultra:{pr:2,    aa:true,  shadows:true,  sm:2048, crowd:1, tex:4096, geo:2, ball:[24,16], far:600, fogN:160, fogF:420, label:'ULTRA'}
};
const QORDER=['low','mid','high','ultra'];
const CAMS=[['broadcast','Broadcast'],['tele','Close'],['end','End to end'],['tactical','Tactical'],['player','Player cam']];
const ADS=['TOUCHLINE REPUBLIC','KESTREL BANK','VALDORA AIR','NORDLINE ENERGY','CROWN CUP','ORIEL MOBILE','BRASSWORK','VFA','MERIDIAN TYRES','HALCYON WATER'];

let T=null;            // THREE namespace
let S=null;            // persistent scene state (built once per page)
let V=null;            // per-match view state

function available(){
  if(!window.THREE) return false;
  if(available.ok!=null) return available.ok;
  try{ const c=document.createElement('canvas'); available.ok = !!(c.getContext('webgl2')||c.getContext('webgl')); }catch(e){ available.ok=false; }
  return available.ok;
}
function col(hex){ return new T.Color(hex); }

// ------------------------------------------------------------------ textures
function canvasTex(w,h,draw,srgb){ const c=document.createElement('canvas'); c.width=w; c.height=h; const g=c.getContext('2d'); draw(g,w,h); const t=new T.CanvasTexture(c); if(srgb!==false) t.colorSpace=T.SRGBColorSpace; t.anisotropy=4; return t; }
function pitchTexture(size){
  const m=6, W=PL+m*2, H=PW+m*2; const s=size/W; const w=size, h=Math.round(H*s);
  return canvasTex(w,h,(g)=>{
    const X=x=>(x+m)*s, Y=y=>(y+m)*s;
    g.fillStyle='#2e6b31'; g.fillRect(0,0,w,h);
    // mowing stripes (lengthwise bands) + subtle cross-hatching
    for(let i=0;i<18;i++){ g.fillStyle=i%2?'#3b8a3d':'#347f37'; g.fillRect(X(i*PL/18),Y(-1),PL/18*s+1,(PW+2)*s); }
    g.globalAlpha=0.07; for(let i=0;i<12;i++){ g.fillStyle=i%2?'#000':'#fff'; g.fillRect(X(-1),Y(i*PW/12),(PL+2)*s,PW/12*s); } g.globalAlpha=1;
    for(let i=0;i<w*h/180;i++){ g.fillStyle=Math.random()<.5?'rgba(0,0,0,0.05)':'rgba(255,255,255,0.035)'; g.fillRect(Math.random()*w, Math.random()*h, 1.5, 1.5); }
    // worn goalmouths
    for(const gx of [0,PL]){ const grd=g.createRadialGradient(X(gx+(gx?-5:5)),Y(34),2,X(gx+(gx?-5:5)),Y(34),9*s); grd.addColorStop(0,'rgba(120,100,60,0.35)'); grd.addColorStop(1,'rgba(120,100,60,0)'); g.fillStyle=grd; g.fillRect(0,0,w,h); }
    g.strokeStyle='rgba(255,255,255,0.93)'; g.lineWidth=Math.max(2,0.12*s); g.lineCap='round';
    g.strokeRect(X(0),Y(0),PL*s,PW*s);
    g.beginPath(); g.moveTo(X(PL/2),Y(0)); g.lineTo(X(PL/2),Y(PW)); g.stroke();
    g.beginPath(); g.arc(X(PL/2),Y(PW/2),9.15*s,0,Math.PI*2); g.stroke();
    const dot=(x,y)=>{ g.beginPath(); g.arc(X(x),Y(y),0.22*s,0,Math.PI*2); g.fillStyle='#fff'; g.fill(); };
    dot(PL/2,PW/2);
    for(const side of [0,1]){ const gx=side?PL:0, sg=side?-1:1;
      g.strokeRect(side?X(PL-16.5):X(0), Y(34-20.16), 16.5*s, 40.32*s);
      g.strokeRect(side?X(PL-5.5):X(0), Y(34-9.16), 5.5*s, 18.32*s);
      dot(gx+sg*11,34);
      const a=Math.acos(5.5/9.15); g.beginPath(); if(side) g.arc(X(PL-11),Y(34),9.15*s,Math.PI-a,Math.PI+a); else g.arc(X(11),Y(34),9.15*s,-a,a); g.stroke();
      for(const cy of [0,PW]){ g.beginPath(); g.arc(X(gx),Y(cy),1*s, cy?(side?Math.PI:Math.PI*1.5):(side?Math.PI*0.5:0), cy?(side?Math.PI*1.5:Math.PI*2):(side?Math.PI:Math.PI*0.5)); g.stroke(); }
    }
  });
}
function netTexture(){ return canvasTex(128,128,(g,w,h)=>{ g.clearRect(0,0,w,h); g.strokeStyle='rgba(255,255,255,0.95)'; g.lineWidth=3; for(let i=0;i<=4;i++){ g.beginPath(); g.moveTo(0,i*32); g.lineTo(w,i*32); g.stroke(); g.beginPath(); g.moveTo(i*32,0); g.lineTo(i*32,h); g.stroke(); } }); }
function ballTexture(){ return canvasTex(256,128,(g,w,h)=>{ g.fillStyle='#f6f6f2'; g.fillRect(0,0,w,h);
  // original two-tone panel design (not a real ball brand)
  const blobs=[[30,30],[95,70],[160,28],[225,72],[60,105],[190,108],[128,118],[0,70],[256,70]];
  for(const [x,y] of blobs){ g.fillStyle='#1d2a44'; g.beginPath(); for(let k=0;k<5;k++){ const a=k/5*Math.PI*2-Math.PI/2; g.lineTo(x+Math.cos(a)*15,y+Math.sin(a)*12); } g.fill(); g.fillStyle='#e8b52c'; g.fillRect(x-14,y+12,28,3); }
  g.strokeStyle='rgba(0,0,0,0.25)'; g.lineWidth=1; for(let i=0;i<8;i++){ g.beginPath(); g.moveTo(i*32,0); g.lineTo(i*32+16,h); g.stroke(); } }); }
function blobTexture(){ return canvasTex(64,64,(g,w,h)=>{ const r=g.createRadialGradient(32,32,2,32,32,31); r.addColorStop(0,'rgba(0,0,0,0.55)'); r.addColorStop(0.6,'rgba(0,0,0,0.25)'); r.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=r; g.fillRect(0,0,w,h); }, false); }
function glowTexture(){ return canvasTex(64,64,(g,w,h)=>{ const r=g.createRadialGradient(32,32,1,32,32,31); r.addColorStop(0,'rgba(255,255,240,1)'); r.addColorStop(0.25,'rgba(255,250,220,0.6)'); r.addColorStop(1,'rgba(255,250,220,0)'); g.fillStyle=r; g.fillRect(0,0,w,h); }); }
function adTexture(){ return canvasTex(2048,64,(g,w,h)=>{ g.fillStyle='#0c1522'; g.fillRect(0,0,w,h); g.font='bold 40px Segoe UI, Arial'; g.textBaseline='middle'; let x=10, i=0;
  const cols=['#ffd34d','#5fd0ff','#ffffff','#7dff9a','#ff8a5c'];
  while(x<w){ const t=ADS[i%ADS.length]; g.fillStyle=cols[i%cols.length]; g.fillText(t,x,h/2+2); x+=g.measureText(t).width+70; i++; } }); }
function skyTexture(night){ return canvasTex(8,256,(g,w,h)=>{ const r=g.createLinearGradient(0,0,0,h);
  if(night){ r.addColorStop(0,'#03060d'); r.addColorStop(0.55,'#0b1830'); r.addColorStop(1,'#1c2c46'); } else { r.addColorStop(0,'#3d78c4'); r.addColorStop(0.6,'#8fb9e3'); r.addColorStop(1,'#d9e7f2'); }
  g.fillStyle=r; g.fillRect(0,0,w,h); }); }

// ------------------------------------------------------------------ scene (built once)
function makeRenderer(aa){
  const r=new T.WebGLRenderer({antialias:!!aa, powerPreference:'high-performance'});
  r.setPixelRatio(1); r.shadowMap.type=T.PCFSoftShadowMap; r.domElement.className='r3-canvas'; r.userAA=!!aa; return r;
}
// quality chosen for this match: explicit setting, or (auto) the best level this device is expected to hold
function startQuality(){
  const st=(TR.Settings||{}).quality;
  if(st && st!=='auto' && QUALITY[st]) return Object.assign({key:st},QUALITY[st]);
  let k= isTouchDev()? 'mid' : 'high';
  if(S && S.autoCap && QORDER.indexOf(S.autoCap)<QORDER.indexOf(k)) k=S.autoCap;
  return Object.assign({key:k},QUALITY[k]);
}
function build(){
  T=window.THREE;
  const renderer=makeRenderer(startQuality().aa);
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(30,16/9,0.5,600);
  S={renderer, scene, camera, q:null, built:false};
  // lights
  S.hemi=new T.HemisphereLight(0xdfefff, 0x2c4a22, 1.25); scene.add(S.hemi);
  S.sun=new T.DirectionalLight(0xffffff, 2.2); S.sun.position.set(-40,80,30); scene.add(S.sun); scene.add(S.sun.target);
  const sc=S.sun.shadow.camera; sc.left=-62; sc.right=62; sc.top=42; sc.bottom=-42; sc.near=10; sc.far=200; S.sun.shadow.bias=-0.0006;
  scene.fog=new T.Fog(0x1c2c46, 160, 420);
  // ground + pitch
  S.pitchMat=new T.MeshLambertMaterial({color:0xffffff});
  const pg=new T.PlaneGeometry(PL+12, PW+12); pg.rotateX(-Math.PI/2);
  S.pitch=new T.Mesh(pg,S.pitchMat); S.pitch.receiveShadow=true; scene.add(S.pitch);
  const ag=new T.PlaneGeometry(240,180); ag.rotateX(-Math.PI/2);
  const apron=new T.Mesh(ag,new T.MeshLambertMaterial({color:0x24502a})); apron.position.y=-0.02; scene.add(apron);
  const track=new T.Mesh(new T.PlaneGeometry(PL+26,PW+24).rotateX(-Math.PI/2), new T.MeshLambertMaterial({color:0x2a5c2f})); track.position.y=-0.01; scene.add(track);
  buildGoals(scene); buildStadium(scene); buildCrowd(scene);
  buildFigures(scene); buildBall(scene); buildMarkers(scene);
  S.built=true;
}
function buildGoals(scene){
  const postMat=new T.MeshLambertMaterial({color:0xffffff});
  const nt=netTexture(); nt.wrapS=nt.wrapT=T.RepeatWrapping;
  const netMat=new T.MeshLambertMaterial({map:nt, transparent:true, alphaTest:0.25, side:T.DoubleSide, depthWrite:false});
  S.nets=[];
  for(const side of [0,1]){
    const g=new T.Group(); const sg=side?1:-1; const gx=side?PL/2:-PL/2; g.position.set(gx,0,0);
    const post=new T.CylinderGeometry(0.06,0.06,GH,10);
    for(const z of [-GW/2,GW/2]){ const p=new T.Mesh(post,postMat); p.position.set(0,GH/2,z); p.castShadow=true; g.add(p); }
    const bar=new T.Mesh(new T.CylinderGeometry(0.06,0.06,GW+0.12,10),postMat); bar.rotation.x=Math.PI/2; bar.position.set(0,GH,0); bar.castShadow=true; g.add(bar);
    const D0=2.0, D1=1.1; // net depth at ground / top
    // back net (segments for ripple)
    const back=new T.PlaneGeometry(GW, Math.hypot(GH,D0-D1), 28, 10);
    const tx=nt.clone(); tx.needsUpdate=true; tx.repeat.set(GW/0.6, GH/0.6);
    const bm=new T.Mesh(back, netMat.clone()); bm.material.map=tx;
    bm.rotation.y = side? -Math.PI/2 : Math.PI/2; // faces pitch
    const tilt=Math.atan2(D0-D1, GH);
    bm.rotateX(side? tilt : tilt); bm.position.set(sg*(D0+D1)/2, GH/2, 0); g.add(bm);
    const base=back.attributes.position.array.slice();
    S.nets.push({mesh:bm, base, side, ripple:0, ry:0, rz:0});
    // roof net
    const roof=new T.PlaneGeometry(D1, GW); const rt=nt.clone(); rt.needsUpdate=true; rt.repeat.set(D1/0.6,GW/0.6);
    const rm=new T.Mesh(roof, netMat.clone()); rm.material.map=rt; rm.rotation.x=-Math.PI/2; rm.position.set(sg*D1/2, GH, 0); g.add(rm);
    // side nets (trapezoids)
    for(const z of [-GW/2,GW/2]){ const sh=new T.Shape(); sh.moveTo(0,0); sh.lineTo(sg*D0,0); sh.lineTo(sg*D1,GH); sh.lineTo(0,GH); sh.lineTo(0,0);
      const sgeo=new T.ShapeGeometry(sh); const uv=sgeo.attributes.uv; const pos=sgeo.attributes.position; for(let i=0;i<uv.count;i++){ uv.setXY(i, pos.getX(i)/0.6, pos.getY(i)/0.6); }
      const sm=new T.Mesh(sgeo, netMat); sm.position.set(0,0,z); g.add(sm); }
    // stanchions
    const st=new T.Mesh(new T.CylinderGeometry(0.03,0.03,GH,6),postMat); st.position.set(sg*D1,GH/2,-GW/2); g.add(st); const st2=st.clone(); st2.position.z=GW/2; g.add(st2);
    scene.add(g);
  }
}
function buildStadium(scene){
  const concrete=new T.MeshLambertMaterial({color:0x5b6573});
  const seat=new T.MeshLambertMaterial({color:0x2b3444});
  const roofM=new T.MeshLambertMaterial({color:0x1f2731, side:T.DoubleSide});
  const steel=new T.MeshLambertMaterial({color:0x9aa6b2});
  S.stands=[];
  // stands: [axis, offset, length, depth, rise, roofH]
  const defs=[
    {axis:'x', sign:-1, len:PL+14, start:PW/2+8, depth:24, base:1.2, rise:15, roof:21},   // far stand (seen on broadcast)
    {axis:'x', sign: 1, len:PL+14, start:PW/2+8, depth:14, base:1.2, rise:5,  roof:0},    // near (camera) stand, lower, no roof
    {axis:'z', sign:-1, len:PW+10, start:PL/2+8, depth:20, base:1.2, rise:12, roof:17},
    {axis:'z', sign: 1, len:PW+10, start:PL/2+8, depth:20, base:1.2, rise:12, roof:17}];
  for(const d of defs){
    const g=new T.Group();
    const slopeL=Math.hypot(d.depth,d.rise); const ang=Math.atan2(d.rise,d.depth);
    const tier=new T.Mesh(new T.BoxGeometry(d.len, 0.6, slopeL), seat);
    tier.rotation.x = ang; tier.position.set(0, d.base+d.rise/2, d.start+d.depth/2); g.add(tier);
    const back=new T.Mesh(new T.BoxGeometry(d.len, d.base+d.rise+3, 1), concrete); back.position.set(0,(d.base+d.rise+3)/2, d.start+d.depth+0.5); g.add(back);
    const front=new T.Mesh(new T.BoxGeometry(d.len, d.base+0.4, 0.5), concrete); front.position.set(0,(d.base+0.4)/2, d.start); g.add(front);
    if(d.roof){ const roof=new T.Mesh(new T.BoxGeometry(d.len+2, 0.4, d.depth*0.85), roofM); roof.position.set(0, d.base+d.roof, d.start+d.depth*0.58); roof.rotation.x=-0.08; g.add(roof);
      for(let i=-2;i<=2;i++){ const c=new T.Mesh(new T.BoxGeometry(0.5, d.roof+d.base, 0.5), steel); c.position.set(i*d.len/4.4, (d.roof+d.base)/2, d.start+d.depth+0.2); g.add(c); }
      // roof edge light strip
      const strip=new T.Mesh(new T.BoxGeometry(d.len, 0.25, 0.25), new T.MeshBasicMaterial({color:0xfff6d8})); strip.position.set(0,d.base+d.roof-0.45,d.start+d.depth*0.17); g.add(strip); S.stands.push({strip}); }
    // orient: build along +z outward, then rotate into place
    if(d.axis==='x'){ if(d.sign<0) g.rotation.y=Math.PI; }
    else { g.rotation.y = d.sign>0? Math.PI/2 : -Math.PI/2; }
    d.group=g; d.ang=ang; scene.add(g);
  }
  S.standDefs=defs;
  // corner fillers
  for(const sx of [-1,1]) for(const sz of [-1,1]){ const m=new T.Mesh(new T.BoxGeometry(14,8,14), concrete); m.position.set(sx*(PL/2+15), 4, sz*(PW/2+15)); scene.add(m); }
  // floodlight towers
  S.glows=[]; const gt=glowTexture();
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    const x=sx*(PL/2+20), z=sz*(PW/2+22);
    const pole=new T.Mesh(new T.CylinderGeometry(0.45,0.7,38,8), steel); pole.position.set(x,19,z); scene.add(pole);
    const head=new T.Mesh(new T.BoxGeometry(6,3,0.8), new T.MeshBasicMaterial({color:0xfffbe8})); head.position.set(x,38.5,z); head.lookAt(0,0,0); scene.add(head);
    const sp=new T.Sprite(new T.SpriteMaterial({map:gt, color:0xfff6dc, transparent:true, depthWrite:false, blending:T.AdditiveBlending})); sp.position.set(x*0.985,38.6,z*0.985); sp.scale.set(26,26,1); scene.add(sp); S.glows.push(sp);
  }
  // LED ad boards
  const at=adTexture(); at.wrapS=T.RepeatWrapping; S.adTex=at;
  const adMat=new T.MeshBasicMaterial({map:at});
  const mk=(len,x,z,ry)=>{ const m=new T.Mesh(new T.BoxGeometry(len,0.9,0.15), [concrete,concrete,concrete,concrete,adMat,adMat]); m.position.set(x,0.45,z); m.rotation.y=ry; scene.add(m); m.material[4].map.repeat.set(len/60,1); };
  mk(PL+6,0,-(PW/2+4),0); mk(PL+6,0,PW/2+4,Math.PI); mk(PW-14,-(PL/2+4.5),-(PW/4+3.5)+3,Math.PI/2); mk(PW-14,PL/2+4.5,0,-Math.PI/2);
  // dugouts (far side)
  const dug=new T.MeshLambertMaterial({color:0x1b2430}); const glass=new T.MeshLambertMaterial({color:0x9ad1ff, transparent:true, opacity:0.35});
  for(const sx of [-1,1]){ const b=new T.Mesh(new T.BoxGeometry(10,1.4,2.2), dug); b.position.set(sx*9, 0.7, -(PW/2+5.4)); scene.add(b); const r=new T.Mesh(new T.BoxGeometry(10.4,0.1,2.6), glass); r.position.set(sx*9,2.2,-(PW/2+5.2)); scene.add(r); }
  S.sky={day:skyTexture(false), night:skyTexture(true)};
}
function buildCrowd(scene){
  // instanced fans on each stand slope; shader bobs them with excitement
  const positions=[];
  for(const d of S.standDefs){
    const rows=Math.floor(d.depth/0.85), per=Math.floor(d.len/0.62);
    for(let r=0;r<rows;r++) for(let i=0;i<per;i++){
      if(Math.random()<0.06) continue;
      const lx=-d.len/2+0.31+i*0.62+(Math.random()-0.5)*0.12, lz=d.start+0.8+r*0.85*Math.cos(d.ang)/Math.cos(d.ang), ly=d.base+0.5+(r*0.85)*Math.tan(d.ang);
      positions.push({d, lx, ly, lz});
    }
  }
  // shuffle so lowering quality thins the crowd evenly
  for(let i=positions.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [positions[i],positions[j]]=[positions[j],positions[i]]; }
  const geo=new T.PlaneGeometry(0.52,0.95); geo.translate(0,0.47,0);
  const mat=new T.ShaderMaterial({ uniforms:{ uTime:{value:0}, uEx:{value:0}, uSkin:{value:new T.Color('#d8a57c')}, uLight:{value:1} },
    vertexShader:`
      varying vec2 vUv; varying vec3 vCol; varying float vShade; uniform float uTime; uniform float uEx;
      void main(){ vUv=uv; vCol=instanceColor;
        vec4 wp = instanceMatrix * vec4(position,1.0);
        float ph = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898,78.233)))*43758.5453);
        float j = max(0.0, sin(uTime*(6.0+ph*4.0)+ph*40.0)) * uEx * (0.25+ph*0.35);
        float sway = sin(uTime*1.3+ph*20.0)*0.04;
        wp.y += j; wp.x += sway;
        vShade = 0.72 + ph*0.35;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader:`
      varying vec2 vUv; varying vec3 vCol; varying float vShade; uniform vec3 uSkin; uniform float uLight;
      void main(){ vec2 c=vUv-vec2(0.5,0.84); float head = step(length(c*vec2(1.0,1.15)),0.2);
        float body = step(abs(vUv.x-0.5), 0.42 - (vUv.y>0.62? (vUv.y-0.62)*1.6:0.0)) * step(vUv.y,0.66);
        if(head<0.5 && body<0.5) discard;
        vec3 c3 = head>0.5 ? uSkin*(0.75+vShade*0.25) : vCol*vShade;
        gl_FragColor = vec4(c3*uLight,1.0);
        #include <colorspace_fragment>
      }`,
    side:T.DoubleSide });
  const im=new T.InstancedMesh(geo, mat, positions.length);
  const m4=new T.Matrix4(), q=new T.Quaternion(), e=new T.Euler(), v=new T.Vector3(), sc=new T.Vector3(1,1,1), c=new T.Color('#888');
  positions.forEach((p,i)=>{ v.set(p.lx,p.ly,p.lz); p.d.group.updateMatrixWorld(true); v.applyMatrix4(p.d.group.matrixWorld);
    e.set(0,p.d.group.rotation.y+Math.PI,0); q.setFromEuler(e); sc.set(0.9+Math.random()*0.25, 0.9+Math.random()*0.25, 1); m4.compose(v,q,sc); im.setMatrixAt(i,m4); im.setColorAt(i,c); });
  im.frustumCulled=false; scene.add(im);
  S.crowd=im; S.crowdN=positions.length;
}
// ---- players: every body part of every figure is one instance of a shared box / sphere (2 draw calls for 25 people)
const BOX_PARTS=13, SPH_PARTS=2, FIG=25; // 22 players + referee + 2 assistants
function buildFigures(scene){
  const bg=new T.BoxGeometry(1,1,1); const sg=new T.IcosahedronGeometry(0.5,1);
  const mat=new T.MeshLambertMaterial({color:0xffffff, flatShading:true});
  S.boxes=new T.InstancedMesh(bg, mat, FIG*BOX_PARTS); S.spheres=new T.InstancedMesh(sg, mat, FIG*SPH_PARTS);
  for(const m of [S.boxes,S.spheres]){ m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled=false; m.castShadow=true; const c=new T.Color(); for(let i=0;i<m.count;i++) m.setColorAt(i,c); scene.add(m); }
  // blob shadows
  const bt=blobTexture();
  S.blobs=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2), new T.MeshBasicMaterial({map:bt, transparent:true, depthWrite:false}), FIG+1);
  S.blobs.frustumCulled=false; S.blobs.instanceMatrix.setUsage(T.DynamicDrawUsage); S.blobs.renderOrder=1; scene.add(S.blobs);
}
function buildBall(scene){
  const geo=new T.SphereGeometry(0.11,20,14); const mat=new T.MeshLambertMaterial({map:ballTexture()});
  S.ball=new T.Mesh(geo,mat); S.ball.castShadow=true; scene.add(S.ball);
  S.ballScale=1.55; S.ball.scale.setScalar(S.ballScale);
  // trail for fast shots
  S.trailN=18; const tg=new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(new Float32Array(S.trailN*3),3));
  S.trail=new T.Line(tg, new T.LineBasicMaterial({color:0xffffff, transparent:true, opacity:0.35})); S.trail.frustumCulled=false; scene.add(S.trail); S.trailPts=[];
}
function buildMarkers(scene){
  const ring=(color)=>{ const g=new T.Group(); const r=new T.Mesh(new T.RingGeometry(0.62,0.82,28).rotateX(-Math.PI/2), new T.MeshBasicMaterial({color, transparent:true, opacity:0.95, depthWrite:false}));
    const sh=new T.Shape(); sh.moveTo(1.25,0); sh.lineTo(0.85,0.32); sh.lineTo(0.85,-0.32); sh.lineTo(1.25,0);
    const a=new T.Mesh(new T.ShapeGeometry(sh).rotateX(-Math.PI/2), new T.MeshBasicMaterial({color, depthWrite:false})); g.add(r); g.add(a); g.position.y=0.03; g.renderOrder=2; scene.add(g); return g; };
  S.cpRing=[ring(0xffe14d), ring(0x4de3ff)];
  S.target=new T.Mesh(new T.RingGeometry(0.45,0.55,24).rotateX(-Math.PI/2), new T.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.4, depthWrite:false})); S.target.position.y=0.03; scene.add(S.target);
}

// ------------------------------------------------------------------ per match
function start(layer, info, opts){
  if(!available()) return false;
  if(!S) build();
  opts=opts||{};
  const st=TR.Settings||{};
  V={ layer, info, opts, figs:new Map(), anim:{}, cam:{pos:new T.Vector3(0,30,70), look:new T.Vector3(), mode:null, fovS:30}, last:null, t:0,
      buf:[], replay:null, prevState:null, ex:0, kickSeq:null, fps:60, fpsAcc:0, fpsN:0, lowT:0, hiT:0, autoQ: (st.quality||'auto')==='auto',
      night: info.night!=null? info.night : Math.random()<0.6, hudEls:{}, lastCommKey:'', refs:[{x:52.5,y:28},{x:52.5,y:-0.8},{x:52.5,y:68.8}] };
  buildHUD(layer);
  const sq=startQuality();
  if(S.renderer.userAA!==sq.aa){ const old=S.renderer; S.renderer=makeRenderer(sq.aa); old.dispose(); S.pitchTexSize=0; }   // antialias is fixed at context creation, so swap the renderer
  layer.appendChild(S.renderer.domElement);
  setQuality(sq.key, true);
  // palettes
  S.scene.background = V.night? S.sky.night : S.sky.day;
  S.scene.fog.color.set(V.night? 0x0d1626 : 0xa8c6e0);
  S.hemi.intensity = V.night? 0.9 : 1.35; S.hemi.color.set(V.night? 0xc9dcff : 0xeaf4ff);
  S.sun.intensity = V.night? 2.1 : 2.6; S.sun.color.set(V.night? 0xf2f6ff : 0xfff1dc);
  S.sun.position.set(V.night? -10:-45, V.night? 95:70, V.night? 10:35);
  for(const g of S.glows) g.visible=V.night;
  S.crowd.material.uniforms.uLight.value = V.night? 0.8 : 1.0;
  // pitch texture at quality
  // crowd colours from the two kits
  const hk=info.teams[0].kit, ak=info.teams[1].kit; const c=new T.Color();
  const neutral=['#2b2f38','#d9d9d9','#3b4a66','#6a3b3b','#20384f','#c9b28d','#151515','#7d8a99'];
  for(let i=0;i<S.crowdN;i++){ const r=Math.random(); c.set(r<0.5? (Math.random()<0.75? hk.shirt : (hk.stripe||hk.shorts)) : r<0.66? ak.shirt : neutral[(Math.random()*neutral.length)|0]); c.offsetHSL(0,0,(Math.random()-0.5)*0.08); S.crowd.setColorAt(i,c); }
  S.crowd.instanceColor.needsUpdate=true;
  // appearance lookup
  V.look={}; info.teams.forEach((t,side)=>t.players.forEach(p=>{ V.look[p.id]={side, num:p.num, name:p.last, skin:SKIN[p.id%SKIN.length], hair:HAIR[(p.id*7)%HAIR.length], kit:t.kit, gkKit:t.kit.gk||'#d6f24a'}; }));
  V.cam.mode = st.camera || (portrait()? 'end' : 'broadcast');
  onResize(); V.onResize=onResize; window.addEventListener('resize', onResize);
  return true;
}
function isPhone(){ return Math.min(screen.width,screen.height)<600 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); }
function isTouchDev(){ try{ return isPhone() || (navigator.maxTouchPoints>0 && matchMedia('(pointer:coarse)').matches); }catch(e){ return isPhone(); } }
function portrait(){ const l=V&&V.layer; return l && l.clientHeight>l.clientWidth*1.05; }
function onResize(){ if(!V) return; const w=V.layer.clientWidth||innerWidth, h=V.layer.clientHeight||innerHeight; S.renderer.setSize(w,h,true); S.camera.aspect=w/h; S.camera.updateProjectionMatrix(); }
function setQuality(q, initial){
  if(!QUALITY[q]) q='mid'; const Q=QUALITY[q]; S.q=q;
  S.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, Q.pr));
  S.renderer.shadowMap.enabled=!!Q.shadows; S.sun.castShadow=!!Q.shadows;
  if(Q.shadows){ S.sun.shadow.mapSize.set(Q.sm,Q.sm); if(S.sun.shadow.map){ S.sun.shadow.map.dispose(); S.sun.shadow.map=null; } }
  S.boxes.castShadow=S.spheres.castShadow=S.ball.castShadow=!!Q.shadows;
  S.pitchMat.needsUpdate=true; S.boxes.material.needsUpdate=true;
  S.crowd.count=Math.floor(S.crowdN*Q.crowd);
  const ts = isPhone()? Math.min(Q.tex,2048) : Q.tex;
  if(S.pitchTexSize!==ts){ if(S.pitchMat.map) S.pitchMat.map.dispose(); S.pitchMat.map=pitchTexture(ts); S.pitchMat.map.anisotropy=Q.shadows?8:2; S.pitchMat.needsUpdate=true; S.pitchTexSize=ts; }
  S.trail.visible = q!=='low';
  if(S.sphGeo!==Q.geo){ const o=S.spheres.geometry; S.spheres.geometry=new T.IcosahedronGeometry(0.5,Q.geo); o.dispose(); S.sphGeo=Q.geo; }
  if(S.ballSeg!==Q.ball[0]){ const o=S.ball.geometry; S.ball.geometry=new T.SphereGeometry(0.11,Q.ball[0],Q.ball[1]); o.dispose(); S.ballSeg=Q.ball[0]; }
  S.camera.far=Q.far; S.camera.updateProjectionMatrix(); S.scene.fog.near=Q.fogN; S.scene.fog.far=Q.fogF;
  if(V){ V.lowT=0; V.hiT=0; if(V.onResize) V.onResize(); const b=V.hudEls.q; if(b) b.textContent='GFX '+(V.autoQ?'AUTO ':'')+Q.label; }

}
// Auto quality: one sample per second. Steps down one level only when the rolling window shows sustained low FPS
// (5 of the last 6 samples under 38 fps) and the last change was 10+ seconds ago. Never steps back up (no flapping).
function autoSample(fps){
  if(!V||!V.autoQ) return; const A=V.auto||(V.auto={win:[],clock:0,last:-99}); A.clock++;
  A.win.push(fps); if(A.win.length>6) A.win.shift();
  if(A.clock<=3) return;                          // shader compile / warm-up
  if(A.win.length<6 || A.clock-A.last<10) return;
  if(A.win.filter(f=>f<38).length<5) return;
  const i=QORDER.indexOf(S.q); if(i<=0) return;
  A.last=A.clock; A.win.length=0; S.autoCap=QORDER[i-1]; setQuality(QORDER[i-1]);
  if(TR.UI && TR.UI.toast) TR.UI.toast('Quality lowered for smoother play');
}
function setQualitySetting(v){ TR.Settings.quality=v; TR.saveSettings&&TR.saveSettings(); if(v==='auto'){ if(S) S.autoCap=null; } if(!V) return; V.autoQ=(v==='auto'); V.auto=null; setQuality(startQuality().key, true); }
function stop(){
  if(!V) return; window.removeEventListener('resize', V.onResize);
  if(S.renderer.domElement.parentNode) S.renderer.domElement.parentNode.removeChild(S.renderer.domElement);
  if(V.hud && V.hud.parentNode) V.hud.parentNode.removeChild(V.hud);
  V=null;
}

// ------------------------------------------------------------------ snapshot of engine state (also the network frame format)
const ST={run:0,down:1,slide:2,stumble:3};
function snap(M, side){
  const b=M.ball; const cc=M.ctl? M.ctl[side||0] : M; const ps=[];
  for(const t of M.teams) for(const mp of t.players){ if(mp.off) continue;
    let st=ST[mp.state]||0; if(mp.slot===0 && mp.diving>0) st=4; if(b.owner===mp && mp.slot===0) st=5;
    if(M.restart && M.restart.taker===mp && M.restart.type==='throw') st=6;
    ps.push([mp.p.id, t.side, mp.slot, +mp.x.toFixed(2), +mp.y.toFixed(2), +mp.face.toFixed(2), +hyp(mp.vx,mp.vy).toFixed(1), st, mp.slot===0? +(mp.diveH||0).toFixed(2) : 0, mp.injured?1:0, mp.yellow?1:0]); }
  const cp=[-1,-1]; if(M.ctl){ for(let s=0;s<2;s++){ const q=M.ctl[s].cp; if(M.users[s] && q && !q.off) cp[s]=q.p.id; } } else { if(M.cp && M.user!=null) cp[M.user]=M.cp.p.id; if(M.cp2) cp[1-M.user]=M.cp2.p.id; }
  const last=M.comm.slice(-2).map(c=>[c.txt,c.imp]);
  return { s:M.state, t:+M.t.toFixed(3), h:M.half, clk:TR.Match.minuteStr(M), sc:[M.home.score,M.away.score], dir:[M.home.dir,M.away.dir],
    b:[+b.x.toFixed(2),+b.y.toFixed(2),+b.z.toFixed(2),+b.vx.toFixed(1),+b.vy.toFixed(1),+b.vz.toFixed(1), b.owner?b.owner.p.id:-1],
    p:ps, cp, k:[M.kickT||0, b.last?b.last.p.id:-1, b.kickType||''], tg: (b.target&&!b.owner)? [+b.target.x.toFixed(1),+b.target.y.toFixed(1)] : null,
    rs: M.restart? [M.restart.type, M.restart.side, M.restart.ready?1:0] : null,
    fl: M.flash? [M.flash.txt, M.flash.sub||'', M.flash.col, +M.flash.t.toFixed(2)] : null, cm:last,
    pw: cc.charging? +cc.power.toFixed(2) : 0, gs: M.goalSide==null? -1 : M.goalSide,
    en: cc.cp? +cc.cp.energy.toFixed(2) : 1 };
}
function infoFrom(M, extra){
  const t=s=>({name:M.teams[s].name, short:M.teams[s].short, kit:M.teams[s].kit,
    players:M.teams[s].players.concat(M.teams[s].gone).map(mp=>mp.p).concat(M.teams[s].bench).map(p=>({id:p.id, num:p.num||'', last:p.last}))});
  return Object.assign({teams:[t(0),t(1)]}, extra||{});
}
function addPlayers(side, list){ if(!V) return; const t=V.info.teams[side]; for(const p of list){ if(!V.look[p.id]) V.look[p.id]={side, num:p.num, name:p.last, skin:SKIN[p.id%SKIN.length], hair:HAIR[(p.id*7)%HAIR.length], kit:t.kit, gkKit:t.kit.gk||'#d6f24a'}; } }

// ------------------------------------------------------------------ figure posing
const _m=[], _c=new Float32Array(0);
let MS=null; // matrix scratch
function mats(){ if(MS) return MS; MS={root:new T.Matrix4(), a:new T.Matrix4(), b:new T.Matrix4(), c:new T.Matrix4(), d:new T.Matrix4(), s:new T.Matrix4(), out:new T.Matrix4(), col:new T.Color(), v:new T.Vector3(), q:new T.Quaternion(), e:new T.Euler(), one:new T.Vector3(1,1,1)}; return MS; }
function T3(x,y,z){ return MS.a.makeTranslation(x,y,z); }
let boxI=0, sphI=0;
function putBox(base, size, color){ const m=MS.out.copy(base).multiply(MS.s.makeScale(size[0],size[1],size[2])); S.boxes.setMatrixAt(boxI,m); MS.col.set(color); S.boxes.setColorAt(boxI,MS.col); boxI++; }
function putSph(base, size, color){ const m=MS.out.copy(base).multiply(MS.s.makeScale(size[0],size[1],size[2])); S.spheres.setMatrixAt(sphI,m); MS.col.set(color); S.spheres.setColorAt(sphI,MS.col); sphI++; }
function chain(...ms){ const r=new T.Matrix4(); for(const m of ms) r.multiply(m); return r; }
// scratch builders that return new matrices (cheap enough for 25 figures)
const Tm=(x,y,z)=>new T.Matrix4().makeTranslation(x,y,z), Rz=a=>new T.Matrix4().makeRotationZ(a), Rx=a=>new T.Matrix4().makeRotationX(a), Ry=a=>new T.Matrix4().makeRotationY(a);
function poseFigure(f, kit, look, dt){
  // f: {x,y,face,sp,st,dive,id,kind:'p'|'ref', gk, anim}
  const A=f.anim; const sp=f.sp;
  A.ph=(A.ph||0)+sp*dt*2.5; const amp=clamp(sp/7.5,0,1);
  let lean=0.06+amp*0.16, rootY=Math.abs(Math.sin(A.ph))*0.06*amp, roll=0, pitch=0;
  let thL=Math.sin(A.ph)*0.85*amp, thR=-thL, knL=-(0.15+Math.max(0,-Math.sin(A.ph))*1.1*amp), knR=-(0.15+Math.max(0,Math.sin(A.ph))*1.1*amp);
  let arL=-thL*0.8, arR=-thR*0.8, elL=-0.5-amp*0.7, elR=elL, armSideL=0.12, armSideR=0.12;
  if(sp<0.4){ const br=Math.sin((A.idle=(A.idle||Math.random()*6)+dt*2))*0.03; arL=0.05+br; arR=0.05-br; thL=0.04; thR=-0.04; knL=knR=-0.08; lean=0.03; }
  // kick animation
  if(A.kick>0){ const k=1-A.kick/0.38; // 0..1
    const leg = k<0.35? lerp(0,-1.0,k/0.35) : k<0.6? lerp(-1.0,1.35,(k-0.35)/0.25) : lerp(1.35,0.1,(k-0.6)/0.4);
    const knee = k<0.35? lerp(-0.2,-1.4,k/0.35) : k<0.6? lerp(-1.4,-0.05,(k-0.35)/0.25) : -0.1;
    if(A.header){ rootY+=Math.sin(Math.min(1,k)*Math.PI)*0.55; lean=-0.15+k*0.5; thL=thR=0.2; knL=knR=-0.5; arL=arR=-0.6; }
    else { thR=leg; knR=knee; thL=-0.15; knL=-0.35; arL=0.9; arR=-0.5; lean=0.1+(k>0.35&&k<0.6?0.12:0); armSideL=0.6; }
    A.kick-=dt; }
  let lying=0;
  if(f.st===2){ // slide
    lying=1; pitch=1.15; rootY=0.22; thL=1.35; knL=-0.1; thR=0.7; knR=-1.2; arL=arR=-0.4; armSideL=armSideR=0.9; lean=0; }
  else if(f.st===1){ lying=1; pitch=1.45; rootY=0.14; thL=0.15; thR=-0.1; knL=knR=-0.2; arL=0.3; arR=-0.2; armSideL=armSideR=0.6; lean=0; }
  else if(f.st===3){ lean=0.45; arL=arR=0.9; armSideL=armSideR=0.6; }
  else if(f.st===4){ // GK dive: roll sideways toward the dive direction
    const dir = A.diveDir||1; roll = dir*1.25; rootY=0.35+Math.min(1.6,f.dive||0)*0.55; arL=arR=Math.PI*0.95; armSideL=armSideR=0.1; thL=0.3; thR=-0.2; knL=knR=-0.3; lean=0; }
  else if(f.st===5){ arL=arR=1.25; elL=elR=-0.9; armSideL=armSideR=0.25; lean=0.12; }
  else if(f.st===6){ arL=arR=Math.PI*0.92; elL=elR=-0.7; armSideL=armSideR=0.2; lean=-0.05; }
  if(A.celeb>0 && f.st===0){ armSideL=armSideR=1.35; arL=arR=0.2; elL=elR=0; }
  const sc=1.12;
  const root=new T.Matrix4().makeTranslation(f.x-PL/2, rootY*sc, f.y-PW/2).multiply(Ry(-f.face)).multiply(Rx(roll)).multiply(Rz(pitch)).multiply(new T.Matrix4().makeScale(sc,sc,sc));
  const shirt=f.gk? look.gkKit : kit.shirt, shorts=f.gk? '#1c1c1c' : kit.shorts, socks=f.gk? look.gkKit : (kit.socks||kit.shorts);
  const boot='#141414', skin=look.skin;
  const pelvis=root.clone().multiply(Tm(0,0.92,0));
  putBox(chain(pelvis,Tm(0,0.0,0)), [0.22,0.26,0.36], shorts);
  const torso=chain(pelvis, Rz(-lean), Tm(0,0.3,0));
  putBox(torso, [0.24,0.54,0.42], shirt);
  if(kit.stripe && !f.gk) putBox(chain(torso,Tm(0,0.04,0)), [0.26,0.12,0.43], kit.stripe); else putBox(chain(torso,Tm(0,0,0)), [0.0001,0.0001,0.0001], shirt);
  const neck=chain(torso,Tm(0,0.27,0));
  putSph(chain(neck,Tm(0.01,0.15,0)), [0.23,0.26,0.22], skin);
  putSph(chain(neck,Tm(-0.025,0.2,0)), [0.235,0.2,0.235], look.hair);
  for(const side of [-1,1]){
    const L=side<0; const ar=L?arL:arR, el=L?elL:elR, as=L?armSideL:armSideR;
    const sh=chain(torso, Tm(0,0.22,side*0.25), Rx(-side*as), Rz(ar));
    putBox(chain(sh,Tm(0,-0.14,0)), [0.11,0.3,0.11], shirt);
    putBox(chain(sh,Tm(0,-0.29,0),Rz(-el),Tm(0,-0.14,0)), [0.085,0.28,0.085], f.gk? '#e8e8e8' : skin);
    const th=L?thL:thR, kn=L?knL:knR;
    const hip=chain(pelvis, Tm(0,-0.04,side*0.1), Rz(th));
    putBox(chain(hip,Tm(0,-0.22,0)), [0.15,0.44,0.15], shorts);
    const knee=chain(hip,Tm(0,-0.44,0),Rz(kn));
    putBox(chain(knee,Tm(0,-0.21,0)), [0.12,0.42,0.12], socks);
    putBox(chain(knee,Tm(0.05,-0.44,0)), [0.25,0.08,0.12], boot);
  }
  return lying;
}
function hideRest(){ const z=MS.out.makeScale(0,0,0); while(boxI<S.boxes.count){ S.boxes.setMatrixAt(boxI++,z); } while(sphI<S.spheres.count){ S.spheres.setMatrixAt(sphI++,z); } }

// ------------------------------------------------------------------ main draw
function render(fr, dt){
  if(!V || !fr) return;
  mats();
  V.t+=dt;
  // fps + auto quality
  V.fpsAcc+=dt; V.fpsN++;
  if(V.fpsAcc>=1){ V.fps=Math.round(V.fpsN/V.fpsAcc); V.fpsAcc=0; V.fpsN=0; if(V.hudEls.fps) V.hudEls.fps.textContent=V.fps+' fps';
    if(V.autoQ && !document.hidden) autoSample(V.fps); }
  // replay handling (record live frames; on a goal play the build-up back)
  let f=fr;
  if(!V.replay){
    V.buf.push(fr); while(V.buf.length && fr.t-V.buf[0].t>9) V.buf.shift();
    if(fr.s==='goal' && V.prevState!=='goal' && (TR.Settings.replays!==false) && !V.opts.noReplay){ V.replay={wait:1.7, start:fr.t-5.2, end:fr.t+0.6, cur:fr.t-5.2, goalT:fr.t, side: fr.b[0]>PL/2?1:0, frames:V.buf.slice()}; }
  }
  V.prevState=fr.s;
  if(V.replay){ const R_=V.replay;
    if(R_.wait>0){ R_.wait-=dt; }
    else { R_.on=true; R_.cur+=dt*0.62; f=interpFrame(R_.frames, R_.cur) || fr; if(R_.cur>=R_.end) endReplay(); }
  }
  const replaying = V.replay && V.replay.on;
  // excitement for crowd
  const bx=f.b[0]; const nearG=Math.min(bx, PL-bx);
  const exT = f.s==='goal'? 1 : clamp(1-nearG/30,0,1)*0.45 + (f.rs&&(f.rs[0]==='corner'||f.rs[0]==='penalty')?0.2:0);
  V.ex=lerp(V.ex, exT, 1-Math.exp(-dt*(exT>V.ex?4:0.8)));
  S.crowd.material.uniforms.uTime.value=V.t; S.crowd.material.uniforms.uEx.value=V.ex;
  S.adTex.offset.x=(S.adTex.offset.x+dt*0.02)%1;
  // kicks -> animation triggers
  const kk=f.k; if(kk && kk[0]!==V.kickSeq){ V.kickSeq=kk[0]; const A=animOf(kk[1]); if(A && kk[2]!=='tackle'){ A.kick=0.38; A.header = f.b[2]>0.9; } }
  // figures
  boxI=0; sphI=0; let bi=0;
  const blobM=new T.Matrix4();
  const putBlob=(x,y,s)=>{ blobM.makeTranslation(x-PL/2,0.02,y-PW/2).multiply(new T.Matrix4().makeScale(s,1,s)); S.blobs.setMatrixAt(bi++,blobM); };
  const scorerSide = f.gs>=0? 1-f.gs : -1;
  for(const p of f.p){ const look=V.look[p[0]]; if(!look) continue; const A=animOf(p[0]);
    if(p[7]===4 && !A.diveDir){ A.diveDir = (f.b[1]>p[4]?1:-1) * (V.lastDir||1); }
    if(p[7]!==4) A.diveDir=0;
    A.celeb = (f.s==='goal' && p[1]===scorerSide)? 1 : 0;
    const kit=look.kit;
    // roll direction for dives: rotate toward ball side relative to facing
    if(p[7]===4){ const fx=Math.cos(p[5]), fy=Math.sin(p[5]); const dx=f.b[0]-p[3], dy=f.b[1]-p[4]; A.diveDir = (fx*dy-fy*dx)>0? -1 : 1; }
    const fig={x:p[3], y:p[4], face:p[5], sp:p[6], st:p[7], dive:p[8], gk:p[2]===0, anim:A};
    poseFigure(fig, kit, look, dt);
    putBlob(p[3],p[4], p[7]===1||p[7]===2? 2.0 : 1.3);
  }
  // referee + assistants (renderer-only)
  officials(f, dt, putBlob);
  hideRest();
  S.boxes.instanceMatrix.needsUpdate=true; S.spheres.instanceMatrix.needsUpdate=true; S.boxes.instanceColor.needsUpdate=true; S.spheres.instanceColor.needsUpdate=true;
  // ball
  const b=f.b; const ball=S.ball; const r=0.11*S.ballScale;
  const nx=b[0]-PL/2, nz=b[1]-PW/2, ny=b[2]+r;
  const dx=nx-ball.position.x, dz=nz-ball.position.z; const dd=Math.hypot(dx,dz);
  if(dd>0.0001 && dd<5){ const ax=new T.Vector3(dz,0,-dx).normalize(); const q=new T.Quaternion().setFromAxisAngle(ax, dd/r); ball.quaternion.premultiply(q); }
  ball.position.set(nx,ny,nz);
  putBlob(b[0],b[1], 0.6+Math.min(b[2],6)*0.08);
  for(;bi<S.blobs.count;) S.blobs.setMatrixAt(bi++, new T.Matrix4().makeScale(0,0,0));
  S.blobs.instanceMatrix.needsUpdate=true;
  // trail
  const spd=Math.hypot(b[3],b[4],b[5]);
  if(S.trail.visible){ if(spd>17 && b[6]<0) S.trailPts.push([nx,ny,nz]); else S.trailPts.shift(); while(S.trailPts.length>S.trailN) S.trailPts.shift();
    const arr=S.trail.geometry.attributes.position.array; const P=S.trailPts; for(let i=0;i<S.trailN;i++){ const q=P[Math.max(0,Math.min(P.length-1,i))]||[nx,ny,nz]; arr[i*3]=q[0]; arr[i*3+1]=q[1]; arr[i*3+2]=q[2]; } S.trail.geometry.attributes.position.needsUpdate=true; S.trail.geometry.setDrawRange(0, P.length); }
  // nets ripple
  nets(f, dt);
  // markers
  for(let s=0;s<2;s++){ const g=S.cpRing[s]; const id=f.cp[s]; const p= id>=0 && !replaying ? f.p.find(q=>q[0]===id) : null; g.visible=!!p; if(p){ g.position.x=p[3]-PL/2; g.position.z=p[4]-PW/2; g.rotation.y=-p[5]; } }
  S.target.visible=!!f.tg && !replaying; if(f.tg){ S.target.position.x=f.tg[0]-PL/2; S.target.position.z=f.tg[1]-PW/2; }
  camera(f, dt, replaying);
  S.renderer.render(S.scene, S.camera);
  hud(f, replaying);
}
const animOf=id=>{ if(id==null||id<0) return null; let a=V.anim[id]; if(!a) a=V.anim[id]={ph:Math.random()*6, kick:0}; return a; };
function officials(f, dt, putBlob){
  const b=f.b; const look={skin:SKIN[1], hair:HAIR[0]}; const kit={shirt:'#e2f23a', shorts:'#111111', socks:'#111111'};
  // referee: diagonal system, stays ~12 m from the ball, off the passing lanes
  const R0=V.refs[0]; const tx=clamp(b[0]-8*(b[1]<34?-1:1)*0.6, 8, PL-8), ty=clamp(b[1]+(b[1]<34?10:-10), 6, PW-6);
  const step=(o,tx,ty,maxv)=>{ const dx=tx-o.x, dy=ty-o.y, d=Math.hypot(dx,dy); const v=Math.min(d*1.2, maxv); o.sp=lerp(o.sp||0, d>0.5?v:0, 1-Math.exp(-dt*3)); if(d>0.01){ o.x+=dx/d*o.sp*dt; o.y+=dy/d*o.sp*dt; } const fa=Math.atan2(b[1]-o.y,b[0]-o.x); o.face=fa; };
  step(R0,tx,ty,7);
  // assistants: run the touchlines level with the second-last defender (approx: ball x clamped to their half)
  step(V.refs[1], clamp(b[0],PL/2,PL-2), -0.9, 8); step(V.refs[2], clamp(b[0],2,PL/2), PW+0.9, 8);
  for(const o of V.refs){ const A=o.anim||(o.anim={ph:0,kick:0}); poseFigure({x:o.x,y:o.y,face:o.face||0,sp:o.sp||0,st:0,gk:false,anim:A}, kit, look, dt); putBlob(o.x,o.y,1.2); }
}
function interpFrame(frames, t){
  if(!frames.length) return null; let i=frames.findIndex(x=>x.t>=t); if(i<=0) return frames[Math.max(0,i)]; const a=frames[i-1], c=frames[i]; const k=(t-a.t)/((c.t-a.t)||1);
  const p=a.p.map(pa=>{ const pc=c.p.find(q=>q[0]===pa[0]); if(!pc) return pa; const o=pa.slice(); o[3]=lerp(pa[3],pc[3],k); o[4]=lerp(pa[4],pc[4],k); let df=pc[5]-pa[5]; if(df>Math.PI) df-=2*Math.PI; if(df<-Math.PI) df+=2*Math.PI; o[5]=pa[5]+df*k; return o; });
  const bb=a.b.slice(); for(let j=0;j<3;j++) bb[j]=lerp(a.b[j],c.b[j],k);
  return Object.assign({}, k<0.5?a:c, {p, b:bb});
}
function endReplay(){ if(!V||!V.replay) return; V.replay=null; V.buf=[]; V.cam.snapNext=true; }
function nets(f, dt){
  const b=f.b;
  for(const n of S.nets){ const gx=n.side?PL:0;
    const inside = n.side? b[0]>PL-0.05 : b[0]<0.05;
    if(inside && Math.abs(b[1]-34)<GW/2+0.3 && b[2]<GH+0.3 && n.ripple<=0.05){ n.ripple=1; n.ry=b[1]-34; n.rz=b[2]; n.amp=clamp(Math.hypot(b[3],b[4])/25,0.35,1); }
    if(n.ripple>0){ n.ripple-=dt*0.9; const pos=n.mesh.geometry.attributes.position; const arr=pos.array, base=n.base; const amp=Math.max(0,n.ripple)*0.55*n.amp;
      for(let i=0;i<pos.count;i++){ const x=base[i*3], y=base[i*3+1]; // local: x along goal width, y up the sloped net
        const lz = n.side? -x : x; const d=Math.hypot(lz-n.ry, (y+GH/2)-n.rz);
        const w=Math.exp(-d*d/2.2)*Math.sin(n.ripple*14 - d*2.5)*amp; arr[i*3+2]=base[i*3+2]+w; }
      pos.needsUpdate=true; if(n.ripple<=0){ arr.set(base); pos.needsUpdate=true; } }
  }
}
// ------------------------------------------------------------------ cameras
function camera(f, dt, replaying){
  const C=V.cam, cam=S.camera; const b=f.b; const BX=b[0]-PL/2, BZ=b[1]-PW/2, BY=b[2];
  let pos=new T.Vector3(), look=new T.Vector3(), hfov=52, k=1-Math.exp(-dt*2.6);
  const zl = (TR.Settings&&TR.Settings.zoom!=null)? TR.Settings.zoom : 1;
  let mode = replaying? 'replay' : C.mode;
  if(f.s==='goal' && !replaying && mode!=='tactical' && mode!=='end') mode='celebrate';
  const userSide = V.opts.mySide!=null? V.opts.mySide : f.cp[0]>=0? 0 : f.cp[1]>=0? 1 : 0;
  const attackDir = f.dir[userSide]||1;
  if(mode==='broadcast' || mode==='tele'){
    const tele = mode==='tele';
    const H=[ [15,13], [20,15.5], [27,19] ][zl][tele?1:0], D=[[30,22],[38,27],[48,34]][zl][tele?1:0];
    const cx=clamp(BX*0.92,-44,44);
    pos.set(cx, H+BY*0.2, PW/2+D); look.set(clamp(BX,-50,50), BY*0.35, BZ*0.62+(tele?3:3));
    hfov = tele? 34 : [42,48,58][zl];
  } else if(mode==='end'){
    const dir=attackDir; const H=[24,30,38][zl], back=[20,27,35][zl];
    const lx=clamp(BX,-48,48);
    pos.set(clamp(lx - dir*back,-57,57), H, clamp(BZ*0.75,-22,22)); look.set(lx + dir*8, 0, BZ*0.9);
    hfov = [70,76,84][zl];
  } else if(mode==='tactical'){
    pos.set(clamp(BX,-40,40), [44,56,70][zl], clamp(BZ,-20,20)+[18,22,26][zl]); look.set(clamp(BX,-42,42),0,clamp(BZ,-22,22)); hfov=60;
  } else if(mode==='player'){
    const id=f.cp[userSide]; let p=id>=0? f.p.find(q=>q[0]===id) : null; if(!p) p=f.p.find(q=>q[0]===f.b[6]);
    const px=(p?p[3]:b[0])-PL/2, pz=(p?p[4]:b[1])-PW/2;
    pos.set(px - attackDir*14, 7.5, pz*0.85); look.set(px + attackDir*12, 0.5, pz*0.95 + (BZ-pz)*0.3); hfov=74; k=1-Math.exp(-dt*3.5);
  } else if(mode==='celebrate'){
    const s=f.gs>=0? 1-f.gs : 0; const scorer=f.p.filter(q=>q[1]===s).sort((x,y)=>y[6]-x[6])[0];
    const px=(scorer?scorer[3]:b[0])-PL/2, pz=(scorer?scorer[4]:b[1])-PW/2;
    pos.set(px*0.9, 6, pz+ (pz>0? -1:1)*-14 + 10); look.set(px, 1.2, pz); hfov=46; k=1-Math.exp(-dt*1.6);
  } else if(mode==='replay'){
    const R_=V.replay; const gx=R_.side? PL/2 : -PL/2; const sg=R_.side?1:-1; const ph=(R_.cur-R_.start)/(R_.end-R_.start);
    const ang=lerp(-0.55,0.35,ph);
    pos.set(gx + sg*(9+ph*2) , 4.2 + (1-ph)*2.5, Math.sin(ang)*16 + BZ*0.25); look.set(lerp(gx - sg*14, BX, 0.65), 0.8+BY*0.4, BZ*0.75); hfov=58; k=1-Math.exp(-dt*3);
  }
  if(C.snapNext || C.lastMode!==mode){ if(C.lastMode && mode!=='celebrate' && C.lastMode!=='celebrate') {} else {} }
  if(C.snapNext || !C.init){ C.pos.copy(pos); C.look.copy(look); C.snapNext=false; C.init=true; }
  else if(C.lastMode!==mode && (mode==='replay' || C.lastMode==='replay')){ C.pos.copy(pos); C.look.copy(look); }
  else { C.pos.lerp(pos,k); C.look.lerp(look,Math.min(1,k*1.3)); }
  C.lastMode=mode;
  cam.position.copy(C.pos); cam.lookAt(C.look);
  const aspect=cam.aspect; const vfov=2*Math.atan(Math.tan(hfov*Math.PI/360)/aspect)*180/Math.PI;
  const tv=clamp(vfov, 18, mode==='end'||mode==='tactical'? 95 : 70);
  C.fovS = lerp(C.fovS||tv, tv, Math.min(1,dt*3)); if(Math.abs(cam.fov-C.fovS)>0.01){ cam.fov=C.fovS; cam.updateProjectionMatrix(); }
}
function setCamera(m){ if(!V) return; V.cam.mode=m; V.cam.snapNext=true; TR.Settings.camera=m; TR.saveSettings&&TR.saveSettings(); if(V.hudEls.cam) V.hudEls.cam.textContent='CAM: '+(CAMS.find(c=>c[0]===m)||[0,m])[1]; }
function cycleCamera(){ if(!V) return; const i=CAMS.findIndex(c=>c[0]===V.cam.mode); setCamera(CAMS[(i+1)%CAMS.length][0]); if(TR.UI&&TR.UI.toast) TR.UI.toast('Camera: '+CAMS[(i+1)%CAMS.length][1]); }

// ------------------------------------------------------------------ HUD (DOM)
function buildHUD(layer){
  const h=document.createElement('div'); h.className='r3-hud'; V.hud=h;
  h.innerHTML=`<div class="r3-sb"><i class="k0"></i><span class="t0"></span><b class="sc"></b><span class="t1"></span><i class="k1"></i><span class="clk"></span></div>
   <div class="r3-rs"></div><div class="r3-flash"><div class="ft"></div><div class="fs"></div></div>
   <div class="r3-tick"><div class="c0"></div><div class="c1"></div></div>
   <canvas class="r3-radar" width="168" height="109"></canvas>
   <div class="r3-cp"><div class="nm"></div><div class="en"><i></i></div><div class="pw"><i></i></div></div>
   <div class="r3-replay">REPLAY <button data-skip>Skip</button></div>
   <div class="r3-opts"><span class="fps"></span><button data-cam class="cam"></button><button data-q class="q"></button></div>`;
  layer.appendChild(h);
  const q=s=>h.querySelector(s);
  V.hudEls={sb:q('.r3-sb'), t0:q('.t0'), t1:q('.t1'), sc:q('.sc'), clk:q('.clk'), k0:q('.k0'), k1:q('.k1'), rs:q('.r3-rs'), fl:q('.r3-flash'), ft:q('.ft'), fs:q('.fs'), c0:q('.c0'), c1:q('.c1'),
    radar:q('.r3-radar'), cp:q('.r3-cp'), nm:q('.r3-cp .nm'), en:q('.r3-cp .en i'), pw:q('.r3-cp .pw'), pwi:q('.r3-cp .pw i'), rp:q('.r3-replay'), fps:q('.fps'), cam:q('.cam'), q:q('.q')};
  const E=V.hudEls; const info=V.info;
  E.t0.textContent=info.teams[0].short; E.t1.textContent=info.teams[1].short; E.k0.style.background=info.teams[0].kit.shirt; E.k1.style.background=info.teams[1].kit.shirt;
  E.cam.textContent='CAM'; E.q.textContent='GFX';
  h.querySelector('[data-skip]').onclick=e=>{ e.stopPropagation(); endReplay(); };
  E.cam.onclick=e=>{ e.stopPropagation(); cycleCamera(); E.cam.blur(); };
  E.q.onclick=e=>{ e.stopPropagation(); const order=['auto','low','mid','high','ultra']; const cur=V.autoQ?'auto':S.q; const nx=order[(order.indexOf(cur)+1)%order.length];
    setQualitySetting(nx); E.q.textContent='GFX '+(V.autoQ?'AUTO ':'')+QUALITY[S.q].label; E.q.blur(); };
  E.rctx=E.radar.getContext('2d');
}
function hud(f, replaying){
  const E=V.hudEls; if(!E.sb) return;
  const sc=f.sc[0]+' - '+f.sc[1]; if(E.sc.textContent!==sc) E.sc.textContent=sc;
  if(E.clk.textContent!==f.clk) E.clk.textContent=f.clk;
  const names={throw:'THROW-IN',corner:'CORNER',goalkick:'GOAL KICK',freekick:'FREE KICK',penalty:'PENALTY',kickoff:'KICK-OFF'};
  const rs = f.rs && names[f.rs[0]] && !replaying ? names[f.rs[0]]+' - '+V.info.teams[f.rs[1]].short : '';
  if(E.rs.textContent!==rs){ E.rs.textContent=rs; E.rs.style.display=rs?'block':'none'; }
  // flash banner
  if(f.fl && !replaying){ E.fl.style.display='block'; E.fl.style.opacity=clamp(f.fl[3],0,1); E.fl.style.borderColor=f.fl[2]; if(E.ft.textContent!==f.fl[0]) E.ft.textContent=f.fl[0]; if(E.fs.textContent!==f.fl[1]) E.fs.textContent=f.fl[1]; }
  else E.fl.style.display='none';
  // commentary
  const key=(f.cm||[]).map(c=>c[0]).join('|'); if(key!==V.lastCommKey){ V.lastCommKey=key; const cm=f.cm||[]; const a=cm[cm.length-2], c=cm[cm.length-1];
    E.c0.textContent=a?a[0]:''; E.c1.textContent=c?c[0]:''; E.c1.className='c1'+(c&&c[1]>=3?' hot':''); }
  E.rp.style.display=replaying?'flex':'none';
  // controlled player label / energy / power
  const id=f.cp[0]>=0? f.cp[0] : f.cp[1]; const mine = V.opts.mySide!=null? f.cp[V.opts.mySide] : id;
  const p= mine>=0 && !replaying ? f.p.find(q=>q[0]===mine) : null;
  if(p){ const v=new T.Vector3(p[3]-PL/2, 2.6, p[4]-PW/2).project(S.camera); const w=V.layer.clientWidth, h=V.layer.clientHeight;
    const x=(v.x*0.5+0.5)*w, y=(-v.y*0.5+0.5)*h; E.cp.style.display= v.z<1? 'block':'none'; E.cp.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;
    const nm=V.look[mine]? V.look[mine].name : ''; if(E.nm.textContent!==nm) E.nm.textContent=nm;
    E.en.style.width=Math.round((f.en||1)*100)+'%'; E.en.style.background=f.en>0.5?'#5fe07a':f.en>0.3?'#ffcf3d':'#ff5a4d';
    E.pw.style.display=f.pw>0?'block':'none'; if(f.pw>0){ E.pwi.style.width=Math.round(f.pw*100)+'%'; E.pwi.style.background=f.pw>0.9?'#ff4d3d':'#ffd24d'; } }
  else E.cp.style.display='none';
  // radar
  const g=E.rctx, rw=168, rh=109; g.clearRect(0,0,rw,rh); g.fillStyle='rgba(18,52,28,0.72)'; g.fillRect(0,0,rw,rh); g.strokeStyle='rgba(255,255,255,0.45)'; g.lineWidth=1; g.strokeRect(0.5,0.5,rw-1,rh-1);
  g.beginPath(); g.moveTo(rw/2,0); g.lineTo(rw/2,rh); g.stroke(); g.strokeRect(0.5, rh*(13.84/68), rw*16.5/105, rh*40.32/68); g.strokeRect(rw-rw*16.5/105-0.5, rh*(13.84/68), rw*16.5/105, rh*40.32/68);
  for(const q of f.p){ const look=V.look[q[0]]; if(!look) continue; const mine2=q[0]===f.cp[0]||q[0]===f.cp[1]; g.fillStyle= mine2? (q[0]===f.cp[0]?'#ffe14d':'#4de3ff') : look.kit.shirt; g.beginPath(); g.arc(q[3]/105*rw, q[4]/68*rh, mine2?3.4:2.5, 0, 6.283); g.fill(); g.strokeStyle='rgba(0,0,0,.6)'; g.stroke(); }
  g.fillStyle='#fff'; g.beginPath(); g.arc(f.b[0]/105*rw, f.b[1]/68*rh, 2.3, 0, 6.283); g.fill();
}

TR.R3={ available, start, stop, render, snap, interpFrame, infoFrom, addPlayers, setCamera, cycleCamera, setQuality, setQualitySetting, autoSample, state:()=>S&&({q:S.q, auto:!!(V&&V.autoQ), aa:S.renderer.userAA, pr:S.renderer.getPixelRatio(), shadows:S.renderer.shadowMap.enabled, crowd:S.crowd.count, crowdN:S.crowdN, far:S.camera.far, geo:S.sphGeo, touch:isTouchDev(), cap:S.autoCap}), CAMS, QUALITY,
  get busy(){ return !!(V && V.replay && V.replay.on); }, get fps(){ return V? V.fps : 0; }, get quality(){ return S? S.q : null; },
  get active(){ return !!V; }, get _S(){ return S; }, skipReplay: endReplay, get camMode(){ return V? V.cam.mode : null; } };
})();
