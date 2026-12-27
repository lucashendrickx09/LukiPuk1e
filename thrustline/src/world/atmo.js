// Sky and air. Precomputed scattering after Hillaire (2020): a transmittance
// table, a multiple-scattering table, and a sky-view table refreshed as the
// camera climbs. The same sky-view table colours the haze on every surface,
// so terrain fades into exactly the sky behind it.
import * as THREE from 'three';
import { Pass, rt } from './gfx.js';
import { SHARED } from '../aircraft/paint.js';
import { clamp, lerp, smooth } from '../lib/util.js';

const PHYS = `
const float PI=3.14159265,Rg=6360.,Rt=6460.;
const vec3 BR=vec3(5.802,13.558,33.1)*1e-3; const float BS=3.996e-3,BA=.8e-3; const vec3 BO=vec3(.650,1.881,.085)*1e-3;
uniform float haze;
void medium(float h,out vec3 sR,out float sM,out vec3 ex){ h=max(h,0.); float m=exp(-h/1.4)*haze; sR=BR*exp(-h/8.); sM=BS*m; ex=sR+vec3((BS+BA)*m)+BO*max(0.,1.-abs(h-25.)/15.); }
float ray(vec3 p,vec3 d,float R){ float b=dot(p,d),c=dot(p,p)-R*R,q=b*b-c; if(q<0.) return -1.; q=sqrt(q); if(-b-q>0.) return -b-q; return -b+q>0.?-b+q:-1.; }
vec2 tUV(float r,float mu){ float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(0.,r*r-Rg*Rg)),d=max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+Rt*Rt))); return vec2((d-(Rt-r))/(rho+H-(Rt-r)),rho/H); }
`;
const TRANS = `${PHYS} void main(){ float H=sqrt(Rt*Rt-Rg*Rg),rho=H*vUv.y,r=sqrt(rho*rho+Rg*Rg),d0=Rt-r,d=d0+vUv.x*(rho+H-d0),mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
 vec3 p=vec3(0.,r,0.),v=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.); float L=max(0.,ray(p,v,Rt)); vec3 t=vec3(0.); for(int i=0;i<40;i++){ vec3 a,e; float m; medium(length(p+v*L*(float(i)+.5)/40.)-Rg,a,m,e); t+=e*L/40.; } o=vec4(exp(-t),1.); }`;
const SUNT = `uniform sampler2D tT; vec3 sunT(vec3 p,vec3 s){ float r=length(p),mu=dot(p,s)/r; float hz=-sqrt(max(0.,1.-Rg*Rg/(r*r))); return texture(tT,tUV(r,mu)).rgb*smoothstep(hz-.012,hz+.012,mu); }`;
const MULTI = `${PHYS}${SUNT} void main(){ float mu=vUv.x*2.-1.; vec3 s=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.),p0=vec3(0.,Rg+.01+vUv.y*(Rt-Rg-.02),0.); vec3 L=vec3(0.),F=vec3(0.);
 for(int i=0;i<8;i++)for(int j=0;j<8;j++){ float a=2.*PI*(float(i)+.5)/8.,c=1.-2.*(float(j)+.5)/8.,q=sqrt(1.-c*c); vec3 d=vec3(cos(a)*q,c,sin(a)*q); float g=ray(p0,d,Rg),t=g>0.?g:ray(p0,d,Rt); vec3 T=vec3(1.),l=vec3(0.),f=vec3(0.);
  for(int k=0;k<20;k++){ vec3 p=p0+d*t*(float(k)+.5)/20.; vec3 sR,ex; float sM; medium(length(p)-Rg,sR,sM,ex); vec3 st=exp(-ex*t/20.),sc=sR+sM,ie=(1.-st)/ex; l+=T*sc*sunT(p,s)*ie/(4.*PI); f+=T*sc*ie; T*=st; }
  if(g>0.){ vec3 p=normalize(p0+d*g); l+=T*sunT(p*Rg,s)*max(0.,dot(p,s))*.3/PI; } L+=l/64.; F+=f/64.; }
 o=vec4(L/(1.-F),1.); }`;
