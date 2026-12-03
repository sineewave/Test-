'use strict';
// AquaWorld — 鱼形状库 + 颜色变异绘制
/* ============================================
   FISH SHAPE LIBRARY
   10种截然不同的体型，程序绘制占位
   替换为真实图片后自动切换（见 drawFish）
   ============================================ */

// Color helpers — HSL-based to preserve saturation
// Memoised: colours come from a small fixed palette, but these run per fish per frame.
const _hslCache = new Map();
function _hexToHsl(hex) {
  const hit=_hslCache.get(hex); if(hit) return hit;
  const res=_hexToHslRaw(hex);
  if(_hslCache.size<2000) _hslCache.set(hex,res);
  return res;
}
function _hexToHslRaw(hex) {
  const n=parseInt((hex||'#888888').replace(/[^0-9a-f]/gi,'').padStart(6,'8').slice(0,6),16);
  const r=(n>>16)/255, g=((n>>8)&0xff)/255, b=(n&0xff)/255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
  let h=0, s=0, l=(max+min)/2;
  if(d>0){
    s=l>0.5?d/(2-max-min):d/(max+min);
    switch(max){case r:h=((g-b)/d+(g<b?6:0))/6;break;case g:h=((b-r)/d+2)/6;break;default:h=((r-g)/d+4)/6;}
  }
  return [h*360, s*100, l*100];
}
function _hslToRgbStr(h,s,l) {
  h/=360; s/=100; l/=100;
  if(s===0){const v=Math.round(l*255);return `rgb(${v},${v},${v})`;}
  const q=l<0.5?l*(1+s):l+s-l*s, p=2*l-q;
  const hf=(t)=>{if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p;};
  return `rgb(${Math.round(hf(h+1/3)*255)},${Math.round(hf(h)*255)},${Math.round(hf(h-1/3)*255)})`;
}
const _shadeCache = new Map();
function _hexLighten(hex, amt) {
  const k='L'+hex+'|'+amt; let v=_shadeCache.get(k); if(v) return v;
  const [h,s,l]=_hexToHsl(hex);
  v=_hslToRgbStr(h, Math.min(100,s+10), Math.min(96,l+amt*0.55));
  if(_shadeCache.size<4000) _shadeCache.set(k,v);
  return v;
}
function _hexDarken(hex, amt) {
  const k='D'+hex+'|'+amt; let v=_shadeCache.get(k); if(v) return v;
  const [h,s,l]=_hexToHsl(hex);
  v=_hslToRgbStr(h, Math.min(100,s+5), Math.max(4,l-amt*0.55));
  if(_shadeCache.size<4000) _shadeCache.set(k,v);
  return v;
}
// Gentle radial gradient: subtle highlight → base color → mild shadow
const _bodyStopCache = new Map();
function _bodyGrad(ctx, hex, cx, cy, rx, ry) {
  let stops=_bodyStopCache.get(hex);
  if(!stops){
    const [h,s,l]=_hexToHsl(hex);
    stops=[_hslToRgbStr(h, Math.min(100,s+6), Math.min(88,l+16)), _hslToRgbStr(h, Math.min(100,s+8), Math.max(10,l-10))];
    if(_bodyStopCache.size<2000) _bodyStopCache.set(hex,stops);
  }
  const gr=ctx.createRadialGradient(cx-rx*0.22, cy-ry*0.26, ry*0.08, cx, cy, Math.max(rx,ry)*1.05);
  gr.addColorStop(0,    stops[0]);
  gr.addColorStop(0.55, hex);
  gr.addColorStop(1,    stops[1]);
  return gr;
}

// 共用小工具
function _glow(ctx, def, t) { /* no shadow on fish body — halo drawn separately outside fish */ }
function _noglow(ctx) { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
function _eye(ctx, ex, ey, r, col) {
  ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI*2);
  ctx.fillStyle='#fff'; ctx.shadowBlur=0; ctx.fill();
  ctx.beginPath(); ctx.arc(ex+r*0.18, ey+r*0.12, r*0.6, 0, Math.PI*2);
  ctx.fillStyle=col; ctx.fill();
  ctx.beginPath(); ctx.arc(ex+r*0.38, ey-r*0.22, r*0.22, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.88)'; ctx.fill();
}

