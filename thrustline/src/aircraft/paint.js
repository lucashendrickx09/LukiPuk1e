// Paint: a camouflage shader driven by position on the airframe, plus two
// canvases drawn per type - one for panel lines, tint and grime (mirrored
// left/right), one for markings.
import * as THREE from 'three';
import { clamp, hashStr, rng, TAU } from '../lib/util.js';
import { hex } from './kit.js';

export const SHARED = { // uniforms every aircraft material shares
  uNight: { value: 0 }, uTime: { value: 0 },
};

const COMMON = /* glsl */`
float tlH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float tlN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(tlH(i),tlH(i+vec3(1,0,0)),f.x),mix(tlH(i+vec3(0,1,0)),tlH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(tlH(i+vec3(0,0,1)),tlH(i+vec3(1,0,1)),f.x),mix(tlH(i+vec3(0,1,1)),tlH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float tlF(vec3 p){ return tlN(p)*.6+tlN(p*2.03+7.1)*.28+tlN(p*4.1+3.7)*.12; }
`;

const FRAG_PARS = /* glsl */`
varying vec3 vP; varying vec3 vN0; varying vec4 vM; varying float vAO;
uniform sampler2D uLines, uDecals;
uniform vec4 uAt, uRow, uRowD;      // atlas mapping
uniform vec3 uA, uB, uC, uU, uRad, uAcc, uDie;
uniform vec4 uCamo;                  // type, scale, seed, edge softness
uniform vec4 uZone;                  // saddle start/end, underside height, side fade
uniform float uNight, uTime, uBurn, uGloss, uWear;
uniform vec4 uHits[8]; uniform vec4 uBay[4]; uniform float uBayOpen;
uniform mat3 normalMatrix;
${COMMON}
vec3 tlPaint(vec3 p, vec3 n){
  vec3 q=vec3(p.x,p.y*1.1,p.z)*uCamo.y+uCamo.z;
  float ty=uCamo.x, wob=(tlF(vec3(p.x,p.y,p.z)*.8+uCamo.z)-.5);
  vec3 top=uA;
  if(ty<.5){ }
  else if(ty<1.5){ float a=tlF(q), b=tlF(q*1.13+19.7); float s=uCamo.w*.05+.004; top=mix(uA,uB,smoothstep(.5-s,.5+s,a)); top=mix(top,uC,smoothstep(.56-s,.56+s,b)); }
  else if(ty<2.5){ float w=wob*1.6; float in1=smoothstep(uZone.x-.25,uZone.x+.25,p.z+w+abs(p.x)*.15)*(1.-smoothstep(uZone.y-.3,uZone.y+.3,p.z+w)); top=mix(uB,uA,in1); }
  else if(ty<3.5){ vec2 c=vec2(p.z*.9+p.x*.5+p.y*.6,p.x*.9-p.z*.42+p.y*.8)*uCamo.y+uCamo.z; vec2 i=floor(c); float d1=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float h=tlH(vec3(i+g,1.)); vec2 o=vec2(h,tlH(vec3(i+g,2.))); vec2 r=abs(g+o-fract(c)); float d=max(r.x+r.y*.55,r.y); if(d<d1){d1=d;id=tlH(vec3(i+g,5.));} } top=id<.42?uA:(id<.74?uB:uC); }
  else { float px=.16; vec3 g=floor(p/px)*px; vec3 k=g*uCamo.y+uCamo.z; float a=tlF(k)+(tlH(floor(p/px))-.5)*.13; top=a>.53?uB:uA; float b=tlF(k*1.21+31.)+(tlH(floor(p/px)+9.)-.5)*.13; top=b>.6?uC:top; }
  float h=p.y-uZone.z+wob*.35, up=smoothstep(-uCamo.w,uCamo.w,n.y+.32+clamp(h*uZone.w,-.6,.6));
  return mix(uU,top,up);
}
`;

