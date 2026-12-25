// Smoke, fire, trails, tracers, plumes and glows. Particles are simulated in
// the vertex shader: the CPU only writes a particle once, when it is born.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './atmo.js';
import { LOGFC } from './gfx.js';
import { TAU, clamp } from '../lib/util.js';

const HEAD = `
uniform sampler2D tDepth,tAmb,tNz; uniform vec3 sunC; uniform float time,emi; uniform vec2 res;
${AIR_GLSL}
float sceneW(){ return exp2(texture2D(tDepth,gl_FragCoord.xy/res).r*2./${LOGFC.toFixed(8)})-1.; }
`;
const PART_VS = `
attribute vec4 a0,a1,a2,a3; attribute vec3 a4; uniform float time; varying vec2 vQ; varying vec4 vC; varying vec3 vR,vRt,vUp; varying vec4 vT; varying float vW;
void main(){ float age=time-a0.w,life=a1.w,u=age/life; gl_Position=vec4(2.,2.,2.,1.); if(u<0.||u>=1.) return; float type=floor(a2.z),seed=fract(a2.z); float dr=max(a2.w,.001); vec3 p=a0.xyz+a1.xyz*(1.-exp(-dr*age))/dr; p.y+=type==2.||type==6.||type==7.?-.5*a4.x*age*age:a4.x*(age-(1.-exp(-1.2*age))/1.2); 
 float g=type==3.||type==4.?u:1.-exp(-3.2*u); float s=mix(a2.x,a2.y,g); vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 q=position.xy; vR=p-cameraPosition;
 if(type==2.){ vec3 v=a1.xyz*exp(-dr*age)-vec3(0.,a4.x*age,0.); vec3 vd=normalize(vR),sd=normalize(cross(v,vd)+1e-5); vR+=sd*q.x*s+v*q.y*a4.y; }
 else { float r=seed*6.283+a4.y*age; q=mat2(cos(r),-sin(r),sin(r),cos(r))*q; vR+=(rt*q.x+up*q.y)*s; }
 vQ=position.xy; vC=a3; vT=vec4(u,type,seed,s); vRt=rt*cos(seed*6.283+a4.y*age)+up*sin(seed*6.283+a4.y*age); vUp=up*cos(seed*6.283+a4.y*age)-rt*sin(seed*6.283+a4.y*age); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.); vW=gl_Position.w; }`;
const PART_FS = `
${HEAD} varying vec2 vQ; varying vec4 vC; varying vec3 vR,vRt,vUp; varying vec4 vT; varying float vW;
void main(){ float r=length(vQ),u=vT.x,ty=floor(vT.y+.5); if(r>1.&&ty!=2.) discard; float sw=sceneW(), soft=clamp((sw-vW)/(vT.w*.6+.2),0.,1.); if(soft<=0.) discard; soft*=smoothstep(.4,1.6+vT.w*.4,vW);
 vec3 c=vec3(0.); float a=0.;
 if(ty==0.||ty==5.||ty==6.){ vec4 n=texture2D(tNz,vQ*.17+vT.z*vec2(7.3,3.1)+u*.05), m=texture2D(tNz,vQ*.52+vT.z*vec2(1.7,9.2)-u*.08); float k=n.r*.62+m.b*.38; float sh=ty==5.?1.-r*r:smoothstep(1.,.12,r+(k-.5)*1.15); a=vC.a*sh*smoothstep(0.,.05,u)*pow(1.-u,ty==0.?1.1:1.5); a=min(a,1.);
  vec3 N=normalize(vRt*(vQ.x+(k-.5)*.9)+vUp*(vQ.y+(m.g-.5)*.9)-normalize(vR)*sqrt(max(0.,1.-r*r))); float nl=dot(N,tlSun)*.5+.5; vec3 up=texture2D(tAmb,vec2(.25,.5)).rgb; float ph=.75+1.3*pow(max(dot(normalize(vR),tlSun),0.),6.)*(1.-a*.6); vec3 col=vC.rgb*(sunC*(nl*nl*.8+.08)*ph+up*(.55+.35*N.y))/3.14159*(.72+.5*k); c=tlAir(col,vR,cameraPosition.y)*a; }
 else if(ty==1.){ vec4 n=texture2D(tNz,vQ*.2+vT.z*vec2(5.1,2.7)+vec2(0.,-u*.25)), m=texture2D(tNz,vQ*.6+vT.z*vec2(2.9,8.1)-u*.3); float k=n.r*.6+m.b*.4, sh=smoothstep(1.,.05,r+(k-.5)*1.5), h=clamp((1.-u*1.15)*1.25-r*.55+(k-.5)*1.5,0.,1.); a=sh*vC.a*(1.-u*u); vec3 f=mix(vec3(.9,.13,.015),mix(vec3(1.,.4,.07),vec3(1.,.74,.36),smoothstep(.5,1.,h)),smoothstep(.02,.45,h))*h*h*(3.-2.*h); vec3 sm=vec3(.05,.045,.04)*(sunC*.4+texture2D(tAmb,vec2(.25,.5)).rgb)/3.14159; c=(f*vC.rgb*mix(9.,21.,smoothstep(.5,1.,h))*emi+sm)*a; a*=.94; }
 else if(ty==2.){ float k=smoothstep(1.,0.,abs(vQ.x))*smoothstep(1.,.2,abs(vQ.y)); c=vC.rgb*vC.a*k*emi*(1.-u)*(1.-u); }
 else if(ty==3.){ float an=atan(vQ.y,vQ.x), st=pow(abs(cos(an*3.+vT.z*9.)),14.)*.6*smoothstep(1.,.1,r)+exp(-r*r*9.); c=vC.rgb*vC.a*st*smoothstep(1.,.6,r)*(1.-u)*emi; }
 else if(ty==4.){ float k=exp(-pow((r-.86)*13.,2.)); a=k*vC.a*(1.-u)*(1.-u); c=vC.rgb*(sunC+texture2D(tAmb,vec2(.25,.5)).rgb)/3.14*a; }
 else { c=vC.rgb*vC.a*exp(-r*r*5.)*emi*(1.-u); }
 gl_FragColor=vec4(c*soft,a*soft); }`;

