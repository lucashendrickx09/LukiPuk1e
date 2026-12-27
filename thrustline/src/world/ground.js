// Close-up ground materials, drawn once on the graphics card into a stack of
// tiling pictures: 0 grass, 1 rock, 2 snow and sand, 3 forest seen from above, 4 sea.
// Each holds tone (r), slope (g,b) and height (a).
import * as THREE from 'three';
import { Pass, rt } from './gfx.js';

/** Metres each picture covers before it repeats. */
export const TILE = [30, 44, 26, 96, 72];

const LIB = `uniform int kind; uniform float sz;
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 hs(ivec2 c,int P,int s){ c=((c%P)+P)%P; return vec3(pcg(uvec3(uvec2(c),uint(s))))/4294967295.; }
float gn(vec2 u,int P,int s){ u*=float(P); ivec2 i=ivec2(floor(u)); vec2 f=fract(u),w=f*f*f*(f*(f*6.-15.)+10.); return 1.5*mix(mix(dot(hs(i,P,s).xy*2.-1.,f),dot(hs(i+ivec2(1,0),P,s).xy*2.-1.,f-vec2(1.,0.)),w.x),mix(dot(hs(i+ivec2(0,1),P,s).xy*2.-1.,f-vec2(0.,1.)),dot(hs(i+ivec2(1,1),P,s).xy*2.-1.,f-1.),w.x),w.y); }
float fb(vec2 u,int P,int n,int s){ float a=.5,r=0.; for(int i=0;i<n;i++){ r+=gn(u,P,s+i)*a; a*=.5; P*=2; } return r; }
float rg(vec2 u,int P,int n,int s){ float a=.5,r=0.,w=1.; for(int i=0;i<n;i++){ float v=1.-abs(gn(u,P,s+i)); v*=v*w; w=clamp(v*1.6,0.,1.); r+=v*a; a*=.5; P*=2; } return r; }
// nearest cell: distance, gap to the next one, its random number, and where the point lies along a random direction in it
vec4 vr(vec2 u,int P,int s){ u*=float(P); ivec2 i=ivec2(floor(u)); vec2 f=fract(u); float a=9.,b=9.,id=0.,k=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 h=hs(i+ivec2(x,y),P,s); vec2 d=vec2(x,y)+.12+h.xy*.76-f; float l=dot(d,d); if(l<a){ b=a; a=l; id=h.z; float t=h.z*47.; k=dot(d,vec2(cos(t),sin(t))); } else if(l<b) b=l; } a=sqrt(max(a,0.)); return vec4(a,sqrt(max(b,0.))-a,id,k); }
`;

