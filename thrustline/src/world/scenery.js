// Everything standing on the ground: airfields, towns, forests, ground forces.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './atmo.js';
import { GROUND_GLSL } from './terrain.js';
import { DARKEN, PUT_GLSL } from './shade.js';
import { AIRFIELD, STYLES, UNITS, makeGeo, townSet } from './props.js';
import { SHIPS } from '../data/ships.js';
import { TAU, clamp, lerp, rng } from '../lib/util.js';

const DROP = 'vR.y-=dot(vR.xz,vR.xz)/12742000.;'; // same curvature the ground uses

const SCORCH = 'uniform vec4 tlSc[3]; float tlScorch(vec2 p,float n){ float k=0.; for(int i=0;i<3;i++) if(tlSc[i].z>0.){ float d=distance(p,tlSc[i].xy); k=max(k,smoothstep(1.,.45,d/tlSc[i].z+(n-.5)*.4)*step(d,tlSc[i].w)); } return k; }';
const VS = `
${SCORCH}
attribute vec3 aU; attribute vec3 color; varying vec3 vN,vC,vR,vU; varying float vSeed,vDead;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
 mat4 m=modelMatrix; vC=color; vDead=0.;
#ifdef USE_INSTANCING
 m=modelMatrix*instanceMatrix;
#endif
 float white=step(2.97,color.r+color.g+color.b);
#ifdef USE_INSTANCING_COLOR
 vDead=step(instanceColor.r+instanceColor.g+instanceColor.b,.1); vec3 ti=instanceColor/max(.02,(instanceColor.r+instanceColor.g+instanceColor.b)/3.); vC=mix(color*mix(vec3(1.),mix(vec3(1.),ti,.5)*1.2,TINTALL),instanceColor,white*(1.-vDead));
#endif
 vec4 w=m*vec4(position,1.); if(tlSc[0].z>0.){ float bk=tlScorch(m[3].xz,.5); vDead=max(vDead,step(.05,bk)); w.y=mix(w.y,m[3].y+(w.y-m[3].y)*(.22+.4*fract(sin(dot(m[3].xz,vec2(41.3,17.7)))*4375.5)),step(.05,bk)*FALLS); } vN=normalize(mat3(m)*normal); vR=w.xyz-cameraPosition; ${DROP} vU=aU; vSeed=fract(sin(dot(m[3].xz,vec2(12.9898,78.233)))*43758.5453);
 gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.);
 #include <logdepthbuf_vertex>
}`;
const FS = `
varying vec3 vN,vC,vR,vU; varying float vSeed,vDead; uniform vec3 sunG; uniform sampler2D tAmb,tNz; uniform float night; uniform sampler2D tCov; uniform vec4 cvA; uniform vec3 cvB;
${AIR_GLSL}
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
 vec3 n=normalize(vN), alb=vC, wp=cameraPosition+vR; float d=length(vR), st=floor(vU.z+.5); vec3 v=vR/d, em=vec3(0.); float spec=0.;
 vec4 nz=texture2D(tNz,(abs(n.y)>.6?wp.xz:vec2(wp.x+wp.z,wp.y))/9.); alb*=.8+.4*nz.g;
 float fade=smoothstep(2600.,500.,d);
 if(st==1.||st==2.){ vec2 c=st==1.?vec2(2.7,2.9):vec2(1.9,3.5); vec2 q=vU.xy/c, f=fract(q), id=floor(q)+floor(vSeed*97.); vec2 lo=st==1.?vec2(.3,.3):vec2(.05,.3), hi=st==1.?vec2(.68,.74):vec2(.95,.84); vec2 a=fwidth(q)+.01; vec2 w=smoothstep(lo-a,lo+a,f)*(1.-smoothstep(hi-a,hi+a,f)); float wi=w.x*w.y*step(.35,vU.y); wi*=mix(1.,.6,1.-fade); vec3 gl=mix(vec3(.02,.03,.04),tlSkyAt(normalize(reflect(v,n)+vec3(0.,.1,0.)))*.12,.7); alb=mix(alb,vec3(.03,.04,.05),wi); em+=gl*wi*(1.-night); em+=night*wi*step(.62,h12(id))*mix(vec3(1.,.6,.27),vec3(.75,.85,1.),step(.82,h12(id+9.)))*.03*(1.-vDead); }
 else if(st==3.){ float r=sin(vU.x*7.)*.5+.5; alb*=mix(.92,.78+.3*r,smoothstep(420.,60.,d)); }
 else if(st==4.) em+=vC*(night>.5?.5:1.6)*(1.-vDead);
 else if(st==5.){ alb=vec3(.02,.03,.035); em+=tlSkyAt(normalize(reflect(v,n)+vec3(0.,.05,0.)))*.35*(1.-vDead); spec=1.; }
 else if(st==6.){ float k=texture2D(tNz,(vec2(wp.x+wp.y,wp.z)+vSeed*200.)/34.).r; alb*=mix(1.,k>.56?.55:k<.42?1.28:.95,.9); }
 else if(st==7.){ alb*=.82+.3*texture2D(tNz,wp.xz/3.).b; }
 alb=mix(alb,vec3(.018,.016,.015)*(.6+.9*nz.r),vDead);
 float cs=1.; { vec2 sp=wp.xz+tlSun.xz/max(tlSun.y,.08)*(cvB.x-max(wp.y,0.)); float c=texture2D(tCov,sp*cvA.x+cvA.zw).r; cs=1.-smoothstep(cvB.y,cvB.y+.2,c)*cvB.z; }
 float nl=max(dot(n,tlSun),0.); vec3 up=texture2D(tAmb,vec2(.25,.5)).rgb, sd=texture2D(tAmb,vec2(.75,.5)).rgb; float ao=n.y>.6?1.:mix(.55,1.,clamp(vU.y*.35,0.,1.)); vec3 amb=mix(sd*.75,up,clamp(n.y*.5+.5,0.,1.))*ao+sunG*max(tlSun.y,0.)*.05*(1.-n.y);
 vec3 col=alb*(sunG*nl*cs+amb)/3.14159; float sp=pow(max(dot(reflect(v,n),tlSun),0.),40.)*(.02+spec*.5); col+=sunG*cs*sp*(1.-vDead); col+=em;
 gl_FragColor=vec4(tlAir(col,vR,cameraPosition.y),1.);
}`;