/* 1. round — 金鱼：圆润身体 + 三叶飘尾 */
function _shapeRound(ctx, def, w, h, fish) {
  const wy = fish.wobble*3.5, bw=w*0.52, bh=h*0.6;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(bw*0.04, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,bw*0.04,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, wy-bh*0.1, bw*0.15, bh*0.1, -0.4, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  // 三叶飘尾
  const tw=fish.wobble*9; ctx.fillStyle=def.fin;
  [[bh*0.5,bh*0.65],[0,0],[-bh*0.5,-bh*0.65]].forEach(([ya,yb])=>{
    ctx.globalAlpha=0.78; ctx.beginPath();
    ctx.moveTo(-bw/2+4, wy+ya*0.18);
    ctx.bezierCurveTo(-bw*0.8, tw+ya*0.5, -bw*1.12, tw+ya*0.75, -bw*1.06, tw+ya*0.5);
    ctx.bezierCurveTo(-bw*0.92, tw+ya*0.25, -bw*0.72, tw+ya*0.1, -bw/2+4, wy-ya*0.12);
    ctx.fill();
  }); ctx.globalAlpha=1;
  // 背鳍
  ctx.beginPath(); ctx.moveTo(-bw*0.12, wy-bh/2);
  ctx.bezierCurveTo(bw*0.08, wy-bh*0.95, bw*0.32, wy-bh*0.9, bw*0.3, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.3, wy-bh*0.06, h*0.09, def.eye);
}

/* 2. oval — 标准椭圆（小丑鱼、蓝唐鱼） */
function _shapeOval(ctx, def, w, h, fish) {
  const wy=fish.wobble*4, bw=w*0.62, bh=h*0.52;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-bw*0.06, wy-bh*0.1, bw*0.16, bh*0.11, -0.4, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  const tw=fish.wobble*6; ctx.fillStyle=def.fin; ctx.globalAlpha=0.85;
  ctx.beginPath(); ctx.moveTo(-bw/2, wy);
  ctx.bezierCurveTo(-bw*0.72, tw-bh*0.5, -bw*1.04, tw-bh*0.5, -bw*0.97, tw);
  ctx.bezierCurveTo(-bw*1.04, tw+bh*0.5, -bw*0.72, tw+bh*0.5, -bw/2, wy);
  ctx.fill(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.06, wy-bh/2);
  ctx.bezierCurveTo(bw*0.12, wy-bh*0.9, bw*0.32, wy-bh*0.88, bw*0.32, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.26, wy-bh*0.07, h*0.09, def.eye);
}

/* 3. flat — 鲳鱼：宽扁如圆盘，银色光泽 */
function _shapeFlat(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, bw=w*0.70, bh=h*0.38;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=def.body; ctx.fill();
  // 银色渐变光泽
  const sg=ctx.createLinearGradient(-bw/2, wy-bh/2, bw/2, wy+bh/2);
  sg.addColorStop(0,'rgba(255,255,255,0.52)'); sg.addColorStop(0.5,'rgba(255,255,255,0.08)'); sg.addColorStop(1,'rgba(255,255,255,0.28)');
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2); ctx.fillStyle=sg; ctx.fill();
  const tw=fish.wobble*4; ctx.fillStyle=def.fin; ctx.globalAlpha=0.78;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw/2, wy+s*bh*0.08);
    ctx.bezierCurveTo(-bw*0.76, tw+s*bh*0.52, -bw*0.92, tw+s*bh*0.58, -bw*0.9, tw+s*bh*0.1);
    ctx.bezierCurveTo(-bw*0.76, tw, -bw*0.62, tw, -bw/2, wy-s*bh*0.04);
    ctx.fill();
  }); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(0, wy-bh/2);
  ctx.bezierCurveTo(bw*0.12, wy-bh*0.65, bw*0.2, wy-bh*0.62, bw*0.15, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.6; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.28, wy, h*0.09, def.eye);
}

/* 4. tall — 神仙鱼：高挑菱形 + 超长拖尾丝 */
function _shapeTall(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, bw=w*0.42, bh=h*0.80;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath();
  ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh*0.42, bw*0.05, wy-bh/2, -bw*0.08, wy-bh/2);
  ctx.bezierCurveTo(-bw/2, wy-bh/2, -bw/2, wy, -bw/2, wy);
  ctx.bezierCurveTo(-bw/2, wy, -bw/2, wy+bh/2, -bw*0.08, wy+bh/2);
  ctx.bezierCurveTo(bw*0.05, wy+bh/2, bw/2, wy+bh*0.42, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(bw*0.06, wy-bh*0.14, bw*0.12, bh*0.17, 0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  // 尾巴
  const tw=fish.wobble*5; ctx.fillStyle=def.fin; ctx.globalAlpha=0.8;
  ctx.beginPath(); ctx.moveTo(-bw/2, wy);
  ctx.bezierCurveTo(-bw*0.82, tw-bh*0.22, -bw*0.97, tw-bh*0.22, -bw*0.92, tw);
  ctx.bezierCurveTo(-bw*0.97, tw+bh*0.22, -bw*0.82, tw+bh*0.22, -bw/2, wy);
  ctx.fill(); ctx.globalAlpha=1;
  // 长拖丝
  const sv=fish.wobble*10; ctx.lineWidth=2;
  [[-bw*0.04, bh/2, -bw*0.5, h*0.62],[ bw*0.1, bh/2, -bw*0.44, h*0.64]].forEach(([ox,oy,ex,ey])=>{
    ctx.beginPath(); ctx.moveTo(ox, wy+oy);
    ctx.bezierCurveTo(-bw*0.2, wy+oy+sv*2, -bw*0.38, wy+oy+sv*3, ex, wy+ey+sv*4);
    ctx.strokeStyle=def.fin; ctx.globalAlpha=0.65; ctx.stroke();
  }); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.04, wy-bh/2);
  ctx.bezierCurveTo(bw*0.06, wy-bh*0.9, bw*0.26, wy-bh*0.88, bw*0.26, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.3, wy-bh*0.14, h*0.075, def.eye);
}