const HEIGHT = `${LIB}
void main(){ vec2 u=vUv; float h=0.,t=.5;
 if(kind==0){ // tufts in clumps, with thin places where the soil shows
  vec2 w=u+vec2(gn(u,9,1),gn(u,9,2))*.02; vec4 a=vr(w,34,3),b=vr(w+vec2(gn(u,40,4),gn(u,40,5))*.006,118,6),c=vr(u,250,7); float big=fb(u,5,4,8), thin=smoothstep(.10,.34,fb(u,7,5,20)+.08);
  float A=max(0.,1.-a.x*a.x*1.7)*(.4+.6*a.z),B=max(0.,1.-b.x*b.x*1.6)*(.35+.65*b.z),C=max(0.,1.-c.x*c.x*1.5)*(.3+.7*c.z); h=(A*.55+B*.45*(.5+A)+C*.20)*(1.-.75*thin)+big*.25;
  t=.30+.26*A+.22*B+.16*C+.16*(a.z-.5)+big*.30; t=mix(t,.46+.18*gn(u,60,30)+.10*(c.z-.5),thin*.85); }
 else if(kind==1){ // broken faces, cracks and layers
  vec2 w=u+vec2(gn(u,5,1),gn(u,5,2))*.05; vec4 a=vr(w,6,3),b=vr(w,17,4),c=vr(w+vec2(gn(u,30,5),gn(u,30,6))*.006,46,7); float r=rg(w,4,6,10);
  h=r*.75+a.w*.42+b.w*.24+c.w*.12; float ck=min(smoothstep(0.,.10,a.y),min(smoothstep(0.,.12,b.y)*.6+.4,smoothstep(0.,.14,c.y)*.35+.65)); h-=(1.-ck)*.32; h+=fb(u,60,3,40)*.12;
  t=.24+.34*r+.16*ck+.14*(b.z-.5)+.10*(c.z-.5)+.16*fb(u,24,4,50); }
 else if(kind==2){ // wind ripples that fork and fade
  float wp=fb(u,4,4,1)*.55, am=smoothstep(-.18,.30,fb(u,3,3,9)), ph=(u.y*30.+u.x*2.+wp*4.)*6.2831853, r=.5+.5*sin(ph+.6*sin(ph)); float ph2=(u.y*83.-u.x*6.+wp*9.)*6.2831853; h=pow(max(r,0.),1.5)*.42*am+(.5+.5*sin(ph2))*.10*(1.-am*.6)+fb(u,5,6,20)*.6;
  t=.5+(r-.5)*.16*am+fb(u,9,6,30)*.34; }
 else if(kind==3){ // crowns, big ones over small ones, each lumpy with leaves
  vec2 w=u+vec2(gn(u,26,1),gn(u,26,2))*.007; vec4 a=vr(w,12,3),b=vr(w+.37,19,4),c=vr(u,58,5),e=vr(u,120,6); float A=sqrt(max(0.,1.-a.x*a.x*2.1))*(.55+.45*a.z),B=sqrt(max(0.,1.-b.x*b.x*2.3))*(.38+.40*b.z),m=max(A,B),lf=max(0.,1.-c.x*c.x*1.6)*(.5+.5*c.z)*.6+max(0.,1.-e.x*e.x*1.6)*(.5+.5*e.z)*.4;
  h=m*(.80+.34*lf); float id=A>B?a.z:b.z; t=(.12+.42*smoothstep(.15,.95,m))*(.62+.62*lf)+.26*(id-.5)*smoothstep(.2,.5,m)+.10; }
 else { // many wave trains, crests sharper than troughs
  float s=0.,n=0.; for(int i=0;i<56;i++){ vec3 q=hs(ivec2(i,3),997,77); float f=mix(2.,46.,pow(float(i)/55.,1.55)),an=(q.x-.5)*2.6+.35; vec2 k=floor(vec2(cos(an),sin(an))*f+.5); float l=max(length(k),1.),a=pow(l,-1.12)*exp(-an*an*.22); s+=a*exp(1.15*(sin(dot(k,u)*6.2831853+q.y*6.2831853)-1.)); n+=a; } h=s/n*2.2; t=.4+(s/n-.43)*1.8; }
 o=vec4(h,t,0.,1.); }`;

// slope from the finished heights, wrapped at the edges
const PACK = `uniform sampler2D t; uniform float sz,k; void main(){ ivec2 p=ivec2(gl_FragCoord.xy),n=ivec2(sz); vec4 c=texelFetch(t,p,0); float a=texelFetch(t,(p+ivec2(1,0))%n,0).r,b=texelFetch(t,(p+ivec2(-1,0)+n)%n,0).r,d=texelFetch(t,(p+ivec2(0,1))%n,0).r,e=texelFetch(t,(p+ivec2(0,-1)+n)%n,0).r; vec2 g=vec2(a-b,d-e)*sz*k*.5; g/=sqrt(1.+dot(g,g)); o=vec4(clamp(c.g,0.,1.),.5-.5*g,clamp(c.r*.7+.15,0.,1.)); }`;

let kept = null;
/** Draws the stack, or hands back the one already made at this size. */
export function groundMaps(r, size, sharp = 8) {
  if (kept?.size === size) return kept.t; kept?.t.dispose(); const t = new THREE.WebGLArrayRenderTarget(size, size, TILE.length, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: Math.min(sharp, r.capabilities.getMaxAnisotropy()), depthBuffer: false });
  const h = rt(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), A = new Pass(HEIGHT, { kind: { value: 0 }, sz: { value: size } }), B = new Pass(PACK, { t: { value: h.texture }, sz: { value: size }, k: { value: 1 } }), old = r.getRenderTarget();
  // how tall each material stands, in metres, over the metres it covers
  const tall = [0.42, 1.9, 0.30, 5.2, 0.95]; for (let i = 0; i < TILE.length; i++) { A.u.kind.value = i; A.render(r, h); B.u.k.value = tall[i] / TILE[i]; B.render(r, t, i); }
  r.setRenderTarget(old); h.dispose(); A.mat.dispose(); B.mat.dispose(); kept = { size, t }; return t;
}
