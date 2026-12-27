// Volumetric clouds, ray-marched at reduced resolution and joined back to the
// scene with a depth-aware upsample. The coverage map also casts shadows on
// the ground and hides aircraft from heat seekers.
import * as THREE from 'three';
import { LOGFC, Pass, rt, SOUND } from './gfx.js';
import { AIR, AIR_GLSL } from './atmo.js';
import { cloudVolume, makeNoise } from '../lib/noise.js';
import { clamp, smooth } from '../lib/util.js';

const CW = 256, TILE = 46000;

const LIB = `
#define texture2D texture
#define TLSOFT
uniform sampler2D tDepth,tCov,tAmb; uniform sampler3D tVol; uniform vec4 cvA; uniform vec3 cvB; uniform vec2 slab; uniform mat4 invVP; uniform vec3 cam,fwd,sunC; uniform float time,steps,frame,dense;
${AIR_GLSL}
float linW(float z){ return exp2(z*2./${LOGFC.toFixed(8)})-1.; }
float cov(vec2 p){ return smoothstep(cvB.y-.05,cvB.y+.27,texture(tCov,p*cvA.x+cvA.zw).r); }
float body(vec3 p,float t,out float hN){ hN=(p.y-slab.x)/(slab.y-slab.x); if(hN<0.||hN>1.) return 0.; float c=cov(p.xz); if(c<.01) return 0.; float pr=smoothstep(0.,.1,hN)*(1.-smoothstep(c*.42+.06,c*.82+.2,hN)); float n=textureLod(tVol,(p+vec3(time*7.,0.,time*3.))*vec3(1./4100.,1./3000.,1./4100.),clamp(log2(max(t/9000.,.01)),0.,3.)).r; return clamp((n-(1.-pr*(.32+.5*c)))/.3,0.,1.); }
// erosion detail; each octave drops to a coarser mip with range so it never aliases
float dens(vec3 p,float t,out float hN){ float d=body(p,t,hN); if(d<=0.) return 0.; float e=textureLod(tVol,p*vec3(1./760.)+vec3(0.,time*.004,0.),clamp(log2(max(t/1500.,.01)),0.,6.)).g, f=textureLod(tVol,p/210.,clamp(log2(max(t/420.,.01)),0.,6.)).g; float er=e*.68+f*.32; return clamp(d-(1.-er)*.66*(1.-d*.72),0.,1.); }
`;

const MARCH = `${LIB}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float hg(float c,float g){ float k=max(1.+g*g-2.*g*c,1e-4); return (1.-g*g)/(12.566*k*sqrt(k)); }
void main(){
 vec4 q=invVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(q.xyz/q.w); float w=linW(texture(tDepth,vUv).r), far=w/max(.05,dot(rd,fwd)); if(w>200000.) far=1e6;
 float t0,t1; if(abs(rd.y)<1e-4) rd.y=1e-4; float a=(slab.x-cam.y)/rd.y,b=(slab.y-cam.y)/rd.y; t0=max(0.,min(a,b)); t1=min(max(a,b),min(far,85000.)); o=vec4(0.,0.,0.,1.);
 if(t1<=t0||max(a,b)<0.) return;
 float cs=dot(rd,tlSun), ph=mix(hg(cs,.8),hg(cs,-.2),.42), ph2=mix(hg(cs,.45),.0796,.45); vec3 amb=texture(tAmb,vec2(.25,.5)).rgb/3.14159; vec3 L=vec3(0.); float T=1.,dw=0.,ds=0.; float j=fract(ign(gl_FragCoord.xy)+frame*.618034), t=t0+(60.+t0*.02)*2.6*j, s=0.; bool inside=false; int miss=0;
 for(float i=0.;i<steps;i++){ if(t>t1||T<.012) break; float st=60.+t*.02, h;
  if(!inside){ // stride through clear air, then walk back to the edge of the cloud
   if(body(cam+rd*t,t,h)>0.){ float a0=max(t0,t-st*2.6),b0=t; for(int k=0;k<4;k++){ float m=(a0+b0)*.5; if(body(cam+rd*m,m,h)>0.) b0=m; else a0=m; } inside=true; miss=0; s=st*.3; t=b0+s*(j-.5); }
   else { t+=st*2.6; continue; } }
  vec3 p=cam+rd*t; float d=dens(p,t,h);
  if(d>.002){ miss=0; float tau=0.,hh,l=42.; for(int k=0;k<4;k++){ l*=2.15; tau+=body(p+tlSun*l*(.85+.3*j),t+l*6.,hh)*l*.62; } tau*=.026*dense; float ext=d*.03*dense, sT=exp(-ext*s); float be=exp(-tau)*ph+exp(-tau*.32)*ph2*.62+exp(-tau*.09)*.0796*.36; float pw=1.-exp(-d*9.-.35); vec3 S=sunC*(be*2.35*pw+.017*exp(-tau*.02))+amb*(.42+.7*h); L+=T*S*(1.-sT); float dT=T*(1.-sT); ds+=dT*t; dw+=dT; T*=sT; }
  else if(++miss>3) inside=false;
  s=min(s*1.45,st); t+=s; }
 float al=1.-T; if(al>.002){ float md=ds/max(dw,1e-4); vec3 c=tlAir(L/al,rd*md,cam.y); float fade=smoothstep(85000.,52000.,md); o=vec4(c*al*fade,mix(1.,T,fade)); }
}`;