const FRAG_COLOR = /* glsl */`
float tlMet=vM.x/255., tlRgh=vM.y/255.; int tlId=int(vM.z+.5), tlE=int(vM.w+.5);
vec3 tlN1=normalize(vN0); vec3 tlEm=vec3(0.);
diffuseColor.rgb=vColor.rgb;
if(tlId>0){
  vec3 N=tlN1;
  vec3 base=tlId==1?tlPaint(vP,N):tlId==2?uRad:tlId==3?uAcc:uDie;
  base*=vColor.rgb;
  vec3 px=dFdx(vP), py=dFdy(vP);
  bool sd=abs(N.y)<.55; float u=(vP.z-uAt.x)*uAt.y;
  vec2 uv,ux,uy,ud,dx,dy; vec3 ga=vec3(0.);
  if(sd){ uv=vec2(u,uRow.z+(uAt.w-vP.y)*uRow.x); ux=vec2(px.z*uAt.y,-px.y*uRow.x); uy=vec2(py.z*uAt.y,-py.y*uRow.x);
    ud=vec2(u,(N.x<0.?uRowD.z:uRowD.w)+(uAt.w-vP.y)*uRowD.x); dx=vec2(ux.x,-px.y*uRowD.x); dy=vec2(uy.x,-py.y*uRowD.x); }
  else { float s=vP.x<0.?-1.:1.; uv=vec2(u,(N.y>0.?0.:uRow.y)+abs(vP.x)*uRow.x); ux=vec2(px.z*uAt.y,s*px.x*uRow.x); uy=vec2(py.z*uAt.y,s*py.x*uRow.x);
    ud=vec2(u,(N.y>0.?0.:uRowD.y)+(vP.x+uAt.z)*uRowD.x); dx=vec2(ux.x,px.x*uRowD.x); dy=vec2(uy.x,py.x*uRowD.x); }
  vec3 ln=textureGrad(uLines,uv,ux,uy).rgb;
  float t=1./float(textureSize(uLines,0).x);
  float r1=textureGrad(uLines,uv+vec2(t,0.),ux,uy).r-ln.r, r2=textureGrad(uLines,uv+vec2(0.,t),ux,uy).r-ln.r;
  if(sd) ga=vec3(0.,-r2,r1); else ga=vec3(vP.x<0.?-r2:r2,0.,r1);
  tlN1=normalize(N+ga*.55);
  float mott=tlF(vP*1.7+uCamo.z), strk=tlN(vec3(vP.x*7.,vP.y*7.,vP.z*.55));
  base*=1.+((mott-.5)*.16+(strk-.5)*.1)*uWear;
  base*=.84+.32*ln.g;
  base=mix(base,base*vec3(.42,.39,.36),clamp(ln.b*(.6+.8*mott),0.,.9)*uWear);
  base*=1.-ln.r*.62;
  vec4 dc=textureGrad(uDecals,ud,dx,dy); base=mix(base,dc.rgb/max(dc.a,.004),dc.a*(.94-.12*strk*uWear));
  tlRgh=clamp(uGloss+(mott-.5)*.14+ln.b*.2,.12,1.);
  if(uBayOpen>.01&&tlE!=8&&N.y<-.55&&vP.y<0.) for(int i=0;i<4;i++){ vec4 b=uBay[i]; if(b.y<=b.x) break; float ax=b.z<0.?vP.x:abs(vP.x); vec2 q=vec2(ax,vP.z), e=min(q-vec2(b.z,b.x),vec2(b.w,b.y)-q); float in1=min(e.x,e.y); if(in1>0.){ float rib=smoothstep(.02,.035,abs(fract(vP.z*3.2)-.5)*.31), dp=smoothstep(0.,.16,in1); vec3 c=vec3(.42,.44,.43)*mix(1.,.16,dp)*(.55+.45*rib); base=mix(base,c*(.35+.65*step(.012,in1)),uBayOpen); tlRgh=.7; } }
  diffuseColor.rgb=base;
}
for(int i=0;i<8;i++){ if(uHits[i].w<=0.) break; float d=length(vP-uHits[i].xyz), r=uHits[i].w; if(d<r){ float n=tlF(vP*9.); float k=smoothstep(r,r*.25,d+(n-.5)*r*.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.016,.015),k*.93); float hole=smoothstep(r*.22,r*.12,d+(n-.5)*r*.15); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.2,.19),hole*step(.5,n)); tlRgh=mix(tlRgh,.95,k); tlMet*=1.-k; } }
if(tlE==1) tlEm=vec3(.55,.95,.35)*uNight*1.4;
else if(tlE==2){ float b=uBurn; tlEm=vec3(1.,.4,.12)*b*b*3.4+vec3(.6,.62,1.)*max(0.,b-.6)*5.; }
else if(tlE==7) tlEm=vec3(1.,.34,.09)*uBurn*uBurn*1.3*max(.06,1.25-vColor.r*72.);
else if(tlE==3) tlEm=vec3(1.,.05,.02)*(.5+uNight*5.);
else if(tlE==4) tlEm=vec3(.03,1.,.25)*(.4+uNight*4.);
else if(tlE==5) tlEm=vec3(1.)*(.4+uNight*3.);
else if(tlE==6){ vec2 g=vP.xy*vec2(38.,30.); float l=step(.86,fract(g.y))*step(.35,tlH(vec3(floor(g.y),floor(vP.x*9.),1.)))*step(fract(vP.x*9.),.3+.6*tlH(vec3(floor(g.y),2.,floor(vP.x*9.)))); tlEm=mix(vec3(.004,.012,.012),vec3(.12,.85,.42),l)*(.5+uNight*.5); }
`;

