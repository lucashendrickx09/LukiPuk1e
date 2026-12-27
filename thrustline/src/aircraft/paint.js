// Paint: layers from the metal up. Bare skin, primer, camouflage driven by
// position on the airframe, markings, then dirt. Where the air, tools and boots
// wear the paint through, the layers below show and shine like what they are.
import * as THREE from 'three';
import { clamp, rng, TAU } from '../lib/util.js';
import { hex } from './kit.js';
import { LIVERY_MARKS } from './livery.js';
import { SKIN, drawSkin, grain, layout } from './skin.js';

export const SHARED = { // uniforms every aircraft material shares
  uNight: { value: 0 }, uTime: { value: 0 }, uWearK: { value: 1 }, uGrain: { value: null }, tDep: { value: null }, uDep: { value: 0 }, r: null,
};

const COMMON = /* glsl */`
float tlH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float tlN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(tlH(i),tlH(i+vec3(1,0,0)),f.x),mix(tlH(i+vec3(0,1,0)),tlH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(tlH(i+vec3(0,0,1)),tlH(i+vec3(1,0,1)),f.x),mix(tlH(i+vec3(0,1,1)),tlH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float tlF(vec3 p){ return tlN(p)*.6+tlN(p*2.03+7.1)*.28+tlN(p*4.1+3.7)*.12; }
`;
/** Grain lookups shared by aircraft and weapons. */
export const WEAR_GLSL = /* glsl */`
uniform sampler2D uGrain; uniform float uWearK;
// share c of the area, picked by an evenly spread value n; once the pattern is too fine to see (far) it settles on its average
float tlPick(float n,float c,float fp){ c=min(c,1.); if(c<.0008) return 0.; float s=min(clamp(fp*5.,.012,.3),c+.004); return mix(clamp((n-1.+c)/(2.*s)+.5,0.,1.),c,smoothstep(.006,.045,fp)); }
// colours hot steel and titanium take on: straw, bronze, violet, blue, pale grey
vec3 tlTemper(float h){ vec3 c=mix(vec3(1.),vec3(1.02,.90,.70),smoothstep(.10,.34,h)); c=mix(c,vec3(.84,.66,.58),smoothstep(.38,.54,h)); c=mix(c,vec3(.58,.60,.78),smoothstep(.56,.70,h)); c=mix(c,vec3(.72,.80,.86),smoothstep(.74,.88,h)); return mix(c,vec3(.70,.67,.64),smoothstep(.90,1.,h)); }
`;