/* 5. disc — 七彩神仙：近正圆 + 同心圆纹 + 大背腹鳍 */
function _shapeDisc(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, r=Math.min(w,h)*0.42;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.arc(0, wy, r, 0, Math.PI*2); ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,r,r); ctx.fill();
  // 同心圆波纹（七彩神仙特征）
  for (let i=1; i<=5; i++) {
    ctx.beginPath(); ctx.arc(0, wy, r*(0.22+i*0.14), 0, Math.PI*2);
    ctx.strokeStyle=def.fin; ctx.lineWidth=2; ctx.globalAlpha=0.22; ctx.stroke();
  } ctx.globalAlpha=1;
  ctx.beginPath(); ctx.arc(-r*0.2, wy-r*0.25, r*0.22, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  // 尾
  const tw=fish.wobble*4; ctx.fillStyle=def.fin; ctx.globalAlpha=0.8;
  ctx.beginPath(); ctx.moveTo(-r*0.86, wy-r*0.24);
  ctx.bezierCurveTo(-r*1.22, tw-r*0.42, -r*1.32, tw, -r*1.26, tw);
  ctx.bezierCurveTo(-r*1.32, tw, -r*1.22, tw+r*0.42, -r*0.86, wy+r*0.24);
  ctx.fill(); ctx.globalAlpha=1;
  // 大背鳍 & 腹鳍
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-r*0.55, wy+s*r*0.8);
    ctx.bezierCurveTo(-r*0.18, wy+s*r*1.38, r*0.42, wy+s*r*1.32, r*0.6, wy+s*r*0.8);
    ctx.lineTo(r*0.68, wy+s*r*0.74);
    ctx.arc(0, wy, r, s>0?Math.PI*0.62:-Math.PI*0.62, s>0?Math.PI*0.28:-Math.PI*0.28, s>0);
    ctx.fillStyle=def.fin; ctx.globalAlpha=0.62; ctx.fill(); ctx.globalAlpha=1;
  });
  _noglow(ctx); _eye(ctx, r*0.52, wy-r*0.18, h*0.095, def.eye);
}

