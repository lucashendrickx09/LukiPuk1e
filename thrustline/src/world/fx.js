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
uniform highp sampler3D tVol; uniform float fine;
vec2 nz(vec3 q){ return (texture(tVol,q).rg-vec2(.566,.5))*vec2(4.9,3.9); } // billows, about -1..1
// glowing gas from dull red (0) through orange to yellow-white (1.2)
vec3 hotc(float h){ h=max(h,0.); vec3 c=mix(vec3(.85,.07,.006),vec3(1.,.27,.03),smoothstep(.05,.45,h)); c=mix(c,vec3(1.,.56,.16),smoothstep(.40,.80,h)); return mix(c,vec3(1.,.83,.55),smoothstep(.80,1.25,h))*h*h*(1.+h); }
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
 if(ty==0.||ty==1.||ty==5.||ty==6.){ // a puff is a ball with billows on it: the noise is read on its near side, and once more towards the sun for shading
  float z=sqrt(max(0.,1.-r*r)), h, hl=0.; vec3 v=normalize(vR), l=vec3(dot(tlSun,vRt),dot(tlSun,vUp),-dot(tlSun,v));
  if(fine>.5){ vec3 P=vec3(vQ,z)*.17+vT.z*vec3(7.3,3.1,5.7)+vec3(0.,ty==1.?-u*.16:0.,u*.09); vec2 n=nz(P); h=n.r*.72+n.g*.28; if(ty!=5.) hl=(nz(P+l*.032).r-n.r)*.8; }
  else { vec4 n=texture2D(tNz,vQ*.17+vT.z*vec2(7.3,3.1)+u*.05), m=texture2D(tNz,vQ*.52+vT.z*vec2(1.7,9.2)-u*.08); h=(n.r*.62+m.b*.38-.5)*2.6; }
  vec3 N=normalize(vRt*vQ.x+vUp*vQ.y-v*z), up=texture2D(tAmb,vec2(.25,.5)).rgb; float nl=dot(N,tlSun)*.5+.5, lit=clamp(nl*nl*.85+.08-hl*.55,0.,1.3), ph=.75+1.3*pow(max(dot(v,tlSun),0.),6.)*(1.-vC.a*.6);
  if(ty==1.){ float e=smoothstep(0.,.38,(1.-r)*1.1+h*.42-.18-u*.42), ht=(1.-u*1.05)*1.25-r*.35-h*.34; a=e*vC.a*(1.-u*u); vec3 soot=vec3(.05,.045,.04)*(sunC*lit+up)/3.14159; c=(hotc(ht)*vC.rgb*11.*emi+soot)*a; a*=.95; }
  else { float e=ty==5.?1.-r*r:smoothstep(0.,.66,(1.-r)*1.10+h*.38-.10-u*.16); a=min(vC.a*e*smoothstep(0.,.05,u)*pow(1.-u,ty==0.?1.1:1.5),1.); vec3 col=vC.rgb*(sunC*lit*ph+up*(.55+.35*N.y))/3.14159*(.86+.26*h); c=tlAir(col,vR,cameraPosition.y)*a; } }
 else if(ty==2.){ float k=smoothstep(1.,0.,abs(vQ.x))*smoothstep(1.,.2,abs(vQ.y)); c=vC.rgb*vC.a*k*emi*(1.-u)*(1.-u); }
 else if(ty==3.){ float an=atan(vQ.y,vQ.x), ray=texture2D(tNz,vec2(an*.30+vT.z*7.,vT.z)).r*.7+texture2D(tNz,vec2(an*.95+vT.z*3.,.3)).b*.5; float st=(.030/(r*r+.022)-.029)*.7+max(ray-.52,0.)*3.*pow(1.-r,3.); c=vC.rgb*vC.a*max(st,0.)*smoothstep(1.,.5,r)*(1.-u)*emi; }
 else if(ty==4.){ float k=exp(-pow((r-.86)*13.,2.)); a=k*vC.a*(1.-u)*(1.-u); c=vC.rgb*(sunC+texture2D(tAmb,vec2(.25,.5)).rgb)/3.14*a; }
 else { c=vC.rgb*vC.a*exp(-r*r*5.)*emi*(1.-u); }
 gl_FragColor=vec4(c*soft,a*soft); }`;

const TRAIL_VS = `
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; uniform float time; uniform vec4 shape; varying vec2 vQ; varying vec3 vR,vS; varying vec2 vA; varying float vW;
void main(){ float age=max(0.,time-a0.w); float w=(shape.x+shape.y*pow(age,.55))*a2.y; vec3 p=a0.xyz; p.y+=shape.z*age; vR=p-cameraPosition; vec3 v=normalize(vR); vec3 s=normalize(cross(a1.xyz,v)+1e-5); vS=s; vR+=s*a1.w*w; vQ=vec2(a1.w,a2.x); vA=vec2(age,a2.z); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.); vW=gl_Position.w; }`;
const TRAIL_FS = `
${HEAD} uniform vec4 col; uniform vec4 shape; uniform vec2 fade; varying vec2 vQ; varying vec3 vR,vS; varying vec2 vA; varying float vW;
void main(){ float sw=sceneW(); float w=shape.x+shape.y*pow(vA.x,.55), soft=clamp((sw-vW)/(w*.5+.1),0.,1.); if(soft<=0.) discard; float r=abs(vQ.x), z=sqrt(max(0.,1.-r*r)), h, hl=0., puff=clamp(vA.x*1.6,0.,1.); vec3 v=normalize(vR);
 if(fine>.5){ vec3 q=vec3(vQ.x*w,vQ.y,z*w), P=q*.070+vec3(.37,0.,.11), l=vec3(dot(tlSun,vS),0.,-dot(tlSun,v)); vec2 n=nz(P); float m=nz(q*.23+vec3(.1,.5,.7)).r; h=(n.r*.55+m*.40+n.g*.15)*1.15; hl=(nz(P+l*.022).r-n.r)*.9; }
 else { vec4 n=texture2D(tNz,vec2(vQ.x*.06*max(w,1.),vQ.y*.012)), m=texture2D(tNz,vec2(vQ.x*.15,vQ.y*.045)); h=(n.r*.55+m.b*.45-.5)*2.4; }
 float sh=smoothstep(0.,mix(.75,.42,puff),(1.-r)*mix(1.,1.15,puff)+h*.50*puff-.08*puff); float a=col.a*sh*vA.y*pow(clamp(1.-vA.x/fade.x,0.,1.),1.6)*mix(1.,clamp(.92+.38*h,.2,1.25),puff)*smoothstep(0.,fade.y,vA.x); a=clamp(a,0.,1.);
 vec3 N=normalize(vS*(vQ.x+h*.25)-v*z); float nl=dot(N,tlSun)*.5+.5, lit=clamp(nl*nl*.85+.08-hl*.6*puff,0.,1.3); float ph=.75+1.2*pow(max(dot(v,tlSun),0.),6.); vec3 c=col.rgb*(sunC*lit*ph+texture2D(tAmb,vec2(.25,.5)).rgb*(.6+.3*N.y))/3.14159*(.90+.22*h*puff); c=tlAir(c,vR,cameraPosition.y); a*=soft*smoothstep(.5,4.,vW); gl_FragColor=vec4(c*a,a); }`;

const TRACER_VS = `attribute vec4 a0,a1; attribute vec3 a2; varying vec2 vQ; varying vec4 vC; varying float vW; uniform vec2 res; void main(){ vec3 r=a0.xyz-cameraPosition; vec3 v=normalize(r), s=normalize(cross(a1.xyz,v)+1e-5); float d=length(r), px=d*2./(projectionMatrix[1][1]*res.y); float w=max(a1.w,px*1.1); r+=s*position.x*w-a1.xyz*a0.w*(position.y*.5+.5)+a1.xyz*position.y*w*.5; vQ=position.xy; vC=vec4(a2,min(1.,a1.w/(px*.5)+.35)); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*r,1.); vW=gl_Position.w; }`;
const TRACER_FS = `${HEAD} varying vec2 vQ; varying vec4 vC; varying float vW; void main(){ if(sceneW()<vW) discard; float k=exp(-vQ.x*vQ.x*4.)*smoothstep(1.,-.6,vQ.y)*smoothstep(-1.,-.85,vQ.y); gl_FragColor=vec4((vC.rgb+vec3(.6)*exp(-vQ.x*vQ.x*18.))*k*vC.a*emi,0.); }`;

const GLOW_VS = `attribute vec4 a0,a1; attribute vec2 a2; varying vec2 vQ; varying vec4 vC; varying float vW,vK; uniform vec2 res; void main(){ vec3 r=a0.xyz-cameraPosition; float d=length(r), px=d*2./(projectionMatrix[1][1]*res.y), s=max(a0.w,px*a2.x); vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); r+=(rt*position.x+up*position.y)*s; vQ=position.xy; vC=a1; vK=a2.y; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*r,1.); vW=gl_Position.w; }`;
const GLOW_FS = `${HEAD} varying vec2 vQ; varying vec4 vC; varying float vW,vK; void main(){ if(sceneW()<vW*.9985-1.5) discard; float r=length(vQ); if(r>1.) discard; if(vK>.5&&vK<1.5){ float a=smoothstep(1.,.2,r)*vC.a; gl_FragColor=vec4(vC.rgb*a,a); return; } float g=.021/(r*r+.016)*(1.-r)*(1.-r); if(vK>1.5){ g=.014/(r*r+.008)*(1.-r)*(1.-r)*(1.-r*.5); g+=.16*(exp(-abs(vQ.y)*70.)+.6*exp(-abs(vQ.x)*70.))*pow(1.-r,3.); } gl_FragColor=vec4(vC.rgb*g*vC.a*emi*smoothstep(1.,.8,r),0.); }`;

// Flames are volumes: the hull only marks where to look, the fragment shader
// walks the ray through it. Units are nozzle radii, z runs downstream.
const PLUME_VS = `attribute vec4 a0,a1; flat varying vec4 vK,vL; flat varying vec3 vO; varying vec3 vD,vR; varying float vW;
void main(){ mat4 m=modelMatrix*instanceMatrix; mat3 A=mat3(m); vec3 q=vec3(position.xy*a1.y,mix(-a1.z,a1.x,position.z)), c=cameraPosition-m[3].xyz; vec3 R=A*q-c; float s=dot(A[0],A[0]); vK=a0; vL=a1; vO=c*A/s; vD=R*A/s; vR=R; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*R,1.); vW=gl_Position.w; }`;
const HULL = `flat varying vec4 vK,vL; flat varying vec3 vO; varying vec3 vD,vR; varying float vW;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
// where this pixel's ray is inside the hull, as fractions of the way to its far side
bool inside(out float t0,out float t1){ t0=0.; t1=1.; float a=dot(vD.xy,vD.xy), b=dot(vO.xy,vD.xy), c=dot(vO.xy,vO.xy)-vL.y*vL.y, h=b*b-a*c; if(h<=0.&&a>1e-8) return false; if(a>1e-8){ h=sqrt(h); t0=max(t0,(-b-h)/a); t1=min(t1,(-b+h)/a); } float dz=abs(vD.z)<1e-6?1e-6:vD.z, z0=(-vL.z-vO.z)/dz, z1=(vL.x-vO.z)/dz; t0=max(t0,min(z0,z1)); t1=min(t1,max(z0,z1)); t1=min(t1,sceneW()/vW); return t1>t0; }
`;
const PLUME_FS = `${HEAD} uniform float steps; ${HULL}
vec4 jet(vec3 p){ float r=length(p.xy), z=p.z, L=vL.x, k=vK.x, tint=vK.z;
 if(z<0.){ // rings of fire behind the flame holder, seen down the pipe
  vec2 m=nz(vK.y+vec3(p.xy*.15,z*.02-time*1.2)); float w=smoothstep(1.0,.84,r), sh=exp(-pow((r-.62)*6.,2.))+.55*exp(-pow((r-.30)*9.,2.)), st=clamp(.45+.9*m.r+.4*m.g,.03,2.);
  return vec4((vec3(1.,.17,.02)*w*.20+vec3(1.,.50,.14)*sh*st*1.6+vec3(.25,.35,1.)*tint*smoothstep(.72,1.,r)*w*.5)*k*smoothstep(-2.5,-.4,z),w*.10*k); }
 vec2 n=nz(vK.y+vec3(p.xy*.055,z*.028-time*1.5)), n2=nz(vK.y+vec3(p.xy*.17,z*.075-time*3.1)); float t=n.r*.42+n.g*.26+n2.r*.32, u=clamp(z/L,0.,1.);
 float cell=2.0+.35*k, s=z/cell-.40, id=max(floor(s+.5),0.), dz=(s-id)*cell; float edge=1.+.08*sin(s*6.2832+1.6)*exp(-z*.16), th=.07+.10*z;
 float R=edge*mix(1.,.50,smoothstep(.25,1.,u))+t*th*.60, c=smoothstep(R,R-.24-th*.75,r), sh=c*(1.-c)*4., fade=pow(1.-u,.95), wisp=clamp(.70+.75*t,.05,2.4);
 vec3 E=mix(vec3(.40,.24,1.),vec3(.10,.26,1.),tint)*(c*.16+sh*1.05)*exp(-z*mix(.95,.50,tint))*(.35+tint)*1.5;
 E+=mix(vec3(1.,.20,.02),vec3(1.,.36,.07),c)*(c*c*.85+sh*.42)*smoothstep(-.2,2.6,z)*fade*wisp*mix(1.75,1.35,tint);
 float sz=.74*pow(.95,id), d=1.-(dz<0.?-dz/.62:dz/1.02)-r/sz, dm=pow(max(d,0.),1.25)*pow(.82,id)*pow(1.-u,2.1)*step(-.5,s)*clamp(.8+.5*t,.15,1.7);
 E+=mix(vec3(1.,.30,.04),vec3(1.,.68,.32),smoothstep(.10,.75,d))*dm*13.*k;
 return vec4(E*k,(c*.20*fade*smoothstep(-.5,3.,z)+dm*1.3)*k); }