const FRAG_PARS = /* glsl */`
varying vec3 vP; varying vec3 vN0; varying vec4 vM; varying vec4 vAO; // vAO: shade in corners, distance along a nozzle, middle of that nozzle
uniform sampler2D uLines, uZones, uDecals;
uniform vec4 uAt, uRow, uRowD;      // atlas mapping
uniform vec3 uA, uB, uC, uU, uRad, uAcc, uDie, uPrim;
uniform vec4 uBare;                  // skin under the paint: colour, metal or not
uniform vec4 uCamo;                  // type, scale, seed, edge softness
uniform vec4 uZone;                  // saddle start/end, underside height, side fade
uniform float uNight, uTime, uBurn, uGloss, uWear;
uniform vec3 uTail;                  // unpainted skin: nearest and furthest from the middle; petals per nozzle
uniform vec4 uHits[8]; uniform vec4 uBay[4]; uniform float uBayOpen; uniform vec4 uBomb[6]; uniform float uBombOpen[6]; uniform float uOpen;
uniform vec4 uDuct[8];               // two intakes: mouth, front plane + end + corner, fan + how far in things may show, lean of the walls + sideways rake
uniform mat3 normalMatrix;
${COMMON}
${WEAR_GLSL}
vec3 tlPaint(vec3 p, vec3 n){
  vec3 q=vec3(p.x,p.y*1.1,p.z)*uCamo.y+uCamo.z;
  float ty=uCamo.x, wob=(tlF(vec3(p.x,p.y,p.z)*.8+uCamo.z)-.5);
  vec3 top=uA;
  if(ty<.5||ty>4.5){ }
  else if(ty<1.5){ float a=tlF(q), b=tlF(q*1.13+19.7); float s=uCamo.w*.05+.004; top=mix(uA,uB,smoothstep(.5-s,.5+s,a)); top=mix(top,uC,smoothstep(.56-s,.56+s,b)); }
  else if(ty<2.5){ float w=wob*1.6; float in1=smoothstep(uZone.x-.25,uZone.x+.25,p.z+w+abs(p.x)*.15)*(1.-smoothstep(uZone.y-.3,uZone.y+.3,p.z+w)); top=mix(uB,uA,in1); }
  else if(ty<3.5){ vec2 c=vec2(p.z*.9+p.x*.5+p.y*.6,p.x*.9-p.z*.42+p.y*.8)*uCamo.y+uCamo.z; vec2 i=floor(c); float d1=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float h=tlH(vec3(i+g,1.)); vec2 o=vec2(h,tlH(vec3(i+g,2.))); vec2 r=abs(g+o-fract(c)); float d=max(r.x+r.y*.55,r.y); if(d<d1){d1=d;id=tlH(vec3(i+g,5.));} } top=id<.42?uA:(id<.74?uB:uC); }
  else { float px=.16; vec3 g=floor(p/px)*px; vec3 k=g*uCamo.y+uCamo.z; float a=tlF(k)+(tlH(floor(p/px))-.5)*.13; top=a>.53?uB:uA; float b=tlF(k*1.21+31.)+(tlH(floor(p/px)+9.)-.5)*.13; top=b>.6?uC:top; }
  float h=p.y-uZone.z+wob*.35, up=smoothstep(-uCamo.w,uCamo.w,n.y+.32+clamp(h*uZone.w,-.6,.6));
  return mix(uU,top,up);
}
float tlDepth(vec4 l){ return smoothstep(.75,.97,l.r)-smoothstep(.3,.62,l.a)*.45; } // grooves go in, rivets stand proud
`;

