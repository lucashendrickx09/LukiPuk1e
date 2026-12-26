// Surface textures, drawn by the graphics card when they are first needed.
//   grain - one small tiling texture every aircraft and weapon shares:
//           R flaking paint, G scratches, B brushed grain, A cloudy tone.
//           R, B and A are spread evenly over 0..1, so "above 0.9" always
//           picks out a tenth of the area, near or far.
//   skin  - one map per aircraft type, laid out like the markings:
//           R closeness to a panel joint (0.75..1 is the groove itself),
//           G tone of the panel, B grime and soot, A fasteners.
//   zones - a small soft companion to the skin: R edges worn by the air,
//           G skin heated by the engines, B places crews climb and lean on,
//           A bare metal round the engines (above 0.5).
// Closeness is stored as distance, not as a drawn line, so joints and rivets
// stay sharp however near the camera comes.
import * as THREE from 'three';
import { hashStr, lerp, rng } from '../lib/util.js';

/**
 * What each type is made of, where it shows.
 * tail: metres of unpainted skin ahead of the nozzles; primer: colour under the paint;
 * alu: 1 metal skin .. 0 composite panels (leading edges are metal either way).
 */
const US = '#8d9452', RU = '#8b8a5e', FR = '#a3a06a', UK = '#7d8f66';
export const SKIN = {
  f5e: { tail: 1.45, primer: US }, f15a: { tail: 2.3, primer: US }, f14d: { tail: 0.7, primer: US }, f22a: { tail: 0.5, primer: '#8f8a63', alu: 0.15 }, a10a: { tail: 0, primer: US }, f16c: { tail: 0.55, primer: US }, f35a: { tail: 0.25, primer: '#a09a76', alu: 0 },
  mig23ml: { tail: 1.1, primer: RU }, mig29: { tail: 1.7, primer: RU }, su27: { tail: 2.6, primer: RU }, su57: { tail: 2.1, primer: '#a3a78a', alu: 0.2 }, su25: { tail: 0.8, primer: RU }, mig31: { tail: 1.9, primer: RU }, su35: { tail: 2.6, primer: RU },
  miragef1: { tail: 1.0, primer: FR }, mirage2000: { tail: 0.7, primer: FR }, gripen: { tail: 0.4, primer: '#8f9a7c', alu: 0.5 }, typhoon: { tail: 0.6, primer: '#97a184', alu: 0.1 }, seaharrier: { tail: 0, primer: UK }, tornado: { tail: 0.5, primer: UK }, rafale: { tail: 0.55, primer: '#9fa082', alu: 0.15 },
  b52h: { tail: 0, primer: US }, b1b: { tail: 1.2, primer: US }, b2a: { tail: 0, primer: '#a49c74', alu: 0 }, fa18e: { tail: 0.7, primer: US }, su33: { tail: 2.6, primer: RU }, superetendard: { tail: 0.8, primer: FR }, tu95ms: { tail: 0, primer: RU }, tu160: { tail: 1.6, primer: RU }, vulcan: { tail: 1.2, primer: UK }, pakda: { tail: 0, primer: '#9a9378', alu: 0 }, mirage4p: { tail: 1.4, primer: FR }, neuron: { tail: 0, primer: '#a49c74', alu: 0 }, f35b: { tail: 0, primer: '#a49c74', alu: 0 },
};