// ---- trees -------------------------------------------------------------------
/** Where the tree of a cell stands (p) and how well it grows there (k). Its picture and its shadow both ask. */
const SPOT = (org) => `vec2 g=floor(${org}/sp+cell+.5); g=mod(g,8192.); float a=hh(g),b=hh(g+17.3),c=hh(g+41.7); vec2 p=${org}+(cell+vec2(a,b))*sp;
 vec4 nm=textureLod(tN,p/131072.+.5+.5/2048.,0.); vec4 ld=textureLod(tL,p/131072.+.5+.5/1024.,0.); vec4 nb=textureLod(tNz,p/1130.+textureLod(tNz,p/7300.,0.).rg*.06,0.); float den=smoothstep(.42,.6,nm.a+(nb.b-.5)*.45)*.96+.012*step(ld.a,.05); den*=1.-smoothstep(.05,.2,ld.g)*.85;
 vec3 rel0=vec3(p.x,0.,p.y)-cameraPosition; float dd=length(rel0.xz); float k=step(c,den)*(1.-smoothstep(rad*.86,rad,dd));`;
const HH = 'float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }';
const GROWN = 'float bk=tlSc[0].z>0.?tlScorch(p,nb.r):0.; k*=1.-bk*(.45+.5*fract(c*37.)); if(k<.06) return;\n float s=mix(hgt.x,hgt.y,fract(b*7.3+c*3.1))*k, w=mix(.85,1.2,a);';
const TREE_VS = `
${GROUND_GLSL}
${SCORCH}
attribute vec2 cell; attribute vec3 color; uniform sampler2D tN; uniform float sp,rad,snow; uniform vec2 hgt; uniform vec4 shape; uniform vec3 leafA,leafB,bark; uniform float farT;
varying vec3 vN,vC,vR; varying float vY,vL;
#include <common>
#include <logdepthbuf_pars_vertex>
${HH}
void main(){ ${SPOT('modelMatrix[3].xz')}
 gl_Position=vec4(2.,2.,2.,1.); vR=vec3(0.); vN=vec3(0.,1.,0.); vC=vec3(0.); vY=0.; vL=0.; if(k<.02) return;
 float h=hCR(p)+hDet(p); if(h<2.5) return;
 ${GROWN} float r=a*6.283; mat2 R=mat2(cos(r),-sin(r),sin(r),cos(r)); vec3 q=position; q.xz=R*(q.xz*w); vN=normal; vN.xz=R*vN.xz; vec3 wpos=vec3(p.x,h-.3,p.y)+q*s; vR=wpos-cameraPosition; ${DROP} vY=position.y;
 float leaf=color.g; vL=leaf; vec3 L=mix(leafA,leafB,fract(c*11.3))*(.62+.62*hh(g+3.))*(.5+.62*position.y); L=mix(L,vec3(.8,.84,.88),smoothstep(snow-260.,snow+60.,h)*.75*step(.5,leaf)*max(0.,normal.y+.3)); vC=mix(mix(bark,L,step(.5,leaf)),vec3(.012,.011,.010),smoothstep(0.,.35,bk));
 gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.);
 #include <logdepthbuf_vertex>
}`;
const TREE_FS = `
varying vec3 vN,vC,vR; varying float vY,vL; uniform vec3 sunG; uniform sampler2D tNz; uniform sampler2D tAmb; uniform sampler2D tCov; uniform vec4 cvA; uniform vec3 cvB;
${AIR_GLSL}
void main(){ vec3 n=normalize(vN), wp=cameraPosition+vR; float d=length(vR), lf=.5;
 // up close the crowns break up into leaves: ragged edges, gaps and dappled light
 if(vL>.5&&d<420.){ vec3 an=abs(n); vec2 q=(an.y>.62?wp.xz:an.x>an.z?wp.zy:wp.xy)*LEAFS; vec4 a=texture2D(tNz,q/7.5), b=texture2D(tNz,q.yx/2.6); lf=a.a*.45+b.g*.55; float e=abs(dot(n,vR))/d, fd=smoothstep(420.,160.,d); if(LEAFY>.5&&lf<mix(.6,.31,smoothstep(.05,.62,e))*fd) discard; n=normalize(n+vec3(a.r-.5,b.r-.5,a.b-.5)*1.1*fd); lf=mix(.5,lf,fd); }
 vec2 sp=wp.xz+tlSun.xz/max(tlSun.y,.08)*(cvB.x-max(wp.y,0.)); float cs=1.-smoothstep(cvB.y,cvB.y+.2,texture2D(tCov,sp*cvA.x+cvA.zw).r)*cvB.z; float nl=dot(n,tlSun); nl=max(0.,nl*.62+.38)*max(0.,nl*.62+.38); vec3 amb=mix(texture2D(tAmb,vec2(.75,.5)).rgb,texture2D(tAmb,vec2(.25,.5)).rgb,n.y*.5+.5)*mix(.66,1.,vY);
 vec3 v=vR/d; float bl=pow(max(dot(v,tlSun),0.),3.)*.35; vec3 col=vC*(.45+1.1*lf)*(sunG*(nl+bl)*cs+amb)/3.14159; gl_FragColor=vec4(tlAir(col,vR,cameraPosition.y),1.); }`;