const JOIN = `${LIB} ${SOUND} uniform sampler2D tS,tC,tH; uniform vec2 cs; uniform float hist;
// cloud in front of something at distance w, taken from the low-resolution texels that saw the same thing
vec4 cl(float w){ vec2 g=vUv*cs-.5,f=fract(g),b=floor(g)+.5; vec4 z,e; for(int i=0;i<4;i++) z[i]=linW(texture(tDepth,(b+vec2(i&1,i>>1))/cs).r); e=abs(z-w)/max(w,1.); float m=min(min(e.x,e.y),min(e.z,e.w));
 vec4 c=vec4(0.); float n=0.; if(m>.35){ // none of the four saw it: look one texel further, and failing that take the air in front of something near as clear
  for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){ vec2 u=(b+vec2(x,y))/cs,q=vec2(x,y)-f; if(abs(linW(texture(tDepth,u).r)-w)<.35*w){ float k=1./(.2+dot(q,q)); c+=texture(tC,u)*k; n+=k; } } if(n>0.) return c/n; if(w<6000.) return vec4(0.,0.,0.,1.); m=9.; }
 for(int i=0;i<4;i++){ vec2 q=vec2(i&1,i>>1),h=mix(1.-f,f,q); float k=(h.x*h.y+.02)*(1.-smoothstep(.5,1.,e[i]/(m*2.5+.12))); c+=texture(tC,(b+q)/cs)*k; n+=k; }
 return c/max(n,1e-5); }
void join(){ vec4 s4=texture(tS,vUv); vec3 s=sound(s4.rgb); if(cs.x<1.){ o=vec4(s,1.); return; } float w=linW(texture(tDepth,vUv).r);
 // the outline of a jet, a tree or a building: alpha says exactly how much of the pixel it fills, and the clearest neighbour shows what is behind
 if(s4.a>.004&&s4.a<.996){ ivec2 p=ivec2(gl_FragCoord.xy),hi=textureSize(tS,0)-1; float wn=w,wf=w,lo=s4.a; vec3 B=s; for(int i=0;i<12;i++){ ivec2 k=clamp(p+(i<8?ivec2(int[8](-1,0,1,-1,1,-1,0,1)[i],int[8](-1,-1,-1,0,0,1,1,1)[i]):ivec2(int[4](-2,2,0,0)[i-8],int[4](0,0,-2,2)[i-8])),ivec2(0),hi); vec4 q=texelFetch(tS,k,0); float z=linW(texelFetch(tDepth,k,0).r); if(q.a<lo-.01){ lo=q.a; B=q.rgb; } if(i<8){ wn=min(wn,z); wf=max(wf,z); } }
  vec4 a=cl(wn),b=cl(wf); float g=1.-s4.a; o=vec4(max(vec3(0.),s-g*B)*a.a+a.rgb*s4.a+g*(B*b.a+b.rgb),1.); return; }
 // land against sky carries no such mark: work out from the colours how much of the pixel is background, so cloud goes behind that part only
 vec2 px=1./vec2(textureSize(tS,0)); float n1=w,f1=w,al=s4.a; vec2 dn=vec2(0.),df=vec2(0.);
 for(int i=0;i<4;i++){ vec2 d=i==0?vec2(px.x,0.):i==1?vec2(-px.x,0.):i==2?vec2(0.,px.y):vec2(0.,-px.y); float z=linW(texture(tDepth,vUv+d).r); if(z<n1){ n1=z; dn=d; } if(z>f1){ f1=z; df=d; } al=max(al,texture(tS,vUv+d).a); }
 if(al<.004&&n1<25000.&&f1>n1*1.35){ vec2 out_=df!=vec2(0.)?df:-dn; vec3 S=texture(tS,vUv+out_*2.).rgb, J=texture(tS,vUv-out_*1.5).rgb, e=J-S; float l=dot(e,e)/(dot(J+S,J+S)+1e-6), k=clamp(dot(s-S,e)/max(dot(e,e),1e-9),0.,1.); k=mix(w<f1*.75?.75:.25,k,smoothstep(.0004,.006,l)); vec4 c=cl(f1), c2=cl(n1); o=vec4(max(vec3(0.),mix(s*c2.a+c2.rgb,s,step(n1,600.))+(1.-k)*(c.rgb-S*(1.-c.a))*step(n1,600.)+(1.-k)*(c.rgb-c2.rgb-S*(c2.a-c.a))*(1.-step(n1,600.))),1.); return; }
 vec4 c=cl(w); o=vec4(s*c.a+c.rgb,1.); }
void main(){ join(); o.rgb=sound(o.rgb); }`;