/* 6. betta — 斗鱼：椭圆体 + 彩带长尾射线 */
function _shapeBetta(ctx, def, w, h, fish) {
  const wy=fish.wobble*3, bw=w*0.48, bh=h*0.46;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(bw*0.04, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, wy-bh*0.1, bw*0.14, bh*0.1, -0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  // 长尾彩带射线
  for (let ray=-3; ray<=3; ray++) {
    const spread=ray*bh*0.24, tw=fish.wobble*11;
    ctx.beginPath(); ctx.moveTo(-bw/2, wy);
    ctx.bezierCurveTo(-bw*1.0, tw+spread*0.38, -bw*1.6, tw+spread*0.7, -bw*2.1, tw+spread);
    ctx.strokeStyle=def.fin; ctx.lineWidth=1.6; ctx.globalAlpha=0.5+Math.abs(ray)*0.04; ctx.stroke();
  } ctx.globalAlpha=1;
  // 腹鳍彩带
  ctx.beginPath(); ctx.moveTo(bw*0.1, wy+bh/2);
  ctx.bezierCurveTo(-bw*0.18, wy+bh*0.82, -bw*0.68, wy+bh*0.95+fish.wobble*9, -bw*1.2, wy+bh*0.65+fish.wobble*7);
  ctx.strokeStyle=def.fin; ctx.lineWidth=5.5; ctx.globalAlpha=0.38; ctx.stroke(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.04, wy-bh/2);
  ctx.bezierCurveTo(bw*0.1, wy-bh*0.94, bw*0.3, wy-bh*0.9, bw*0.28, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.75; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.28, wy-bh*0.06, h*0.09, def.eye);
}

/* 7. butterfly — 蝴蝶鱼：圆体 + 竖条纹眼带 */
function _shapeButterfly(ctx, def, w, h, fish) {
  const wy=fish.wobble*2.5, bw=w*0.56, bh=h*0.70;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2); ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 黑色眼带（特征性竖纹）
  ctx.beginPath(); ctx.ellipse(bw*0.22, wy, bw*0.095, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  // 尾部细纹
  ctx.beginPath(); ctx.ellipse(-bw*0.22, wy, bw*0.055, bh*0.44, 0, 0, Math.PI*2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.38; ctx.fill(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.ellipse(-bw*0.06, wy-bh*0.12, bw*0.14, bh*0.1, -0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  const tw=fish.wobble*5; ctx.fillStyle=def.fin; ctx.globalAlpha=0.78;
  ctx.beginPath(); ctx.moveTo(-bw/2, wy-bh*0.1);
  ctx.bezierCurveTo(-bw*0.82, tw-bh*0.42, -bw*1.02, tw, -bw*0.97, tw);
  ctx.bezierCurveTo(-bw*1.02, tw, -bw*0.82, tw+bh*0.42, -bw/2, wy+bh*0.1);
  ctx.fill(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.14, wy-bh/2);
  ctx.bezierCurveTo(bw*0.06, wy-bh*0.94, bw*0.28, wy-bh*0.92, bw*0.28, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.24, wy-bh*0.08, h*0.085, def.eye);
}

/* 8. koi — 锦鲤：修长鲤鱼体 + 花斑纹 + 胡须 */
function _shapeKoi(ctx, def, w, h, fish) {
  const wy=fish.wobble*4, bw=w*0.74, bh=h*0.44;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh/2, bw*0.1, wy-bh/2, -bw*0.52, wy-bh*0.38);
  ctx.bezierCurveTo(-bw*0.74, wy-bh*0.26, -bw*0.8, wy, -bw*0.8, wy);
  ctx.bezierCurveTo(-bw*0.8, wy, -bw*0.74, wy+bh*0.26, -bw*0.52, wy+bh*0.38);
  ctx.bezierCurveTo(bw*0.1, wy+bh/2, bw/2, wy+bh/2, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 花斑纹
  [[-bw*0.08, wy-bh*0.14, bw*0.22, bh*0.22, 0.5],
   [bw*0.22, wy+bh*0.1, bw*0.15, bh*0.18, -0.3]].forEach(([ex,ey,ew,eh,ang])=>{
    ctx.beginPath(); ctx.ellipse(ex, ey, ew, eh, ang, 0, Math.PI*2);
    ctx.fillStyle=def.fin; ctx.globalAlpha=0.48; ctx.fill(); ctx.globalAlpha=1;
  });
  ctx.beginPath(); ctx.ellipse(bw*0.1, wy-bh*0.12, bw*0.2, bh*0.13, -0.2, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.08)'; ctx.fill();
  // 尾（分叉）
  const tw=fish.wobble*8; ctx.fillStyle=def.fin; ctx.globalAlpha=0.8;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw*0.8, wy);
    ctx.bezierCurveTo(-bw*0.96, tw+s*bh*0.46, -bw*1.16, tw+s*bh*0.46, -bw*1.1, tw+s*bh*0.06);
    ctx.bezierCurveTo(-bw*0.96, tw+s*bh*0.1, -bw*0.86, tw, -bw*0.8, wy); ctx.fill();
  }); ctx.globalAlpha=1;
  // 胡须（点状）
  ctx.fillStyle='rgba(200,180,150,0.85)';
  [[bw*0.44,bh*0.2],[bw*0.47,-bh*0.2]].forEach(([ox,oy])=>{
    ctx.beginPath(); ctx.arc(ox, wy+oy, 1.8, 0, Math.PI*2); ctx.fill();
  });
  ctx.beginPath(); ctx.moveTo(-bw*0.14, wy-bh/2);
  ctx.bezierCurveTo(bw*0.06, wy-bh*0.84, bw*0.36, wy-bh*0.82, bw*0.35, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.35, wy-bh*0.08, h*0.09, def.eye);
}

/* 9. eel — 海鳗：S形蛇行长体（背脊和花纹贴合切线垂线） */
function _shapeEel(ctx, def, w, h, fish) {
  _glow(ctx, def, fish.glowPulse);
  const thick=h*0.42, N=10, pts=[];
  for(let i=0;i<=N;i++){
    const t=i/N, phase=t*Math.PI*1.6+fish.wobblePhase;
    pts.push({ x:w/2-t*w, y:Math.sin(phase)*(h*0.32+t*h*0.32) });
  }
  // 每个点的切线 + 垂线方向（向"背侧"偏移用）
  const tang=pts.map((_,i)=>{
    const p=pts[Math.max(0,i-1)], n=pts[Math.min(pts.length-1,i+1)];
    const tx=n.x-p.x, ty=n.y-p.y, len=Math.sqrt(tx*tx+ty*ty)||1;
    return { px:-ty/len, py:tx/len }; // 法线，指向曲线"上方"
  });
  // 背脊偏移点
  const offset=(off)=>pts.map((p,i)=>({ x:p.x+tang[i].px*off, y:p.y+tang[i].py*off }));
  const drawCurve=(pts2)=>{
    ctx.beginPath(); ctx.moveTo(pts2[0].x,pts2[0].y);
    for(let i=1;i<pts2.length;i++){
      const mx=(pts2[i-1].x+pts2[i].x)/2, my=(pts2[i-1].y+pts2[i].y)/2;
      ctx.quadraticCurveTo(pts2[i-1].x,pts2[i-1].y,mx,my);
    }
  };
  // 身体
  drawCurve(pts);
  ctx.strokeStyle=def.body; ctx.lineWidth=thick; ctx.lineCap='round'; ctx.stroke();
  // 背脊纹（法线偏移，贴合 S 形）
  drawCurve(offset(thick*0.28));
  ctx.strokeStyle=def.fin; ctx.lineWidth=thick*0.30; ctx.globalAlpha=0.68; ctx.stroke(); ctx.globalAlpha=1;
  // 腹侧浅色纹（法线反向偏移）
  drawCurve(offset(-thick*0.22));
  ctx.strokeStyle='rgba(255,255,255,0.10)'; ctx.lineWidth=thick*0.26; ctx.stroke();
  // 光泽高光（法线偏移，较小）
  drawCurve(offset(thick*0.10));
  ctx.strokeStyle='rgba(255,255,255,0.16)'; ctx.lineWidth=thick*0.22; ctx.stroke();
  // 鳞片纹：沿脊椎每隔一段，画一个随切线角度旋转的椭圆
  ctx.save();
  for(let i=1;i<pts.length-1;i+=2){
    const p=pts[i], tg=tang[i];
    const angle=Math.atan2(tg.py, tg.px)+Math.PI/2; // 切线方向角
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(angle);
    ctx.globalAlpha=0.13; ctx.fillStyle=def.fin;
    ctx.beginPath(); ctx.ellipse(0,0,thick*0.20,thick*0.38,0,0,Math.PI*2);
    ctx.fill(); ctx.globalAlpha=1;
    ctx.restore();
  }
  ctx.restore();
  _noglow(ctx);
  _eye(ctx, pts[0].x-thick*0.12, pts[0].y-thick*0.1, thick*0.28, def.eye);
  ctx.beginPath(); ctx.arc(pts[0].x+thick*0.18, pts[0].y, thick*0.18, Math.PI*0.18, Math.PI*0.82);
  ctx.strokeStyle=def.eye; ctx.lineWidth=1.6; ctx.stroke();
}

/* 10. torpedo — 鲨鱼：流线型 + 新月尾 + 三角背鳍 */
function _shapeTorpedo(ctx, def, w, h, fish) {
  const wy=fish.wobble*3, bw=w*0.74, bh=h*0.42;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh/2, 0, wy-bh/2, -bw*0.52, wy-bh*0.28);
  ctx.bezierCurveTo(-bw*0.76, wy-bh*0.16, -bw*0.82, wy, -bw*0.82, wy);
  ctx.bezierCurveTo(-bw*0.82, wy, -bw*0.76, wy+bh*0.16, -bw*0.52, wy+bh*0.28);
  ctx.bezierCurveTo(0, wy+bh/2, bw/2, wy+bh/2, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 腹部浅色
  ctx.beginPath(); ctx.moveTo(bw*0.3, wy+bh*0.06);
  ctx.bezierCurveTo(0, wy+bh*0.5, -bw*0.4, wy+bh*0.42, -bw*0.66, wy+bh*0.2);
  ctx.bezierCurveTo(-bw*0.55, wy+bh*0.1, 0, wy+bh*0.08, bw*0.3, wy+bh*0.06);
  ctx.fillStyle='rgba(255,255,255,0.3)'; ctx.fill();
  // 新月形尾
  const tw=fish.wobble*7; ctx.fillStyle=def.fin; ctx.globalAlpha=0.86;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw*0.82, wy+s*bh*0.04);
    ctx.bezierCurveTo(-bw*0.96, tw+s*bh*0.62, -bw*1.2, tw+s*bh*0.54, -bw*1.12, tw);
    ctx.bezierCurveTo(-bw*1.06, tw-s*bh*0.1, -bw*0.9, tw, -bw*0.82, wy-s*bh*0.04);
    ctx.fill();
  }); ctx.globalAlpha=1;
  // 三角背鳍
  ctx.beginPath(); ctx.moveTo(0, wy-bh/2);
  ctx.lineTo(-bw*0.18, wy-bh*0.92); ctx.lineTo(-bw*0.36, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.86; ctx.fill(); ctx.globalAlpha=1;
  // 胸鳍
  ctx.beginPath(); ctx.moveTo(bw*0.1, wy);
  ctx.bezierCurveTo(0, wy+bh*0.36, -bw*0.2, wy+bh*0.56, -bw*0.3, wy+bh*0.46);
  ctx.bezierCurveTo(-bw*0.2, wy+bh*0.3, 0, wy+bh*0.2, bw*0.1, wy);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.33, wy-bh*0.1, h*0.09, def.eye);
}

