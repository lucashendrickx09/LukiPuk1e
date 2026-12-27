// Renderer, HDR pipeline and quality presets.
import * as THREE from 'three';
import { clamp } from '../lib/util.js';

export const FAR = 260000;

// mp: how many million pixels Automatic draws at most; it goes lower by itself when frames come late
export const PRESETS = {
  low: { label: 'Low', scale: 0.8, mp: 2, samples: 0, clouds: 0, cloudSteps: 0, grid: 64, trees: 0, shade: 0, shadow: 1024, bloom: 3, atlas: 1024, town: 0.4, parts: 2500, plume: 7, heat: 0, ao: 0, fine: 0 },
  medium: { label: 'Medium', scale: 1, mp: 2.4, samples: 2, clouds: 0.25, cloudSteps: 26, grid: 96, trees: 96, shade: 1024, shadow: 2048, bloom: 4, atlas: 2048, town: 0.7, parts: 5000, plume: 12, heat: 1, ao: 0, fine: 1 },
  high: { label: 'High', scale: 1, mp: 4.2, samples: 4, clouds: 0.34, cloudSteps: 38, grid: 128, trees: 144, shade: 2048, shadow: 2048, bloom: 5, atlas: 3072, town: 1, parts: 9000, plume: 20, heat: 1, ao: 1, fine: 2 },
  ultra: { label: 'Ultra', scale: 1, mp: 9, samples: 4, clouds: 0.5, cloudSteps: 60, grid: 160, trees: 200, shade: 3072, shadow: 4096, bloom: 5, atlas: 4096, town: 1, parts: 14000, plume: 28, heat: 1, ao: 1, fine: 2 },
};
/** How many pixels to draw: as many as the device manages, exactly the screen's own, or more than that. */
export const RES = { auto: 'Automatic', native: 'Native', super: 'Beyond native' };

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
    const { vs = VS, ...rest } = opts; this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: `precision highp float;\n${vs}`, fragmentShader: `precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;\nin vec2 vUv; out vec4 o;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...rest });
  }
  render(r, target = null, layer = 0) { fsMesh.material = this.mat; r.setRenderTarget(target, layer); r.render(fsScene, fsCam); }
}

export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });

// What is not a number counts as black, and nothing is brighter than the buffers can hold. Written as a plain comparison because compilers may drop isnan().
export const SOUND = 'vec3 sound(vec3 c){ return vec3(c.r>=0.?min(c.r,6e4):0.,c.g>=0.?min(c.g,6e4):0.,c.b>=0.?min(c.b,6e4):0.); }\n';
// first: how bright something has to be to glare, for the step that reads the scene itself, and -1 for the steps after it. At night (below .5) everything glares a little, which lifts the dark.
const DOWN = `${SOUND}uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 d){ vec3 c=texture(t,vUv+d*px).rgb; return c; }
void main(){ vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1));
 vec3 r=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
 if(first>=0.) r=min(sound(r),vec3(60.)); if(first>.5){ float y=max(r.r,max(r.g,r.b)); r*=smoothstep(0.,1.,(y-first)/(first*2.)); } o=vec4(r,1.); }`;
const UP = `uniform sampler2D t; uniform vec2 px; void main(){ vec3 r=texture(t,vUv).rgb*4.; r+=(texture(t,vUv+vec2(px.x,0)).rgb+texture(t,vUv-vec2(px.x,0)).rgb+texture(t,vUv+vec2(0,px.y)).rgb+texture(t,vUv-vec2(0,px.y)).rgb)*2.; r+=texture(t,vUv+px).rgb+texture(t,vUv-px).rgb+texture(t,vUv+vec2(px.x,-px.y)).rgb+texture(t,vUv+vec2(-px.x,px.y)).rgb; o=vec4(r/16.,1.); }`;
// The sun's brightness as the camera sees it, so a wing or a cloud in front of it kills the glare
const GLARE_VS = `in vec3 position; out vec2 vUv; flat out vec3 vSun; uniform sampler2D tScene; uniform vec4 sun; uniform float exposure; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); vec3 c=vec3(0.); if(sun.z>0.){ for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 u=sun.xy+vec2(x,y)*vec2(.0035*sun.w,.0035); if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.) c+=min(textureLod(tScene,u,0.).rgb,vec3(min(90.,38./max(exposure,.05)))); } c/=9.; } vSun=c*smoothstep(0.,.05,min(min(sun.x,1.-sun.x),min(sun.y,1.-sun.y))+.02); }`;
const FINAL = `${SOUND}uniform sampler2D tScene,tBloom,tBend; uniform vec2 px; uniform float exposure,bloom,black,red,grey,hurt,white,contrast,sat,punch,bend; uniform vec3 tintLo,tintHi; uniform vec4 sun; flat in vec3 vSun;
// AgX-style curve: log encode, sigmoid, then a small amount of extra punch
vec3 agx(vec3 v){ v=mat3(.842479,.0423282,.0423757,.0784336,.8784686,.0784336,.0792237,.0791661,.879143)*max(v,vec3(1e-7)); v=clamp((log2(v)+12.47393)/16.5,0.,1.); vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232; v=pow(max(v,0.),vec3(punch)); float l=dot(v,vec3(.2126,.7152,.0722)); v=mix(vec3(l),v,sat*1.22); v=mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074)*v; return clamp(v,0.,1.); }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){
  vec2 u=vUv, ar=vec2(px.y/px.x,1.); if(bend>.5) u=clamp(u+clamp(texture(tBend,vUv).xy,-.03,.03)/ar,px,1.-px);
  vec3 c=sound(texture(tScene,u).rgb)+sound(texture(tBloom,u).rgb)*bloom;
  if(vSun.g>.001){ // veil, streaks and a few faint ghosts across the middle of the lens
    vec2 d=(vUv-sun.xy)*ar, m=(vUv-.5)*ar, k=(sun.xy-.5)*ar; float r=length(d), a=atan(d.y,d.x+1e-6); vec3 g=vSun*(.0021/(r*r*9.+.03)+.0034*exp(-r*2.6));
    g+=vSun*.010*exp(-r*7.)*(pow(abs(sin(a*7.+.4)),14.)+.6*pow(abs(sin(a*11.+1.9)),22.));
    float s1=length(m+k*.42),s2=length(m+k*.86),s3=length(m-k*.36),s4=length(m+k*1.25); g+=vSun*(vec3(.35,.9,.6)*smoothstep(.052,.046,s1)*.0011+vec3(1.,.55,.3)*smoothstep(.10,.02,s2)*.0011+vec3(.4,.6,1.)*smoothstep(.030,.026,s3)*.0014+vec3(.7,.5,1.)*(smoothstep(.150,.140,s4)-smoothstep(.138,.110,s4))*.0009);
    c+=g; }
  c=agx(c*exposure);
  c=mix(tintLo,tintHi,smoothstep(0.,1.,lum(c)))*c;
  c=mix(vec3(.46),c,contrast); c=mix(vec3(lum(c)),c,1.-grey*.9);
  vec2 q=vUv-.5; float v=dot(q,q); c*=1.-v*.26;
  float edge=length(q*vec2(1.15,1.)); c*=mix(1.,smoothstep(.78-black*.85,.32-black*.62,edge),clamp(black*1.6,0.,1.)); c*=1.-smoothstep(.82,1.,black);
  c=mix(c,vec3(.45,.02,.01)*(.35+lum(c)),clamp(red*smoothstep(.1,.75,edge)*1.3,0.,.85));
  c=mix(c,vec3(.5,.04,.02),hurt*smoothstep(.25,.8,edge)); c=mix(c,vec3(1.,.985,.94),white);
  o=vec4(clamp(c,0.,1.),1.);
}`;
// Last step, on finished colours: smooth what is still jagged, fit the picture to the screen's pixels, then crisp it up
const SCREEN = `uniform sampler2D t; uniform vec2 px; uniform float sharp,sub,ratio,time;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec3 T(vec2 u){ return textureLod(t,u,0.).rgb; }
vec3 grow(vec2 u){ vec2 P=u/px-.5,f=fract(P),b=floor(P)+.5,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,A=(b-1.)*px,C=(b+w2/w)*px,D=(b+2.)*px;
 vec4 r=vec4(T(vec2(C.x,A.y)),1.)*w.x*w0.y+vec4(T(vec2(A.x,C.y)),1.)*w0.x*w.y+vec4(T(C),1.)*w.x*w.y+vec4(T(vec2(D.x,C.y)),1.)*w3.x*w.y+vec4(T(vec2(C.x,D.y)),1.)*w.x*w3.y; return clamp(r.rgb/r.a,0.,1.); }