const TRAIL_VS = `
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; uniform float time; uniform vec4 shape; varying vec2 vQ; varying vec3 vR,vS; varying vec2 vA; varying float vW;
void main(){ float age=max(0.,time-a0.w); float w=(shape.x+shape.y*pow(age,.55))*a2.y; vec3 p=a0.xyz; p.y+=shape.z*age; vR=p-cameraPosition; vec3 v=normalize(vR); vec3 s=normalize(cross(a1.xyz,v)+1e-5); vS=s; vR+=s*a1.w*w; vQ=vec2(a1.w,a2.x); vA=vec2(age,a2.z); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.); vW=gl_Position.w; }`;
const TRAIL_FS = `
${HEAD} uniform vec4 col; uniform vec4 shape; uniform vec2 fade; varying vec2 vQ; varying vec3 vR,vS; varying vec2 vA; varying float vW;
void main(){ float sw=sceneW(); float w=shape.x+shape.y*pow(vA.x,.55), soft=clamp((sw-vW)/(w*.5+.1),0.,1.); if(soft<=0.) discard; float r=abs(vQ.x); vec4 n=texture2D(tNz,vec2(vQ.x*.06*max(w,1.),vQ.y*.012)), m=texture2D(tNz,vec2(vQ.x*.15,vQ.y*.045)); float k=n.r*.55+m.b*.45; float puff=clamp(vA.x*1.4,0.,1.); float sh=smoothstep(1.,.15,r+(k-.5)*1.2*puff); float a=col.a*sh*vA.y*pow(clamp(1.-vA.x/fade.x,0.,1.),1.6)*mix(1.,.45+1.1*k,puff)*smoothstep(0.,fade.y,vA.x); a=clamp(a,0.,1.); vec3 v=normalize(vR); vec3 N=normalize(vS*(vQ.x+(k-.5))-v*sqrt(max(0.,1.-r*r))); float nl=dot(N,tlSun)*.5+.5; float ph=.75+1.2*pow(max(dot(v,tlSun),0.),6.); vec3 c=col.rgb*(sunC*(nl*nl*.8+.08)*ph+texture2D(tAmb,vec2(.25,.5)).rgb*(.6+.3*N.y))/3.14159*(.75+.45*k); c=tlAir(c,vR,cameraPosition.y); a*=soft*smoothstep(.5,4.,vW); gl_FragColor=vec4(c*a,a); }`;