/* 11. parrot — 血鹦鹉：圆滚身体 + 前突喙 */
function _shapeParrot(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, bw=w*0.58, bh=h*0.65;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(bw*0.02, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,bw*0.02,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-bw*0.06, wy-bh*0.12, bw*0.16, bh*0.12, -0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  // 小嘴（血鹦鹉特征）
  ctx.beginPath();
  ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw*0.62, wy-bh*0.05, bw*0.68, wy-bh*0.01, bw*0.66, wy+bh*0.04);
  ctx.bezierCurveTo(bw*0.62, wy+bh*0.08, bw/2, wy+bh*0.04, bw/2, wy);
  ctx.fillStyle=def.eye; ctx.globalAlpha=0.65; ctx.fill(); ctx.globalAlpha=1;
  // 圆扇形尾
  const tw=fish.wobble*5; ctx.fillStyle=def.fin; ctx.globalAlpha=0.82;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw/2, wy+s*bh*0.1);
    ctx.bezierCurveTo(-bw*0.72, tw+s*bh*0.42, -bw*0.9, tw+s*bh*0.38, -bw*0.86, tw);
    ctx.bezierCurveTo(-bw*0.9, tw-s*bh*0.1, -bw*0.72, tw, -bw/2, wy-s*bh*0.06);
    ctx.fill();
  }); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.08, wy-bh/2);
  ctx.bezierCurveTo(bw*0.08, wy-bh*0.9, bw*0.28, wy-bh*0.87, bw*0.26, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.26, wy-bh*0.08, h*0.09, def.eye);
}

/* 12. arowana — 红龙鱼：修长刀形体 + 大鳞片纹 */
function _shapeArowana(ctx, def, w, h, fish) {
  const wy=fish.wobble*5, bw=w*0.82, bh=h*0.28;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath();
  ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh/2, bw*0.3, wy-bh/2, -bw*0.6, wy-bh*0.36);
  ctx.bezierCurveTo(-bw*0.82, wy-bh*0.2, -bw*0.88, wy, -bw*0.88, wy);
  ctx.bezierCurveTo(-bw*0.88, wy, -bw*0.82, wy+bh*0.2, -bw*0.6, wy+bh*0.36);
  ctx.bezierCurveTo(bw*0.3, wy+bh/2, bw/2, wy+bh/2, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 大鳞片竖纹
  ctx.strokeStyle='rgba(255,200,150,0.22)'; ctx.lineWidth=1.2;
  for (let i=0; i<7; i++) {
    const sx=bw*0.34-i*(bw*0.17);
    ctx.beginPath(); ctx.moveTo(sx, wy-bh*0.38); ctx.lineTo(sx, wy+bh*0.38);
    ctx.globalAlpha=0.35; ctx.stroke();
  } ctx.globalAlpha=1;
  // 长背鳍
  ctx.beginPath(); ctx.moveTo(-bw*0.28, wy-bh/2);
  ctx.bezierCurveTo(-bw*0.08, wy-bh*0.96, bw*0.28, wy-bh*0.9, bw*0.38, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  // 长臀鳍
  ctx.beginPath(); ctx.moveTo(-bw*0.28, wy+bh/2);
  ctx.bezierCurveTo(-bw*0.08, wy+bh*0.94, bw*0.18, wy+bh*0.88, bw*0.28, wy+bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.65; ctx.fill(); ctx.globalAlpha=1;
  // 扇形尾
  const tw=fish.wobble*9; ctx.fillStyle=def.fin; ctx.globalAlpha=0.84;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw*0.88, wy);
    ctx.bezierCurveTo(-bw*1.02, tw+s*bh*0.5, -bw*1.18, tw+s*bh*0.46, -bw*1.12, tw);
    ctx.bezierCurveTo(-bw*1.06, tw-s*bh*0.1, -bw*0.94, tw, -bw*0.88, wy);
    ctx.fill();
  }); ctx.globalAlpha=1;
  // 须 (龙鱼特征)
  ctx.strokeStyle='rgba(255,220,100,0.7)'; ctx.lineWidth=1.4;
  [[bh*0.12],[-bh*0.08]].forEach(([oy])=>{
    ctx.beginPath(); ctx.moveTo(bw/2, wy+oy);
    ctx.lineTo(bw*0.66, wy+oy+bh*0.06);
    ctx.globalAlpha=0.7; ctx.stroke();
  }); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.4, wy-bh*0.08, h*0.11, def.eye);
}