const VIEW = `${PHYS}${SUNT} uniform sampler2D tM; uniform float camH; uniform float sunY;
void main(){ float az=vUv.x*vUv.x*PI,q=(vUv.y-.5)*2.,el=sign(q)*q*q*PI*.5; vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el)),s=vec3(sqrt(max(0.,1.-sunY*sunY)),sunY,0.),p0=vec3(0.,Rg+max(camH,.002),0.);
 float g=ray(p0,d,Rg),t=g>0.?g:ray(p0,d,Rt),c=dot(d,s),gg=.8,pR=3./(16.*PI)*(1.+c*c),pM=3./(8.*PI)*(1.-gg*gg)*(1.+c*c)/((2.+gg*gg)*pow(max(1.+gg*gg-2.*gg*c,0.),1.5)); vec3 L=vec3(0.),T=vec3(1.); float a=0.;
 for(int k=0;k<36;k++){ float n=(float(k)+1.)/36.,b=t*n*n,m=(a+b)*.5,dt=b-a; a=b; vec3 p=p0+d*m,sR,ex; float sM,h=length(p)-Rg; medium(h,sR,sM,ex); vec3 st=exp(-ex*dt),sT=sunT(p,s),ms=texture(tM,vec2(dot(normalize(p),s)*.5+.5,h/(Rt-Rg))).rgb; vec3 S=sR*(pR*sT+ms)+sM*(pM*sT+ms); L+=T*(S-S*st)/ex; T*=st; }
 o=vec4(L,1.); }`;

const AMB = `uniform sampler2D tV; uniform vec3 E; uniform float glow; const float PI=3.14159265;
void main(){ vec3 L=vec3(0.); float w=0.; bool side=vUv.x>.5; for(int i=0;i<12;i++)for(int j=0;j<8;j++){ float el=(float(j)+.5)/8.*PI*.5, az=(float(i)+.5)/12.; vec3 c=texture(tV,vec2(sqrt(az),.5+.5*sqrt(el/(PI*.5)))).rgb; float k=cos(el)*(side?cos(el)*.64:sin(el)*2.); L+=c*k; w+=cos(el)*(PI*.5/8.); } L=L/(12.)*(PI*.5/8.)*PI; vec3 A=L*E; A=mix(A,dot(A,vec3(.25,.62,.13))*vec3(1.04,1.,.93),.42*step(glow,1e-5))*(1.+.28*step(glow,1e-5)); o=vec4(A+vec3(.35,.5,1.)*glow*PI*.8,1.); }`;

/** GLSL used by every surface shader: sky lookup and aerial perspective. */
export const AIR_GLSL = `
uniform sampler2D tlSky; uniform vec3 tlSun,tlSunE; uniform vec2 tlHz; // haze amount, night glow
uniform vec4 tlNk; uniform vec3 tlNkC; uniform vec4 tlSc[3]; // a nuclear burst's light: place, strength at 1 km, colour; burnt ground: x, z, radius, how far the wave has come
float tlScorch(vec2 p,float n){ float k=0.; for(int i=0;i<3;i++) if(tlSc[i].z>0.){ float d=distance(p,tlSc[i].xy); k=max(k,smoothstep(1.,.45,d/tlSc[i].z+(n-.5)*.4)*step(d,tlSc[i].w)); } return k; }
vec3 tlFlash(vec3 rel){ vec3 q=tlNk.xyz-rel; float d2=dot(q,q)*1e-6; 
#ifdef TLSOFT
 float n=.45;
#else
 vec3 g=cross(dFdx(rel),dFdy(rel)); g/=max(length(g),1e-9); if(dot(g,rel)>0.) g=-g; float n=.16+.84*max(dot(g,q)/max(length(q),1.),0.);
#endif
 return tlNkC*tlNk.w*n/(d2+.12); }
vec3 tlSkyAt(vec3 d){ float l=asin(clamp(d.y,-1.,1.)),v=.5+.5*sign(l)*sqrt(abs(l)/1.5707963); vec2 a=normalize(d.xz+vec2(1e-6,0.)),b=normalize(tlSun.xz+vec2(1e-6,0.)); return texture2D(tlSky,vec2(sqrt(acos(clamp(dot(a,b),-1.,1.))/3.14159265),v)).rgb*tlSunE+vec3(.35,.5,1.)*tlHz.y*(.6+.4*(1.-abs(d.y))); }
vec3 tlTau(float h0,float h1,float d){ float k=h1-h0; float r=abs(k)<2.?exp(-h0/8000.):(exp(-h0/8000.)-exp(-h1/8000.))*8000./k, m=abs(k)<2.?exp(-h0/1400.):(exp(-h0/1400.)-exp(-h1/1400.))*1400./k; return (vec3(5.802,13.558,33.1)*1e-6*r+4.796e-6*tlHz.x*m)*d; }
vec3 tlAir(vec3 c,vec3 rel,float cy){ if(tlNk.w>0.) c+=(c+dot(c,vec3(.25,.6,.15))*.35)*tlFlash(rel); float d=length(rel); vec3 v=rel/max(d,1e-3); float h0=max(cy,0.),h1=max(cy+rel.y,0.); vec3 T=exp(-tlTau(h0,h1,d)); vec3 tD; if(v.y<-.0004) tD=tlTau(h0,0.,h0/-v.y+1.); else tD=(vec3(5.802,13.558,33.1)*8e-3*exp(-h0/8000.)+4.796e-6*1400.*tlHz.x*exp(-h0/1400.))/(v.y+.03); return c*T+tlSkyAt(v)*min((1.-T)/max(1.-exp(-tD),vec3(1e-4)),vec3(1.)); }
`;