vec4 rocket(vec3 p){ float r=length(p.xy), z=max(p.z,0.), u=clamp(z/vL.x,0.,1.); vec2 n=nz(vK.y+vec3(p.xy*.050,z*.026-time*2.1)), n2=nz(vK.y+vec3(p.xy*.15,z*.07-time*4.)); float w=1.+.42*sqrt(z), q=r/w+(n.r*.5+n2.r*.4)*.42*smoothstep(0.,6.,z), c=smoothstep(1.05,.10,q), h=c*exp(-u*2.1)*(1.+.25*n2.r);
 return vec4(mix(vec3(1.,.24,.03),vec3(1.,.78,.44),smoothstep(.20,.80,h))*c*(.35+4.6*h*h)*pow(1.-u,1.2)*3.4,c*(.30+.55*h)*(1.-u)); }
// an explosion: a ball of billows that starts white-hot, cools from the outside in, and thins out as smoke. vK: age in seconds, seed, how dark, life
vec4 blast(vec3 p){ float u=vK.x/vK.w, r=length(p); if(r>.99) return vec4(0.); vec3 q=p*mix(.30,.24,u)+vK.y*vec3(3.1,7.7,5.3)-vec3(0.,vK.x*.03,0.); vec2 n=nz(q), m=nz(q*2.7+vK.x*.03); float h=n.r*.52+m.r*.30+m.g*.10, d=.60-r+h*.30-u*u*.60; if(d<=0.) return vec4(0.);
 h+=nz(q*7.3).r*.22; d+=(h-n.r*.52-m.r*.30-m.g*.10)*.16; if(d<=0.) return vec4(0.);
 float den=smoothstep(0.,mix(.05,.30,u),d)*mix(20.,2.1,pow(u,.45)), T=1.75*exp(-vK.x/(.10+.18*(vK.w-2.2))), ht=T*(.50+d*2.1)-h*.55*smoothstep(1.7,.9,T);
 float s=.60-length(p+tlSun*.20)+nz(q+tlSun*.055).r*.20-u*u*.60, lit=exp(-max(s,0.)*9.)*(.62+.38*dot(p/max(r,.01),tlSun))*1.25+.03;
 vec3 up=texture2D(tAmb,vec2(.25,.5)).rgb, sm=mix(vec3(.50,.49,.47),vec3(.085,.080,.076),vK.z)*(sunC*lit+up*(.40+.30*p.y)*(.80+.35*h))/3.14159;
 return vec4((sm*clamp(1.15-T,0.,1.)+hotc(ht)*smoothstep(.03,.22,T)*13.*emi)*den,den); }