const FRAG_COLOR = /* glsl */`
float tlMet=vM.x/255., tlRgh=vM.y/255.; int tlId=int(vM.z+.5), tlE=int(vM.w+.5);
vec3 tlN1=normalize(vN0); vec3 tlEm=vec3(0.); float tlAoK=vAO.x, seamK=0.;
diffuseColor.rgb=vColor.rgb;
if(uOpen>.5&&tlId>0&&tlE!=8) for(int i=0;i<6;i++){ vec4 b=uBomb[i]; if(b.y<=b.x) break; float o=uBombOpen[i]; if(abs(o)<.5||(vN0.y*sign(o)>-.3&&vP.y>o-100.02)) continue; float ax=b.z<0.?vP.x:abs(vP.x); if(vP.z>b.x&&vP.z<b.y&&ax>b.z&&ax<b.w) discard; } // bays and wells: real holes while their doors are open (over 0: seen from below, 100 + the height of the roof; -1: from above)
float dk=1.; if(tlE!=9&&tlE!=10) for(int i=0;i<2;i++){ vec4 a=uDuct[i*4], b=uDuct[i*4+1], c=uDuct[i*4+2], d=uDuct[i*4+3]; if(a.z<=0.) break; float zf=b.x+b.y*(vP.y-a.y)+d.y*(abs(vP.x)-a.x), t=(vP.z-zf)/(b.z-zf);
  if(vP.z>zf+.06&&t>0.&&t<1.){ float e=t*t*(3.-2.*t); vec2 q=vec2(abs(vP.x),vP.y)-mix(a.xy,c.xy,e); q.x-=d.x*(1.-e)*q.y; q=abs(q)/(mix(a.zw,vec2(c.z),e)*(1.+.07*smoothstep(0.,.25,t))); if(pow(max(q.x,0.),mix(b.w,2.,e))+pow(max(q.y,0.),mix(b.w,2.,e))<1.){ if(t>c.w) discard; dk=pow(max(1.-t,0.),2.6); } } }
vec3 px=dFdx(vP), py=dFdy(vP); float fp=max(length(px),length(py)), W=uWear*uWearK;
{ vec3 N=tlN1; bool sd=abs(N.y)<.55, fr=abs(N.z)>.82;
  // two copies of the grain: about a metre across for flakes and scratches, seven metres for weathering
  vec2 g0=fr?vP.yx:sd?vP.zy:vP.zx, gx=fr?px.yx:sd?px.zy:px.zx, gy=fr?py.yx:sd?py.zy:py.zx;
  vec4 d1=textureGrad(uGrain,g0*.83,gx*.83,gy*.83);
if(tlId>0){
  vec4 d2=textureGrad(uGrain,g0*vec2(.137,.151)+.37,gx*vec2(.137,.151),gy*vec2(.137,.151));
  float u=(vP.z-uAt.x)*uAt.y; vec2 uv,ux,uy,ud,dx,dy;
  if(sd){ uv=vec2(u,uRow.z+(uAt.w-vP.y)*uRow.x); ux=vec2(px.z*uAt.y,-px.y*uRow.x); uy=vec2(py.z*uAt.y,-py.y*uRow.x);
    ud=vec2(u,(N.x<0.?uRowD.z:uRowD.w)+(uAt.w-vP.y)*uRowD.x); dx=vec2(ux.x,-px.y*uRowD.x); dy=vec2(uy.x,-py.y*uRowD.x); }
  else { float s=vP.x<0.?-1.:1.; uv=vec2(u,(N.y>0.?0.:uRow.y)+abs(vP.x)*uRow.x); ux=vec2(px.z*uAt.y,s*px.x*uRow.x); uy=vec2(py.z*uAt.y,s*py.x*uRow.x);
    ud=vec2(u,(N.y>0.?0.:uRowD.y)+(vP.x+uAt.z)*uRowD.x); dx=vec2(ux.x,px.x*uRowD.x); dy=vec2(uy.x,py.x*uRowD.x); }
  vec4 ln=textureGrad(uLines,uv,ux,uy); vec2 t=1./vec2(textureSize(uLines,0)); vec4 zn=textureLod(uZones,uv,0.);
  float dp=tlDepth(ln), r1=tlDepth(textureGrad(uLines,uv+vec2(t.x,0.),ux,uy))-dp, r2=tlDepth(textureGrad(uLines,uv+vec2(0.,t.y),ux,uy))-dp;
  float near=min(ln.r,.75)/.75, groove=smoothstep(.75,.97,ln.r), rivet=smoothstep(.3,.62,ln.a), pid=fract(ln.g*37.7), patchy=.3+1.1*d2.a, front=smoothstep(.5,.97,-N.z);
  float tlTail=smoothstep(.5-clamp(fp*2.,.02,.4),.5+clamp(fp*2.,.02,.4),zn.a)*step(uTail.x,abs(vP.x))*step(abs(vP.x),uTail.y);
  // how much paint is gone here
  float worn=max(d2.a-.35,0.)*1.54; worn*=worn; // some places are looked after, others are not
  float cov=W*(max(front*.55,zn.r*zn.r*.6)*(.35+.65*d2.a)+near*near*near*.16*worn+rivet*.22*worn+zn.b*.16*worn+zn.g*.10*worn+.012*worn*worn);
  float scr=smoothstep(.35,.8,d1.g)*clamp(W*(zn.b*.9+front*.5+zn.r*.45+.12*worn),0.,1.)*(1.-smoothstep(.004,.02,fp));
  if(tlId==2||tlId==4){ cov*=.45; scr*=.4; }
  float chip=max(tlPick(d1.r,cov,fp),scr*.7), prim=max(tlPick(d1.r,cov*1.45,fp),scr);
  // the paint, faded and stained
  vec3 base; float bare=0.; // bare: skin that was never painted
  if(tlId==1){ if(uCamo.x>4.5){ float ag=smoothstep(.45,.5,N.y)*step(uZone.x,vP.z)*step(vP.z,uZone.y), g=ln.g, own=uBare.w>.9?1.:smoothstep(.82,.84,g); base=mix(mix(mix(uU,uA,smoothstep(.33,.35,g)),uC,smoothstep(.60,.62,g)),uB,ag); bare=(1.-ag)*own; } else base=tlPaint(vP,N); bare=max(bare,tlTail); }
  else base=tlId==2?uRad:tlId==3?uAcc:uDie;
  base*=vColor.rgb;
  float grey=dot(base,vec3(.25,.6,.15)); base=mix(base,vec3(grey)*1.12+.012,clamp(W*.16*(N.y*.5+.5)*(.4+d2.a),0.,.5));
  base*=1.+((ln.g-.5)*.15+(d2.a-.5)*.20+(d1.a-.5)*.08+(d2.b-.5)*.12)*min(W,1.6);
  if(pid>.5) base*=1.+(pid>.78?.17:-.13)*smoothstep(.12,.6,near)*min(W,1.4); // retouched along the joints
  float rough=uGloss+(d2.a-.5)*.18-(d2.b-.5)*.06, metal=0.;
  // bare skin
  float alu=max(max(uBare.w,smoothstep(.2,.5,max(front,zn.r))),step(4.5,uCamo.x)*bare), tone=.76+.26*pid+(ln.g-.5)*.22; vec3 skin=mix(vec3(.05,.052,.055),uBare.rgb*mix(.9,tone,bare),alu);
  float sr=mix(.6,.27+(pid-.5)*.2+(d1.b-.5)*.18+(d2.a-.5)*.2,alu); if(tlTail>.01){ skin=mix(skin,vec3(.50,.49,.47)*tone,uCamo.x<4.5?1.:.4); sr+=.06; }
  base=mix(base,skin,bare); rough=mix(rough,sr,bare); metal=bare*alu;
  vec4 dc=textureGrad(uDecals,ud,dx,dy); float da=mix(dc.a,smoothstep(.22,.78,dc.a),clamp(1.6-fp*170.,0.,1.)); vec3 dcol=dc.rgb/max(dc.a,.004); da*=step(1.,dk); base=mix(base,dcol*(1.+(d2.b-.5)*.2*W),da*.97); rough=mix(rough,uGloss+.04,da); metal*=1.-da;
  // dirt: blown aft from joints and hatches, gathered in corners, burnt on round the engines
  float gr=clamp((ln.b*(.5+.95*d2.a)+near*near*.26*d2.a+(1.-vAO.x)*.42)*min(W+.15,1.5),0.,.92), soot=smoothstep(.55,.95,ln.b+(d1.a-.5)*.2);
  chip*=max(1.-bare,da); prim*=(1.-chip)*(1.-bare); base=mix(base,uPrim*(.8+.4*d1.a),prim); rough=mix(rough,.66,prim); base=mix(base,skin,chip); rough=mix(rough,sr,chip); metal=mix(metal,alu,chip);
  if(zn.g>.02){ vec3 hc=tlTemper(clamp(zn.g*zn.g*.42+(pid-.5)*.30+(d2.a-.5)*.30+(d1.a-.5)*.12,0.,1.)); float hk=bare*zn.g; base=mix(base,base*hc,hk); base*=1.-zn.g*(1.-bare)*.16*min(W,1.4); }
  base=mix(base,base*vec3(.40,.355,.31)+vec3(.0045,.0035,.0025),gr); base=mix(base,vec3(.013,.012,.011),soot*.85); rough=clamp(rough+gr*.26+soot*.3,.12,1.); metal*=1.-max(gr*.65,soot*.9);
  base*=1.-groove*.66; base*=1.-(smoothstep(.12,.3,ln.a)-rivet)*.24*min(W+.3,1.2);
  // relief: joints, rivets, the edge of the paint, and thin skin that is never quite flat
  float side=vP.x<0.?-1.:1.; vec3 g=sd?vec3(0.,-r2,r1):vec3(side*r2,0.,r1); vec2 dent=vec2(d2.a-.5,d1.a-.5)*mix(.03,.075,bare)*(.5+alu*.5);
  g+=(sd?vec3(0.,dent.y,dent.x):vec3(dent.y,0.,dent.x))+(sd?vec3(0.,1.,0.):vec3(1.,0.,0.))*(d1.b-.5)*.13*metal;
  tlN1=normalize(N+g*.62); if(fp<.02){ vec3 R1=cross(py,N), R2=cross(N,px); float dt=dot(px,R1), e=(chip+prim*.5)*(1.-bare); vec3 ge=(dFdx(e)*R1+dFdy(e)*R2)*sign(dt); tlN1=normalize(tlN1+clamp(ge/max(abs(dt),1e-9)*.0007,-.5,.5)); }
  if(uBayOpen>.01&&tlE!=8&&N.y<-.55&&vP.y<0.) for(int i=0;i<4;i++){ vec4 b=uBay[i]; if(b.y<=b.x) break; float ax=b.z<0.?vP.x:abs(vP.x); vec2 q=vec2(ax,vP.z), e=min(q-vec2(b.z,b.x),vec2(b.w,b.y)-q); float in1=min(e.x,e.y); if(in1>0.){ float rib=smoothstep(.02,.035,abs(fract(vP.z*3.2)-.5)*.31), dq=smoothstep(0.,.16,in1); vec3 c=vec3(.42,.44,.43)*mix(1.,.16,dq)*(.55+.45*rib); base=mix(base,c*(.35+.65*step(.012,in1)),uBayOpen); rough=.7; metal=0.; } }
  diffuseColor.rgb=base*dk; tlRgh=rough; tlMet=metal*dk;
} else if(tlE==0||tlE==7||tlE==2||tlE==9){
  // bare structure: nozzles, undercarriage, fittings
  float hot=step(.7,tlMet)*step(tlMet,.892), br=d1.b-.5;
  vec2 pq=vP.xy-vAO.zw; float inNoz=step(.0005,vAO.y)*step(1.,uTail.z), pa=atan(pq.x,pq.y)*.1591549*uTail.z, pf=abs(fract(pa)-.5), pr=length(pq)*6.28318/max(uTail.z,1.); // across a petal: .5 at its edge
  float pw=fp/max(pr,1e-4), seam=inNoz*smoothstep(.43-pw,.44+pw,pf), pid=fract(sin(floor(pa)*12.99)*437.5); seamK=seam;
  if(tlMet>.35){ diffuseColor.rgb*=1.+br*.34+(d1.a-.5)*.3; if(hot>.5){ float h=clamp(.10+vAO.y*.55+br*.16+(d1.a-.5)*.2+(pid-.5)*.34*inNoz,0.,1.); diffuseColor.rgb*=mix(vec3(1.),tlTemper(h)*1.3,.8)*(1.+(pid-.5)*.35*inNoz);
      diffuseColor.rgb*=1.-.45*smoothstep(.70,1.,vAO.y+br*.3); diffuseColor.rgb*=1.-seam*.62; diffuseColor.rgb*=1.-inNoz*.7*(1.-smoothstep(.006,.012,min(abs(vAO.y-.42),abs(vAO.y-.06))))*(1.-seam);
      vec2 rd=pq/max(length(pq),1e-4); float up=inNoz*smoothstep(.36,.43,pf)*(1.-smoothstep(.43,.5,pf))*sign(fract(pa)-.5); tlN1=normalize(N+vec3(rd.y,-rd.x,0.)*up*.55); N=tlN1; }
    tlRgh=clamp(tlRgh+br*.22+(d1.a-.5)*.16+seam*.2,.1,1.); tlN1=normalize(N+(fr?vec3(0.):sd?vec3(0.,1.,0.):vec3(1.,0.,0.))*br*.16); }
  else if(tlE==7||tlE==2){ diffuseColor.rgb*=(.78+.44*d1.b)*(.8+.4*d1.a)*(1.-seam*.6)*(1.+(pid-.5)*.4*inNoz); tlRgh=.62+.2*d1.b; }
  else { float cov=.05*W*(.3+1.3*d1.a), k=tlPick(d1.r,cov,fp)*step(.05,dot(vColor.rgb,vec3(.33)))*step(tlRgh,.7); diffuseColor.rgb*=1.+(d1.a-.5)*.22; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.51,.52),k); tlMet=mix(tlMet,1.,k); tlRgh=mix(tlRgh,.36,k); }
  float dirt=smoothstep(.75,.12,vAO.x+(d1.a-.5)*.5)*min(W,1.3); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.38,.33,.28)+vec3(.004,.003,.002),dirt*.7); tlRgh=mix(tlRgh,.8,dirt*.6); }
}
for(int i=0;i<8;i++){ if(uHits[i].w<=0.) break; float d=length(vP-uHits[i].xyz), r=uHits[i].w; if(d<r){ float n=tlF(vP*9.); float k=smoothstep(r,r*.25,d+(n-.5)*r*.7), torn=smoothstep(r*.42,r*.30,d+(n-.5)*r*.35)*step(.45,n); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.016,.015),k*.93); tlRgh=mix(tlRgh,.95,k); tlMet*=1.-k; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.55,.56)*(.6+n*.5),torn*.8); tlMet=mix(tlMet,1.,torn*.8); tlRgh=mix(tlRgh,.38,torn*.8); float hole=smoothstep(r*.2,r*.13,d+(n-.5)*r*.2); diffuseColor.rgb*=1.-hole*.96; } }
if(tlE==1) tlEm=vec3(.55,.95,.35)*uNight*1.4;
else if(tlE==2){ float b=uBurn, q=vAO.y, an=atan(vP.x-vAO.z,vP.y-vAO.w), g1=exp(-64.*(q-.66)*(q-.66))+.8*exp(-100.*(q-.38)*(q-.38))+.7*pow(abs(cos(an*6.)),18.)*smoothstep(.16,.3,q), fl=.8+.5*tlF(vec3(vP.xy*9.,uTime*9.)); tlEm=(vec3(1.,.33,.08)*1.1+vec3(1.,.70,.36)*g1*5.*fl)*b*b*smoothstep(1.02,.86,q); }
else if(tlE==7) tlEm=vec3(1.,.30,.06)*uBurn*uBurn*3.*(.10+.90*pow(max(1.-vAO.y,0.),1.3))*(1.-seamK*.5);
else if(tlE==3) tlEm=vec3(1.,.05,.02)*(.5+uNight*5.);
else if(tlE==4) tlEm=vec3(.03,1.,.25)*(.4+uNight*4.);
else if(tlE==5) tlEm=vec3(1.)*(.4+uNight*3.);
else if(tlE==6){ vec2 g=vP.xy*vec2(38.,30.); float l=step(.86,fract(g.y))*step(.35,tlH(vec3(floor(g.y),floor(vP.x*9.),1.)))*step(fract(vP.x*9.),.3+.6*tlH(vec3(floor(g.y),2.,floor(vP.x*9.)))); tlEm=mix(vec3(.004,.012,.012),vec3(.12,.85,.42),l)*(.5+uNight*.5); }
`;

