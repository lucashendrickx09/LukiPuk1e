// Draws the warships: every ship is one mesh with its own place, so decks move
// smoothly under the jets standing on them, and a wake trails behind each.
import * as THREE from 'three';
import { AIR_GLSL } from './atmo.js';
import { DECKS, SHIPS } from '../data/ships.js';
import { deckPicture, shipGeo } from './ships.js';
import { SHADE, SHADE_GLSL } from './shade.js';
import { swell } from '../sim/deck.js';
import { clamp, lerp } from '../lib/util.js';

/** The ship's own time between two steps of the simulation. */
const clockOf = (u, k) => (u.clock ?? 0) - (u.p0 ? (1 - k) / 60 : 0);

const DROP = 'vR.y-=dot(vR.xz,vR.xz)/12742000.;';
const VS = `
attribute vec3 aU,color,aSpin; uniform mat4 rel; uniform float time; varying vec3 vN,vC,vR,vU,vP,vS,vZ;
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 tlSun;
void main(){ vec3 P=position,Q=normal; if(aSpin.z!=0.){ float a=time*aSpin.z,c=cos(a),s=sin(a); mat2 m=mat2(c,-s,s,c); P.xz=aSpin.xy+m*(P.xz-aSpin.xy); Q.xz=m*Q.xz; }
 mat3 R=mat3(rel); vC=color; vN=R*Q; vP=P; vS=tlSun*R; vZ=R[2]; vR=(rel*vec4(P,1.)).xyz; ${DROP} vU=aU; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.);
 #include <logdepthbuf_vertex>
}`;
const FS = `
varying vec3 vN,vC,vR,vU,vP,vS,vZ; uniform vec3 sunG; uniform sampler2D tAmb,tNz,tDk; uniform float night,burnt,time,hasDk; uniform vec4 hits[8]; uniform float hot[8]; uniform sampler2D tCov; uniform vec4 cvA; uniform vec3 cvB; uniform vec4 isl[2]; uniform vec3 islH; uniform highp sampler2DShadow tSh; uniform mat4 shM; uniform float shOn;
${AIR_GLSL}
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
${SHADE_GLSL}
float seam(float x,float w){ float f=fwidth(x)+1e-4, a=abs(fract(x+.5)-.5); return (1.-smoothstep(w,w+f,a))*min(1.,w*2.2/f); }
float rect(vec2 p,vec2 c,vec2 h,vec2 f){ vec2 q=(h-abs(p-c))/f+.5; q=clamp(q,0.,1.); return q.x*q.y; }
float inShade(vec3 p,vec4 b,float top){ vec2 iv=1./(vS.xz+vec2(1e-5)), a=(b.xy-p.xz)*iv, c=(b.zw-p.xz)*iv, lo=min(a,c), hi=max(a,c); float n=max(max(lo.x,lo.y),0.), f=min(hi.x,hi.y); float w=.25+n*.03; return smoothstep(-w,w,f-n)*smoothstep(-w,w,top-(p.y+vS.y*n)); }
void main(){
 vec3 n=normalize(vN), alb=vC; float d=length(vR), st=floor(vU.z+.5); vec3 v=vR/d, em=vec3(0.), wp=cameraPosition+vR; float gl=.12, sh=1.; vec2 u=vU.xy, f=fwidth(u)+1e-4; float near=smoothstep(1500.,250.,d);
 vec4 a=texture2D(tNz,(abs(n.y)>.6?vP.xz:vec2(vP.x*.7+vP.z,vP.y))/11.), b=texture2D(tNz,(abs(n.y)>.6?vP.xz:vec2(vP.x+vP.z,vP.y*1.7))/47.);
 if(st==8.){ // hull plating: seams, the slight hollows between frames, rust running down, slime at the waterline
  float y=u.y; alb*=.86+.2*b.g+.1*a.r; alb*=1.-.16*near*max(seam(u.x/8.4,.004),seam(y/2.3,.012)); n=normalize(n+vZ*sin(u.x*2.62)*.022*near*smoothstep(1.4,3.,y));
  float r1=texture2D(tNz,vec2(u.x/7.3,y/90.)).r, r2=texture2D(tNz,vec2(u.x/2.1,y/60.)).b, rs=smoothstep(.6,.86,r1*.62+r2*.5)*smoothstep(1.2,3.6,y); alb=mix(alb,vec3(.23,.115,.06),rs*.42); alb=mix(alb,alb*vec3(1.12,1.12,1.1),smoothstep(.55,.8,texture2D(tNz,vec2(u.x/19.,y/8.)).g)*.35*smoothstep(5.,1.3,y));
  float wet=smoothstep(2.1,.5,y+(a.b-.5)*1.3); alb*=mix(1.,.55,wet); gl=mix(.12,.6,wet); }
 else if(st==9.){ // superstructure: decks, doors, vents and portholes
  alb*=.9+.14*b.g+.06*a.r; float lv=floor(u.y/2.75), cl=floor(u.x/3.6), id=floor(n.x*2.4+n.z*5.3+.5)*13.; vec2 q=vec2(fract(u.x/3.6)*3.6,fract(u.y/2.75)*2.75); float r=h12(vec2(cl+id,lv+3.)); alb*=1.-.13*near*max(seam(u.y/2.75,.012),seam(u.x/7.2,.004));
  float up=step(abs(n.y),.5)*near; if(up>.01){ if(r<.13){ float o=rect(q,vec2(1.8,1.12),vec2(.52,1.),f), i=rect(q,vec2(1.8,1.12),vec2(.42,.9),f); alb*=1.-(o-i)*.42*up; alb*=1.-i*.1*up; alb*=1.-rect(q,vec2(2.08,1.1),vec2(.05,.12),f)*.6*up; }
   else if(r<.24){ float o=rect(q,vec2(1.7,1.75),vec2(.85,.5),f); alb*=1.-o*(.35+.3*step(.5,fract(q.y*6.5)))*up; }
   else if(r<.33){ float o=rect(q,vec2(1.5,.9),vec2(.6,.5),f); alb*=1.+o*.14*up; alb*=1.-rect(q,vec2(1.5,.36),vec2(.62,.05),f)*.5*up; }
   else if(r<.45){ vec2 c=vec2(abs(q.x-1.8)-.7,q.y-1.6); float o=1.-smoothstep(.17,.17+f.x,length(c)); alb*=1.-o*.72*up; em+=o*night*step(.72,h12(vec2(cl,lv+id)))*vec3(1.,.66,.32)*.022*(1.-burnt); } }
  float ru=texture2D(tNz,vec2(u.x/3.1,u.y/37.)).r*.6+texture2D(tNz,vec2(u.x/1.1,u.y/30.)).b*.5; alb=mix(alb,vec3(.25,.13,.07),smoothstep(.66,.9,ru)*.32*step(abs(n.y),.6)); if(n.y>.6) alb*=.82+.12*a.b; }
 else if(st==10.){ vec2 q=u; vec3 t=hasDk>.5?texture2D(tDk,q).rgb:vec3(.075); float g=texture2D(tNz,vP.xz/1.9).g*.5+texture2D(tNz,vP.zx/.63).r*.5; alb=t*(.72+.56*mix(.5,g,smoothstep(120.,8.,d))); alb*=.9+.2*b.r; gl=.1; vec3 q3=vP; for(int i=0;i<2;i++) if(isl[i].x<900.) sh=min(sh,1.-inShade(q3,isl[i],i==0?islH.x:islH.y));
  em+=alb*vec3(1.,.74,.42)*night*(.012+.05*pow(max(.5+.5*cos(vP.z*.19),0.),3.)*(.35+.65*smoothstep(44.,4.,abs(vP.x-14.))))*(1.-burnt); }
 else if(st==3.){ alb*=mix(.92,.74+.34*(sin(u.x*7.)*.5+.5),smoothstep(380.,60.,d)); }
 else if(st==4.) em+=vC*(night>.5?.5:1.4)*(1.-burnt);
 else if(st==5.){ float bar=max(seam(u.x/1.7,.05),0.); vec3 k=tlSkyAt(normalize(reflect(v,n)+vec3(0.,.05,0.))); alb=mix(vec3(.02,.03,.035),vC*.0+vec3(.24),bar); em+=(k*.32+night*vec3(1.,.5,.2)*.004)*(1.-bar)*(1.-burnt); gl=.5; }
 else if(st==7.){ alb*=.8+.24*a.b+.1*b.r; alb=mix(alb,alb*.72,smoothstep(.6,.8,b.g)*.6); }
 else alb*=.86+.24*a.g;
 // hits: a torn hole that glows for a while, soot drifting up and astern from it
 float fire=burnt*.86, hole=0., ember=0.; if(hits[0].w>0.) for(int i=0;i<8;i++){ vec4 h=hits[i]; if(h.w<=0.) break; vec3 q=(vP-h.xyz)*vec3(.4,1.,1.); float l=length(q)/h.w+(a.b-.5)*.7+(b.g-.5)*.3; hole=max(hole,1.-smoothstep(.36,.46,l)); ember=max(ember,hot[i]*(1.-smoothstep(.12,.44,l))); q*=vec3(1.,q.y>0.?.4:1.1,q.z>0.?.5:1.05); fire=max(fire,min(1.,1.5-length(q)/h.w*.72)); }
 if(fire>0.){ // soot, thickest high up and in streaks above openings, blistered paint and bare rust at its edges, the glow of what still burns inside
  float q=b.r*.6+a.g*.5, s=texture2D(tNz,vec2((vP.z+vP.x*.6)/9.,vP.y/70.)).r, e=fire*mix(.13,.36,smoothstep(1.,17.,vP.y))+(s-.5)*.34*smoothstep(0.,.5,fire), k=smoothstep(.57,.33,q-e)*smoothstep(.04,.72,fire), r=4.*k*(1.-k);
  alb=mix(alb,alb*vec3(.66,.47,.36)+vec3(.03,.012,.004),r*.75); alb=mix(alb,alb*.15+vec3(.012,.0105,.0095)*(.6+.9*a.b),k*.96); alb*=1.-.86*hole; gl*=1.-max(k*.8,hole); if(ember>.01){ vec2 w=vec2((vP.z+vP.x*.7)*.075,vP.y*.06); float g=texture2D(tNz,w-vec2(0.,time*.13)).r*.62+texture2D(tNz,w*2.7-vec2(.3,time*.34)).b*.5, m=smoothstep(.38,.8,g*(.55+.6*ember))*min(1.,ember*1.6); em+=mix(vec3(.55,.045,.004),vec3(1.,.62,.2),m*m)*m*(night>.5?1.1:3.4); }
  float lit=smoothstep(.4,.9,burnt)*(st==5.?1.-max(seam(u.x/1.7,.05),0.):st==9.?step(abs(n.y),.5)*step(abs(fract(u.y/2.75)-.58),.09)*step(abs(fract(u.x/3.6)-.5),.13):0.); if(lit>0.){ float c=h12(vec2(floor(u.x/(st==5.?1.7:3.6)),floor(u.y/2.75))+7.); em+=vec3(1.,.31,.055)*lit*step(.34,c)*smoothstep(.5,.64,texture2D(tNz,vec2((vP.z+vP.x)/71.,vP.y/37.+.3)).g)*(.55+.45*sin(time*(5.+c*9.)+c*40.)*sin(time*3.1+c*17.))*(night>.5?.5:1.5); } }
 float cs=1.; { vec2 sp=wp.xz+tlSun.xz/max(tlSun.y,.08)*(cvB.x-max(wp.y,0.)); float c=texture2D(tCov,sp*cvA.x+cvA.zw).r; cs=1.-smoothstep(cvB.y,cvB.y+.2,c)*cvB.z; }
 float nl=max(dot(n,tlSun),0.); if(shOn>.5&&d<900.&&nl>0.){ vec4 sc=shM*vec4(wp+n*(.03+.07*(1.-nl)),1.); if(all(greaterThan(sc.xy,vec2(.004)))&&all(lessThan(sc.xy,vec2(.996)))&&sc.z<1.){ vec2 px=.75/vec2(textureSize(tSh,0)); float z=sc.z-.00005; sh=min(sh,.25*(texture(tSh,vec3(sc.xy+px,z))+texture(tSh,vec3(sc.xy-px,z))+texture(tSh,vec3(sc.xy+vec2(px.x,-px.y),z))+texture(tSh,vec3(sc.xy+vec2(-px.x,px.y),z)))); } }
 float gs=tlShades(wp.xz).g; if(st==10.) sh=min(sh,1.-gs);
 vec3 up=texture2D(tAmb,vec2(.25,.5)).rgb, sd=texture2D(tAmb,vec2(.75,.5)).rgb; float ao=n.y<-.5?.45:st==9.&&n.y<.6?mix(.68,1.,clamp(u.y*.3,0.,1.)):1.; vec3 amb=mix(sd*.75,up,clamp(n.y*.5+.5,0.,1.))*ao+sunG*max(tlSun.y,0.)*.045*(1.-n.y);
 vec3 r=reflect(v,n), col=alb*(sunG*nl*cs*sh+amb)/3.14159; float fr=pow(clamp(1.-dot(-v,n),0.,1.),5.); col+=tlSkyAt(normalize(vec3(r.x,abs(r.y)+.02,r.z)))*(.015+.35*fr)*gl; col+=sunG*cs*sh*step(0.,nl-.001)*pow(max(dot(r,tlSun),0.),28.)*.16*gl; col+=em;
 gl_FragColor=vec4(tlAir(col,vR,cameraPosition.y),1.);
}`;
// foam: a band along the hull, two arms spreading from the bow and a broad churned strip astern
const WAKE_VS = `uniform mat4 rel; varying vec3 vR,vP; varying float vW; void main(){ vP=position; vR=(rel*vec4(position,1.)).xyz; ${DROP} gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.); vW=gl_Position.w; }`;
const WAKE_FS = `varying vec3 vR,vP; varying float vW; uniform vec3 sunG; uniform sampler2D tAmb,tNz; uniform float fc,go,time; uniform vec2 LW; uniform sampler2D tCov; uniform vec4 cvA; uniform vec3 cvB; uniform vec2 at;
${AIR_GLSL}
${SHADE_GLSL}
void main(){
 float L=LW.x,W=LW.y, s=vP.z+L*.5, x=abs(vP.x); vec2 w=mod(at,2048.)+(cameraPosition.xz-at)+vR.xz; float n1=texture2D(tNz,w/43.).g, n2=texture2D(tNz,w.yx/13.+time*.004).b, n3=texture2D(tNz,w/137.).r, n4=texture2D(tNz,w/4.7).r, mx=n1*.45+n2*.35+n4*.2; float aft=s-L;
 float hw=W*.5*(1.-pow(clamp(1.-s/(L*.42),0.,1.),1.8))*(1.-.16*smoothstep(L*.7,L,s)); float side=smoothstep(0.,.03,s/L)*(1.-smoothstep(L*.97,L*1.03,s))*exp(-max(0.,x-hw)/(1.6+s*.018))*(.35+.65*exp(-s/(L*.3)));
 float arm=W*.18+s*.27, aw=1.4+s*.022, bow=exp(-(x-arm)*(x-arm)/(aw*aw))*smoothstep(0.,14.,s)*exp(-s/(L*1.5)); float in2=smoothstep(arm,arm*.6,x)*.07*exp(-s/(L*2.2))*smoothstep(.40,.70,n3)*smoothstep(.3,.6,mx);
 float str=texture2D(tNz,vec2(vP.x/9.,s/140.-time*.09)).g*.6+texture2D(tNz,vec2(vP.x/3.1,s/61.-time*.2)).r*.4; float tw=W*.36+max(0.,aft)*.04, turb=(.42+.9*smoothstep(.36,.62,str))*smoothstep(-6.,8.,aft)*smoothstep(tw,tw*.5,x+(n3-.5)*W*.5+(n1-.5)*W*.3)*(.8*exp(-aft/(L*.55))+.3*exp(-aft/(L*3.2)));
 float k=side*smoothstep(.36,.6,mx)*1.1+bow*smoothstep(.4,.62,mx)*.75+in2+turb*smoothstep(mix(.24,.44,smoothstep(0.,L*2.,aft)),.68,mx+.12*exp(-aft/(L*.3))); k=clamp(k*go,0.,.93)*smoothstep(5.2*L,3.4*L,aft); if(k<.004) discard;
 float cs=1.; { vec2 wp=cameraPosition.xz+vR.xz; float c=texture2D(tCov,(wp+tlSun.xz/max(tlSun.y,.08)*cvB.x)*cvA.x+cvA.zw).r; cs=(1.-smoothstep(cvB.y,cvB.y+.2,c)*cvB.z)*(1.-tlShades(wp).b); }
 vec3 col=vec3(.62,.68,.7)*(sunG*max(tlSun.y,0.)*cs+texture2D(tAmb,vec2(.25,.5)).rgb)/3.14159; gl_FragDepth=clamp((log2(1.+vW)*fc)*.5-1.4e-5,0.,1.); gl_FragColor=vec4(tlAir(col,vR,cameraPosition.y),k*smoothstep(26000.,9000.,length(vR)));
}`;