let quality = 1;
export const setPaintQuality = (q) => { quality = q; };

export function paintMaterial() {
  const u = {
    uLines: { value: null }, uDecals: { value: null }, uAt: { value: new THREE.Vector4() }, uRow: { value: new THREE.Vector4() }, uRowD: { value: new THREE.Vector4() },
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uU: { value: new THREE.Color() }, uRad: { value: new THREE.Color() }, uAcc: { value: new THREE.Color() }, uDie: { value: new THREE.Color() },
    uCamo: { value: new THREE.Vector4() }, uZone: { value: new THREE.Vector4() }, uBurn: { value: 0 }, uGloss: { value: 0.5 }, uWear: { value: 1 }, uNoz: { value: 0 },
    uHits: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uBay: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uBayOpen: { value: 0 }, uNight: SHARED.uNight, uTime: SHARED.uTime,
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.userData.u = u;
  m.customProgramCacheKey = () => 'tl-paint';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); SHARED.hook?.(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aMat; attribute float aAO; attribute vec3 aNoz; uniform float uNoz;
varying vec3 vP; varying vec3 vN0; varying vec4 vM; varying float vAO;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vP=position; vN0=normal; vM=aMat; vAO=aAO; transformed.xy=aNoz.xy+(transformed.xy-aNoz.xy)*(1.+aNoz.z*uNoz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tlRgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=tlMet;')
      .replace('#include <normal_fragment_maps>', 'if(tlId>0) normal=normalize(normalMatrix*tlN1)*faceDirection;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=tlEm;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=vAO;
{ float dv=saturate(dot(geometryNormal,geometryViewDir)); reflectedLight.indirectSpecular*=saturate(pow(dv+vAO,exp2(-16.*material.roughness-1.))-1.+vAO)*mix(.35,1.,vAO); reflectedLight.directDiffuse*=mix(.72,1.,vAO); }`);
  };
  return m;
}

export function glassMaterial(tone = '#1a2026', amount = 0.3) {
  const c = new THREE.Color(tone);
  const m = new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.045, transparent: true, opacity: amount, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, envMapIntensity: 1 });
  m.customProgramCacheKey = () => 'tl-glass';
  m.onBeforeCompile = (s) => {
    SHARED.hook?.(s);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),5.);
float a=clamp(diffuseColor.a+fr*.55,0.,.95);
gl_FragColor=vec4(reflectedLight.directDiffuse*diffuseColor.a+reflectedLight.indirectDiffuse*diffuseColor.a+(reflectedLight.directSpecular*.6+reflectedLight.indirectSpecular*(.75+fr*.5)),a);`);
  };
  return m;
}

export function applyScheme(m, s) {
  const u = m.userData.u, col = (k, v) => u[k].value.setRGB(...hex(v));
  col('uA', s.a); col('uB', s.b ?? s.a); col('uC', s.c ?? s.b ?? s.a); col('uU', s.u ?? s.a);
  col('uRad', s.radome ?? s.u ?? s.a); col('uAcc', s.accent ?? s.b ?? s.a); col('uDie', s.die ?? s.radome ?? s.a);
  u.uCamo.value.set(s.type ?? 0, s.scale ?? 0.35, s.seed ?? 3.7, s.soft ?? 0.08);
  u.uZone.value.set(s.z0 ?? -3, s.z1 ?? 5, s.under ?? -0.2, s.fade ?? 0);
  u.uGloss.value = s.gloss ?? 0.52; u.uWear.value = s.wear ?? 1;
}

// ---- atlas -------------------------------------------------------------------

/** Lays out the atlas for an airframe. box: {z0,z1,x,y0,y1} in CG coordinates. */
function layout(box, W, D) {
  const len = box.z1 - box.z0, s = W / len, sd = D / len, hx = box.x, hy = box.y1 - box.y0, up = (v) => Math.ceil(v / 64) * 64;
  const H = up((hx * 2 + hy) * s), HD = up((hx * 4 + hy * 2) * sd);
  return { len, s, sd, H, HD, at: [box.z0, 1 / len, hx, box.y1], row: [s / H, (hx * s) / H, (hx * 2 * s) / H, 0], rowD: [sd / HD, (hx * 2 * sd) / HD, (hx * 4 * sd) / HD, ((hx * 4 + hy) * sd) / HD] };
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function buildAtlas(def, art, box, scheme, { hi = true, tally = 0 } = {}) {
  const W = Math.round((hi ? 2048 : 1024) * (quality < 0.5 ? 0.5 : 1)), D = W >> 1;
  const L = layout(box, W, D), { s, sd } = L;
  const c1 = canvas(W, L.H), g = c1.getContext('2d'), hx = box.x;
  g.fillStyle = 'rgb(0,128,0)'; g.fillRect(0, 0, W, L.H);
  const rows = { T: 0, B: hx * s, S: hx * 2 * s }, R = rng(hashStr(def.id));
  const pt = (v, z, h) => [(z - box.z0) * s, rows[v] + (v === 'S' ? (box.y1 - h) * s : h * s)];
  const cg = def.cg, zz = (z) => z - cg[2], hh = (v, h) => (v === 'S' ? h - cg[1] : h);
  const clip = (v, fn) => { g.save(); g.beginPath(); g.rect(0, rows[v], W, v === 'S' ? L.H - rows.S : hx * s); g.clip(); fn(); g.restore(); };
  for (const v of ['T', 'B', 'S']) clip(v, () => {
    const items = art.filter((a) => a.v === v), path = (pts) => { g.beginPath(); pts.forEach((p, i) => { const q = pt(v, zz(p[0]), hh(v, p[1])); i ? g.lineTo(...q) : g.moveTo(...q); }); };
    for (const a of items) if (a.k === 'panel') {
      path(a.pts); g.closePath();
      if (a.a > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgb(0,${Math.round(a.a * 400)},0)`; } else { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(255,${Math.round(255 * (1 + a.a * 2.6))},255)`; }
      g.fill();
    }
    g.lineJoin = 'round';
    for (const a of items) if (a.k === 'line') {
      g.globalCompositeOperation = 'lighter';
      path(a.pts); g.lineWidth = Math.max(4, 0.11 * s); g.strokeStyle = 'rgba(0,0,60,0.16)'; g.stroke();
      path(a.pts); g.lineWidth = Math.max(1, a.w * s * 0.8); g.strokeStyle = `rgba(${Math.round(150 * Math.min(1.5, a.a))},0,0,.9)`; g.stroke();
      if (hi && a.a < 1.2) { g.save(); g.translate(0, 0.035 * s); path(a.pts); g.setLineDash([1.2, 5]); g.lineWidth = 1.2; g.strokeStyle = 'rgba(70,0,0,.7)'; g.stroke(); g.restore(); }
      // stains trailing aft of transverse joints
      if (a.pts.length === 2 && Math.abs(a.pts[0][0] - a.pts[1][0]) < 0.4) for (let i = 0; i < 5; i++) {
        const t = R(), q = pt(v, zz(a.pts[0][0] + (a.pts[1][0] - a.pts[0][0]) * t), hh(v, a.pts[0][1] + (a.pts[1][1] - a.pts[0][1]) * t)), l = (0.25 + R() * 0.8) * s, w = (0.02 + R() * 0.05) * s;
        const gr = g.createLinearGradient(q[0], 0, q[0] + l, 0); gr.addColorStop(0, `rgba(0,0,${60 + ((R() * 70) | 0)},.5)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(q[0], q[1] - w / 2, l, w);
      }
    }
    // access panels with fasteners
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (hi ? 34 : 14); i++) {
      const w = (0.16 + R() * 0.42) * s, h = (0.1 + R() * 0.24) * s, x = R() * W, y = rows[v] + R() * (v === 'S' ? L.H - rows.S : hx * s);
      g.lineWidth = Math.max(1, 0.011 * s); g.strokeStyle = 'rgba(95,0,0,.85)'; g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) * (R() < 0.3 ? 0.5 : 0.12)); g.stroke();
      if (hi) { g.fillStyle = 'rgba(80,0,0,.8)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + (k % 2 ? w - 4 : 4), y + (k > 1 ? h - 4 : 4), 1.1, 0, TAU); g.fill(); } }
    }
  });
  g.globalCompositeOperation = 'source-over';

  // markings
  const c2 = canvas(D, L.HD), d = c2.getContext('2d'), hy = box.y1 - box.y0;
  const rd = { T: 0, B: hx * 2 * sd, L: hx * 4 * sd, R: (hx * 4 + hy) * sd };
  const at = (v, z, h, rot, fn) => {
    d.save(); d.beginPath(); d.rect(0, rd[v], D, v === 'T' || v === 'B' ? hx * 2 * sd : hy * sd); d.clip();
    const x = (zz(z) - box.z0) * sd;
    if (v === 'T') d.transform(sd, 0, 0, -sd, x, rd.T + (h + hx) * sd); else if (v === 'B') d.transform(sd, 0, 0, sd, x, rd.B + (h + hx) * sd);
    else d.transform(v === 'L' ? sd : -sd, 0, 0, sd, x, rd[v] + (box.y1 - (h - cg[1])) * sd);
    d.rotate(((rot ?? 0) * Math.PI) / 180); fn(d); d.restore();
  };
  const each = (m, fn) => { const vs = m.v === 'S' ? ['L', 'R'] : m.v === 'TB' ? ['T', 'B'] : [m.v]; for (const v of vs) for (const sgn of m.both && (v === 'T' || v === 'B') ? [1, -1] : [1]) at(v, m.z, m.h * sgn, (m.rot ?? 0) * sgn, (c) => fn(c, v, sgn)); };
  for (const a of art) if (a.k === 'soot') each({ ...a, v: a.side ? a.side : 'S' }, (c) => { const gr = c.createRadialGradient(0, 0, 0, 0, 0, a.l); gr.addColorStop(0, `rgba(12,11,10,${a.a ?? 0.75})`); gr.addColorStop(0.4, `rgba(12,11,10,${(a.a ?? 0.75) * 0.4})`); gr.addColorStop(1, 'rgba(12,11,10,0)'); c.scale(1, a.r / a.l); c.fillStyle = gr; c.fillRect(-a.l, -a.l, a.l * 2, a.l * 2); });
  for (const m of [...(scheme.only ?? def.marks ?? []), ...(scheme.marks ?? [])]) {
    if (m.k === 'soot') continue;
    each(m, (c, v, sgn) => MARKS[m.k]?.(c, { low: scheme.low, ink: scheme.ink ?? '#22272b', ...m }, v, sgn));
  }
  if (tally && def.tally) for (let i = 0; i < Math.min(tally, 24); i++) at('L', def.tally[0] + (i % 8) * 0.13, def.tally[1] - Math.floor(i / 8) * 0.13, 0, (c) => MARKS.pip(c, { s: 0.05, ink: scheme.ink ?? '#22272b' }));

  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; return t; };
  const t1 = tex(c1), t2 = tex(c2); t2.colorSpace = THREE.SRGBColorSpace; t2.premultiplyAlpha = true;
  return { lines: t1, decals: t2, L, c1, c2 };
}

export function bindAtlas(m, A) {
  const u = m.userData.u; u.uLines.value = A.lines; u.uDecals.value = A.decals;
  u.uAt.value.set(...A.L.at); u.uRow.value.set(...A.L.row); u.uRowD.value.set(...A.L.rowD);
}

// ---- markings ------------------------------------------------------------------
const star = (c, r, k = 0.382) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * k : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); };
const disc = (c, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); };

const MARKS = {
  // plain geometric renderings of the national markings
  usaf(c, { s = 0.5, low, ink }) {
    const blue = low ? ink : '#1c2f55', white = low ? 'rgba(0,0,0,0)' : '#e9ebec', red = low ? ink : '#a3232c';
    c.fillStyle = blue; c.fillRect(-s * 2.02, -s * 0.31, s * 4.04, s * 0.62); disc(c, s, blue);
    if (low) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; } else c.fillStyle = white;
    c.fillRect(-s * 1.94, -s * 0.23, s * 1.0, s * 0.46); c.fillRect(s * 0.94, -s * 0.23, s * 1.0, s * 0.46); star(c, s * 0.94); c.fill();
    c.globalCompositeOperation = 'source-over'; c.fillStyle = red; c.fillRect(-s * 1.94, -s * 0.075, s * 0.96, s * 0.15); c.fillRect(s * 0.98, -s * 0.075, s * 0.96, s * 0.15);
  },
  vvs(c, { s = 0.5 }) { star(c, s * 1.24); c.fillStyle = '#b3202a'; c.fill(); star(c, s * 1.12); c.fillStyle = '#e8e6e2'; c.fill(); star(c, s * 0.94); c.fillStyle = '#b3202a'; c.fill(); },
  vks(c, { s = 0.5 }) { star(c, s * 1.28); c.fillStyle = '#27458c'; c.fill(); star(c, s * 1.13); c.fillStyle = '#e8e6e2'; c.fill(); star(c, s * 0.94); c.fillStyle = '#b3202a'; c.fill(); },
  france(c, { s = 0.5, low }) { disc(c, s, low ? '#4f6076' : '#a32530'); if (!low) disc(c, s * 0.68, '#e8e8e6'); else disc(c, s * 0.68, '#aab4ba'); disc(c, s * 0.36, low ? '#5d6670' : '#22407e'); if (!low) { c.lineWidth = s * 0.07; c.strokeStyle = '#d9b43c'; c.beginPath(); c.arc(0, 0, s * 1.03, 0, TAU); c.stroke(); } },
  raf(c, { s = 0.5, low }) { disc(c, s, low ? '#5d6f8c' : '#23345f'); disc(c, s * 0.5, low ? '#a8707a' : '#a3262e'); },
  raffin(c, { s = 0.4, low }) { const a = low ? '#a8707a' : '#a3262e', b = low ? '#5d6f8c' : '#23345f'; c.fillStyle = a; c.fillRect(-s, -s * 0.6, s, s * 1.2); c.fillStyle = b; c.fillRect(0, -s * 0.6, s, s * 1.2); },
  cross(c, { s = 0.5, low }) { const arm = (k, w0, w1, f) => { c.fillStyle = f; for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * Math.PI) / 2); c.beginPath(); c.moveTo(-w0, 0); c.lineTo(-w1, -k); c.lineTo(w1, -k); c.lineTo(w0, 0); c.closePath(); c.fill(); c.restore(); } }; arm(s, s * 0.34, s * 0.42, low ? '#aeb6ba' : '#e9e9e7'); arm(s, s * 0.2, s * 0.28, low ? '#4a5156' : '#15171a'); },
  sweden(c, { s = 0.5, low }) { disc(c, s * 1.08, low ? '#8c9196' : '#d9b43c'); disc(c, s, low ? '#5a666f' : '#2a5a96'); c.fillStyle = low ? '#9aa1a6' : '#e2bf47'; for (const [x, y] of [[-0.4, -0.22], [0.4, -0.22], [0, 0.42]]) { c.save(); c.translate(x * s, y * s); c.scale(s * 0.3, s * 0.3); c.beginPath(); c.moveTo(-0.8, 0.6); c.lineTo(-1, -0.6); c.lineTo(-0.45, 0); c.lineTo(0, -0.8); c.lineTo(0.45, 0); c.lineTo(1, -0.6); c.lineTo(0.8, 0.6); c.closePath(); c.fill(); c.restore(); } },
  flag(c, { s = 0.4, cols, vert }) { cols.forEach((f, i) => { c.fillStyle = f; if (vert) c.fillRect(-s + (i * s * 2) / cols.length, -s * 0.6, (s * 2) / cols.length, s * 1.2); else c.fillRect(-s, -s * 0.6 + (i * s * 1.2) / cols.length, s * 2, (s * 1.2) / cols.length); }); },
  text(c, { t, s = 0.3, ink, a = 1, f = 'stencil', w = null }, v) { c.fillStyle = ink; c.globalAlpha = a; c.font = `700 100px "Barlow Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.scale((s / 72) * (w ?? 1.12), s / 72); c.fillText(t, 0, 4); },
  band(c, { l = 1, s = 0.2, ink, a = 1 }) { c.globalAlpha = a; c.fillStyle = ink; c.fillRect(-l / 2, -s / 2, l, s); },
  poly(c, { pts, ink, a = 1 }) { c.globalAlpha = a; c.fillStyle = ink; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); },
  tri(c, { s = 0.12, ink = '#b3202a' }) { c.lineWidth = s * 0.16; c.strokeStyle = ink; c.beginPath(); c.moveTo(-s, -s * 0.8); c.lineTo(s, -s * 0.8); c.lineTo(0, s * 0.9); c.closePath(); c.stroke(); },
  pip(c, { s = 0.05, ink }) { c.fillStyle = ink; c.beginPath(); c.moveTo(0, -s * 1.1); c.lineTo(s * 0.9, s * 0.7); c.lineTo(0, s * 0.25); c.lineTo(-s * 0.9, s * 0.7); c.closePath(); c.fill(); },
  stencils(c, { l = 4, n = 10, s = 0.05, ink, seed = 1 }) { const r = rng(seed); c.fillStyle = ink; c.globalAlpha = 0.6; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * l, y = (r() - 0.5) * 0.7; for (let k = 0; k < 2 + r() * 2; k++) c.fillRect(x, y + k * s * 0.7, s * (2 + r() * 4), s * 0.32); } },
};