const TRACER_VS = `attribute vec4 a0,a1; attribute vec3 a2; varying vec2 vQ; varying vec4 vC; varying float vW; uniform vec2 res; void main(){ vec3 r=a0.xyz-cameraPosition; vec3 v=normalize(r), s=normalize(cross(a1.xyz,v)+1e-5); float d=length(r), px=d*2./(projectionMatrix[1][1]*res.y); float w=max(a1.w,px*1.1); r+=s*position.x*w-a1.xyz*a0.w*(position.y*.5+.5)+a1.xyz*position.y*w*.5; vQ=position.xy; vC=vec4(a2,min(1.,a1.w/(px*.5)+.35)); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*r,1.); vW=gl_Position.w; }`;
const TRACER_FS = `${HEAD} varying vec2 vQ; varying vec4 vC; varying float vW; void main(){ if(sceneW()<vW) discard; float k=exp(-vQ.x*vQ.x*4.)*smoothstep(1.,-.6,vQ.y)*smoothstep(-1.,-.85,vQ.y); gl_FragColor=vec4((vC.rgb+vec3(.6)*exp(-vQ.x*vQ.x*18.))*k*vC.a*emi,0.); }`;

const GLOW_VS = `attribute vec4 a0,a1; attribute vec2 a2; varying vec2 vQ; varying vec4 vC; varying float vW,vK; uniform vec2 res; void main(){ vec3 r=a0.xyz-cameraPosition; float d=length(r), px=d*2./(projectionMatrix[1][1]*res.y), s=max(a0.w,px*a2.x); vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); r+=(rt*position.x+up*position.y)*s; vQ=position.xy; vC=a1; vK=a2.y; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*r,1.); vW=gl_Position.w; }`;
const GLOW_FS = `${HEAD} varying vec2 vQ; varying vec4 vC; varying float vW,vK; void main(){ if(sceneW()<vW*.9985-1.5) discard; float r=length(vQ); if(r>1.) discard; if(vK>.5&&vK<1.5){ float a=smoothstep(1.,.2,r)*vC.a; gl_FragColor=vec4(vC.rgb*a,a); return; } float g=exp(-r*r*7.)+.35*exp(-r*3.5)*(1.-r); if(vK>1.5){ g+=.5*exp(-abs(vQ.y)*26.)*pow(1.-r,2.)+.3*exp(-abs(vQ.x)*26.)*pow(1.-r,2.); } gl_FragColor=vec4(vC.rgb*g*vC.a*emi*smoothstep(1.,.8,r),0.); }`;

const PLUME_VS = `attribute vec4 a0; varying vec3 vN,vR,vP; varying vec4 vK; varying float vW; void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vN=normalize(mat3(m)*normal); vR=w.xyz-cameraPosition; vP=position; vK=a0; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.); vW=gl_Position.w; }`;
const PLUME_FS = `${HEAD} varying vec3 vN,vR,vP; varying vec4 vK; varying float vW; void main(){ if(sceneW()<vW-.02) discard; float f=abs(dot(normalize(vN),normalize(vR))), z=vP.z, k=vK.x; float n=texture2D(tNz,vec2(vP.x*.2+vK.y,z*.35-time*3.7)).r; float len=.16+.84*k*(.74+.45*n), u=z/len; float body=(.25+.75*pow(f,1.2))*pow(clamp(1.-u,0.,1.),1.1)*smoothstep(0.,.02,z)*smoothstep(0.,.18,f); float dm=0.; for(int i=0;i<6;i++){ float c=(float(i)+.6)*.12; float w=.022+.007*float(i); dm+=exp(-pow((z-c)/w,2.))*pow(.74,float(i)); } dm*=pow(f,3.)*step(u,1.); float flick=.9+.22*sin(time*61.+vK.y*40.)*n; vec3 hot=mix(vec3(1.,.36,.06),vec3(.3,.42,1.),vK.z*.75*exp(-z*3.4)*(1.-.5*f)), core=mix(vec3(1.,.55,.2),vec3(1.,.68,.42),vK.z); vec3 c=(hot*body*(.8+1.3*exp(-z*3.))*3.1+core*dm*5.6)*k*flick*vK.w; gl_FragColor=vec4(c*emi,0.); }`;

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const rnd = (a = 1) => (Math.random() * 2 - 1) * a, rr = (a, b) => a + Math.random() * (b - a);
const _d = new THREE.Vector3(), _a = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Matrix4();

