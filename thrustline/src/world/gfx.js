// Renderer, HDR pipeline and quality presets.
import * as THREE from 'three';
import { clamp } from '../lib/util.js';

export const FAR = 260000;

export const PRESETS = {
  low: { label: 'Low', scale: 0.8, maxDpr: 1, samples: 0, clouds: 0, cloudSteps: 0, grid: 64, trees: 0, shadow: 1024, bloom: 3, atlas: 0.4, town: 0.4, parts: 2500 },
  medium: { label: 'Medium', scale: 1, maxDpr: 1, samples: 2, clouds: 0.25, cloudSteps: 26, grid: 96, trees: 96, shadow: 2048, bloom: 4, atlas: 1, town: 0.7, parts: 5000 },
  high: { label: 'High', scale: 1, maxDpr: 1.5, samples: 4, clouds: 0.34, cloudSteps: 38, grid: 128, trees: 144, shadow: 2048, bloom: 5, atlas: 1, town: 1, parts: 9000 },
  ultra: { label: 'Ultra', scale: 1, maxDpr: 2, samples: 4, clouds: 0.5, cloudSteps: 60, grid: 160, trees: 200, shadow: 4096, bloom: 5, atlas: 1, town: 1, parts: 14000 },
};

// Depth: logarithmic, but written per vertex so early depth rejection still works.
// Every mesh in the game is tessellated finely enough for this to hold.
const C = THREE.ShaderChunk;
C.logdepthbuf_pars_vertex = '#ifdef USE_LOGARITHMIC_DEPTH_BUFFER\nuniform float logDepthBufFC;\n#endif';
C.logdepthbuf_vertex = `#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
if(isPerspectiveMatrix(projectionMatrix)){ float lw=gl_Position.w; gl_Position.z=lw>.02?(log2(1.+lw)*logDepthBufFC-1.)*lw:-.6*lw; }
#endif`;
C.logdepthbuf_pars_fragment = ''; C.logdepthbuf_fragment = '';
export const LOGFC = 2 / Math.log2(FAR + 1);

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.Camera(), fsScene = new THREE.Scene(), fsMesh = new THREE.Mesh(tri); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
const VS = 'in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

