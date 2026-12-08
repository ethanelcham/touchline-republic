// ---------- render.js : top-down broadcast-style canvas renderer + HUD ----------
'use strict';
(function(){
const {clamp,lerp}=TR; const hyp=Math.hypot;
const Rn = { camX:52.5, camY:34, zoom:1, zoomLv:1, grass:null };
const SKIN=['#f1c9a5','#d9a27a','#b57a4f','#8a5634','#5e3a22','#f5d6bb'];

function buildGrass(scale){
  // pre-render the pitch once into an offscreen canvas at given px/m
  const PL=TR.Match.PL, PW=TR.Match.PW, m=8;
  const c=document.createElement('canvas'); c.width=Math.ceil((PL+m*2)*scale); c.height=Math.ceil((PW+m*2)*scale);
  const g=c.getContext('2d'); const X=x=>(x+m)*scale, Y=y=>(y+m)*scale;
  g.fillStyle='#2f6e33'; g.fillRect(0,0,c.width,c.height);
  for(let i=0;i<20;i++){ g.fillStyle = i%2? '#3c8a3f' : '#42933f'; g.fillRect(X(i*PL/20),Y(0),PL/20*scale+1,PW*scale); }
  // subtle noise
  for(let i=0;i<9000;i++){ g.fillStyle = Math.random()<.5?'rgba(0,0,0,0.035)':'rgba(255,255,255,0.03)'; g.fillRect(Math.random()*c.width, Math.random()*c.height, 2, 2); }
  g.strokeStyle='rgba(255,255,255,0.92)'; g.lineWidth=Math.max(1.5,0.13*scale);
  g.strokeRect(X(0),Y(0),PL*scale,PW*scale);
  g.beginPath(); g.moveTo(X(PL/2),Y(0)); g.lineTo(X(PL/2),Y(PW)); g.stroke();
  g.beginPath(); g.arc(X(PL/2),Y(PW/2),9.15*scale,0,Math.PI*2); g.stroke();
  const dot=(x,y)=>{ g.beginPath(); g.arc(X(x),Y(y),0.25*scale,0,Math.PI*2); g.fillStyle='#fff'; g.fill(); };
  dot(PL/2,PW/2);
  for(const side of [0,1]){ const gx= side?PL:0, s= side?-1:1;
    g.strokeRect(side?X(PL-16.5):X(0), Y(34-20.16), 16.5*scale, 40.32*scale);
    g.strokeRect(side?X(PL-5.5):X(0), Y(34-9.16), 5.5*scale, 18.32*scale);
    dot(gx+s*11,34);
    g.beginPath(); const a=Math.acos(5.5/9.15); if(side) g.arc(X(PL-11),Y(34),9.15*scale,Math.PI-a,Math.PI+a); else g.arc(X(11),Y(34),9.15*scale,-a,a); g.stroke();
    for(const cy of [0,PW]){ g.beginPath(); g.arc(X(gx),Y(cy),1*scale, 0, Math.PI*2); g.stroke(); }
    // goal net
    const gw=7.32, d=2.0; const gx0= side? X(PL): X(-d);
    g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(gx0, Y(34-gw/2), d*scale, gw*scale);
    g.strokeStyle='rgba(255,255,255,0.35)'; g.lineWidth=1;
    for(let k=0;k<=gw;k+=0.5){ g.beginPath(); g.moveTo(gx0,Y(34-gw/2+k)); g.lineTo(gx0+d*scale,Y(34-gw/2+k)); g.stroke(); }
    for(let k=0;k<=d;k+=0.5){ g.beginPath(); g.moveTo(gx0+k*scale,Y(34-gw/2)); g.lineTo(gx0+k*scale,Y(34+gw/2)); g.stroke(); }
    g.strokeStyle='#fff'; g.lineWidth=Math.max(2,0.2*scale); g.strokeRect(gx0, Y(34-gw/2), d*scale, gw*scale);
    g.lineWidth=Math.max(1.5,0.13*scale); g.strokeStyle='rgba(255,255,255,0.92)';
  }
  // ad boards
  g.fillStyle='#14202e'; g.fillRect(X(-5),Y(-4.2),(PL+10)*scale,1.0*scale); g.fillRect(X(-5),Y(PW+3.2),(PL+10)*scale,1.0*scale);
  g.font=`bold ${Math.round(0.75*scale)}px Segoe UI, Arial`; g.textBaseline='middle';
  const ads=['TOUCHLINE REPUBLIC','VFA','CROWN CUP','VALDORA AIR','KESTREL BANK','NORDLINE ENERGY','TOUCHLINE REPUBLIC'];
  for(let i=0;i<ads.length;i++){ g.fillStyle=i%2?'#5fd0ff':'#ffd34d'; g.fillText(ads[i], X(i*16), Y(-3.7)); g.fillText(ads[(i+3)%ads.length], X(i*16+6), Y(PW+3.7)); }
  return {c, m, scale};
}

function draw(M, ctx, W, H){
  const PL=TR.Match.PL, PW=TR.Match.PW, b=M.ball;
  const z=[52,62,74][Rn.zoomLv]; const scale = Math.max(W/z, H/(z*0.62));
  if(!Rn.grass || Math.abs(Rn.grass.scale-scale)>0.01) Rn.grass=buildGrass(scale);
  // camera follow ball with lead
  let fx=b.x+b.vx*0.35, fy=b.y+b.vy*0.25;
  if(M.state==='restart'&&M.restart){ fx=M.restart.x; fy=M.restart.y; }
  Rn.camX=lerp(Rn.camX,fx,0.06); Rn.camY=lerp(Rn.camY,fy,0.06);
  const vw=W/scale, vh=H/scale;
  const cx=clamp(Rn.camX, vw/2-6, PL-vw/2+6), cy=clamp(Rn.camY, vh/2-6, PW-vh/2+6);
  const ox=W/2-cx*scale, oy=H/2-cy*scale;
  const SX=x=>ox+x*scale, SY=y=>oy+y*scale;
  ctx.fillStyle='#1d3b22'; ctx.fillRect(0,0,W,H);
  ctx.drawImage(Rn.grass.c, ox-Rn.grass.m*scale, oy-Rn.grass.m*scale);
  // players (sorted by y)
  const all=[]; for(const t of M.teams) for(const mp of TR.Match.active(t)) all.push(mp);
  all.sort((a,c)=>a.y-c.y);
  // shadows
  ctx.fillStyle='rgba(0,0,0,0.25)';
  for(const mp of all){ ctx.beginPath(); ctx.ellipse(SX(mp.x)+0.25*scale,SY(mp.y)+0.25*scale,0.5*scale,0.38*scale,0,0,Math.PI*2); ctx.fill(); }
  // controlled player ring
  if(M.cp && !M.cp.off && M.user!==null){ const mp=M.cp; ctx.strokeStyle='#ffe14d'; ctx.lineWidth=Math.max(2,0.12*scale); ctx.beginPath(); ctx.arc(SX(mp.x),SY(mp.y),0.85*scale,0,Math.PI*2); ctx.stroke();
    // direction arrow
    const a=mp.face; ctx.fillStyle='#ffe14d'; ctx.beginPath(); ctx.moveTo(SX(mp.x+Math.cos(a)*1.25),SY(mp.y+Math.sin(a)*1.25)); ctx.lineTo(SX(mp.x+Math.cos(a+0.35)*0.9),SY(mp.y+Math.sin(a+0.35)*0.9)); ctx.lineTo(SX(mp.x+Math.cos(a-0.35)*0.9),SY(mp.y+Math.sin(a-0.35)*0.9)); ctx.fill(); }
  // pass target marker
  if(b.target && !b.owner){ ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.setLineDash([4,4]); ctx.beginPath(); ctx.arc(SX(b.target.x),SY(b.target.y),0.6*scale,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]); }
  for(const mp of all) drawPlayer(ctx, mp, SX(mp.x), SY(mp.y), scale, M);
  // ball
  const bz=b.z; const bs = (0.24+bz*0.025)*scale;
  ctx.fillStyle='rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(SX(b.x)+bz*0.25*scale, SY(b.y)+bz*0.15*scale, 0.24*scale, 0.18*scale,0,0,Math.PI*2); ctx.fill();
  const bx=SX(b.x), by=SY(b.y)-bz*0.55*scale;
  ctx.fillStyle='#fafafa'; ctx.beginPath(); ctx.arc(bx,by,bs,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#222'; ctx.lineWidth=1; ctx.stroke();
  ctx.fillStyle='#222'; for(let k=0;k<3;k++){ const a=b.rot+k*2.1; ctx.beginPath(); ctx.arc(bx+Math.cos(a)*bs*0.5, by+Math.sin(a)*bs*0.5, bs*0.28,0,Math.PI*2); ctx.fill(); }
  // restart aim indicator
  if(M.restart && M.restart.ready && M.user===M.restart.side){ const im=hyp(M.aimX,M.aimY); if(im>0.1){ ctx.strokeStyle='rgba(255,225,77,0.8)'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx+M.aimX/im*6*scale, by+M.aimY/im*6*scale); ctx.stroke(); } }
  // offscreen ball arrow? (always on screen) -> skip
  drawHUD(M, ctx, W, H);
}
function drawPlayer(ctx, mp, x, y, s0, M){ let s=s0*1.4;
  const t=mp.team, kit=t.kit; const isGK=mp.slot===0;
  const shirt=isGK? kit.gk : kit.shirt, shorts=isGK? '#222' : kit.shorts;
  const a=mp.face; const ca=Math.cos(a), sa=Math.sin(a);
  const down = mp.state==='down'||mp.state==='slide';
  ctx.save(); ctx.translate(x,y); ctx.rotate(a);
  if(down){ // lying: elongated body
    ctx.fillStyle=shorts; ctx.fillRect(-0.7*s,-0.2*s,0.6*s,0.4*s);
    ctx.fillStyle=shirt; ctx.beginPath(); ctx.ellipse(0.05*s,0,0.42*s,0.3*s,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle=SKIN[mp.p.id%SKIN.length]; ctx.beginPath(); ctx.arc(0.55*s,0,0.18*s,0,Math.PI*2); ctx.fill();
    ctx.restore(); return; }
  // legs (stride)
  const st=Math.sin(mp.stride*3)*0.32*s*clamp(hyp(mp.vx,mp.vy)/3,0,1);
  ctx.fillStyle=kit.socks||shorts;
  ctx.beginPath(); ctx.ellipse(st,-0.17*s,0.17*s,0.1*s,0,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-st,0.17*s,0.17*s,0.1*s,0,0,Math.PI*2); ctx.fill();
  // body: shoulders ellipse perpendicular to facing
  ctx.fillStyle=shirt; ctx.beginPath(); ctx.ellipse(0,0,0.27*s,0.47*s,0,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,0.7)'; ctx.lineWidth=1.5; ctx.stroke();
  ctx.fillStyle=shirt; ctx.beginPath(); ctx.ellipse(0.08*s,-0.42*s,0.13*s,0.09*s,0,0,Math.PI*2); ctx.ellipse(0.08*s,0.42*s,0.13*s,0.09*s,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
  if(kit.stripe && !isGK){ ctx.fillStyle=kit.stripe; ctx.fillRect(-0.26*s,-0.08*s,0.52*s,0.16*s); }
  // head
  ctx.fillStyle=SKIN[mp.p.id%SKIN.length]; ctx.beginPath(); ctx.arc(0.04*s,0,0.19*s,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=['#1a1410','#3b2a1a','#6b4a2a','#d8b56a','#111'][mp.p.id%5]; ctx.beginPath(); ctx.arc(-0.02*s,0,0.17*s,Math.PI*0.5,Math.PI*1.5); ctx.fill();
  ctx.restore();
  // number / name
  s=s0; if(s>11){ ctx.font=`bold ${Math.round(0.42*s)}px Segoe UI, Arial`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillText(mp.p.num||'', x+1, y-0.85*s+1); ctx.fillStyle='#fff'; ctx.fillText(mp.p.num||'', x, y-0.85*s); }
  if(M.cp===mp && M.user!==null){ ctx.font=`600 ${Math.round(0.45*s)}px Segoe UI, Arial`; ctx.fillStyle='#ffe14d'; ctx.textAlign='center'; ctx.fillText(mp.p.last, x, y+1.2*s);
    // stamina bar
    ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(x-0.6*s,y+1.55*s,1.2*s,0.14*s); ctx.fillStyle= mp.energy>0.5?'#5fe07a':mp.energy>0.3?'#ffcf3d':'#ff5a4d'; ctx.fillRect(x-0.6*s,y+1.55*s,1.2*s*mp.energy,0.14*s);
    if(M.charging){ ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillRect(x-1.0*s,y-1.6*s,2.0*s,0.22*s); const p=M.power; ctx.fillStyle= p>0.9?'#ff4d3d':'#ffd24d'; ctx.fillRect(x-1.0*s,y-1.6*s,2.0*s*p,0.22*s); }
  }
  if(mp.injured){ ctx.fillStyle='#ff5a4d'; ctx.font=`bold ${Math.round(0.5*s)}px Arial`; ctx.fillText('+', x+0.7*s, y-0.7*s); }
  if(mp.yellow>0){ ctx.fillStyle='#ffd02a'; ctx.fillRect(x+0.5*s,y-1.0*s,0.18*s,0.26*s); }
}
function drawHUD(M, ctx, W, H){
  const h=M.home, a=M.away;
  // scoreboard
  ctx.font='700 15px Segoe UI, Arial'; ctx.textBaseline='middle'; ctx.textAlign='left';
  const x0=14,y0=12; const bw=270;
  ctx.fillStyle='rgba(10,16,24,0.88)'; roundRect(ctx,x0,y0,bw,30,4); ctx.fill();
  ctx.fillStyle=h.kit.shirt; ctx.fillRect(x0,y0,5,30); ctx.fillStyle=a.kit.shirt; ctx.fillRect(x0+bw-5,y0,5,30);
  ctx.fillStyle='#fff'; ctx.fillText(h.short, x0+14, y0+15); ctx.textAlign='center'; ctx.fillStyle='#ffe14d'; ctx.fillText(`${h.score} - ${a.score}`, x0+bw/2-16, y0+15);
  ctx.textAlign='right'; ctx.fillStyle='#fff'; ctx.fillText(a.short, x0+bw-80, y0+15);
  ctx.fillStyle='#9fe3ff'; ctx.fillText(TR.Match.minuteStr(M), x0+bw-14, y0+15);
  if(M.state==='restart'&&M.restart){ const names={throw:'THROW-IN',corner:'CORNER',goalkick:'GOAL KICK',freekick:'FREE KICK',penalty:'PENALTY'}; const nm=names[M.restart.type]; if(nm){ ctx.textAlign='left'; ctx.font='700 12px Segoe UI'; ctx.fillStyle='rgba(10,16,24,0.85)'; roundRect(ctx,x0,y0+34,130,20,3); ctx.fill(); ctx.fillStyle='#ffe14d'; ctx.fillText(nm+' - '+M.teams[M.restart.side].short, x0+8, y0+44); } }
  // commentary ticker
  const last=M.comm.slice(-2);
  ctx.textAlign='left'; ctx.font='600 14px Segoe UI, Arial';
  const tw=Math.min(W-28, 640); const ty=H-38;
  ctx.fillStyle='rgba(10,16,24,0.82)'; roundRect(ctx,14,ty-22,tw,46,4); ctx.fill();
  last.forEach((c,i)=>{ ctx.fillStyle = i===last.length-1? (c.imp>=3?'#ffe14d':'#fff') : 'rgba(255,255,255,0.55)'; ctx.fillText(c.txt.slice(0,90), 24, ty-10+i*21 - (last.length===1?-10:0)); });
  // radar
  const rw=168, rh=rw*68/105, rx=W-rw-14, ry=H-rh-14;
  ctx.fillStyle='rgba(20,60,30,0.78)'; ctx.fillRect(rx,ry,rw,rh); ctx.strokeStyle='rgba(255,255,255,0.5)'; ctx.lineWidth=1; ctx.strokeRect(rx,ry,rw,rh);
  ctx.beginPath(); ctx.moveTo(rx+rw/2,ry); ctx.lineTo(rx+rw/2,ry+rh); ctx.stroke();
  ctx.strokeRect(rx, ry+rh*(13.84/68), rw*16.5/105, rh*40.32/68); ctx.strokeRect(rx+rw-rw*16.5/105, ry+rh*(13.84/68), rw*16.5/105, rh*40.32/68);
  for(const t of M.teams) for(const mp of TR.Match.active(t)){ ctx.fillStyle = mp===M.cp&&M.user!==null? '#ffe14d' : t.kit.shirt; ctx.beginPath(); ctx.arc(rx+mp.x/105*rw, ry+mp.y/68*rh, mp===M.cp?3.2:2.4, 0, Math.PI*2); ctx.fill(); ctx.strokeStyle='rgba(0,0,0,.6)'; ctx.stroke(); }
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(rx+M.ball.x/105*rw, ry+M.ball.y/68*rh, 2.2,0,Math.PI*2); ctx.fill();
  // flash
  if(M.flash){ const f=M.flash; const al=clamp(f.t,0,1); ctx.globalAlpha=al; ctx.textAlign='center';
    ctx.fillStyle='rgba(10,16,24,0.8)'; ctx.fillRect(0,H*0.36,W,74); ctx.fillStyle=f.col; ctx.fillRect(0,H*0.36,W,4); ctx.fillRect(0,H*0.36+70,W,4);
    ctx.font='900 38px Segoe UI, Arial'; ctx.fillStyle='#fff'; ctx.fillText(f.txt, W/2, H*0.36+30); ctx.font='600 15px Segoe UI'; ctx.fillStyle='#cfd8e3'; ctx.fillText(f.sub||'', W/2, H*0.36+58); ctx.globalAlpha=1; }
  if(M.restart && M.restart.ready && M.user===M.restart.side){ ctx.textAlign='center'; ctx.font='600 13px Segoe UI'; ctx.fillStyle='rgba(10,16,24,0.8)'; const msg = M.restart.type==='penalty'? 'Aim with W/S or Up/Down, hold SHOOT for power' : M.restart.type==='freekick'? 'Aim with direction keys: PASS, THROUGH, LOB, or hold SHOOT' : 'Aim with direction keys, then PASS / THROUGH / LOB'; const w=ctx.measureText(msg).width+24; roundRect(ctx,W/2-w/2,56,w,24,4); ctx.fill(); ctx.fillStyle='#ffe14d'; ctx.fillText(msg, W/2, 68); }
}
function roundRect(ctx,x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
TR.Render = { draw, Rn };
})();