// takes the grain out of the finished cloud picture without smearing it over anything nearer or farther
const SOFT = `${LIB} uniform sampler2D tC; uniform vec2 cs;
void main(){ float w=linW(texture(tDepth,vUv).r),n=4.; vec4 c=texture(tC,vUv)*4.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; vec2 u=vUv+vec2(x,y)/cs; if(abs(linW(texture(tDepth,u).r)-w)<.2*w){ float k=x==0||y==0?2.:1.; c+=texture(tC,u)*k; n+=k; } } o=c/n; }`;

// blends this frame's march with the last one, re-projected
const HIST = `${LIB} uniform sampler2D tC,tP; uniform mat4 prevVP; uniform vec3 prevCam; uniform vec2 cs; uniform float mixK;
void main(){ vec4 c=texture(tC,vUv); if(linW(texture(tDepth,vUv).r)<400.){ o=c; return; } vec4 q=invVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(q.xyz/q.w); float m=(slab.x+slab.y)*.5, t=rd.y*(m-cam.y)>0.?(m-cam.y)/rd.y:2500.; t=clamp(t,600.,40000.); vec4 pp=prevVP*vec4(cam+rd*t-prevCam,1.); vec2 u=pp.xy/pp.w*.5+.5; vec4 lo=c,hi=c; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 v=vUv+vec2(x,y)/cs; if(linW(texture(tDepth,v).r)<400.) continue; vec4 s=texture(tC,v); lo=min(lo,s); hi=max(hi,s); }
 if(pp.w<=0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.){ o=(lo+hi+c*2.)*.25; return; } vec4 h=clamp(texture(tP,u),lo,hi); o=mix(c,h,mixK); }`;

export class Clouds {
  constructor(gfx, atmo) {
    this.gfx = gfx; this.atmo = atmo;
    const n = makeNoise(41), D = (this.cov = new Uint8Array(CW * CW * 4));
    for (let y = 0; y < CW; y++) for (let x = 0; x < CW; x++) { let s = 0, a = 1, w = 0; for (let o = 0, P = 5; o < 5; o++, P *= 2, a *= 0.52) { s += n((x / CW) * P + o * 3.1, (y / CW) * P, P) * a; w += a; } const v = clamp(0.5 + (s / w) * 0.85) * 255, i = (y * CW + x) * 4; D[i] = v; D[i + 1] = v; D[i + 2] = v; D[i + 3] = 255; }
    const t = new THREE.DataTexture(D, CW, CW); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    this.shadowU = { tCov: { value: t }, cvA: { value: new THREE.Vector4(1 / TILE, 0, 0.13, 0.41) }, cvB: { value: new THREE.Vector3(2400, 0.5, 0.6) } };
    this.sunC = new THREE.Color();
    const common = (this.c = { ...AIR, ...this.shadowU, tDepth: { value: null }, tAmb: { value: atmo.tA.texture }, tVol: { value: cloudVolume() }, slab: { value: new THREE.Vector2(1500, 3600) }, invVP: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, fwd: { value: new THREE.Vector3() }, sunC: { value: this.sunC }, time: { value: 0 }, steps: { value: 40 }, frame: { value: 0 }, dense: { value: 1 } });
    this.march = new Pass(MARCH, common);
    this.hist = new Pass(HIST, { ...common, tC: { value: null }, tP: { value: null }, prevVP: { value: new THREE.Matrix4() }, prevCam: { value: new THREE.Vector3() }, cs: { value: new THREE.Vector2() }, mixK: { value: 0.86 } });
    this.soft = new Pass(SOFT, { ...common, tC: { value: null }, cs: { value: new THREE.Vector2() } });
    this.join = new Pass(JOIN, { ...common, tS: { value: null }, tC: { value: null }, cs: { value: new THREE.Vector2() } });
    this.vp = new THREE.Matrix4(); this.on = true; this.n = 0;
  }