/* 13. mola — 翻车鱼：正圆体 + 退化小尾 + 高窄背腹鳍 */
function _shapeMola(ctx, def, w, h, fish) {
  const wy=fish.wobble*1.2, r=Math.min(w,h)*0.44;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.arc(0, wy, r, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,r,r); ctx.fill();
  // 光泽
  ctx.beginPath(); ctx.arc(-r*0.22, wy-r*0.28, r*0.25, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  // 皮肤纹理（弧线）
  for (let i=1; i<=4; i++) {
    ctx.beginPath();
    ctx.arc(r*0.08, wy, r*(0.28+i*0.16), -Math.PI*0.46, Math.PI*0.46);
    ctx.strokeStyle='rgba(255,255,255,0.07)'; ctx.lineWidth=2; ctx.stroke();
  }
  // 退化小尾（clavus）
  const tw=fish.wobble*3; ctx.fillStyle=def.fin; ctx.globalAlpha=0.72;
  ctx.beginPath(); ctx.moveTo(-r*0.86, wy-r*0.18);
  ctx.bezierCurveTo(-r*1.0, tw-r*0.22, -r*1.08, tw, -r*1.04, tw);
  ctx.bezierCurveTo(-r*1.08, tw, -r*1.0, tw+r*0.22, -r*0.86, wy+r*0.18);
  ctx.fill(); ctx.globalAlpha=1;
  // 高窄背鳍
  ctx.beginPath();
  ctx.moveTo(-r*0.06, wy-r*0.9);
  ctx.bezierCurveTo(-r*0.14, wy-r*1.3, r*0.14, wy-r*1.32, r*0.16, wy-r*0.9);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.78; ctx.fill(); ctx.globalAlpha=1;
  // 高窄腹鳍
  ctx.beginPath();
  ctx.moveTo(-r*0.06, wy+r*0.9);
  ctx.bezierCurveTo(-r*0.14, wy+r*1.3, r*0.14, wy+r*1.32, r*0.16, wy+r*0.9);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.75; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, r*0.5, wy-r*0.16, h*0.085, def.eye);
}