/** Longest side of the player's skin map, by picture detail. */
let size = 2048;
export const setPaintSize = (w) => { size = w; }, paintSize = () => size;

const pool = [];
/** A compiled material is worth keeping, so jets that leave hand theirs to the next. */
export function givePaint(m) { const u = m.userData.u; u.uLines.value = u.uZones.value = u.uDecals.value = null; for (const h of u.uHits.value) h.set(0, 0, 0, 0); for (const b of [...u.uBay.value, ...u.uDuct.value, ...u.uBomb.value]) b.set(0, 0, 0, 0); u.uBurn.value = u.uNoz.value = u.uBayOpen.value = u.uOpen.value = 0; u.uBombOpen.value.fill(0); pool.push(m); }
export function paintMaterial() {
  if (pool.length) return pool.pop();
  const c = () => ({ value: new THREE.Color() }), v = (n = 0) => ({ value: n }), v4 = () => ({ value: new THREE.Vector4() });
  if (SHARED.r) SHARED.uGrain.value = grain(SHARED.r, size > 1024 ? 1024 : 512);
  const u = {
    uLines: v(null), uZones: v(null), uDecals: v(null), uAt: v4(), uRow: v4(), uRowD: v4(), uA: c(), uB: c(), uC: c(), uU: c(), uRad: c(), uAcc: c(), uDie: c(), uPrim: c(), uBare: v4(),
    uCamo: v4(), uZone: v4(), uTail: { value: new THREE.Vector3(0, 99, 0) }, uBurn: v(), uGloss: v(0.5), uWear: v(1), uNoz: v(),
    uHits: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uBay: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uDuct: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uBomb: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uBombOpen: { value: new Float32Array(6) }, uOpen: v(), uBayOpen: v(), uNight: SHARED.uNight, uTime: SHARED.uTime, uWearK: SHARED.uWearK, uGrain: SHARED.uGrain,
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.userData.u = u;
  m.customProgramCacheKey = () => 'tl-paint';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); SHARED.hook?.(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aMat; attribute float aAO; attribute vec3 aNoz; uniform float uNoz;
varying vec3 vP; varying vec3 vN0; varying vec4 vM; varying vec4 vAO;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vP=position; vN0=normal; vM=aMat; vAO=vec4(aAO,aNoz.z,aNoz.xy); transformed.xy=aNoz.xy+(transformed.xy-aNoz.xy)*(1.+aNoz.z*uNoz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tlRgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=tlMet;')
      .replace('#include <normal_fragment_maps>', `normal=normalize(normalMatrix*tlN1)*faceDirection;
{ vec3 ndx=dFdx(normal), ndy=dFdy(normal); float va=min(.22,.3*(dot(ndx,ndx)+dot(ndy,ndy))); roughnessFactor=sqrt(clamp(roughnessFactor*roughnessFactor+va,0.,1.)); } // relief too fine to see becomes a duller shine, not sparkle`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=tlEm;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=vAO.x;
{ float dv=saturate(dot(geometryNormal,geometryViewDir)); reflectedLight.indirectSpecular*=saturate(pow(max(dv+vAO.x,0.),exp2(-16.*material.roughness-1.))-1.+vAO.x)*mix(.35,1.,vAO.x); reflectedLight.directDiffuse*=mix(.72,1.,vAO.x); }`);
  };
  return m;
}

export function glassMaterial(tone = '#1a2026', amount = 0.3) {
  const c = new THREE.Color(tone);
  const m = new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.045, transparent: true, opacity: amount, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, envMapIntensity: 1 });
  m.customProgramCacheKey = () => 'tl-glass';
  m.onBeforeCompile = (s) => {
    SHARED.hook?.(s); s.uniforms.tDep = SHARED.tDep; s.uniforms.uDep = SHARED.uDep;
    // in the game glass is drawn after the clouds, with no depth buffer of its own
    s.fragmentShader = 'uniform highp sampler2D tDep; uniform float uDep;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if(uDep>.5&&gl_FragCoord.z>texelFetch(tDep,ivec2(gl_FragCoord.xy),0).r+2e-6) discard;').replace('#include <opaque_fragment>', `
float fr=pow(saturate(1.-abs(dot(normal,normalize(vViewPosition)))),5.);
float a=clamp(diffuseColor.a+fr*.55,0.,.95);
gl_FragColor=vec4(reflectedLight.directDiffuse*diffuseColor.a+reflectedLight.indirectDiffuse*diffuseColor.a+(reflectedLight.directSpecular*.6+reflectedLight.indirectSpecular*(.75+fr*.5)),a);`);
  };
  return m;
}

export function applyScheme(m, s, id, eye) {
  const u = m.userData.u, col = (k, v) => u[k].value.setRGB(...hex(v));
  col('uA', s.a); col('uB', s.b ?? s.a); col('uC', s.c ?? s.b ?? s.a); col('uU', s.u ?? s.a);
  col('uRad', s.radome ?? s.u ?? s.a); col('uAcc', s.accent ?? s.b ?? s.a); col('uDie', s.die ?? s.radome ?? s.a);
  u.uCamo.value.set(s.type ?? 0, s.scale ?? 0.35, s.seed ?? 3.7, s.soft ?? 0.08);
  u.uZone.value.set(s.z0 ?? -3, s.z1 ?? 5, s.under ?? -0.2, s.fade ?? 0);
  u.uGloss.value = s.gloss ?? 0.52; u.uWear.value = s.wear ?? 1;
  const k = SKIN[id] ?? {}; col('uPrim', k.primer ?? '#8d9452'); u.uBare.value.set(...hex(s.bare ?? '#e6e7e6'), k.alu ?? 1);
  if (s.type === 5 && eye) u.uZone.value.set(eye[2] - 3.4, eye[2] - 0.75, 0, 0); // unpainted, but for a dull panel ahead of the windscreen
}

// ---- maps --------------------------------------------------------------------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** The skin and zone maps of one type. hi: the player's own aircraft. */
export function buildSkin(def, art, box, anchors, hi) {
  const r = SHARED.r, most = Math.min(r.capabilities.maxTextureSize, 8192); let W = hi ? size : Math.min(1024, size >> 1); while (layout(box, W, W >> 1).H > most) W -= 256;
  const cg = def.cg, hot = (anchors.exhaust ?? []).map((e) => ({ z0: e.p[2] + cg[2] - 2.6, z1: e.p[2] + cg[2] + 0.4, x: Math.abs(e.p[0] + cg[0]), y: e.p[1] + cg[1], r: (e.r0 ?? e.r) * 1.2, len: (e.len ?? 0.6) + 0.4, under: e.under })), eye = anchors.eye;
  return drawSkin(r, def, art, box, W, { hot, tail: SKIN[def.id]?.tail ?? 0, sill: eye && { y: eye[1] + cg[1] - 0.36, z: eye[2] + cg[2] } });
}

/** Paints the markings of one scheme on a canvas. */
export function buildMarks(def, box, scheme, { hi = true, tally = 0 } = {}) {
  const most = Math.min(SHARED.r.capabilities.maxTextureSize, 8192); let D = hi ? Math.min(2048, Math.round(size / 1.5)) : 768; while (layout(box, 1024, D).HD > most) D -= 128;
  const L = layout(box, 1024, D), { sd } = L, hx = box.x, hy = box.y1 - box.y0, cg = def.cg, zz = (z) => z - cg[2], c2 = canvas(D, L.HD), d = c2.getContext('2d'), rd = { T: 0, B: hx * 2 * sd, L: hx * 4 * sd, R: (hx * 4 + hy) * sd };
  const at = (v, z, h, rot, fn) => {
    d.save(); d.beginPath(); d.rect(0, rd[v], D, v === 'T' || v === 'B' ? hx * 2 * sd : hy * sd); d.clip();
    const x = (zz(z) - box.z0) * sd;
    if (v === 'T') d.transform(sd, 0, 0, -sd, x, rd.T + (h + hx) * sd); else if (v === 'B') d.transform(sd, 0, 0, sd, x, rd.B + (h + hx) * sd);
    else d.transform(v === 'L' ? sd : -sd, 0, 0, sd, x, rd[v] + (box.y1 - (h - cg[1])) * sd);
    d.rotate(((rot ?? 0) * Math.PI) / 180); fn(d); d.restore();
  };
  const each = (m, fn) => { const vs = m.v === 'S' ? ['L', 'R'] : m.v === 'TB' ? ['T', 'B'] : [m.v]; for (const v of vs) for (const sgn of m.both && (v === 'T' || v === 'B') ? [1, -1] : [1]) at(v, m.z, m.h * sgn, (v === 'T' || v === 'B') && AHEAD.has(m.k) ? -90 : m.rot ?? 0, (c) => fn(c, v, sgn)); };
  for (const m of [...(scheme.only ?? def.marks ?? []), ...(scheme.marks ?? [])]) each(m, (c, v, sgn) => MARKS[m.k]?.(c, { low: scheme.low, ink: scheme.ink ?? '#22272b', ...m }, v, sgn));
  if (tally && def.tally) for (let i = 0; i < Math.min(tally, 24); i++) at('L', def.tally[0] + (i % 8) * 0.13, def.tally[1] - Math.floor(i / 8) * 0.13, 0, (c) => MARKS.pip(c, { s: 0.05, ink: scheme.ink ?? '#22272b' }));
  const t = new THREE.CanvasTexture(c2); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true;
  return { t, L, dispose() { t.dispose(); } };
}

export function bindMaps(m, skin, marks) {
  const u = m.userData.u; u.uLines.value = skin.skin.texture; u.uZones.value = skin.zones.texture; u.uDecals.value = marks.t;
  u.uAt.value.set(...skin.L.at); u.uRow.value.set(...skin.L.row); u.uRowD.value.set(...marks.L.rowD);
}

// ---- markings ------------------------------------------------------------------
const star = (c, r, k = 0.382) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * k : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); };
const disc = (c, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); };

const AHEAD = new Set(['usaf', 'vvs', 'vks', 'sweden', 'crest', 'cordon']); // on wings the top of these points where the aircraft flies
const MARKS = {
  ...LIVERY_MARKS,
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