// route three.js fog through the same function
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vTlR;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvTlR=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vTlR;\n${AIR_GLSL}\n#endif`;
C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=tlAir(gl_FragColor.rgb,vTlR,cameraPosition.y);\n#endif';
// glass adds its reflections over the scene, so only its own light is attenuated
export const AIR = { tlNk: { value: new THREE.Vector4() }, tlNkC: { value: new THREE.Color(1, 0.9, 0.75) }, tlSc: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, tlSky: { value: null }, tlSun: { value: new THREE.Vector3(0, 1, 0) }, tlSunE: { value: new THREE.Color(1, 1, 1) }, tlHz: { value: new THREE.Vector2(2, 0) } };
SHARED.hook = (s) => Object.assign(s.uniforms, AIR);

const SKY_FS = `
${AIR_GLSL}
varying vec3 vD; uniform vec3 sunCol; uniform float night,cirrus,time,aur; uniform sampler2D tNoise; uniform float envMode; uniform vec3 groundCol;
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
void main(){ vec3 d=normalize(vD); vec3 c=tlSkyAt(d);
 float cs=dot(d,tlSun);
 if(envMode<.5){ float disc=smoothstep(.99996,.99999,cs); c+=sunCol*(disc*(night>.5?60.:900.)+pow(max(cs,0.),2200.)*(night>.5?1.5:14.));
  if(night>.02&&d.y>0.){ vec3 q=d*170.; vec3 g=floor(q); float s=h31(g); vec3 f=fract(q)-.5; float st=smoothstep(.994,1.,s)*smoothstep(.36,.0,length(f)); c+=st*vec3(.8,.9,1.)*(.4+h31(g+7.)*2.2)*night*smoothstep(0.,.2,d.y)*.012*(.7+.3*sin(time*3.+s*900.)); } }
 if(envMode<.5&&aur>.01&&d.y>.012){ // northern lights: thin folded curtains, green at the hem and violet above
  vec3 a=vec3(0.); float j=h31(vec3(gl_FragCoord.xy,3.)); vec2 u=d.xz/(d.y+.10); for(int i=0;i<16;i++){ float h=(float(i)+j)/16.; vec2 p=u*(1.+h*.95)+vec2(3.1,-1.4);
   vec2 w=texture2D(tNoise,p*.021+vec2(time*.0007,0.)).rg-.5; vec2 q=p*vec2(.030,.058)+w*.36; float n=texture2D(tNoise,q+vec2(time*.0009,-time*.0004)).r+.22*(texture2D(tNoise,q*3.7-vec2(time*.0016,0.)).g-.5); float r=abs(n-.5);
   float m=smoothstep(.44,.58,texture2D(tNoise,p*.017-vec2(time*.0005,.23)).b), ray=.30+1.25*smoothstep(.30,.72,texture2D(tNoise,vec2(dot(p,vec2(.93,.36)),dot(p,vec2(-.36,.93))*.25)*.31+w*.7+vec2(time*.004,0.)).b);
   a+=(exp(-r*r*mix(9000.,2600.,h))+.10*exp(-r*26.))*ray*m*mix(mix(vec3(.10,1.,.38),vec3(.16,.62,.62),smoothstep(.12,.45,h)),vec3(.58,.16,.92),smoothstep(.38,.95,h))*exp(-h*2.1)*smoothstep(0.,.05,h); } c+=a*aur*.0165*smoothstep(.012,.15,d.y); }
 if(cirrus>.01&&d.y>.015){ vec2 p=d.xz/(d.y+.06); float a=texture2D(tNoise,p*.045+time*.00012).r,b=texture2D(tNoise,p*vec2(.16,.05)+a*.12+.3).g,e=texture2D(tNoise,p*.5).b; float k=smoothstep(.62-cirrus*.32,.95,a*.62+b*.5)*(.55+.45*e)*smoothstep(.015,.16,d.y); vec3 li=sunCol*(.05+.22*pow(max(cs,0.),6.))+tlSkyAt(vec3(d.x,.35,d.z))*.9; c=mix(c,li,k*.72); }
 if(envMode>.5&&d.y<0.){ c=mix(groundCol,tlSkyAt(normalize(vec3(d.x,-.02,d.z))),exp(d.y*9.)); c=min(c,vec3(30.)); }
 if(envMode>.5) c=min(c,vec3(14.));
 gl_FragColor=vec4(c,envMode); }`;