class Trail {
  constructor(fx, N = 150) {
    this.fx = fx; this.N = N; const g = (this.g = new THREE.BufferGeometry()); this.a0 = new THREE.BufferAttribute(new Float32Array(N * 8), 4); this.a1 = new THREE.BufferAttribute(new Float32Array(N * 8), 4); this.a2 = new THREE.BufferAttribute(new Float32Array(N * 8), 4);
    for (const [k, a] of [['a0', this.a0], ['a1', this.a1], ['a2', this.a2]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setAttribute('position', this.a0); const ix = []; for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.mat = new THREE.ShaderMaterial({ vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, uniforms: { ...fx.u, col: { value: new THREE.Vector4(1, 1, 1, 1) }, shape: { value: new THREE.Vector4(0.3, 1, 0, 0) }, fade: { value: new THREE.Vector2(8, 0.05) } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; fx.scene.add(this.mesh); this.last = new THREE.Vector3(); this.live = false;
  }
  start({ color = [0.9, 0.9, 0.9], alpha = 0.8, w0 = 0.3, grow = 1, rise = 0, life = 8, gap = 0.05, delay = 0.04 }) { const u = this.mat.uniforms; u.col.value.set(...color, alpha); u.shape.value.set(w0, grow, rise, 0); u.fade.value.set(life, delay); this.life = life; this.gap = gap; this.n = 0; this.t = 0; this.len = 0; this.on = true; this.live = true; this.end = Infinity; this.mesh.visible = false; return this; }
  /** Call every frame while emitting; k scales opacity (0 leaves a gap). */
  push(p, k = 1, w = 1) {
    if (!this.on) return; const t = this.fx.time, A = this.a0.array; if (!this.n) this.add(p, t, k, w);
    const age = t - this.t; if (age >= this.gap || this.n < 2) this.add(p, t, k, w); else { const i = (this.n - 1) * 8; for (const o of [0, 4]) { A[i + o] = p.x; A[i + o + 1] = p.y; A[i + o + 2] = p.z; A[i + o + 3] = t; } this.aim(this.n - 1); }
    this.dirty();
  }
  add(p, t, k, w) {
    const N = this.N; if (this.n === N) { for (const a of [this.a0, this.a1, this.a2]) a.array.copyWithin(0, 8); this.n--; } const i = this.n * 8, A = this.a0.array, B = this.a1.array, C = this.a2.array; if (this.n) this.len += this.last.distanceTo(p); this.last.copy(p);
    for (const o of [0, 4]) { A[i + o] = p.x; A[i + o + 1] = p.y; A[i + o + 2] = p.z; A[i + o + 3] = t; B[i + o + 3] = o ? 1 : -1; C[i + o] = this.len; C[i + o + 1] = w; C[i + o + 2] = k; } this.n++; this.t = t; this.aim(this.n - 1); if (this.n > 1) this.aim(this.n - 2);
  }
  aim(j) { const A = this.a0.array, B = this.a1.array, a = Math.max(0, j - 1) * 8, b = Math.min(this.n - 1, j + 1) * 8, i = j * 8, x = A[b] - A[a], y = A[b + 1] - A[a + 1], z = A[b + 2] - A[a + 2], l = Math.hypot(x, y, z) || 1; for (const o of [0, 4]) { B[i + o] = x / l; B[i + o + 1] = y / l; B[i + o + 2] = z / l; } }
  dirty() { this.a0.needsUpdate = this.a1.needsUpdate = this.a2.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, this.n - 1) * 6); this.mesh.visible = this.n > 1; }
  stop() { if (this.on) { this.on = false; this.end = this.fx.time + this.life; } }
  kill() { this.on = false; this.live = false; this.mesh.visible = false; }
}

export class FX {
  constructor(world, max = 9000) {
    this.w = world; this.scene = world.fxScene; this.time = 0; this.max = max; this.i = 0; const { atmo, gfx } = world;
    this.u = { ...AIR, tDepth: { value: null }, tAmb: { value: atmo.tA.texture }, tNz: { value: world.noise }, sunC: { value: atmo.sunCol }, time: { value: 0 }, emi: { value: 1 }, res: { value: new THREE.Vector2(1, 1) } }; this.gfx = gfx;
    const pre = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, mat = (v, f, o = {}) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: this.u, ...pre, ...o });
    const g = quad(); this.A = [4, 4, 4, 4, 3].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a' + k, a); return a; }); this.A[0].array.fill(-1e6); this.A[1].array.fill(1); g.instanceCount = max; this.pg = g;
    const add = (geo, m, o) => { const x = new THREE.Mesh(geo, m); x.frustumCulled = false; x.renderOrder = o; this.scene.add(x); return x; };
    this.lo = max; this.hi = -1; this.pm = add(g, mat(PART_VS, PART_FS), 2); this.trails = [];
    this.nT = 700; const tg = quad(); this.T = [4, 4, 3].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.nT * n), n); a.setUsage(THREE.StreamDrawUsage); tg.setAttribute('a' + k, a); return a; }); tg.instanceCount = 0; this.tm = add(tg, mat(TRACER_VS, TRACER_FS), 4); this.tn = 0;
    this.nG = 400; const gg = quad(); this.G = [4, 4, 2].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.nG * n), n); a.setUsage(THREE.StreamDrawUsage); gg.setAttribute('a' + k, a); return a; }); gg.instanceCount = 0; this.gm = add(gg, mat(GLOW_VS, GLOW_FS), 5); this.gn = 0;
    const cg = new THREE.CylinderGeometry(0.42, 1, 1, 14, 10, true); cg.translate(0, 0.5, 0); cg.rotateX(Math.PI / 2); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = (1 + 0.16 * Math.sin(Math.min(1, z * 3) * Math.PI)); p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k); } } this.nP = 64; this.pk = new THREE.InstancedBufferAttribute(new Float32Array(this.nP * 4), 4); this.pk.setUsage(THREE.StreamDrawUsage); cg.setAttribute('a0', this.pk); this.plm = new THREE.InstancedMesh(cg, mat(PLUME_VS, PLUME_FS, { side: THREE.DoubleSide }), this.nP); this.plm.frustumCulled = false; this.plm.renderOrder = 3; this.scene.add(this.plm); this.pn = 0;
    this.fires = []; this.flash = new THREE.PointLight('#ffb070', 0, 400, 1.6); world.scene.add(this.flash); this.shake = 0; this.listeners = [];
  }
  setTime() { this.u.emi.value = Math.pow(0.31 / this.w.atmo.exposure, 0.86); }

  spawn(type, p, vx, vy, vz, life, s0, s1, r, g, b, a, drag = 1, buoy = 0, spin = 0) {
    const i = this.i, [A, B, C, D, E] = this.A; this.i = (i + 1) % this.max; let k = i * 4; A.array[k] = p.x; A.array[k + 1] = p.y; A.array[k + 2] = p.z; A.array[k + 3] = this.time + (this.delay || 0); B.array[k] = vx; B.array[k + 1] = vy; B.array[k + 2] = vz; B.array[k + 3] = life; C.array[k] = s0; C.array[k + 1] = s1; C.array[k + 2] = type + Math.random() * 0.999; C.array[k + 3] = drag; D.array[k] = r; D.array[k + 1] = g; D.array[k + 2] = b; D.array[k + 3] = a; k = i * 3; E.array[k] = buoy; E.array[k + 1] = spin; E.array[k + 2] = 0; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  far(p) { return this.w.camera.position.distanceTo(p); }

  // ---- composed effects -------------------------------------------------------
  flashAt(p, size, k = 1) { this.spawn(3, p, 0, 0, 0, 0.12, size * 0.5, size * 1.8, 1, 0.82, 0.55, 90 * k, 1); const d = this.far(p), I = size * size * 26 * k; if (I / (d * d + 100) > this.flash.intensity / (this.flash.position.distanceToSquared(this.w.camera.position) + 100)) { this.flash.position.copy(p); this.flash.intensity = I * this.u.emi.value; this.flash.distance = size * 40; } }
  sparks(p, n, sp, v, len = 0.03) { for (let i = 0; i < n; i++) { _d.set(rnd(), rnd(), rnd()).normalize().multiplyScalar(rr(0.35, 1) * sp); this.spawn(2, p, _d.x + v.x, _d.y + v.y, _d.z + v.z, rr(0.25, 1), 0.06, 0.03, 1, 0.62, 0.25, 60, 0.7, 9.8, len); } }
  /** A warhead or aircraft bursting in the air. */
  burst(p, size, v = ZERO, dark = 0.5) {
    const d = this.far(p), n = d > 9000 ? 0.4 : 1; this.flashAt(p, size); this.shakeFrom(p, size);
    for (let i = 0; i < 9 * n; i++) { _d.set(rnd(), rnd(), rnd()).multiplyScalar(size * 1.5); this.spawn(1, p, v.x * 0.35 + _d.x, v.y * 0.35 + _d.y, v.z * 0.35 + _d.z, rr(0.35, 0.8), size * 0.2, size * rr(0.45, 0.85), 1, 1, 1, 1, 3, 2, rnd(1.5)); }
    this.delay = 0.16; for (let i = 0; i < 12 * n; i++) { this.delay = rr(0.1, 0.5); _d.set(rnd(), rnd(), rnd()).multiplyScalar(size * 1.3); const c = lerpc(0.55, 0.12, dark * rr(0.6, 1)); this.spawn(0, p, v.x * 0.3 + _d.x, v.y * 0.3 + _d.y, v.z * 0.3 + _d.z, rr(2.2, 5.5), size * 0.25, size * rr(0.7, 1.35), c, c * 0.98, c * 0.95, 0.75, 2.4, 0.6, rnd(0.6)); } this.delay = 0;
    if (d < 7000) this.sparks(p, Math.round(18 * n), 55 + size * 4, _w.copy(v).multiplyScalar(0.5));
  }
  /** Something hitting the ground or the sea. */
  impact(p, size, water, o = {}) {
    const d = this.far(p), n = d > 9000 ? 0.45 : 1, S = size; this.shakeFrom(p, S * 1.3); _a.copy(p); _a.y += S * 0.12;
    if (water) { this.flashAt(_a, S * 0.6, 0.4); for (let i = 0; i < 16 * n; i++) { const k = rr(0.4, 1); this.spawn(6, _a, rnd(S * 0.45), S * k * 2.1, rnd(S * 0.45), rr(1.4, 2.8), S * 0.1, S * rr(0.3, 0.6), 0.85, 0.9, 0.93, 0.8, 0.6, 9.8, rnd(0.6)); } for (let i = 0; i < 12 * n; i++) { const g = (i / 12) * TAU; this.spawn(6, _a, Math.cos(g) * S * 1.1, S * 0.3, Math.sin(g) * S * 1.1, rr(1, 2), S * 0.12, S * 0.5, 0.85, 0.9, 0.93, 0.5, 1.6, 4, 0); } return; }
    if (S > 3) { this.flashAt(_a, S * 1.1); for (let i = 0; i < 9 * n; i++) this.spawn(1, _a, rnd(S * 0.9), S * rr(0.3, 1.5), rnd(S * 0.9), rr(0.4, 0.95), S * 0.2, S * rr(0.4, 0.8), 1, 1, 1, 1, 2.6, 3, rnd(1.4)); if (S > 14) this.spawn(4, _a, 0, 0, 0, 0.55, S * 0.4, S * 4.2, 1, 1, 1, 0.22, 1); }
    const [cr, cg, cb] = o.dirt ?? this.dirt ?? [0.3, 0.25, 0.18];
    for (let i = 0; i < (S > 3 ? 15 : 4) * n; i++) { const k = Math.random(); this.spawn(0, _a, rnd(S * 0.75), S * (0.4 + k * 1.9), rnd(S * 0.75), rr(1.6, 4.4), S * 0.16, S * rr(0.45, 0.95), cr, cg, cb, 0.85, 1.7, -0.6, rnd(0.6)); }
    if (S > 6) { for (let i = 0; i < 14 * n; i++) { const g = Math.random() * TAU, k = rr(0.9, 1.7) * S; this.spawn(0, _a, Math.cos(g) * k, S * 0.12, Math.sin(g) * k, rr(1.8, 3.8), S * 0.2, S * 0.8, cr * 1.2, cg * 1.2, cb * 1.2, 0.5, 2.1, 0.2, rnd(0.4)); } for (let i = 0; i < 9 * n; i++) { this.delay = rr(0.15, 0.7); const c = rr(0.05, 0.16); this.spawn(0, _a, rnd(S * 0.4), S * rr(0.5, 1.5), rnd(S * 0.4), rr(4, 10), S * 0.3, S * rr(0.9, 1.7), c, c, c, 0.7, 1.2, 2.2, rnd(0.3)); } this.delay = 0; if (d < 6000) this.sparks(_a, Math.round(16 * n), S * 3.2, ZERO); }
  }
  shakeFrom(p, size) { const d = this.far(p); this.shake = Math.min(1.6, this.shake + clamp((size * 9) / (d + 20) - 0.05, 0, 1.2)); }
  /** Keeps burning at a fixed point, or follows a moving one if given a function. */
  fire(at, size, time, o = {}) { const f = { at, size, t: time, acc: 0, ...o }; this.fires.push(f); return f; }

  trail(o) { let t = this.trails.find((x) => !x.live); if (!t) { if (this.trails.length >= 90) { t = this.trails.reduce((a, b) => (a.end < b.end ? a : b)); t.kill(); } else { t = new Trail(this); this.trails.push(t); } } t.mesh.renderOrder = 1; return t.start(o); }

  // ---- rebuilt every frame --------------------------------------------------------
  begin() { this.tn = this.gn = this.pn = 0; }
  tracer(p, dir, len, w, r, g, b) { const i = this.tn; if (i >= this.nT) return; this.tn++; const [A, B, C] = this.T; A.array.set([p.x, p.y, p.z, len], i * 4); B.array.set([dir.x, dir.y, dir.z, w], i * 4); C.array.set([r, g, b], i * 3); }
  /** kind 0 soft glow, 1 opaque dot, 2 star. minPx keeps it visible far away. */
  glow(p, size, r, g, b, k = 1, minPx = 0, kind = 0) { const i = this.gn; if (i >= this.nG) return; this.gn++; const [A, B, C] = this.G; A.array.set([p.x, p.y, p.z, size], i * 4); B.array.set([r, g, b, k], i * 4); C.array.set([minPx, kind], i * 2); }
  /** Afterburner flame: matrix places the nozzle, +z is the flow direction. */
  plume(m, r, len, k, tint, seed, gain = 1) { const i = this.pn; if (i >= this.nP || k <= 0.01) return; this.pn++; _s.makeScale(r, r, len); this.plm.setMatrixAt(i, _m.multiplyMatrices(m, _s)); this.pk.array.set([k, seed, tint, gain], i * 4); }

  update(dt) {
    this.time += dt; const u = this.u; u.time.value = this.time; u.tDepth.value = this.gfx.scene.depthTexture; u.res.value.set(this.gfx.w, this.gfx.h); this.flash.intensity *= Math.exp(-dt * 11); if (this.flash.intensity < 0.01) this.flash.intensity = 0; this.shake *= Math.exp(-dt * 3.4);
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.t -= dt; const p = typeof f.at === 'function' ? f.at() : f.at; if (f.t <= 0 || !p) { this.fires.splice(i, 1); continue; } const d = this.far(p); if (d > 26000) continue; const S = f.size * clamp(f.t / 4, 0.3, 1), rate = d > 8000 ? 3 : 7; f.acc += dt * rate; while (f.acc > 1) { f.acc--; const v = f.vel ?? ZERO; _a.set(p.x + rnd(S * 0.3), p.y + S * 0.1, p.z + rnd(S * 0.3)); if (!f.smokeOnly) this.spawn(1, _a, v.x + rnd(S * 0.3), v.y + S * rr(0.5, 1.1), v.z + rnd(S * 0.3), rr(0.5, 0.9), S * 0.22, S * rr(0.35, 0.6), 1, 1, 1, 0.9, 1, 3, rnd(1)); const c = f.white ? 0.6 : rr(0.03, 0.1); this.spawn(0, _a, v.x + rnd(S * 0.25) + 2.5, v.y + S * rr(0.6, 1.3) + 2, v.z + rnd(S * 0.25) + 1.2, rr(5, 11), S * 0.32, S * rr(1.4, 2.6), c, c, c, 0.62, 0.35, 2.6, rnd(0.25)); } }
    for (const t of this.trails) if (t.live && !t.on && this.time > t.end) t.kill();
  }
  /** Uploads what changed; call once per frame just before drawing. */
  flush() {
    if (this.hi >= this.lo) { for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; } this.lo = this.max; this.hi = -1; }
    const up = (list, n, m) => { m.geometry.instanceCount = n; m.visible = n > 0; if (n) for (const a of list) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }; up(this.T, this.tn, this.tm); up(this.G, this.gn, this.gm);
    this.plm.count = this.pn; this.plm.visible = this.pn > 0; this.plm.instanceMatrix.needsUpdate = true; this.pk.needsUpdate = true;
  }
  clear() { this.A[0].array.fill(-1e6); this.A[1].array.fill(1); this.lo = 0; this.hi = this.max - 1; for (const t of this.trails) t.kill(); this.fires.length = 0; this.shake = 0; this.begin(); this.flush(); }
}
const ZERO = new THREE.Vector3(), lerpc = (a, b, t) => a + (b - a) * t;