void main(){ float t0,t1; if(!inside(t0,t1)) discard; float len=length(vD)*(t1-t0), N=clamp(steps*clamp(60.*res.y/720./max(length(vO),1.),.3,1.)*clamp(len*.22,.7,1.7),5.,48.); if(vL.w>1.5) N=clamp(steps*1.3*min(1.,len*.8+.3),7.,48.); float ds=len/N, j=ign(gl_FragCoord.xy+floor(fract(time*7.)*64.)*5.588); vec3 c=vec3(0.); float T=1.;
 for(float i=0.;i<48.;i++){ if(i>=N||T<.015) break; vec3 p=vO+vD*mix(t0,t1,(i+j)/N); vec4 e=vL.w>1.5?blast(p):vL.w>.5?rocket(p):jet(p); if(vL.w>1.5){ float k=exp(-e.a*ds); c+=e.a>0.?e.rgb/e.a*T*(1.-k):vec3(0.); T*=k; continue; } c+=e.rgb*T*ds; T*=exp(-e.a*ds); }
 if(vL.w>1.5){ float a=1.-T; if(a<.003) discard; a*=smoothstep(1.,6.,length(vR)*t0); gl_FragColor=vec4(tlAir(c/(1.-T),vR,cameraPosition.y)*a,a); return; }
 float fl=.94+.10*sin(time*57.+vK.y*40.)*sin(time*23.+vK.y*9.), l=max(c.r,max(c.g,c.b)); c*=fl/(1.+l*.06); gl_FragColor=vec4(c*vK.w*emi*2.1,1.-T); }`;
// what hot air does to the view behind it: a small push sideways for each pixel
const HEAT_FS = `${HEAD} ${HULL}
void main(){ float t0,t1; if(!inside(t0,t1)) discard; vec2 d=vD.xy; float a=max(dot(d,d),1e-6), tc=clamp(-dot(vO.xy,d)/a,t0,t1); vec3 p=vO+vD*tc; float r=length(p.xy), z=max(p.z,0.), w=1.05+.13*z, k=smoothstep(1.,.25,r/w)*pow(clamp(1.-z/vL.x,0.,1.),1.2)*smoothstep(-.4,.5,p.z)*vK.x; vec3 q=vec3(p.xy*.09,z*.05-time*1.1)+vK.y; vec2 n=vec2(texture(tVol,q).r,texture(tVol,q.yzx+.37).r)-.5; float px=1./max(length(vR),.5); gl_FragColor=vec4(n*k*vK.w*px*vK.z,0.,0.); }`;
// a pressure wave passing: bends what is behind its rim outwards
const WAVE_VS = `attribute vec4 a0; attribute vec2 a1; varying vec2 vQ; varying float vK,vW; void main(){ vec3 r=a0.xyz-cameraPosition; vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); r+=(rt*position.x+up*position.y)*a0.w; vQ=position.xy; vK=a1.x*min(.028,a1.y*.10); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*r,1.); vW=gl_Position.w; }`;
const WAVE_FS = `${HEAD} varying vec2 vQ; varying float vK,vW; void main(){ if(sceneW()<vW*.98-3.) discard; float r=length(vQ); if(r>1.) discard; float k=(exp(-pow((r-.86)*11.,2.))-.5*exp(-pow((r-.70)*9.,2.)))*vK; gl_FragColor=vec4(-vQ/max(r,1e-3)*k,0.,0.); }`;

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const rnd = (a = 1) => (Math.random() * 2 - 1) * a, rr = (a, b) => a + Math.random() * (b - a);
const _d = new THREE.Vector3(), _a = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s = new THREE.Matrix4();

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
    this.u = { ...AIR, tDepth: { value: null }, tAmb: { value: atmo.tA.texture }, tNz: { value: world.noise }, sunC: { value: atmo.sunCol }, time: { value: 0 }, emi: { value: 1 }, res: { value: new THREE.Vector2(1, 1) }, tVol: world.clouds.c.tVol, steps: { value: 20 }, fine: { value: 1 } }; this.gfx = gfx;
    const pre = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, mat = (v, f, o = {}) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: this.u, ...pre, ...o });
    const g = quad(); this.A = [4, 4, 4, 4, 3].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a' + k, a); return a; }); this.A[0].array.fill(-1e6); this.A[1].array.fill(1); g.instanceCount = max; this.pg = g;
    const add = (geo, m, o) => { const x = new THREE.Mesh(geo, m); x.frustumCulled = false; x.renderOrder = o; this.scene.add(x); return x; };
    this.lo = max; this.hi = -1; this.pm = add(g, mat(PART_VS, PART_FS), 2); this.trails = [];
    this.nT = 700; const tg = quad(); this.T = [4, 4, 3].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.nT * n), n); a.setUsage(THREE.StreamDrawUsage); tg.setAttribute('a' + k, a); return a; }); tg.instanceCount = 0; this.tm = add(tg, mat(TRACER_VS, TRACER_FS), 4); this.tn = 0;
    this.nG = 400; const gg = quad(); this.G = [4, 4, 2].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.nG * n), n); a.setUsage(THREE.StreamDrawUsage); gg.setAttribute('a' + k, a); return a; }); gg.instanceCount = 0; this.gm = add(gg, mat(GLOW_VS, GLOW_FS), 5); this.gn = 0;
    // one hull for every flame, one for the shimmer behind it, and rings for pressure waves
    this.nP = 96; const hull = (vs, fs, o, scene) => { const g = new THREE.CylinderGeometry(1.04, 1.04, 1, 12, 1); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); const A = ['a0', 'a1'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.nP * 4), 4); a.setUsage(THREE.StreamDrawUsage); g.setAttribute(k, a); return a; }), m = new THREE.InstancedMesh(g, mat(vs, fs, { side: THREE.BackSide, ...o }), this.nP); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return { m, A, n: 0 }; };
    this.flames = hull(PLUME_VS, PLUME_FS, {}, this.scene); this.heatScene = new THREE.Scene(); const sum = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }; this.hot = hull(PLUME_VS, HEAT_FS, sum, this.heatScene);
    this.nW = 12; const wg = quad(); this.W = [4, 2].map((n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.nW * n), n); a.setUsage(THREE.StreamDrawUsage); wg.setAttribute('a' + k, a); return a; }); this.wm = new THREE.Mesh(wg, mat(WAVE_VS, WAVE_FS, sum)); this.wm.frustumCulled = false; this.heatScene.add(this.wm); this.waves = []; this.blasts = [];
    this.fires = []; this.flash = new THREE.PointLight('#ffb070', 0, 400, 1.6); this.flash.layers.enable(1); world.scene.add(this.flash); this.shake = 0; this.listeners = [];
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
    const d = this.far(p), n = d > 9000 ? 0.4 : 1; this.flashAt(p, size); this.shakeFrom(p, size); if (d < 3500) this.wave(p, size);
    this.blast(p, size, v, dark); // one rolling volume, with scraps of fire and smoke thrown out of it
    if (size > 2.5) for (let i = 0, N = (this.gfx.q.fine ? 7 : 4) * n; i < N; i++) { _d.set(rnd(), rnd(0.8) + 0.25, rnd()).normalize().multiplyScalar(size * rr(4, 7.5)); const S = size * rr(0.1, 0.2), c = lerpc(0.5, 0.1, dark); for (let k = 0; k < 7; k++) { this.delay = k * 0.045; const f = 1 - k * 0.09; _a.copy(p).addScaledVector(_d, (1 - Math.exp(-3.4 * this.delay)) / 3.4); if (k < 4) this.spawn(1, _a, v.x * 0.3 + _d.x * f * 0.12, v.y * 0.3 + _d.y * f * 0.12, v.z * 0.3 + _d.z * f * 0.12, rr(0.25, 0.5), S * f, S * f * 1.7, 1, 1, 1, 1, 2, 1, rnd()); this.spawn(0, _a, v.x * 0.3 + _d.x * 0.1, v.y * 0.3 + _d.y * 0.1, v.z * 0.3 + _d.z * 0.1, rr(1.3, 3), S * f, S * f * 2.6, c, c * 0.98, c * 0.95, 0.6, 1.6, 0.5, rnd(0.5)); } } this.delay = 0;
    if (d < 7000) this.sparks(p, Math.round(18 * n), 55 + size * 4, _w.copy(v).multiplyScalar(0.5));
  }
  /** Something hitting the ground or the sea. */
  impact(p, size, water, o = {}) {
    const d = this.far(p), n = d > 9000 ? 0.45 : 1, S = size; this.shakeFrom(p, S * 1.3); _a.copy(p); _a.y += S * 0.12;
    if (water) { this.flashAt(_a, S * 0.6, 0.4); for (let i = 0; i < 16 * n; i++) { const k = rr(0.4, 1); this.spawn(6, _a, rnd(S * 0.45), S * k * 2.1, rnd(S * 0.45), rr(1.4, 2.8), S * 0.1, S * rr(0.3, 0.6), 0.85, 0.9, 0.93, 0.8, 0.6, 9.8, rnd(0.6)); } for (let i = 0; i < 12 * n; i++) { const g = (i / 12) * TAU; this.spawn(6, _a, Math.cos(g) * S * 1.1, S * 0.3, Math.sin(g) * S * 1.1, rr(1, 2), S * 0.12, S * 0.5, 0.85, 0.9, 0.93, 0.5, 1.6, 4, 0); } return; }
    if (S > 3) { if (d < 3500) this.wave(_a, S * 1.2); this.flashAt(_a, S * 1.1); this.blast(_w.copy(_a).setY(_a.y + S * 0.35), S * 0.9, _d.set(0, S * 0.9, 0), 0.9); if (S > 14) this.spawn(4, _a, 0, 0, 0, 0.55, S * 0.4, S * 4.2, 1, 1, 1, 0.22, 1); }
    const [cr, cg, cb] = o.dirt ?? this.dirt ?? [0.3, 0.25, 0.18];
    for (let i = 0; i < (S > 3 ? 15 : 4) * n; i++) { const k = Math.random(); this.spawn(0, _a, rnd(S * 0.75), S * (0.4 + k * 1.9), rnd(S * 0.75), rr(1.6, 4.4), S * 0.16, S * rr(0.45, 0.95), cr, cg, cb, 0.85, 1.7, -0.6, rnd(0.6)); }
    if (S > 6) { for (let i = 0; i < 14 * n; i++) { const g = Math.random() * TAU, k = rr(0.9, 1.7) * S; this.spawn(0, _a, Math.cos(g) * k, S * 0.12, Math.sin(g) * k, rr(1.8, 3.8), S * 0.2, S * 0.8, cr * 1.2, cg * 1.2, cb * 1.2, 0.5, 2.1, 0.2, rnd(0.4)); } for (let i = 0; i < 9 * n; i++) { this.delay = rr(0.15, 0.7); const c = rr(0.05, 0.16); this.spawn(0, _a, rnd(S * 0.4), S * rr(0.5, 1.5), rnd(S * 0.4), rr(4, 10), S * 0.3, S * rr(0.9, 1.7), c, c, c, 0.7, 1.2, 2.2, rnd(0.3)); } this.delay = 0; if (d < 6000) this.sparks(_a, Math.round(16 * n), S * 3.2, ZERO); }
  }
  shakeFrom(p, size) { const d = this.far(p); this.shake = Math.min(1.6, this.shake + clamp((size * 9) / (d + 20) - 0.05, 0, 1.2)); }
  /** Keeps burning at a fixed point, or follows a moving one if given a function. */
  fire(at, size, time, o = {}) { const f = { at, size, t: time, acc: 0, ...o }; this.fires.push(f); return f; }

  trail(o) { let t = this.trails.find((x) => !x.live); if (!t) { if (this.trails.length >= 90) { t = this.trails.reduce((a, b) => (a.end < b.end ? a : b)); t.kill(); } else { t = new Trail(this); this.trails.push(t); } } t.mesh.renderOrder = 1; return t.start(o); }

  // ---- rebuilt every frame --------------------------------------------------------
  begin() { this.tn = this.gn = this.flames.n = this.hot.n = 0; }
  tracer(p, dir, len, w, r, g, b) { const i = this.tn; if (i >= this.nT) return; this.tn++; const [A, B, C] = this.T; A.array.set([p.x, p.y, p.z, len], i * 4); B.array.set([dir.x, dir.y, dir.z, w], i * 4); C.array.set([r, g, b], i * 3); }
  /** kind 0 soft glow, 1 opaque dot, 2 star. minPx keeps it visible far away. */
  glow(p, size, r, g, b, k = 1, minPx = 0, kind = 0) { const i = this.gn; if (i >= this.nG) return; this.gn++; const [A, B, C] = this.G; A.array.set([p.x, p.y, p.z, size], i * 4); B.array.set([r, g, b, k], i * 4); C.array.set([minPx, kind], i * 2); }
  hull(H, m, r, a, b) { if (H.n >= this.nP) return; const i = H.n++; _s.makeScale(r, r, r); H.m.setMatrixAt(i, _m.multiplyMatrices(m, _s)); H.A[0].array.set(a, i * 4); H.A[1].array.set(b, i * 4); }
  /** Flame behind a nozzle of radius r: the matrix places it, +z is the flow. k 0..1 how hard it burns, kind 0 jet, 1 rocket. */
  plume(m, r, len, k, tint, seed, gain = 1, kind = 0) { if (k > 0.01) { const L = len / r; this.hull(this.flames, m, r, [k, seed, tint, gain], [L, kind ? 1.3 + 0.5 * Math.sqrt(L) : 1.35, kind ? 0.1 : 2.4, kind]); } }
  /** Shimmering air behind a nozzle or over a fire. */
  heat(m, r, len, k, seed = 0) { if (k > 0.03 && this.gfx.q.heat) { const L = len / r; this.hull(this.hot, m, r, [k, seed, this.gfx.focal * r, 0.42], [L, 1.05 + 0.13 * L, 0.4, 0]); } }
  /** A ball of fire that cools into smoke, drawn as one volume. */
  blast(p, size, v = ZERO, dark = 0.5) { if (this.blasts.length >= 28) this.blasts.shift(); this.blasts.push({ p: p.clone(), v: v.clone(), t: this.time, size, dark, seed: Math.random(), life: 2.2 + Math.sqrt(size) * 1.15 }); }
  /** A pressure wave spreading from a burst. */
  wave(p, size) { if (this.gfx.q.heat && this.waves.length < this.nW) this.waves.push({ p: p.clone(), t: this.time, size }); }

  update(dt) {
    this.time += dt; const u = this.u; u.time.value = this.time; u.tDepth.value = this.gfx.scene.depthTexture; u.res.value.set(this.gfx.w, this.gfx.h); u.steps.value = this.gfx.q.plume; u.fine.value = this.gfx.q.fine ? 1 : 0; this.flash.intensity *= Math.exp(-dt * 11); if (this.flash.intensity < 0.01) this.flash.intensity = 0; this.shake *= Math.exp(-dt * 3.4);
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.t -= dt; const p = typeof f.at === 'function' ? f.at() : f.at; if (f.t <= 0 || !p) { this.fires.splice(i, 1); continue; } const d = this.far(p); if (d > 26000) continue; const S = f.size * clamp(f.t / 4, 0.3, 1), rate = d > 8000 ? 3 : 7; f.acc += dt * rate; while (f.acc > 1) { f.acc--; const v = f.vel ?? ZERO; _a.set(p.x + rnd(S * 0.3), p.y + S * 0.1, p.z + rnd(S * 0.3)); if (!f.smokeOnly) this.spawn(1, _a, v.x + rnd(S * 0.3), v.y + S * rr(0.5, 1.1), v.z + rnd(S * 0.3), rr(0.5, 0.9), S * 0.22, S * rr(0.35, 0.6), 1, 1, 1, 0.9, 1, 3, rnd(1)); const c = f.white ? 0.6 : rr(0.03, 0.1); this.spawn(0, _a, v.x + rnd(S * 0.25) + 2.5, v.y + S * rr(0.6, 1.3) + 2, v.z + rnd(S * 0.25) + 1.2, rr(5, 11), S * 0.32, S * rr(1.4, 2.6), c, c, c, 0.62, 0.35, 2.6, rnd(0.25)); } }
    for (const t of this.trails) if (t.live && !t.on && this.time > t.end) t.kill();
  }
  /** Uploads what changed; call once per frame just before drawing. */
  flush() {
    if (this.hi >= this.lo) { for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; } this.lo = this.max; this.hi = -1; }
    const up = (list, n, m) => { m.geometry.instanceCount = n; m.visible = n > 0; if (n) for (const a of list) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }; up(this.T, this.tn, this.tm); up(this.G, this.gn, this.gm);
    for (let i = this.blasts.length - 1; i >= 0; i--) { const b = this.blasts[i], t = this.time - b.t; if (t >= b.life) { this.blasts.splice(i, 1); continue; } const k = (1 - Math.exp(-2.2 * t)) / 2.2, R = b.size * (0.45 + 1.15 * (1 - Math.exp(-t * (9 - Math.min(5, b.size * 0.25)))) + 0.42 * Math.sqrt(t)); _m2.makeTranslation(b.p.x + b.v.x * 0.35 * k, b.p.y + b.v.y * 0.35 * k + Math.min(t, 6) * (0.35 + b.size * 0.05), b.p.z + b.v.z * 0.35 * k); this.hull(this.flames, _m2, R, [t, b.seed, b.dark, b.life], [1, 1, 1, 2]); }
    for (const H of [this.flames, this.hot]) { H.m.count = H.n; H.m.visible = H.n > 0; if (H.n) { H.m.instanceMatrix.needsUpdate = true; for (const a of H.A) a.needsUpdate = true; } }
    let w = 0; for (let i = this.waves.length - 1; i >= 0; i--) { const o = this.waves[i], u = (this.time - o.t) / (0.16 + o.size * 0.022); if (u >= 1) { this.waves.splice(i, 1); continue; } this.W[0].array.set([o.p.x, o.p.y, o.p.z, o.size * (0.6 + 5.4 * u)], w * 4); this.W[1].array.set([(1 - u) ** 2, (this.gfx.focal * o.size * (0.6 + 5.4 * u)) / Math.max(5, this.far(o.p))], w * 2); w++; } up(this.W, w, this.wm); this.shimmer = this.hot.n + w > 0;
  }
  clear() { this.A[0].array.fill(-1e6); this.A[1].array.fill(1); this.lo = 0; this.hi = this.max - 1; for (const t of this.trails) t.kill(); this.fires.length = 0; this.waves.length = 0; this.blasts.length = 0; this.shake = 0; this.begin(); this.flush(); }
}
const ZERO = new THREE.Vector3(), lerpc = (a, b, t) => a + (b - a) * t;