const _lum = new THREE.Color();
export class Atmosphere {
  constructor(gfx, scene) {
    this.gfx = gfx; this.scene = scene; this.lastH = -99; SHARED.r = gfx.r;
    const o = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
    this.tT = rt(256, 64, o); this.tM = rt(32, 32, o); this.tV = rt(192, 160, o); this.tA = rt(2, 1, { ...o, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const hz = { value: 2 }; this.hz = hz;
    this.pT = new Pass(TRANS, { haze: hz }); this.pM = new Pass(MULTI, { haze: hz, tT: { value: this.tT.texture } });
    this.pV = new Pass(VIEW, { haze: hz, tT: { value: this.tT.texture }, tM: { value: this.tM.texture }, camH: { value: 1 }, sunY: { value: 0.5 } });
    this.pA = new Pass(AMB, { tV: { value: this.tV.texture }, E: AIR.tlSunE, glow: { value: 0 } });
    AIR.tlSky.value = this.tV.texture;
    this.sunCol = new THREE.Color(1, 1, 1); this.sunGround = new THREE.Color(1, 1, 1);
    const su = { ...AIR, sunCol: { value: this.sunCol }, night: { value: 0 }, cirrus: { value: 0.4 }, time: { value: 0 }, tNoise: { value: null }, envMode: { value: 0 }, aur: { value: 0 }, groundCol: { value: new THREE.Color(0.1, 0.1, 0.08) } };
    this.su = su;
    const vs = 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }';
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: SKY_FS, uniforms: su, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.envScene = new THREE.Scene();
    this.envDome = new THREE.Mesh(this.dome.geometry, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: SKY_FS, uniforms: { ...su, envMode: { value: 1 } }, side: THREE.BackSide, depthWrite: false })); this.envDome.frustumCulled = false; this.envScene.add(this.envDome);
    this.sun = new THREE.DirectionalLight('#fff', 1); this.sun.castShadow = true; this.sun.layers.enable(1); scene.add(this.sun, this.sun.target);
    const sc = this.sun.shadow; sc.mapSize.set(2048, 2048); Object.assign(sc.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 900 }); sc.bias = -0.000022; sc.normalBias = 0.025; // two centimetres each: more lets sunlight leak along the corners inside intakes and bays
    scene.fog = new THREE.Fog('#fff', 1, 2); // enables the haze chunks above
  }

  /** time: hours-like preset. elevation and azimuth in degrees. */
  set({ elevation = 40, azimuth = 135, haze = 2, intensity = 20, moon = false, cirrus = 0.4, ground = [0.12, 0.12, 0.09], exposure = 0.3, aurora = 0 }) {
    this.su.aur.value = aurora;
    const e = (elevation * Math.PI) / 180, a = (azimuth * Math.PI) / 180;
    this.dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    AIR.tlSun.value.copy(this.dir); this.moon = moon; this.I = intensity;
    this.hz.value = haze; AIR.tlHz.value.set(haze, moon ? 0.0035 : 0);
    const tone = moon ? [0.62, 0.75, 1] : [1, 0.98, 0.95]; AIR.tlSunE.value.setRGB(...tone.map((v) => v * intensity));
    this.su.night.value = moon ? 1 : 0; this.su.cirrus.value = cirrus; this.gfx.final.u.exposure.value = this.exposure = exposure;
    this.gc = ground; SHARED.uNight.value = moon ? 1 : smooth(12, 1, elevation) * 0.7;
    const r = this.gfx.r; this.pT.render(r, this.tT); this.pM.render(r, this.tM); this.lastH = -99; this.update(60, 0); this.pA.u.glow.value = AIR.tlHz.value.y; this.pA.render(r, this.tA); this.env();
  }

  /** Sunlight colour at a height, by the same integral the shaders use. */
  sunAt(h, out) {
    const Rg = 6360, Rt = 6460, H = this.hz.value, r0 = Rg + Math.max(0.001, h / 1000), mu = this.dir.y, b = r0 * mu, D = b * b - r0 * r0 + Rt * Rt, L = -b + Math.sqrt(Math.max(0, D)), t = [0, 0, 0];
    for (let i = 0; i < 30; i++) { const s = (L * (i + 0.5)) / 30, r = Math.sqrt(r0 * r0 + s * s + 2 * r0 * s * mu), z = Math.max(0, r - Rg), k = L / 30, m = Math.exp(-z / 1.4) * H * 4.796e-3, R = Math.exp(-z / 8), o = Math.max(0, 1 - Math.abs(z - 25) / 15); t[0] += (5.802e-3 * R + m + 0.65e-3 * o) * k; t[1] += (13.558e-3 * R + m + 1.881e-3 * o) * k; t[2] += (33.1e-3 * R + m + 0.085e-3 * o) * k; }
    const E = AIR.tlSunE.value; return out.setRGB(Math.exp(-t[0]) * E.r, Math.exp(-t[1]) * E.g, Math.exp(-t[2]) * E.b);
  }

  env() {
    const pm = (this.pm ||= new THREE.PMREMGenerator(this.gfx.r)); this.sunAt(0, this.sunGround);
    const k = Math.max(0.05, this.dir.y), g = this.su.groundCol.value; g.setRGB(...this.gc.map((v, i) => (v * ([this.sunGround.r, this.sunGround.g, this.sunGround.b][i] * k + this.I * 0.09)) / Math.PI)); { const l = g.r * 0.25 + g.g * 0.62 + g.b * 0.13; g.lerp(_lum.setRGB(l * 1.03, l, l * 0.96), 0.55); } // haze and patchwork fields grey out what the belly reflects
    this.envRT?.dispose(); this.envRT = pm.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 1;
  }

  update(camY, time) {
    this.su.time.value = time;
    if (Math.abs(camY - this.lastH) > Math.max(12, camY * 0.02)) { this.lastH = camY; this.pV.u.camH.value = clamp(camY / 1000, 0.002, 90); this.pV.u.sunY.value = this.dir.y; this.pV.render(this.gfx.r, this.tV); }
    this.sunAt(camY, this.sunCol); this.sun.color.copy(this.sunCol); this.sun.intensity = 1;
  }

  /** Aims the shadow box at a point (the player's jet). */
  shadowAt(p, half = 16) {
    const s = this.sun, c = s.shadow.camera; if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half }); c.updateProjectionMatrix(); s.shadow.normalBias = Math.max(0.025, half > 60 ? (half / s.shadow.mapSize.x) * 1.4 : 0); }
    s.target.position.copy(p); s.position.copy(p).addScaledVector(this.dir, Math.max(60, half * 1.7)); s.target.updateMatrixWorld();
  }
}
export const TIMES = {
  dawn: { label: 'Dawn', elevation: 5.5, azimuth: 100, haze: 5, intensity: 24, cirrus: 0.55, exposure: 0.86 },
  day: { label: 'Midday', elevation: 48, azimuth: 150, haze: 2.4, intensity: 20, cirrus: 0.35, exposure: 0.42 },
  evening: { label: 'Afternoon', elevation: 16, azimuth: 245, haze: 3.6, intensity: 21, cirrus: 0.6, exposure: 0.55 },
  night: { label: 'Night', elevation: 34, azimuth: 200, haze: 2.4, intensity: 0.16, cirrus: 0.25, exposure: 13, moon: true },
};