const VS = `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera();

/** Draws a list of meshes into a target and puts the renderer back as it was. */
function draw(r, target, meshes, clear) {
  const was = r.getRenderTarget(), auto = r.autoClear, s = new THREE.Scene(), c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.autoClear = false;
  for (const m of meshes) { m.frustumCulled = false; s.add(m); } r.setRenderTarget(target); if (clear) { r.setClearColor(new THREE.Color().setRGB(clear[0], clear[1], clear[2], THREE.LinearSRGBColorSpace), clear[3]); r.clear(true, false, false); } r.render(s, cam); r.setRenderTarget(was); r.setClearColor(c, a); r.autoClear = auto;
}
const target = (w, h, repeat, aniso) => new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: repeat, wrapT: repeat, generateMipmaps: true, depthBuffer: false, anisotropy: aniso, colorSpace: THREE.NoColorSpace });

// ---- grain -------------------------------------------------------------------
const GRAIN = `precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform sampler2D lut; uniform float even;
uvec3 mixb(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 rnd(ivec2 c,ivec2 P,int s){ c=(c%P+P)%P; return vec3(mixb(uvec3(uint(c.x),uint(c.y),uint(s)))>>8u)/16777215.; }
float gn(vec2 p,ivec2 P,int s){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); ivec2 c=ivec2(i); float v[4]; for(int k=0;k<4;k++){ ivec2 q=ivec2(k&1,k>>1); float a=rnd(c+q,P,s).x*6.28318; v[k]=dot(vec2(cos(a),sin(a)),f-vec2(q)); } return mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y)*1.42; }
// value of the nearest scattered point: gives flat flakes with straight broken edges
float flake(vec2 p,int P,int s){ vec2 i=floor(p),f=p-i; float d=9.,v=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 r=rnd(ivec2(i)+ivec2(x,y),ivec2(P),s); vec2 q=vec2(x,y)+r.xy-f; float l=dot(q,q); if(l<d){ d=l; v=r.z; } } return v; }
float scratch(vec2 p,int P,int s,float wide){ vec2 i=floor(p),f=p-i; float m=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 r=rnd(ivec2(i)+ivec2(x,y),ivec2(P),s), q=rnd(ivec2(i)+ivec2(x,y),ivec2(P),s+50); vec2 a=vec2(x,y)+r.xy-f; float t=(r.z-.5)*(q.x>.72?2.8:.7), L=.18+.75*q.y; vec2 d=vec2(cos(t),sin(t)); float al=dot(-a,d), ac=dot(-a,vec2(-d.y,d.x))+al*al*(q.z-.5)*.5; float w=wide*(.6+.8*q.z); m=max(m,smoothstep(w,w*.25,abs(ac))*smoothstep(L,L*.35,abs(al))*(.35+.65*q.x)); } return m; }
void main(){ vec2 p=vUv; vec4 v;
 float F=gn(p*7.,ivec2(7),1)*.5+gn(p*15.,ivec2(15),2)*.3+gn(p*34.,ivec2(34),3)*.2+gn(p*79.,ivec2(79),4)*.12;
 vec2 w=p+.006*vec2(gn(p*40.,ivec2(40),7),gn(p*40.,ivec2(40),8));
 v.r=.5+F*.62+(flake(w*46.,46,5)-.5)*.3+(flake(w*117.,117,6)-.5)*.26;
 v.g=max(max(scratch(p*9.,9,10,.010),scratch(p*17.,17,11,.016)*.8),scratch(p*31.,31,12,.024)*.55);
 v.b=.5+gn(p*vec2(3.,190.),ivec2(3,190),20)*.42+gn(p*vec2(7.,97.),ivec2(7,97),21)*.3+gn(p*vec2(23.,251.),ivec2(23,251),22)*.3;
 v.a=.5+gn(p*3.,ivec2(3),30)*.5+gn(p*6.,ivec2(6),31)*.3+gn(p*13.,ivec2(13),32)*.18+gn(p*29.,ivec2(29),33)*.12+gn(p*61.,ivec2(61),34)*.08;
 if(even>.5){ v=clamp(v,0.,1.); v.r=texture(lut,vec2(v.r*.99609+.00195,.5)).r; v.b=texture(lut,vec2(v.b*.99609+.00195,.5)).b; v.a=texture(lut,vec2(v.a*.99609+.00195,.5)).a; } o=v; }`;

let shared = null;
/** The shared tiling texture. Made once per renderer. */
export function grain(r, size = 1024) {
  if (shared && shared.r === r && shared.size >= size) return shared.t.texture; shared?.t.dispose();
  const u = { lut: { value: null }, even: { value: 0 } }, m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: GRAIN, uniforms: u, depthTest: false, depthWrite: false }), q = new THREE.Mesh(tri, m);
  // measure how the raw values are spread, on a small copy, then even them out
  const n = 192, a = target(n, n, THREE.RepeatWrapping, 1), px = new Uint8Array(n * n * 4); a.texture.generateMipmaps = false; a.texture.minFilter = THREE.LinearFilter; draw(r, a, [q]); r.readRenderTargetPixels(a, 0, 0, n, n, px); a.dispose();
  const L = new Uint8Array(256 * 4); for (const c of [0, 2, 3]) { const h = new Float64Array(257); for (let i = c; i < px.length; i += 4) h[px[i] + 1]++; for (let i = 0; i < 256; i++) h[i + 1] += h[i]; for (let i = 0; i < 256; i++) L[i * 4 + c] = Math.round((255 * (h[i] + h[i + 1])) / 2 / (n * n)); }
  const lt = new THREE.DataTexture(L, 256, 1); lt.minFilter = lt.magFilter = THREE.LinearFilter; lt.needsUpdate = true; u.lut.value = lt; u.even.value = 1;
  const t = target(size, size, THREE.RepeatWrapping, 8); draw(r, t, [q]); lt.dispose(); m.dispose(); shared = { r, size, t }; return t.texture;
}

// ---- skin --------------------------------------------------------------------
const MARK_VS = `precision highp float; in vec3 position; in vec4 i0,i1,i2,i3; uniform vec2 size; uniform float s; out vec2 p; flat out vec4 K,P,Q; void main(){ K=i1; P=i2; Q=i3; vec2 e=i1.yz; p=position.xy*e; vec2 d=i0.zw, q=i0.xy+(d*p.x+vec2(-d.y,d.x)*p.y)*s; gl_Position=vec4(q/size*2.-1.,0.,1.); }`;
const MARK_FS = `precision highp float; precision highp int; in vec2 p; flat in vec4 K,P,Q; out vec4 o; uniform float s,dots,k;
float h11(float n){ return fract(sin(n*127.1+Q.z*3.7)*43758.55); }
float ns(float x){ float i=floor(x),f=x-i; f=f*f*(3.-2.*f); return mix(h11(i),h11(i+1.),f); }
float near(float d,float w){ return d<w?1.-.25*d/w:.75*max(0.,1.-(d-w)/.06); }
float dot1(float d){ return max(0.,1.-d/.0125); }
void main(){ if(gl_FragCoord.y*k<Q.x||gl_FragCoord.y*k>Q.y) discard; int kind=int(K.x+.5); vec4 r=vec4(0.); float w=max(P.x*.5,.6/s);
 if(kind<=2){ float hl=P.w; float d=length(vec2(max(abs(p.x)-hl,0.),p.y)); if(kind!=1) r.r=near(d,w)*P.y; if(kind!=2&&dots>.5&&abs(p.x)<hl){ float sp=P.z, x=(fract((p.x+hl+Q.w)/sp)-.5)*sp; r.a=dot1(length(vec2(x,kind==1?p.y:abs(p.y)-w-.017)))*P.y; } } // 0 joint, 1 row of rivets, 2 gap
 else if(kind==3){ vec2 h=vec2(P.z,P.w); float rd=Q.w*min(h.x,h.y); vec2 q=abs(p)-h+rd; float d=abs(length(max(q,0.))+min(max(q.x,q.y),0.)-rd); r.r=near(d,w)*P.y; // hatch and its screws
  if(dots>.5){ vec2 e=h-.017; float c; if(Q.w>.9&&abs(h.x-h.y)<.01){ float n=floor(6.2832*e.x/.055+.5), a=(fract(atan(p.y,p.x)/6.28318*n)-.5)/n*6.28318; c=length(vec2(a*e.x,length(p)-e.x)); } else { vec2 n=max(floor(e*2./.058+.5),1.), g=e*2./n, x=(fract((p+e)/g+.5)-.5)*g; c=min(abs(p.x)<e.x+g.x*.4?length(vec2(x.x,abs(p.y)-e.y)):9.,abs(p.y)<e.y+g.y*.4?length(vec2(x.y,abs(p.x)-e.x)):9.); } r.a=dot1(c)*.95; } }
 else if(kind==4){ float d=length(vec2(max(abs(p.x)-P.w,0.),p.y)); r.r=max(0.,1.-d/P.x)*P.y; } // worn edge
 else if(kind==7){ vec2 q=max(abs(p)-P.zw,0.)/max(K.yz-P.zw,vec2(1e-3)); float f=max(0.,1.-length(q)); f*=f*(3.-2.*f); r.g=P.x*f; r.b=P.y*f; r.a=K.w*f; } // soft box: heat, hands and boots, bare metal
 else if(kind==5){ float t=(p.x+K.y)/(2.*K.y), y=p.y/K.z; float e=.55+.45*ns(y*5.+t*1.7), f=.7+.3*ns(t*9.); r.b=P.y*pow(1.-t,1.25)*smoothstep(0.,.03,t)*smoothstep(1.,.25,abs(y)*(1.2-.35*t))*e*f; } // stain blown aft
 else { vec2 q=p/K.yz; float x=q.x<0.?q.x*2.2:q.x; r.b=P.y*smoothstep(1.,.05,length(vec2(x,q.y))+(ns(q.y*7.)-.5)*.18); } // soot
 o=r; }`;
const TONE_VS = `precision highp float; in vec3 position; in vec3 tone; uniform vec2 size; flat out vec3 t; void main(){ t=tone; gl_Position=vec4(position.xy/size*2.-1.,0.,1.); }`;
const FILL_FS = `precision highp float; out vec4 o; void main(){ o=vec4(0.,.5,0.,0.); }`;
const TONE_FS = `precision highp float; flat in vec3 t; out vec4 o; void main(){ if(gl_FragCoord.y<t.y||gl_FragCoord.y>t.z) discard; o=vec4(0.,t.x,0.,0.); }`;

/** Layout shared by the skin and the markings. box: {z0,z1,x,y0,y1} measured from the centre of gravity. */
export function layout(box, W, D) {
  const len = box.z1 - box.z0, s = W / len, sd = D / len, hx = box.x, hy = box.y1 - box.y0, up = (v) => Math.ceil(v / 64) * 64;
  const H = up((hx * 2 + hy) * s), HD = up((hx * 4 + hy * 2) * sd);
  return { len, s, sd, H, HD, at: [box.z0, 1 / len, hx, box.y1], row: [s / H, (hx * s) / H, (hx * 2 * s) / H, 0], rowD: [sd / HD, (hx * 2 * sd) / HD, (hx * 4 * sd) / HD, ((hx * 4 + hy) * sd) / HD] };
}

/**
 * Draws the skin and zone maps of one type from its panel art.
 * hot: [{z0, z1, x, y, r}] stretches of skin round the engines, in aircraft coordinates.
 */
export function drawSkin(r, def, art, box, W, { aniso = 8, hot = [], sill = null, tail = 0 } = {}) {
  const L = layout(box, W, W >> 1), { s, H } = L, hx = box.x, cg = def.cg, R = rng(hashStr(def.id)), row = { T: [0, hx * s], B: [hx * s, hx * 2 * s], S: [hx * 2 * s, H] }, inst = () => [[], [], [], []], fine = inst(), soft = inst(), tone = [], tv = [];
  const pt = (v, z, h) => [(z - cg[2] - box.z0) * s, row[v][0] + (v === 'S' ? (box.y1 - (h - cg[1])) * s : h * s)];
  // [centre x y, direction] [kind, half length, half height] [parameters] [row, seed, extra]
  const put = (v, x, y, dx, dy, k, ex, ey, P, extra = 0, more = 0) => { const I = k === 4 || k === 7 ? soft : fine; I[0].push(x, y, dx, dy); I[1].push(k, ex, ey, more); I[2].push(...P); I[3].push(...row[v], R() * 90, extra); };
  const seg = (v, a, b, k, w, al, sp, at0) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 0.4) return 0; const hl = l / 2 / s, m = k === 4 ? w : 0.066 + w / 2; put(v, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dx / l, dy / l, k, hl + m, m, [w, al, sp, hl], at0); return hl * 2; };
  const stain = (v, q, l, w, a) => put(v, q[0] + (l * s) / 2, q[1], 1, 0, 5, l / 2, w, [0, a, 0, 0]);
  /** Soft box from z0 to z1 and h0 to h1, fading over `fz`, `fh` metres: heat g, handling b, bare metal a. */
  const zone = (v, z0, z1, h0, h1, fz, fh, g, b, a4 = 0) => { const q = pt(v, (z0 + z1) / 2, (h0 + h1) / 2), a = Math.abs(z1 - z0) / 2, c = Math.abs(h1 - h0) / 2; put(v, q[0], q[1], 1, 0, 7, a + fz, c + fh, [g, b, a, c], 0, a4); };
  for (const a of art) {
    const v = a.v; if (a.k !== 'soot' && !row[v]) continue;
    if (a.k === 'panel') { const q = a.pts.map((p) => pt(v, p[0], p[1])); for (let i = 1; i < q.length - 1; i++) for (const c of [q[0], q[i], q[i + 1]]) { tv.push(c[0], c[1], 0); tone.push(a.a, ...row[v]); } }
    else if (a.k === 'line' || a.k === 'edge') {
      const q = a.pts.map((p) => pt(v, p[0], p[1])), edge = a.k === 'edge', gap = !edge && a.a >= 1.2, bare = !edge && !gap && a.a < 0.8 && R() < 0.45, k = edge ? 4 : gap ? 2 : bare ? 1 : 0, sp = 0.036 + R() * 0.016; let at0 = R();
      for (let i = 0; i < q.length - 1; i++) at0 += seg(v, q[i], q[i + 1], k, edge ? a.w : a.w * 0.62, edge ? a.a : Math.min(1, 0.8 + a.a * 0.16), sp, at0);
      // liquid and dirt creep out of joints that cross the airflow
      if (!edge && a.pts.length === 2 && Math.abs(a.pts[0][0] - a.pts[1][0]) < 0.4) for (let i = 0, n = v === 'B' ? 7 : 5; i < n; i++) { const t = R(); stain(v, [q[0][0] + (q[1][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * t], 0.2 + R() * R() * 1.6, 0.012 + R() * 0.045, 0.2 + R() * (v === 'B' ? 0.42 : 0.3)); }
    } else if (a.k === 'soot') for (const V of v === 'TB' ? ['T', 'B'] : row[v] ? [v] : ['S']) { const q = pt(V, a.z, Math.abs(a.h)); put(V, q[0], q[1], 1, 0, 6, a.l, a.r, [0, Math.min(1, (a.a ?? 0.75) * 1.15), 0, 0]); }
  }
  // hatches: small doors with screws all round, a few of them round fuel and oil caps, some of them weeping
  for (const v of ['T', 'B', 'S']) for (let i = 0; i < 40; i++) {
    const round = R() < 0.22, w = round ? 0.05 + R() * 0.05 : 0.08 + R() * 0.2, h = round ? w : 0.05 + R() * 0.12, x = R() * W, y = row[v][0] + R() * (row[v][1] - row[v][0]); put(v, x, y, 1, 0, 3, w + 0.07, h + 0.07, [0.008, 0.92, w, h], round ? 1 : R() < 0.3 ? 0.6 : 0.16);
    if (R() < (v === 'T' ? 0.3 : 0.55)) stain(v, [x + (w * 0.6 + R() * 0.05) * s, y + (R() - 0.5) * h * s], 0.4 + R() * 1.7, 0.02 + R() * 0.05, 0.3 + R() * 0.45);
  }
  if (tail) for (const e of hot) { // a joint, then plain metal from there to the nozzle
    const a = e.z1 - e.len - tail, r2 = e.r / 1.2 + 0.04; for (const [v, h0, h1] of [['S', e.y - r2, e.y + r2], ['T', Math.max(0, e.x - r2), e.x + r2], ['B', Math.max(0, e.x - r2), e.x + r2]]) { if (e.under && v === 'T') continue; /* hidden from above by the wing */ zone(v, a + 0.12, e.z1 + 1, v === 'S' ? h0 - 0.4 : -1, v === 'S' ? h1 - 0.12 : h1 + 1, 0.24, 0.24, 0, 0, 1); seg(v, pt(v, a, h0), pt(v, a, h1), 0, 0.012, 1, 0.034, 0); if (tail > 1) seg(v, pt(v, a + tail * 0.52, h0), pt(v, a + tail * 0.52, h1), 0, 0.01, 0.95, 0.034, 0.4); }
  }
  for (const e of hot) { zone('S', e.z0, e.z1, e.y - e.r, e.y + e.r, 0.9, 0.25, 1, 0); for (const v of e.under ? ['B'] : ['T', 'B']) zone(v, e.z0, e.z1, Math.max(0, e.x - e.r), e.x + e.r, 0.9, 0.3, 1, 0); for (let i = 0; i < 9; i++) stain(R() < 0.5 ? 'S' : R() < 0.4 ? 'T' : 'B', pt('S', lerp(e.z0 - 0.4, e.z1, R()), e.y + (R() - 0.5) * 2 * e.r), 0.4 + R() * 0.9, 0.03 + R() * 0.07, 0.4 + R() * 0.35); }
  // crews climb in at the cockpit and walk along the wing root
  if (sill) { zone('S', sill.z - 0.7, sill.z + 0.9, sill.y - 0.62, sill.y, 0.5, 0.3, 0, 0.9); zone('T', sill.z + 1.2, sill.z + 5.2, 0.5, 1.5, 1.2, 0.5, 0, 0.75); }
  const base = { glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, side: THREE.DoubleSide }, junk = [];
  const marks = (I, w, h, k) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); I.forEach((a, i) => g.setAttribute(`i${i}`, new THREE.InstancedBufferAttribute(new Float32Array(a), 4))); g.instanceCount = I[0].length / 4; const m = new THREE.RawShaderMaterial({ ...base, vertexShader: MARK_VS, fragmentShader: MARK_FS, uniforms: { size: { value: new THREE.Vector2(W, H) }, s: { value: s }, k: { value: k }, dots: { value: s > 118 ? 1 : 0 } }, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }); junk.push(g, m); const o = new THREE.Mesh(g, m); o.renderOrder = 1; return o; };
  const g1 = new THREE.BufferGeometry(); g1.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3)); g1.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 3));
  const m1 = new THREE.RawShaderMaterial({ ...base, vertexShader: TONE_VS, fragmentShader: TONE_FS, uniforms: { size: { value: new THREE.Vector2(W, H) } }, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); junk.push(g1, m1);
  const skin = target(W, H, THREE.ClampToEdgeWrapping, aniso), Q = 6, zw = Math.ceil(W / Q), zh = Math.ceil(H / Q), zones = target(zw, zh, THREE.ClampToEdgeWrapping, 1);
  const m0 = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader: FILL_FS }), fill = new THREE.Mesh(tri, m0); fill.renderOrder = -1; junk.push(m0);
  draw(r, skin, [fill, new THREE.Mesh(g1, m1), marks(fine, W, H, 1)], [0, 0, 0, 0]); draw(r, zones, [marks(soft, zw, zh, H / zh)], [0, 0, 0, 0]); for (const x of junk) x.dispose();
  return { skin, zones, L, bytes: (W * H * 4 + zw * zh * 4) * 1.33, dispose() { skin.dispose(); zones.dispose(); } };
}