  set({ cover = 0.5, base = 1500, top = 3600, dense = 1 }) { // cover 0..1
    this.cover = cover; this.base = base; this.top = top; const th = 0.86 - cover * 0.72;
    this.c.slab.value.set(base, top); this.shadowU.cvB.value.set((base + top) / 2, th + 0.05, cover > 0.02 ? 0.62 : 0); this.th = th; this.c.dense.value = dense; this.atmo.sunAt(base + 600, this.sunC); this.on = cover > 0.02;
  }

  /** Moves the clouds along until the sun shines on this place (the menus do that for the airfield); without a place they go back to where they belong. */
  sunny(p, sun) {
    const o = this.shadowU.cvA.value; o.z = 0.13; o.w = 0.41; this.fresh = true; if (!p || !this.on) return; const k = (this.shadowU.cvB.value.x - p.y) / Math.max(sun.y, 0.08), X = p.x + sun.x * k, Z = p.z + sun.z * k, thick = (dx, dz) => { let m = 0; for (let i = 0; i < 9; i++) { const u = ((X + dx + (i ? Math.cos(i * 0.785) * 420 : 0)) / TILE + 0.13) * CW, v = ((Z + dz + (i ? Math.sin(i * 0.785) * 420 : 0)) / TILE + 0.41) * CW; m = Math.max(m, this.cov[((Math.floor(v) & 255) * CW + (Math.floor(u) & 255)) * 4] / 255); } return m; }; let best = thick(0, 0), bx = 0, bz = 0;
    for (let r = 1; r < 36 && best > this.th; r++) for (let i = 0; i < 16; i++) { const dx = Math.cos(i * 0.3927) * r * 300, dz = Math.sin(i * 0.3927) * r * 300, c = thick(dx, dz); if (c < best) { best = c; bx = dx; bz = dz; } } o.z += bx / TILE; o.w += bz / TILE;
  }

  /** Rough cloud density (0..1) at a world position, for seekers and spotting. */
  at(x, y, z) {
    if (!this.on || y < this.base || y > this.top) return 0;
    const u = (x / TILE + 0.13) * CW, v = (z / TILE + 0.41) * CW, i = ((Math.floor(v) & 255) * CW + (Math.floor(u) & 255)) * 4, c = smooth(this.th, this.th + 0.32, this.cov[i] / 255), h = (y - this.base) / (this.top - this.base);
    return clamp(c * 1.4 - 0.25) * smooth(0, 0.1, h) * (1 - smooth(c * 0.42 + 0.06, c * 0.82 + 0.2, h));
  }

  resize(w, h) { const k = this.gfx.q.clouds; for (const t of [this.a, this.b, this.p, this.s]) t?.dispose(); this.a = this.b = this.p = this.s = null; if (k) { const cw = Math.round(w * k), ch = Math.round(h * k); this.a = rt(cw, ch); this.b = rt(cw, ch); this.p = rt(cw, ch); this.s = rt(cw, ch); } this.fresh = true; }

  /** Combines the rendered scene with clouds into gfx.comp. */
  render(camera, time) {
    const g = this.gfx, c = this.c, act = this.on && this.a; c.tDepth.value = g.scene.depthTexture; this.join.u.tS.value = g.scene.texture; this.join.u.cs.value.set(0, 0);
    if (act) {
      const vp = _m.copy(camera.matrixWorldInverse); vp.elements[12] = vp.elements[13] = vp.elements[14] = 0; vp.premultiply(camera.projectionMatrix);
      c.invVP.value.copy(vp).invert(); camera.getWorldPosition(c.cam.value); camera.getWorldDirection(c.fwd.value); c.time.value = time; c.steps.value = g.q.cloudSteps; c.frame.value = this.n++ % 64;
      this.march.render(g.r, this.a);
      const h = this.hist.u; h.tC.value = this.a.texture; h.tP.value = this.p.texture; h.cs.value.set(this.a.width, this.a.height); h.prevVP.value.copy(this.vp); h.prevCam.value.copy(this.pc ?? c.cam.value); h.mixK.value = this.fresh ? 0 : 0.9; this.fresh = false;
      this.hist.render(g.r, this.b); [this.b, this.p] = [this.p, this.b]; this.vp.copy(vp); this.pc = (this.pc ?? new THREE.Vector3()).copy(c.cam.value);
      this.soft.u.tC.value = this.p.texture; this.soft.u.cs.value.set(this.p.width, this.p.height); this.soft.render(g.r, this.s); this.join.u.tC.value = this.s.texture; this.join.u.cs.value.set(this.s.width, this.s.height);
    }
    this.join.render(g.r, g.comp);
  }
}
const _m = new THREE.Matrix4();