/* 13. ray — 蝠鲼：宽扁菱形双翼，细长尾 */
function _shapeRay(ctx, def, w, h, fish) {
  const wy=fish.wobble*3, bw=w*0.52, bh=h*0.5;
  _glow(ctx, def, fish.glowPulse);
  // 翼身
  ctx.beginPath();
  ctx.moveTo(bw*0.9, wy);
  ctx.bezierCurveTo(bw*0.5, wy-bh, -bw*0.7, wy-bh*0.6, -bw*0.7, wy);
  ctx.bezierCurveTo(-bw*0.7, wy+bh*0.6, bw*0.5, wy+bh, bw*0.9, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 腹部浅色
  ctx.beginPath(); ctx.ellipse(0, wy, bw*0.35, bh*0.35, 0, 0, Math.PI*2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.35; ctx.fill(); ctx.globalAlpha=1;
  // 尾
  ctx.beginPath();
  ctx.moveTo(-bw*0.7, wy-h*0.06); ctx.lineTo(-bw*1.08, wy); ctx.lineTo(-bw*0.7, wy+h*0.06);
  ctx.fillStyle=def.body; ctx.fill();
  _noglow(ctx); _eye(ctx, bw*0.55, wy-bh*0.18, h*0.07, def.eye);
}

/* 14. slug — 海参：厚实圆柱体，两端圆钝 */
function _shapeSlug(ctx, def, w, h, fish) {
  const wy=fish.wobble*1.5, bw=w*0.52, bh=h*0.55;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 背部疣突
  for(let i=0;i<5;i++){
    const px=-bw*0.35+i*bw*0.17, py=wy-bh*0.42;
    ctx.beginPath(); ctx.ellipse(px, py, bw*0.05, bh*0.1, 0, 0, Math.PI*2);
    ctx.fillStyle=def.fin; ctx.globalAlpha=0.65; ctx.fill();
  }
  ctx.globalAlpha=1; _noglow(ctx);
}

/* 15. seahorse — 草海马：S形身体，垂直姿态，管状吻 */
function _shapeSeahorse(ctx, def, w, h, fish) {
  const wy=0, bw=w*0.55, bh=h*0.5, wob=fish.wobble*4;
  _glow(ctx, def, fish.glowPulse);
  // 头部
  ctx.beginPath(); ctx.ellipse(bw*0.15, -bh*0.7+wy, bw*0.38, bh*0.28, -0.3, 0, Math.PI*2);
  ctx.fillStyle=def.body; ctx.fill();
  // 吻管
  ctx.beginPath();
  ctx.moveTo(bw*0.28, -bh*0.82+wy); ctx.lineTo(bw*0.72, -bh*0.9+wy);
  ctx.lineTo(bw*0.72, -bh*0.76+wy); ctx.lineTo(bw*0.28, -bh*0.72+wy);
  ctx.fillStyle=def.body; ctx.fill();
  // 躯干
  ctx.beginPath();
  ctx.moveTo(-bw*0.28, -bh*0.3+wy);
  ctx.bezierCurveTo(-bw*0.55, bh*0.1+wy+wob, bw*0.55, bh*0.15+wy+wob, bw*0.28, bh*0.4+wy);
  ctx.bezierCurveTo(bw*0.5, bh*0.48+wy, bw*0.42, bh*0.58+wy, 0, bh*0.52+wy);
  ctx.bezierCurveTo(-bw*0.48, bh*0.46+wy, -bw*0.5, bh*0.18+wy, -bw*0.28, -bh*0.3+wy);
  ctx.fillStyle=def.body; ctx.fill();
  // 背鳍
  ctx.beginPath();
  ctx.moveTo(-bw*0.12, -bh*0.1+wy);
  ctx.bezierCurveTo(-bw*0.42, -bh*0.28+wy, -bw*0.5, -bh*0.18+wy, -bw*0.32, -bh*0.05+wy);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.18, -bh*0.76+wy, h*0.055, def.eye);
}

const FISH_SHAPES_V1 = {
  round: _shapeRound, oval: _shapeOval, flat: _shapeFlat,
  tall: _shapeTall, disc: _shapeDisc, betta: _shapeBetta,
  butterfly: _shapeButterfly, koi: _shapeKoi, eel: _shapeEel, torpedo: _shapeTorpedo,
  parrot: _shapeParrot, arowana: _shapeArowana, mola: _shapeMola,
  ray: _shapeRay, slug: _shapeSlug, seahorse: _shapeSeahorse,
};

/* ============================================
   COLOR VARIANT SYSTEM  (花纹变异系统)
   ============================================ */
// 各变异在不同稀有度下的权重
const _CV_WEIGHTS = {
  normal:     { common:68, uncommon:48, rare:28, legendary:8  },
  stripe:     { common:12, uncommon:14, rare:10, legendary:8  },
  spot:       { common:10, uncommon:12, rare:10, legendary:8  },
  albino:     { common:4,  uncommon:8,  rare:10, legendary:9  },
  melanistic: { common:4,  uncommon:8,  rare:10, legendary:9  },
  gradient:   { common:1,  uncommon:5,  rare:9,  legendary:10 },
  sparkle:    { common:1,  uncommon:3,  rare:9,  legendary:12 },
  iridescent: { common:0,  uncommon:2,  rare:8,  legendary:17 },
  skeleton:   { common:0,  uncommon:0,  rare:6,  legendary:19 },
};

const COLOR_VARIANT_LABELS = {
  normal:'普通', stripe:'条纹', spot:'斑点', albino:'白化', melanistic:'黑化',
  gradient:'渐变', sparkle:'闪光', iridescent:'虹彩', skeleton:'透骨',
};

const VARIANT_DOT_COLORS = {
  normal:'#aaaaaa', stripe:'#5bc0de', spot:'#f4a261', albino:'#f0f0f0', melanistic:'#6b6b6b',
  gradient:'#c084fc', sparkle:'#ffd700', iridescent:'#06d6a0', skeleton:'#b0d8f0',
};

function getVariantsForRarity(rarity) {
  return Object.entries(_CV_WEIGHTS).filter(([,v])=>v[rarity]>0).map(([k])=>k);
}

const COLOR_VARIANT_PRICE_MULT = {
  normal:1.0, stripe:1.2, spot:1.2, albino:1.5, melanistic:1.5,
  gradient:1.7, sparkle:2.0, iridescent:2.6, skeleton:3.8,
};

function assignColorVariant(rarity) {
  const pool = Object.entries(_CV_WEIGHTS).map(([k,v])=>({k, w:v[rarity]||0}));
  const total = pool.reduce((s,x)=>s+x.w, 0);
  let r = Math.random()*total;
  for (const {k,w} of pool) { r-=w; if(r<=0) return k; }
  return 'normal';
}

// 繁育花色遗传：60%继承其中一个亲本，25%继承另一个，15%突变
function breedColorVariant(fishA, fishB, resultTypeId) {
  const vA=fishA.colorVariant||'normal', vB=fishB.colorVariant||'normal';
  const r=Math.random();
  if(r<0.45) return vA;           // inherit dominant parent
  if(r<0.70) return vB;           // inherit other parent
  if(r<0.85){                     // blend: pick rarer of the two
    const order=['normal','stripe','spot','albino','melanistic','gradient','sparkle','iridescent','skeleton'];
    return order.indexOf(vA)>order.indexOf(vB)?vA:vB;
  }
  // mutation: completely random for result fish's rarity
  const def=FISH_TYPES[resultTypeId];
  return def?assignColorVariant(def.rarity):'normal';
}

/* Fish 2.0: every FISH_SHAPES entry now renders the procedural Fish 2.0 model (colour variant baked in),
   so existing callers (thumbs, portraits, bubbles) upgrade without changes. v1 shapes stay in FISH_SHAPES_V1
   as a fallback when fish2.js/species2.js are not loaded. */
function _f2Shape(ctx, def, w, h, fish) {
  if (typeof _drawFish2Static === 'function' && typeof Fish2 !== 'undefined' && typeof Fish2Genes !== 'undefined') return _drawFish2Static(ctx, def, fish || {});
  return (FISH_SHAPES_V1[def.shape] || _shapeOval)(ctx, def, w, h, fish);
}
const FISH_SHAPES = {};
for (const k of Object.keys(FISH_SHAPES_V1)) FISH_SHAPES[k] = _f2Shape;

// Variant overlay is baked into Fish 2.0 textures; it is only still drawn over v1 shapes / image assets.
function drawColorVariantOverlay(ctx, fish, w, h) {
  if (typeof Fish2 !== 'undefined' && typeof Fish2Genes !== 'undefined' && typeof imgReady === 'function') {
    const id = fish.type ?? fish.def?.id;
    if (!imgReady(ASSETS.fish[`fish_${id}`])) return;
  }
  _drawColorVariantOverlayV1(ctx, fish, w, h);
}
function _drawColorVariantOverlayV1(ctx, fish, w, h) {
  const v = fish.colorVariant;
  if (!v || v==='normal') return;
  // Per-shape body ellipse [rx, ry, x-center-offset]
  const sh = fish.def.shape;
  const S = {
    round:    [w*0.26, h*0.30,  w*0.02],
    oval:     [w*0.31, h*0.26,  0     ],
    flat:     [w*0.35, h*0.19,  0     ],
    tall:     [w*0.21, h*0.40,  0     ],
    disc:     [Math.min(w,h)*0.41, Math.min(w,h)*0.41, 0],
    betta:    [w*0.24, h*0.23,  w*0.02],
    butterfly:[w*0.28, h*0.35,  0     ],
    koi:      [w*0.30, h*0.22, -w*0.08],
    eel:      [w*0.44, h*0.18,  0     ],
    torpedo:  [w*0.37, h*0.21,  0     ],
    parrot:   [w*0.29, h*0.32,  w*0.01],
    arowana:  [w*0.38, h*0.14, -w*0.10],
    mola:     [Math.min(w,h)*0.44, Math.min(w,h)*0.44, 0],
  };
  const [rx, ry, cx] = S[sh] || [w*0.29, h*0.26, 0];
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, 0, rx, ry, 0, 0, Math.PI*2); ctx.clip();
  switch(v) {
    case 'stripe':
      ctx.strokeStyle='rgba(0,0,0,0.22)'; ctx.lineWidth=ry*0.24;
      for(let x=cx-rx; x<cx+rx; x+=ry*0.44){
        ctx.beginPath(); ctx.moveTo(x,-ry); ctx.lineTo(x,ry); ctx.stroke();
      }
      break;
    case 'spot':
      [[cx,-ry*0.46,ry*0.3],[cx-rx*0.36,ry*0.28,ry*0.22],[cx+rx*0.28,ry*0.32,ry*0.18]].forEach(([sx,sy,sr])=>{
        ctx.beginPath(); ctx.arc(sx,sy,sr,0,Math.PI*2); ctx.fillStyle='rgba(0,0,0,0.2)'; ctx.fill();
      });
      break;
    case 'albino':
      ctx.fillStyle='rgba(255,230,230,0.36)';
      ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    case 'melanistic':
      ctx.fillStyle='rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    case 'gradient': {
      const gr=ctx.createLinearGradient(cx-rx,0,cx+rx,0);
      gr.addColorStop(0,'rgba(255,80,80,0.28)'); gr.addColorStop(0.5,'rgba(80,255,80,0.2)'); gr.addColorStop(1,'rgba(80,80,255,0.28)');
      ctx.fillStyle=gr; ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    }
    case 'sparkle': {
      // Deterministic twinkle: dot layout seeded by fish id, alpha driven by sin(time).
      const seed=(fish.id||0)*7.13+(fish.type||0)*1.7;
      const tt=performance.now()/1000;
      const rnd=k=>{ const x=Math.sin(seed*12.9898+k*78.233)*43758.5453; return x-Math.floor(x); };
      ctx.fillStyle='rgb(255,255,180)';
      for(let i=0;i<10;i++){
        const a=(i/10)*Math.PI*2+rnd(i)*0.5, sr=(0.3+rnd(i+20)*0.4)*rx;
        const tw=0.5+0.5*Math.sin(tt*(2.2+rnd(i+40)*1.6)+rnd(i+60)*6.283);
        ctx.globalAlpha=0.15+0.75*tw;
        ctx.beginPath(); ctx.arc(cx+Math.cos(a)*sr, Math.sin(a)*sr*(ry/rx), (1.1+rnd(i+80)*0.8)*(0.7+0.5*tw), 0, Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha=1;
      break;
    }
    case 'iridescent': {
      const ir=ctx.createLinearGradient(cx-rx,-ry,cx+rx,ry);
      ir.addColorStop(0,'rgba(255,140,200,0.26)'); ir.addColorStop(0.33,'rgba(140,255,200,0.26)');
      ir.addColorStop(0.66,'rgba(140,180,255,0.26)'); ir.addColorStop(1,'rgba(255,210,140,0.26)');
      ctx.fillStyle=ir; ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    }
    case 'skeleton':
      ctx.strokeStyle='rgba(255,255,255,0.48)'; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(cx-rx*0.88,0); ctx.lineTo(cx+rx*0.88,0); ctx.stroke();
      for(let x=cx-rx*0.72; x<=cx+rx*0.72; x+=rx*0.36){
        ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,-ry*0.7); ctx.moveTo(x,0); ctx.lineTo(x,ry*0.7); ctx.stroke();
      }
      break;
  }
  ctx.restore();
}