/** One fullscreen shader pass. */
export class Pass {
  constructor(frag, uniforms = {}, opts = {}) {
    this.u = uniforms;
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: `precision highp float;\n${VS}`, fragmentShader: `precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;\nin vec2 vUv; out vec4 o;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...opts });
  }
  render(r, target = null) { fsMesh.material = this.mat; r.setRenderTarget(target); r.render(fsScene, fsCam); }
}

export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });

const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 d){ vec3 c=texture(t,vUv+d*px).rgb; return c; }
void main(){ vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1));
 vec3 r=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
 if(first>.5){ r=min(r,vec3(60.)); float y=max(r.r,max(r.g,r.b)); r*=smoothstep(0.,1.,(y-first)/(first*2.)); } o=vec4(r,1.); }`;
const UP = `uniform sampler2D t; uniform vec2 px; void main(){ vec3 r=texture(t,vUv).rgb*4.; r+=(texture(t,vUv+vec2(px.x,0)).rgb+texture(t,vUv-vec2(px.x,0)).rgb+texture(t,vUv+vec2(0,px.y)).rgb+texture(t,vUv-vec2(0,px.y)).rgb)*2.; r+=texture(t,vUv+px).rgb+texture(t,vUv-px).rgb+texture(t,vUv+vec2(px.x,-px.y)).rgb+texture(t,vUv+vec2(-px.x,px.y)).rgb; o=vec4(r/16.,1.); }`;
const FINAL = `uniform sampler2D tScene,tBloom; uniform vec2 px; uniform float exposure,bloom,time,fxaa,black,red,grey,hurt,contrast,sat,punch; uniform vec3 tintLo,tintHi;
// AgX-style curve: log encode, sigmoid, then a small amount of extra punch
vec3 agx(vec3 v){ v=mat3(.842479,.0423282,.0423757,.0784336,.8784686,.0784336,.0792237,.0791661,.879143)*max(v,vec3(1e-7)); v=clamp((log2(v)+12.47393)/16.5,0.,1.); vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232; v=pow(max(v,0.),vec3(punch)); float l=dot(v,vec3(.2126,.7152,.0722)); v=mix(vec3(l),v,sat*1.22); v=mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074)*v; return clamp(v,0.,1.); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec3 grab(vec2 u){ vec3 c=texture(tScene,u).rgb; return c; }
vec3 tm(vec3 c){ return agx(c*exposure); }
void main(){
  vec3 c=grab(vUv);
  if(fxaa>.5){ vec3 n=tm(grab(vUv+vec2(0,px.y))),s=tm(grab(vUv-vec2(0,px.y))),e=tm(grab(vUv+vec2(px.x,0))),w=tm(grab(vUv-vec2(px.x,0))); float ln=lum(n),ls=lum(s),le=lum(e),lw=lum(w),lc=lum(tm(c)); float mx=max(lc,max(max(ln,ls),max(le,lw))),mn=min(lc,min(min(ln,ls),min(le,lw)));
    if(mx-mn>max(.03,mx*.12)){ vec2 d=vec2(-((ln+le)-(ls+lw))+0.,(ln+lw)-(ls+le)); d=vec2(ls-ln,le-lw).yx*0.+vec2(-(ln-ls),(le-lw)); float r=1./(min(abs(d.x),abs(d.y))+.03); d=clamp(d*r,-5.,5.)*px; c=.5*(grab(vUv+d*(1./3.-.5))+grab(vUv+d*(2./3.-.5))); } }
  c+=texture(tBloom,vUv).rgb*bloom;
  c=tm(c);
  c=mix(tintLo,tintHi,smoothstep(0.,1.,lum(c)))*c;
  c=mix(vec3(.5),c,contrast); c=mix(vec3(lum(c)),c,1.-grey*.9);
  vec2 q=vUv-.5; float v=dot(q,q); c*=1.-v*.26;
  float edge=length(q*vec2(1.15,1.)); c*=mix(1.,smoothstep(.78-black*.85,.32-black*.62,edge),clamp(black*1.6,0.,1.)); c*=1.-smoothstep(.82,1.,black);
  c=mix(c,vec3(.45,.02,.01)*(.35+lum(c)),clamp(red*smoothstep(.1,.75,edge)*1.3,0.,.85));
  c=mix(c,vec3(.5,.04,.02),hurt*smoothstep(.25,.8,edge));
  c=clamp(c,0.,1.);
  c+=(h12(gl_FragCoord.xy+fract(time)*61.)-.5)/170.;
  o=vec4(c,1.);
}`;

export class Gfx {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.name = 'high'; this.q = { ...PRESETS.high }; this.dyn = 1; this.size = new THREE.Vector2();
    this.dt = 1 / 60; this.fx = { black: 0, red: 0, grey: 0, hurt: 0 };
    this.down = new Pass(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = new Pass(UP, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.final = new Pass(FINAL, { tScene: { value: null }, tBloom: { value: null }, px: { value: new THREE.Vector2() }, exposure: { value: 0.3 }, bloom: { value: 0.09 }, time: { value: 0 }, fxaa: { value: 0 }, black: { value: 0 }, red: { value: 0 }, grey: { value: 0 }, hurt: { value: 0 }, contrast: { value: 1 }, sat: { value: 1 }, punch: { value: 1.42 }, tintLo: { value: new THREE.Color(0.97, 1, 1.04) }, tintHi: { value: new THREE.Color(1.02, 1, 0.975) } });
    this.copy = new Pass('uniform sampler2D t; void main(){ o=texture(t,vUv); }', { t: { value: null } });
  }

  setQuality(name) { this.name = PRESETS[name] ? name : 'high'; this.q = { ...PRESETS[this.name] }; this.dyn = 1; this.targets(true); }

  resize(w, h, dpr) { this.cw = w; this.ch = h; this.dpr = dpr; this.targets(true); }

  targets(force) {
    if (!this.cw) return;
    const k = Math.min(this.dpr, this.q.maxDpr) * this.q.scale;
    this.r.setPixelRatio(1); this.r.setSize(Math.round(this.cw * k), Math.round(this.ch * k), false);
    const w = Math.max(64, Math.round(this.cw * k * this.dyn)), h = Math.max(64, Math.round(this.ch * k * this.dyn));
    if (!force && this.scene && this.scene.width === w && this.scene.height === h) return;
    for (const t of [this.scene, this.comp, ...(this.mips ?? [])]) t?.dispose();
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.scene = rt(w, h, { depthBuffer: true, depthTexture: depth, samples: this.q.samples });
    this.comp = rt(w, h);
    this.mips = []; let mw = w, mh = h; for (let i = 0; i < this.q.bloom; i++) { mw = Math.max(4, mw >> 1); mh = Math.max(4, mh >> 1); this.mips.push(rt(mw, mh)); }
    this.w = w; this.h = h; this.onTargets?.(w, h);
  }

  /** Adjusts internal resolution to hold the frame rate. */
  adapt(ms) {
    this.avg = this.avg ? this.avg * 0.96 + ms * 0.04 : ms;
    this.hold = (this.hold ?? 0) + 1; if (this.hold < 90) return;
    let d = this.dyn; this.good = this.avg < 17.8 ? (this.good ?? 0) + 1 : 0;
    // a 60 Hz screen never shows more than 16.7 ms, so after a steady spell try one step up, and wait longer each time it fails
    if (this.avg > 21) { if (this.tried > 0) this.wait = Math.min(40, (this.wait ?? 4) * 2); this.tried = 0; d = Math.max(0.55, d - 0.1); } else if (d < 1 && (this.avg < 13.5 || this.good >= (this.wait ?? 4))) { d = Math.min(1, d + 0.05); this.good = 0; this.tried = 4; } else if (this.tried > 0) this.tried--;
    if (d !== this.dyn) { this.dyn = d; this.targets(); this.avg = 0; } this.hold = 0;
  }

  bloomPass(src, threshold) {
    const { r, down, up, mips } = this; let t = src, w = this.w, h = this.h;
    for (let i = 0; i < mips.length; i++) { down.u.t.value = t.texture; down.u.px.value.set(1 / w, 1 / h); down.u.first.value = i ? 0 : threshold; down.render(r, mips[i]); t = mips[i]; w = t.width; h = t.height; }
    for (let i = mips.length - 1; i > 0; i--) { up.u.t.value = mips[i].texture; up.u.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.render(r, mips[i - 1]); }
  }

  finish(time) {
    const u = this.final.u; this.bloomPass(this.comp, 1.1 / u.exposure.value);
    u.tScene.value = this.comp.texture; u.tBloom.value = this.mips[0].texture; u.px.value.set(1 / this.w, 1 / this.h); u.time.value = time; u.fxaa.value = this.q.samples ? 0 : 1;
    for (const k of ['black', 'red', 'grey', 'hurt']) u[k].value = clamp(this.fx[k]);
    this.final.render(this.r, null);
  }
}