// A tree's shadow is a flat strip lying along the sunlight, as wide at each place as the widest part of the tree that shades it.
const SHED_VS = `
${GROUND_GLSL}
${SCORCH}
${PUT_GLSL}
attribute vec2 cell; uniform sampler2D tN; uniform float sp,rad; uniform vec2 hgt,tile; varying float vE; varying vec2 vP;
${HH}
float wood(vec2 q){ return texelFetch(tN,ivec2(floor((q/131072.+.5)*2048.+.5))&2047,0).a; }
void main(){ ${SPOT('tile')}
 gl_Position=vec4(2.,2.,2.,1.); vE=0.; vP=p; if(k<.02) return; if(hBi(tHa,p,szA)<2.5) return;
 float ts=sp*16.; vec2 t=floor((tile+(cell+.5)*sp)/ts)*ts; if(max(max(wood(t),wood(t+ts)),max(max(wood(t+vec2(ts,0.)),wood(t+vec2(0.,ts))),wood(t+ts*.5)))<.237) return; // tiles without a wood are not drawn (see update)
 ${GROWN}
 vec2 q=nm.rg*2.-1., dir=normalize(fall); float lie=1./clamp(1.-dot(q,dir)/sqrt(max(.04,1.-dot(q,q)))*length(fall),.45,3.); // shorter uphill, longer downhill
 vP=p+dir*position.y*s*lie+vec2(-dir.y,dir.x)*position.x*s*w; vE=position.z; gl_Position=tlPut(vP);
}`;
const SHED_FS = 'varying float vE; varying vec2 vP; uniform sampler2D tNz; void main(){ float n=texture2D(tNz,vP/7.).g*.55+texture2D(tNz,vP/2.3).r*.45; gl_FragColor=vec4(.9*smoothstep(0.,.32,1.-abs(vE)+(n-.5)*.55),0.,0.,0.); }';
/** How far a tree reaches from its trunk at each height, both in parts of the tree's height. */
const REACH = {
  conifer: (y) => Math.max(y < 0.2 ? 0.022 : 0, ...[[0.12, 0.52, 0.2, 0.05], [0.34, 0.76, 0.155, 0.03], [0.6, 1, 0.105, 0]].map(([a, b, r, q]) => (y >= a && y <= b ? lerp(r, q, (y - a) / (b - a)) : 0))),
  broad: (y) => Math.max(y < 0.35 ? 0.033 : 0, 0.42 * Math.sqrt(Math.max(0, 1 - ((y - 0.58) / 0.36) ** 2))), palm: (y) => (y < 0.92 ? 0.018 : 0),
  scrub: (y) => 0.62 * Math.sqrt(Math.max(0, 1 - ((y - 0.16) / 0.55) ** 2)),
};
function shedGeo(kind, cot, n) {
  const D = [], P = [], I = [], N = 16; for (let i = 0; i <= 60; i++) { const r = REACH[kind](i / 60); if (r > 0) D.push([(i / 60) * cot, r]); } const a = Math.min(...D.map(([c, r]) => c - r)), b = Math.max(...D.map(([c, r]) => c + r));
  for (let i = 0; i <= N; i++) { const v = lerp(a, b, i / N); let w = 0.004; D.forEach(([c, r], j) => { w = Math.max(w, Math.sqrt(Math.max(0, r * r - (v - c) ** 2))); const q = D[j + 1]; if (q && v >= c && v <= q[0]) w = Math.max(w, lerp(r, q[1], (v - c) / (q[0] - c))); }); P.push(-w, v, -1, w, v, 1); if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
  if (kind === 'palm') { const c = P.length / 3; P.push(0, 0.92 * cot, 0); for (let i = 0; i <= 18; i++) { const g = (i / 18) * TAU, r = i % 2 ? 0.1 : 0.42; P.push(Math.sin(g) * r, 0.92 * cot + Math.cos(g) * r, 0.7); if (i) I.push(c, c + i, c + i + 1); } }
  const g = new THREE.InstancedBufferGeometry(), C = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { C[i * 2] = i % n; C[i * 2 + 1] = (i / n) | 0; } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('cell', new THREE.InstancedBufferAttribute(C, 2)); g.setIndex(I); g.instanceCount = n * n; return g;
}

function treeGeo(kind, far) {
  const P = [], N = [], C = [], tri = (a, b, c, leaf, na, nb, nc) => { P.push(...a, ...b, ...c); const f = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a))).normalize().toArray(); N.push(...(na ?? f), ...(nb ?? f), ...(nc ?? f)); for (let i = 0; i < 3; i++) C.push(0, leaf, 0); };
  const cone = (y0, y1, r0, r1, n, leaf, tw = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + tw, b = ((i + 1) / n) * TAU + tw, sl = (r0 - r1) / (y1 - y0), nn = (g) => { const l = Math.hypot(1, sl); return [Math.cos(g) / l, sl / l + 0.25, Math.sin(g) / l]; }; const p = (g, r, y) => [Math.cos(g) * r, y, Math.sin(g) * r]; tri(p(a, r0, y0), p((a + b) / 2, r1 || 0.001, y1), p(b, r0, y0), leaf, nn(a), nn((a + b) / 2), nn(b)); if (r1 > 0.01) { tri(p(b, r0, y0), p((a + b) / 2, r1, y1), p(b + (b - a) / 2, r1, y1), leaf, nn(b), nn((a + b) / 2), nn(b)); } } };
  const blob = (c, r, sy, n, m) => { const pt = (i, j) => { const e = -0.9 + (j / m) * (Math.PI / 2 + 0.9), g = (i / n) * TAU + j * 0.4, q = [Math.cos(g) * Math.cos(e), Math.sin(e), Math.sin(g) * Math.cos(e)], w = 1 + 0.16 * Math.sin(i * 2.3 + j * 4.1); return [[c[0] + q[0] * r * w, c[1] + q[1] * r * sy * w, c[2] + q[2] * r * w], [q[0], q[1] + 0.2, q[2]]]; }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = pt(i, j), b = pt(i + 1, j), d = pt(i, j + 1), e = pt(i + 1, j + 1); tri(a[0], d[0], b[0], 1, a[1], d[1], b[1]); if (j < m - 1) tri(b[0], d[0], e[0], 1, b[1], d[1], e[1]); } };
  if (kind === 'conifer') { if (far) { cone(0.06, 1, 0.2, 0, 4, 1); } else { cone(0, 0.2, 0.022, 0.018, 4, 0); cone(0.12, 0.52, 0.2, 0.05, 7, 1); cone(0.34, 0.76, 0.155, 0.03, 7, 1, 0.5); cone(0.6, 1, 0.105, 0, 6, 1, 0.2); } }
  else if (kind === 'broad') { if (far) blob([0, 0.58, 0], 0.4, 0.95, 5, 2); else { cone(0, 0.35, 0.035, 0.025, 5, 0); blob([0, 0.6, 0], 0.34, 0.98, 7, 4); blob([0.2, 0.48, 0.1], 0.21, 0.9, 6, 3); blob([-0.17, 0.5, -0.13], 0.22, 0.9, 6, 3); } }
  else if (kind === 'scrub') { if (far) blob([0, 0.18, 0], 0.6, 0.9, 5, 2); else { blob([0, 0.2, 0], 0.5, 0.98, 8, 4); blob([0.44, 0.12, 0.26], 0.36, 0.95, 7, 3); blob([-0.36, 0.1, 0.32], 0.33, 1, 7, 3); blob([-0.08, 0.1, -0.44], 0.3, 0.9, 6, 3); } } // widest at the ground, so it grows out of it
  else { cone(0, 0.9, 0.022, 0.014, 5, 0); const n = far ? 5 : 9; for (let i = 0; i < n; i++) { const g = (i / n) * TAU + (i % 2) * 0.2, c = Math.cos(g), s = Math.sin(g), w = 0.05, p = (r, y, k) => [c * r - s * w * k, y, s * r + c * w * k], up = [c * 0.3, 0.95, s * 0.3], y1 = 0.98 + (i % 3) * 0.03; for (const [a, b] of [[p(0, 0.9, 0), null]]) { const m0 = p(0.2, y1, 1), m1 = p(0.2, y1, -1), e = p(0.42, y1 - 0.2, 0); tri(a, m0, m1, 1, up, up, up); tri(m0, e, m1, 1, up, up, up); tri(m1, m0, a, 1, up, up, up); tri(m1, e, m0, 1, up, up, up); } } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const TREES = { conifer: { sp: 9.5, h: [12, 24] }, broad: { sp: 11.5, h: [9, 17] }, scrub: { sp: 13, h: [2, 5] }, palm: { sp: 10.5, h: [8, 16] } };

class Forest {
  constructor(terrain, q, base) {
    this.t = terrain; this.group = new THREE.Group(); const kind = terrain.map.tree, T = TREES[kind], n = q.trees; if (!n) return;
    const M = 16, side = Math.max(4, Math.round(n / M)), ts = M * T.sp, rad = (side / 2 - 0.5) * ts, P = terrain.map.pal; this.ts = ts; this.rad = rad; this.side = side;
    const cells = new Float32Array(M * M * 2); for (let i = 0; i < M * M; i++) { cells[i * 2] = i % M; cells[i * 2 + 1] = (i / M) | 0; } const ia = new THREE.InstancedBufferAttribute(cells, 2);
    const mk = (far) => { const g = treeGeo(kind, far); g.setAttribute('cell', ia); g.instanceCount = M * M; return g; };
    this.geo = [mk(false), mk(true)]; const f = P.forest, up = (k, r = 1, b = 1) => new THREE.Color(f[0] * k * r, f[1] * k, f[2] * k * b);
    const u = { ...base, ...terrain.u, tHa: { value: terrain.tH[0] }, szA: { value: 2048 }, sp: { value: T.sp }, rad: { value: rad }, hgt: { value: new THREE.Vector2(...T.h) }, leafA: { value: up(1.35) }, leafB: { value: up(1.75, 1.25, 0.9) }, bark: { value: new THREE.Color(0.07, 0.05, 0.035) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: TREE_VS, fragmentShader: TREE_FS, side: kind === 'palm' ? THREE.DoubleSide : THREE.FrontSide, defines: { LEAFY: kind === 'palm' ? '0.' : '1.', LEAFS: kind === 'scrub' ? '2.3' : '1.' } }); this.tiles = []; this.kind = kind; this.T = T;
    for (let i = 0; i < side * side; i++) { const m = new THREE.Mesh(this.geo[1], this.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; this.group.add(m); this.tiles.push(m); }
  }
  /** The shadows of all trees around a place, for the picture the ground reads. */
  shed(u) {
    if (!this.tiles) return null; const { sp } = this.T, n = Math.ceil((this.rad * 2) / sp) + 2, tile = { value: new THREE.Vector2() }; const m = new THREE.Mesh(shedGeo(this.kind, Math.hypot(u.fall.value.x, u.fall.value.y), n), new THREE.ShaderMaterial({ uniforms: { ...this.mat.uniforms, ...u, tile }, vertexShader: SHED_VS, fragmentShader: SHED_FS, ...DARKEN })); m.frustumCulled = false;
    m.userData.place = (p) => { m.visible = this.group.visible; tile.value.set((Math.round(p.x / sp) - (n >> 1)) * sp, (Math.round(p.z / sp) - (n >> 1)) * sp); }; return m;
  }
  dense(x, z) { const t = this.t, i = Math.round((x / 131072 + 0.5) * 2048) & 2047, j = Math.round((z / 131072 + 0.5) * 2048) & 2047; return t.nrm[(j * 2048 + i) * 4 + 3]; }
  update(cam, frustum) {
    if (!this.tiles) return; const s = this.ts, n = this.side, agl = cam.y - Math.max(0, this.t.base(cam.x, cam.z)); const R = (this.mat.uniforms.rad.value = this.t.u.nearTrees.value = this.rad * clamp((1.6 - agl / this.rad) * 2)); this.group.visible = R > 1; if (R <= 1) return; // from higher up the ring of real trees draws in and the painted wood takes over
    const cx = Math.floor(cam.x / s) - n / 2 + 1, cz = Math.floor(cam.z / s) - n / 2 + 1; let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const m = this.tiles[k++], x = (cx + i - (n & 1 ? 0.5 : 0)) * s, z = (cz + j - (n & 1 ? 0.5 : 0)) * s, X = Math.round(x / s) * s, Z = Math.round(z / s) * s, mx = X + s / 2, mz = Z + s / 2, d = Math.hypot(mx - cam.x, mz - cam.z); let vis = d < R + s * 0.7 && Math.max(this.dense(mx, mz), this.dense(X, Z), this.dense(X + s, Z), this.dense(X, Z + s), this.dense(X + s, Z + s)) > 60; if (vis) { const y = this.t.base(mx, mz); _s.center.set(mx, y + 10, mz); _s.radius = s * 0.8 + 90; vis = frustum.intersectsSphere(_s); } m.visible = vis; if (vis) { m.matrix.makeTranslation(X, 0, Z); m.matrixWorldNeedsUpdate = true; m.geometry = this.geo[d < 260 + s ? 0 : 1]; } }
  }
  dispose() { this.geo?.forEach((g) => g.dispose()); this.mat?.dispose(); }
}
const _s = new THREE.Sphere(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _k = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

// ---- flat shadows for static objects ------------------------------------------
const SHADOW_VS = `varying vec3 vR; varying float vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vR=w.xyz-cameraPosition; ${DROP} gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vR,1.); vW=gl_Position.w; }`;
const SHADOW_FS = `varying vec3 vR; varying float vW; uniform float amt,fc; void main(){ gl_FragDepth=clamp((log2(1.+vW)*fc)*.5-1.2e-5,0.,1.); gl_FragColor=vec4(0.,0.,0.,amt*smoothstep(9000.,4000.,length(vR))); }`;
function hull(pts) { pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = []; for (const p of pts) { while (lo.length > 1 && c(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (const p of pts.slice().reverse()) { while (hi.length > 1 && c(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); } lo.pop(); hi.pop(); return lo.concat(hi); }

/** Where things are on every airfield, in metres right of and ahead of its centre. */
export const PLAN = {
  runway: { half: 1450, w: 25 }, taxi: 170,
  // what, right of the runway, ahead, the way it faces; then, for the field of a company: the part of the base it belongs to, the level at which it is built, and 1 if no other field has it
  build: [['hangar', 690, 230, -1, 'hangar', 1], ['hangar', 690, 130, -1, 'hangar', 2], ['hangar', 690, 330, -1, 'hangar', 3], ['hangar', 690, 430, -1, 'hangar', 4, 1], ['hangar', 690, 530, -1, 'hangar', 5, 1], ['tanks', 830, 250, 0], ['tanks', 890, 250, 0, 'hangar', 4],
    ['barracks', 780, 60, 0, 'brief', 1], ['barracks', 812, 60, 0, 'brief', 2], ['barracks', 780, 112, 0, 'brief', 3, 1], ['barracks', 812, 112, 0, 'brief', 4, 1], ['radome', 850, 84, 0, 'brief', 5, 1],
    ['hangar', 690, -110, -1, 'shop', 1], ['crate', 640, -300, 0.4, 'shop', 2], ['crate', 655, -318, 1.2, 'shop', 2], ['hangar', 690, -210, -1, 'shop', 3], ['hangar', 690, -400, -1, 'shop', 4, 1], ['hangar', 690, -490, -1, 'shop', 5, 1],
    ['bunker', 700, -760, 0, 'arms', 1], ['bunker', 760, -760, 0, 'arms', 2], ['bunker', 700, -812, 0, 'arms', 3, 1], ['bunker', 760, -812, 0, 'arms', 4, 1], ['bunker', 730, -864, 0, 'arms', 5, 1],
    ['barracks', 780, -30, 0, 'rooms', 1], ['barracks', 812, -30, 0, 'rooms', 2, 1], ['barracks', 780, -82, 0, 'rooms', 3, 1], ['barracks', 812, -82, 0, 'rooms', 4, 1], ['barracks', 844, -56, 0, 'rooms', 5, 1],
    ['tower', 668, 24, -1, 'tower', 1], ['mast', 730, 30, 0, 'tower', 2, 1], ['mast', 760, -330, 0, 'tower', 3], ['radome', 860, -260, 0, 'tower', 3], ['mast', 736, 2, 0, 'tower', 4, 1], ['radome', 744, -196, 0, 'tower', 5, 1],
    ...[-1150, -1060, -970, -880].flatMap((v) => [['shelter', 400, v, 1, 'arms', 5], ['shelter', 560, v, -1, 'arms', 4]]), ...[820, 910, 1000, 1090].flatMap((v) => [['shelter', 400, v, 1, 'hangar', 5], ['shelter', 560, v, -1, 'hangar', 4]]), ...[-420, -210, 0, 210, 420].map((v) => ['flood', 632, v + 38, 0])],
  park: [350, 280, 210, 140, 70, 0, -70, -140, -210, -280, -350].map((v) => [560, v]),
};
export const fieldPoint = (b, u, v, out = new THREE.Vector3()) => { const c = Math.cos(b.heading), s = Math.sin(b.heading); return out.set(b.x + u * c + v * s, b.y, b.z + u * s - v * c); };

export class Scenery {
  constructor(world) {
    this.w = world; const { terrain: t, atmo, clouds, gfx } = world, q = gfx.q; this.group = new THREE.Group(); this.t = t; this.q = q; this.towns = []; this.insts = [];
    this.u = { ...AIR, sunG: { value: atmo.sunGround }, tAmb: { value: atmo.tA.texture }, tNz: { value: world.noise }, night: { value: atmo.moon ? 1 : 0 }, ...clouds.shadowU };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, defines: { TINTALL: '0.', FALLS: '1.' } }); this.unitMat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, defines: { TINTALL: '1.', FALLS: '0.' } });
    this.shade = []; this.fields(); this.makeTowns();
    this.forest = new Forest(t, q, this.u); this.group.add(this.forest.group); this.units = new Map(); this.group.updateMatrixWorld(true);
  }

  inst(geo, list, mat = this.mat) { // list of [x,y,z,ry,scale,colour]
    const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, r, s, c], i) => { m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_y, r), _k.set(s ?? 1, s ?? 1, s ?? 1))); m.setColorAt(i, _c.set(c ?? '#808080')); }); m.computeBoundingSphere(); m.matrixAutoUpdate = false; this.group.add(m); return m;
  }

  fields() {
    const groups = {}; const v = new THREE.Vector3(); this.built = [];
    this.t.bases.forEach((b, i) => { for (const [kind, u, w, face, part, lv, extra] of PLAN.build) { if (extra && i) continue; fieldPoint(b, u, w, v); const ry = -b.heading + (face === -1 ? Math.PI / 2 : face === 1 ? -Math.PI / 2 : face); (groups[kind] ??= []).push(Object.assign([v.x, v.y, v.z, ry, 1, '#808080'], { base: i, part, lv, extra, k: 1 })); } });
    for (const [k, l] of Object.entries(groups)) { const g = makeGeo(AIRFIELD[k]), m = this.inst(g, l); m.userData.far = 16000; this.insts.push(m); this.built.push({ m, l, bb: g.boundingBox }); } this.grow();
  }
  /** Which buildings stand. levels {hangar, brief, …}: the first field shows what a company has built so far, the newest things rising from the ground. Without it: an ordinary field. */
  grow(levels = null, slow = false) {
    const key = JSON.stringify(levels); if (key === this.grown) return; this.grown = key; this.shade = []; this.rising = [];
    for (const { m, l, bb } of this.built) l.forEach((q, i) => { const on = levels && !q.base ? !q.part || (levels[q.part] ?? 1) >= q.lv : !q.extra; if (on) this.shade.push([bb, q[0], q[1], q[2], q[3]]); if (on && !q.k && slow) this.rising.push({ m, q, i, t: 0 }); else if (!!q.k !== on) this.raise(m, q, i, on ? 1 : 0); }); this.flatShadows();
  }
  raise(m, q, i, k) { q.k = k; m.setMatrixAt(i, _m.compose(_p.set(q[0], q[1], q[2]), _q.setFromAxisAngle(_y, q[3]), k ? _k.set(1, k, 1) : _k.set(0, 0, 0))); m.instanceMatrix.needsUpdate = true; }
  /** Lets new buildings come up; true while any still does. */
  rise(dt) { for (const r of this.rising) { r.t += dt / 1.5; const x = Math.min(1, r.t); this.raise(r.m, r.q, r.i, Math.max(0.01, 1 - (1 - x) ** 3)); } this.rising = this.rising.filter((r) => r.t < 1); return this.rising.length > 0; }

  makeTowns() {
    const t = this.t, S = STYLES[t.map.style ?? t.map.tree], set = townSet(t.map.style ?? t.map.tree), C = 0.88 / 0.99769, D = 0.47 / 0.99769, dens = this.q.town; const homes = set.filter((s) => s.kind === 'home' || s.kind === 'row');
    for (const T of t.towns) {
      const r = rng(T.seed), lists = set.map(() => []), at = (s, X, Y, turn, col) => { const x = X * C - Y * D, z = X * D + Y * C, d = Math.hypot(x - T.x, z - T.z); if (d > T.r * 1.02 || t.sampleL(x, z, 1) < 0.5) return false; const rd = Math.min(Math.abs(t.sampleD(x, z, 1)), Math.abs(t.sampleD(x, z, 2))); if (rd < s.r * 0.7 + 5 || Math.abs(t.sampleD(x, z, 0)) < 120 + s.r) return false; const y = t.height(x, z); if (y < 3) return false; lists[set.indexOf(s)].push([x, y - 0.35, z, -Math.atan2(D, C) + turn, r.range(0.92, 1.1), col]); return true; };
      // block coordinates match the streets drawn by the ground shader
      const cx = Math.round((T.x * C + T.z * D) / 92), cy = Math.round((-T.x * D + T.z * C) / 128), n = Math.ceil(T.r / 92) + 1; let tall = 0, works = 0;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const X = (cx + i + 0.5) * 92, Y = (cy + j + 0.5) * 128, x = X * C - Y * D, z = X * D + Y * C, d = Math.hypot(x - T.x, z - T.z) / T.r; if (d > 1.05) continue; const k = r();
        if (d < 0.5 && k < 0.13 && T.r > 600) { at(set.find((s) => s.kind === 'tower'), X, Y, 0, r.pick(['#8f979c', '#a59c8c', '#6f7a82'])); at(homes[homes.length - 1], X - 30, Y + 34, 0, r.pick(S.walls)); continue; }
        if (d < 0.7 && k < 0.36) { const s = set.find((q) => q.kind === 'block'); at(s, X - 21, Y + r.range(-14, 14), 0, S.flat); at(s, X + 21, Y + r.range(-14, 14), 0, S.flat); continue; }
        if (d < 0.35 && !tall) { tall = at(set.find((s) => s.kind === 'tall'), X, Y, 0, '#ffffff'); if (tall) continue; }
        if (d > 0.72 && k < 0.16) { at(set.find((s) => s.kind === 'shed'), X, Y, 0, '#ffffff'); if (!works && k < 0.05) works = 1; continue; }
        if (d > 0.62 && !works && k > 0.94) { works = at(set.find((s) => s.kind === 'works'), X, Y, 0, '#ffffff'); if (works) continue; }
        for (const sx of [-1, 1]) for (let v = -50; v <= 50; v += 17 / Math.max(0.6, dens)) { if (r() < 0.2 + d * 0.32) continue; const s = homes[r() < 0.45 ? 0 : r() < 0.72 ? 1 : homes.length - 1]; if (s.kind === 'row' && (Math.abs(v) > 40 || r() < 0.5)) continue; at(s, X + sx * r.range(27, 33), Y + v, (sx > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() < 0.2 ? Math.PI / 2 : 0), r.pick(S.walls)); if (s.kind === 'row') v += 18; }
      }
      const g = new THREE.Group(); for (let i = 0; i < set.length; i++) { const l = lists[i]; if (!l.length) continue; for (let a = l.length - 1; a > 0; a--) { const b = (r() * (a + 1)) | 0; [l[a], l[b]] = [l[b], l[a]]; } const m = this.inst(set[i].geo, l); m.userData.n = l.length; m.userData.big = set[i].r > 18; m.frustumCulled = false; g.add(m); }
      this.group.add(g); this.towns.push({ ...T, g, s: new THREE.Sphere(new THREE.Vector3(T.x, T.y, T.z), T.r * 1.15) });
    }
  }

  flatShadows() {
    if (this.shadowMesh) { this.group.remove(this.shadowMesh); this.shadowMesh.geometry.dispose(); this.shadowMesh.material.dispose(); }
    const d = this.w.atmo.dir, k = 1 / Math.max(0.16, d.y), P = [], sx = -d.x * k, sz = -d.z * k;
    for (const [bb, x, y, z, ry] of this.shade) { const c = Math.cos(ry), s = Math.sin(ry), pts = []; for (const X of [bb.min.x, bb.max.x]) for (const Z of [bb.min.z, bb.max.z]) for (const h of [0, Math.min(bb.max.y, 26) * 0.93]) pts.push([x + X * c + Z * s + sx * h, z - X * s + Z * c + sz * h]); const H = hull(pts); for (let i = 1; i < H.length - 1; i++) for (const q of [H[0], H[i + 1], H[i]]) P.push(q[0], y + 0.06, q[1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { amt: { value: this.w.atmo.moon ? 0.45 : 0.62 }, fc: { value: 2 / Math.log2(260001) } }, vertexShader: SHADOW_VS, fragmentShader: SHADOW_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); m.frustumCulled = false; m.renderOrder = -1; this.group.add(m); this.shadowMesh = m;
  }

  /** Draws all living and wrecked ground units; list items are {type,pos,ry,dead,tint}. */
  setUnits(all) {
    const list = all.filter((u) => !SHIPS[u.type]); this.w.fleet?.set(all.filter((u) => SHIPS[u.type])); const by = new Map(); for (const u of list) { let a = by.get(u.type); if (!a) by.set(u.type, (a = [])); a.push(u); }
    for (const [k, a] of by) { let m = this.units.get(k); if (!m || m.instanceMatrix.count < a.length) { if (m) { this.group.remove(m); m.dispose(); m.gone = true; } m = new THREE.InstancedMesh(this.unitGeo(k), this.unitMat, a.length + 4); m.setColorAt(0, _c.set('#fff')); m.frustumCulled = false; this.units.set(k, m); this.group.add(m); } m.userData.list = a; a.forEach((u, i) => { u.inst = i; u.mesh = m; this.placeUnit(u); }); m.count = a.length; }
    for (const [k, m] of this.units) if (!by.has(k)) m.count = 0;
  }
  unitGeo(k) { const c = (geoCache[k] ??= makeGeo(UNITS[k])); return c; }
  placeUnit(u) { if (!u.mesh) return; if (u.up) _q.setFromUnitVectors(_y, u.up).multiply(_q2.setFromAxisAngle(_y, u.ry)); else _q.setFromAxisAngle(_y, u.ry); if (u.list) _q.multiply(_q2.setFromAxisAngle(_z, u.list)); u.mesh.setMatrixAt(u.inst, _m.compose(u.pos, _q, _k.set(1, 1, 1))); u.mesh.setColorAt(u.inst, u.dead ? _c.setRGB(0.01, 0.01, 0.01) : _c.set(u.tint ?? '#808080')); u.mesh.instanceMatrix.needsUpdate = true; u.mesh.instanceColor.needsUpdate = true; }

  update(cam, frustum) {
    this.forest.update(cam.position, frustum); const p = cam.position;
    for (const T of this.towns) { const d = Math.max(0, p.distanceTo(T.s.center) - T.r), vis = d < 15000 && frustum.intersectsSphere(T.s); T.g.visible = vis; if (vis) for (const m of T.g.children) m.count = Math.ceil(m.userData.n * (m.userData.big ? 1 : clamp(1.35 - d / 9000, 0.25, 1) * clamp(0.4 + this.q.town * 0.6))); }
    for (const m of this.insts) m.visible = p.distanceTo(_p.copy(m.boundingSphere.center)) < 70000; this.shadowMesh.visible = p.y < 4000;
  }
  dispose() { this.forest.dispose(); this.group.traverse((o) => { if (o.isMesh && o.geometry && !Object.values(geoCache).includes(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.mat.dispose(); this.unitMat.dispose(); }
}
const geoCache = {}, _q2 = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