void main(){ vec2 u=vUv, st=px*max(1.,ratio); vec3 m;
 if(ratio>1.05){ vec2 d=st*.27; m=(T(u+d)+T(u-d)+T(u+vec2(d.x,-d.y))+T(u+vec2(-d.x,d.y)))*.25; } else m=ratio<.98?grow(u):T(u);
 vec3 n=T(u+vec2(0.,st.y)),s=T(u-vec2(0.,st.y)),e=T(u+vec2(st.x,0.)),w=T(u-vec2(st.x,0.)),c=m; float ln=L(n),ls=L(s),le=L(e),lw=L(w),lm=L(m),r=max(lm,max(max(ln,ls),max(le,lw))),keep=1.; r-=min(lm,min(min(ln,ls),min(le,lw)));
 if(r>max(.05,lm*.13)){ float a=L(T(u+vec2(-st.x,st.y))),b=L(T(u+st)),f=L(T(u-st)),g=L(T(u+vec2(st.x,-st.y)));
  bool h=abs(a+b-2.*ln)+2.*abs(lw+le-2.*lm)+abs(f+g-2.*ls)>=abs(a+f-2.*lw)+2.*abs(ln+ls-2.*lm)+abs(b+g-2.*le);
  float A=h?ls:lw,B=h?ln:le,ga=abs(A-lm),gb=abs(B-lm),k=h?st.y:st.x,tol=.25*max(ga,gb),mid=.5*(B+lm); if(ga>=gb){ k=-k; mid=.5*(A+lm); }
  vec2 q=u+(h?vec2(0.,k*.5):vec2(k*.5,0.)),d=h?vec2(st.x,0.):vec2(0.,st.y),p1=q-d,p2=q+d; float l1=L(T(p1))-mid,l2=L(T(p2))-mid; bool e1=abs(l1)>=tol,e2=abs(l2)>=tol;
  for(int i=0;i<7;i++){ if(e1&&e2) break; float z=i<3?1.5:i<5?2.:4.; if(!e1){ p1-=d*z; l1=L(T(p1))-mid; e1=abs(l1)>=tol; } if(!e2){ p2+=d*z; l2=L(T(p2))-mid; e2=abs(l2)>=tol; } }
  float d1=h?u.x-p1.x:u.y-p1.y,d2=h?p2.x-u.x:p2.y-u.y,off=((d1<d2?l1:l2)<0.)!=(lm-mid<0.)?.5-min(d1,d2)/(d1+d2):0.,av=clamp(abs(((ln+ls+le+lw)*2.+a+b+f+g)/12.-lm)/r,0.,1.); av=(3.-2.*av)*av*av; off=max(off,av*av*sub);
  if(off>.02){ c=T(u+(h?vec2(0.,off*k):vec2(off*k,0.))); keep=.35; } }
 vec3 lo=min(m,min(min(n,s),min(e,w))),hi=max(m,max(max(n,s),max(e,w))),a=sqrt(clamp(min(lo,1.-hi)/max(hi,vec3(.004)),0.,1.))*(-.2*sharp*keep); c=clamp((c+(n+s+e+w)*a)/(1.+4.*a),0.,1.);
 o=vec4(c+(h12(gl_FragCoord.xy+fract(time)*61.)-.5)/190.,1.); }`;

export class Gfx {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    r.autoClear = false; r.setClearColor(0, 0); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.name = 'high'; this.q = { ...PRESETS.high }; this.dyn = 1; this.size = new THREE.Vector2();
    this.dt = 1 / 60; this.fx = { black: 0, red: 0, grey: 0, hurt: 0, white: 0 };
    this.down = new Pass(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = new Pass(UP, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.final = new Pass(FINAL, { tScene: { value: null }, tBloom: { value: null }, tBend: { value: null }, bend: { value: 0 }, sun: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, exposure: { value: 0.3 }, bloom: { value: 0.09 }, black: { value: 0 }, red: { value: 0 }, grey: { value: 0 }, hurt: { value: 0 }, white: { value: 0 }, contrast: { value: 1.04 }, sat: { value: 1 }, punch: { value: 1.42 }, tintLo: { value: new THREE.Color(0.97, 1, 1.04) }, tintHi: { value: new THREE.Color(1.02, 1, 0.975) } }, { vs: GLARE_VS });
    this.screen = new Pass(SCREEN, { t: { value: null }, px: { value: new THREE.Vector2() }, sharp: { value: 0.4 }, sub: { value: 0.3 }, ratio: { value: 1 }, time: { value: 0 } });
    this.res = 'auto'; this.focal = 1; const gl = r.getContext(); this.most = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    this.copy = new Pass('uniform sampler2D t; void main(){ o=texture(t,vUv); }', { t: { value: null } });
  }

  setQuality(name) { this.name = PRESETS[name] ? name : 'high'; this.q = { ...PRESETS[this.name] }; this.dyn = 1; this.onQuality?.(this.q); this.targets(true); }

  /** w and h in page units; exact is the screen's own pixel count when the browser tells it. */
  resize(w, h, dpr, exact) { this.cw = w; this.ch = h; this.dpr = dpr; this.exact = exact; this.targets(true); }
  /** The page in the screen's own pixels. */
  get native() { return this.exact ?? [Math.round(this.cw * this.dpr), Math.round(this.ch * this.dpr)]; }
  setRes(res) { res = RES[res] ? res : 'auto'; if (res === this.res) return; this.res = res; this.dyn = 1; this.targets(true); }

  targets(force) {
    if (!this.cw) return; const q = this.q, [W, H] = this.native, css = this.cw * this.ch;
    // Automatic keeps to the preset's pixel count and lets the last step fit it to the screen; the others take the screen's pixels as they are
    let k = 1, c = 1; if (this.res === 'auto') { c = Math.min(1, Math.max(Math.sqrt(css / (W * H)), Math.sqrt((q.mp * 1.5e6) / (W * H)))); k = Math.min(1, Math.sqrt((q.mp * 1e6) / (W * H))) * q.scale * this.dyn; } else if (this.res === 'super') k = Math.max(1, Math.min(1.5, Math.sqrt(17e6 / (W * H))));
    k = Math.min(k, this.most / Math.max(W, H)); this.r.setPixelRatio(1); const sw = Math.max(1, Math.round(W * c)), sh = Math.max(1, Math.round(H * c)); if (this.sw !== sw || this.sh !== sh) this.r.setSize((this.sw = sw), (this.sh = sh), false);
    const w = Math.max(64, Math.round(W * k)), h = Math.max(64, Math.round(H * k));
    if (!force && this.scene && this.scene.width === w && this.scene.height === h) return;
    for (const t of [this.scene, this.comp, this.ldr, this.bend, ...(this.mips ?? [])]) t?.dispose();
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter; const mp = (w * h) / 1e6;
    this.scene = rt(w, h, { depthBuffer: true, depthTexture: depth, samples: mp > 10 || (mp > 6 && this.name !== 'ultra') ? Math.min(2, q.samples) : q.samples });
    this.comp = rt(w, h); this.ldr = rt(w, h, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' }); this.bend = q.heat ? rt(w >> 2, h >> 2) : null;
    this.mips = []; let mw = w, mh = h; for (let i = 0; i < q.bloom; i++) { mw = Math.max(4, mw >> 1); mh = Math.max(4, mh >> 1); this.mips.push(rt(mw, mh)); }
    this.w = w; this.h = h; this.onTargets?.(w, h);
  }

  /** Adjusts internal resolution to hold the frame rate. */
  adapt(ms) {
    this.avg = this.avg ? this.avg * 0.96 + ms * 0.04 : ms;
    if (this.res !== 'auto') return; this.hold = (this.hold ?? 0) + 1; if (this.hold < 90) return;
    let d = this.dyn; this.good = this.avg < 17.8 ? (this.good ?? 0) + 1 : 0;
    // a 60 Hz screen never shows more than 16.7 ms, so after a steady spell try one step up, and wait longer each time it fails
    if (this.avg > 21) { if (this.tried > 0) this.wait = Math.min(40, (this.wait ?? 4) * 2); this.tried = 0; d = Math.max(0.55, d - 0.1); } else if (d < 1 && (this.avg < 13.5 || this.good >= (this.wait ?? 4))) { d = Math.min(1, d + 0.05); this.good = 0; this.tried = 4; } else if (this.tried > 0) this.tried--;
    if (d !== this.dyn) { this.dyn = d; this.targets(); this.avg = 0; } this.hold = 0;
  }

  bloomPass(src, threshold) {
    const { r, down, up, mips } = this; let t = src, w = this.w, h = this.h;
    for (let i = 0; i < mips.length; i++) { down.u.t.value = t.texture; down.u.px.value.set(1 / w, 1 / h); down.u.first.value = i ? -1 : threshold; down.render(r, mips[i]); t = mips[i]; w = t.width; h = t.height; }
    for (let i = mips.length - 1; i > 0; i--) { up.u.t.value = mips[i].texture; up.u.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.render(r, mips[i - 1]); }
  }

  /** Tone mapping, glare and grading, then the last step to the screen. */
  finish(time, bend, sun) {
    const u = this.final.u, z = this.screen.u, ratio = this.w / this.sw; this.bloomPass(this.comp, 1.1 / u.exposure.value);
    u.tScene.value = this.comp.texture; u.tBloom.value = this.mips[0].texture; u.tBend.value = this.bend?.texture ?? null; u.bend.value = bend && this.bend ? 1 : 0; u.px.value.set(1 / this.w, 1 / this.h); if (sun) u.sun.value.copy(sun); else u.sun.value.set(0, 0, 0, 0);
    for (const k of ['black', 'red', 'grey', 'hurt', 'white']) u[k].value = clamp(this.fx[k]);
    this.final.render(this.r, this.ldr);
    z.t.value = this.ldr.texture; z.px.value.set(1 / this.w, 1 / this.h); z.ratio.value = ratio; z.sharp.value = ratio < 0.98 ? 0.75 : ratio > 1.05 ? 0.25 : 0.45; z.sub.value = this.q.samples ? 0.25 : 0.7; z.time.value = time; this.screen.render(this.r, null);
  }
}