const geos = new Map(), decks = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const geoOf = (id) => { let g = geos.get(id); if (!g) geos.set(id, (g = shipGeo(id))); return g; };
const deckOf = (id, px) => { let t = decks.get(id); if (!t) decks.set(id, (t = deckPicture(id, px))); return t; };
/** Flat strip the wake is painted on: narrow at the bow, wide far astern, in units of the ship's length. */
const wakeGeo = (() => { const P = [], n = 18, z = (i) => -0.52 + 5.7 * (i / n) ** 1.5, w = (i) => 0.12 + (z(i) + 0.52) * 0.33; for (let i = 0; i < n; i++) { const a = z(i), b = z(i + 1), p = w(i), q = w(i + 1); P.push(-q, 0, b, q, 0, b, p, 0, a, -q, 0, b, p, 0, a, -p, 0, a); } return P; })();

export class Fleet {
  constructor(world) { this.w = world; this.group = new THREE.Group(); world.scene.add(this.group); this.all = new Map(); this.sh = { tSh: { value: null }, shM: { value: world.atmo.sun.shadow.matrix }, shOn: { value: 0 }, time: { value: 0 }, ...SHADE }; this.t = 0; }
  /** Shows these ships and forgets all others. */
  set(list) { for (const [u, s] of this.all) if (!list.includes(u)) this.drop(u, s); for (const u of list) if (!this.all.has(u)) this.add(u); }
  add(u) {
    const K = SHIPS[u.type], D = DECKS[K.deck], base = this.w.scenery.u, no = new THREE.Vector4(999, 0, 0, 0), I = D ? D.isl.map((q) => new THREE.Vector4(q[0], q[1], q[2], q[3])) : [];
    const un = { ...base, ...this.sh, rel: { value: new THREE.Matrix4() }, burnt: { value: 0 }, hits: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, hot: { value: new Array(8).fill(0) }, hasDk: { value: D ? 1 : 0 }, tDk: { value: D ? deckOf(K.deck, this.w.gfx.q.shadow > 1024 ? 4096 : 2048) : null }, isl: { value: [I[0] ?? no, I[1] ?? no] }, islH: { value: new THREE.Vector3(D?.isl[0]?.[4] ?? 0, D?.isl[1]?.[4] ?? 0, 0) } };
    const mat = new THREE.ShaderMaterial({ uniforms: un, vertexShader: VS, fragmentShader: FS }), m = new THREE.Mesh(geoOf(u.type), mat); m.castShadow = true; m.matrixAutoUpdate = false; const g = new THREE.Group(); g.matrixAutoUpdate = false; this.group.add(g); g.add(m);
    const wg = new THREE.BufferGeometry(), s = { u, K, D, g, m, un, y: new THREE.Vector3(), pos: new THREE.Vector3(), quat: new THREE.Quaternion() }; m.onBeforeRender = (r, sc, cam) => { un.rel.value.copy(m.matrixWorld); const e = un.rel.value.elements; e[12] -= cam.position.x; e[13] -= cam.position.y; e[14] -= cam.position.z; mat.uniformsNeedUpdate = true; };
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wakeGeo.map((v) => v * K.L), 3)); wg.computeBoundingSphere(); const wu = { ...base, ...this.sh, rel: { value: new THREE.Matrix4() }, fc: { value: 2 / Math.log2(260001) }, go: { value: 0 }, LW: { value: new THREE.Vector2(K.L, K.deck ? K.W * 0.68 : K.W) }, at: { value: new THREE.Vector2() } };
    const w = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: wu, vertexShader: WAKE_VS, fragmentShader: WAKE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); w.matrixAutoUpdate = false; w.renderOrder = -1; this.group.add(w);
    w.onBeforeRender = (r, sc, cam) => { wu.rel.value.copy(w.matrixWorld); const e = wu.rel.value.elements; wu.at.value.set(cam.position.x, cam.position.z); e[12] -= cam.position.x; e[13] -= cam.position.y; e[14] -= cam.position.z; w.material.uniformsNeedUpdate = true; }; s.w = w; s.wu = wu; this.all.set(u, s); this.place(s, 1); return s;
  }
  drop(u, s = this.all.get(u)) { if (!s) return; this.group.remove(s.g, s.w); s.m.material.dispose(); s.w.material.dispose(); s.w.geometry.dispose(); this.all.delete(u); }
  /** Where a ship is drawn between two steps of the simulation. */
  place(s, k) {
    const u = s.u, a = u.p0 ?? u.pos; s.pos.lerpVectors(a, u.pos, k); const ry = u.ry0 != null ? lerp(u.ry0, u.ry, k) : u.ry, S = swell(u, clockOf(u, k), s.y); s.quat.setFromEuler(_e.set(S.x + (u.trim ?? 0), ry, S.z + (u.list ?? 0), 'YXZ')); s.pos.y += S.y;
    s.g.matrix.compose(s.pos, s.quat, _one); s.g.matrixWorldNeedsUpdate = true; s.w.matrix.compose(_v.set(s.pos.x, 0.22, s.pos.z), _q.setFromEuler(_e.set(0, ry, 0)), _one); s.w.matrixWorldNeedsUpdate = true; const v = u.speed != null ? clamp((u.now ?? u.speed) / 12) : 0; s.wu.go.value = v; s.w.visible = v > 0.03; s.un.burnt.value = clamp(u.char ?? 0); if (u.marks?.length) for (let i = 0; i < u.marks.length && i < 8; i++) { const h = u.marks[i]; s.un.hits.value[i].set(h.x, h.y, h.z, h.r); s.un.hot.value[i] = clamp(1.15 - (u.clock - h.t) / 75); } s.g.visible = u.pos.y > -60;
  }
  update(k) { this.t = this.w.time; this.sh.time.value = this.t % 3600; const sm = this.w.atmo.sun.shadow.map; this.sh.tSh.value = sm?.depthTexture ?? null; this.sh.shOn.value = sm ? 1 : 0; for (const s of this.all.values()) this.place(s, k); }
  clear() { for (const [u, s] of [...this.all]) this.drop(u, s); }
}
