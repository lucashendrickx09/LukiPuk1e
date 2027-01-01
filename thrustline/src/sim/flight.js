// Flight model: lift, drag, thrust and weight act on a real mass; the control
// system turns stick positions into load factor and roll rate, limited by what
// the air can give. Everything is SI, y up, nose along -z.
import * as THREE from 'three';
import { AIRCRAFT } from '../data/aircraft.js';
import { DEG, approach, clamp, lerp, smooth, table } from '../lib/util.js';

export const G0 = 9.80665;

/** Standard atmosphere at height h (metres). Reuses one object. */
const AIRO = { T: 0, p: 0, rho: 0, a: 0, d: 0, th: 0 };
export function air(h, o = AIRO) {
  h = clamp(h, 0, 32000);
  if (h < 11000) { o.T = 288.15 - 0.0065 * h; o.p = 101325 * Math.pow(o.T / 288.15, 5.25588); } else { o.T = 216.65; o.p = 22632.1 * Math.exp(-(h - 11000) / 6341.62); }
  o.rho = o.p / (287.05 * o.T); o.a = Math.sqrt(1.4 * 287.05 * o.T); o.d = o.p / 101325; o.th = o.T / 288.15; return o;
}

/** Fraction of sea-level static thrust left at a Mach number and height. */
function lapse(eng, sup, M, A, reheat) {
  const r = 1 + 0.2 * M * M, d0 = A.d * Math.pow(r, 3.5) * (M > 1 ? 1 - 0.075 * Math.pow(M - 1, 1.35) : 1), t0 = A.th * r;
  if (eng === 'prop') return Math.pow(A.d / A.th, 0.72) / Math.pow(1 + Math.pow(M / 0.235, 2.6), 0.3846); // constant power, so thrust falls as speed rises
  if (eng === 'bypass') return d0 * Math.pow(Math.min(1, 1 / t0), 3.6) * (1 - 0.4 * Math.sqrt(M));
  if (eng === 'vector') return d0 * Math.pow(Math.min(1, 1.02 / t0), 3.8) * (1 - 0.24 * Math.sqrt(M));
  if (reheat) return d0 * Math.pow(Math.min(1, (eng === 'jet' ? 1.12 : sup ? 1.12 : 1.07) / t0), eng === 'jet' ? 2.8 : 3.2);
  return d0 * Math.pow(Math.min(1, (eng === 'jet' ? 1.05 : sup ? 1.12 : 1) / t0), eng === 'jet' ? 3.6 : 4.2);
}

/** Works out the drag curve that gives the published top speeds. */
const specs = new Map();
export function perf(id) {
  if (specs.has(id)) return specs.get(id);
  const s = AIRCRAFT[id], W = (s.m + s.fuel * 0.5) * G0, sw = s.sweep, dry = s.T[0] * s.n, wet = s.T[1] * s.n, ab = wet > dry * 1.05;
  const thrust = (M, A, k) => (k > 1 && ab ? wet * lapse(s.eng, s.sup, M, A, true) : dry * lapse(s.eng, s.sup, M, A, false));
  const indK = (M, base) => Math.max(base, M > 1 ? Math.sqrt(M * M - 1) * 0.262 : 0);
  const need = (M, h) => { const A = air(h, {}), q = 0.5 * A.rho * (M * A.a) ** 2, CL = W / (q * s.S); return Math.max(0.012, thrust(M, A, 2) / (q * s.S) - indK(M, sw && M > 0.9 ? sw.k : s.k) * CL * CL); };
  const c0 = sw ? lerp(s.cd0, sw.cd0, 0.6) : s.cd0, c1 = need(s.vsl, 0), sub = s.valt < 1;
  const c2 = sub ? need(s.valt, 10000) : 0, cd = sub && s.vmo ? [[0, 1], [s.mcrit ?? 0.75, 1.03], [s.valt, c2 / c0], [s.valt + 0.07, (c2 / c0) * 2.2], [1.25, (c2 / c0) * 4]] : sub ? [[0, 1], [s.mcrit ?? 0.7, 1.04], [s.vsl, c1 / c0], [s.vsl + 0.12, (c1 / c0) * 2.4], [1.4, (c1 / c0) * 3]] : (() => { const c2 = need(s.valt, 11000), pk = Math.max(c1, c2 * 1.05); const m1 = Math.max(1.05, s.vsl), m2 = Math.max(1.35, s.vsl + 0.15); return [[0, 1], [0.8, 1.02], [0.93, lerp(1, c1 / c0, 0.42)], [m1, c1 / c0], ...(m2 < s.valt - 0.05 ? [[m2, lerp(pk, c2, 0.35) / c0]] : []), [Math.max(s.valt, m1 + 0.02), c2 / c0], [s.valt + 0.35, (c2 / c0) * 1.5]]; })();
  const o = { id, s, thrust, indK, cd, ab, acl: Math.min(s.amax, 33) * DEG, amax: s.amax * DEG }; specs.set(id, o); return o;
}
perf.cache = specs;

/** Clean lift and drag at an angle of attack (radians, positive) with sweep position t. */
const POL = { CL: 0, CD: 0, cla: 0 };
export function polar(P, M, t, aa, out = POL) {
  const s = P.s, sw = s.sweep, acl = P.acl, cla0 = sw ? lerp(s.cla, sw.cla, t) : s.cla, kk = sw ? lerp(s.k, sw.k, t) : s.k, cd0 = sw ? lerp(s.cd0, sw.cd0, t) : s.cd0;
  const comp = M < 0.92 ? 1 / Math.sqrt(1 - 0.5 * M * M) : lerp(1.317, 1, smooth(0.92, 1.25, M)), cla = Math.min(cla0 * comp, M > 1.05 ? 3.7 / Math.sqrt(M * M - 1) : 9);
  const x = aa / acl; let CL; if (aa > 1.6) CL = 0; else if (x <= 1) CL = cla * aa * (1 - 0.24 * x * x * x); else { const pk = cla * acl * 0.76, a = Math.min(aa, 1.57), fp = 1.9 * Math.sin(a) * Math.cos(a); CL = lerp(pk, Math.min(pk, fp + 0.25), smooth(1, 1.5, x)); }
  const sep = Math.max(0, x - 0.55), flat = aa > acl ? 1.9 * Math.sin(Math.min(aa, 1.57)) ** 2 : 0; let CD = cd0 * table(P.cd, M) + P.indK(M, kk) * CL * CL + 0.16 * sep * sep * sep;
  if (flat) CD = Math.max(CD, flat * smooth(acl, acl * 1.35, aa) + cd0 + 0.2); out.CL = CL; out.CD = CD; out.cla = cla; return out;
}

/** Slowest speed at which the wing still carries the aircraft at sea level, with this much flap. */
/** Load factor the wing could give now against the limit: 1 at the best turning speed, more when too fast. */
export function edge(f) { return (polar(f.P, f.mach, f.sweep, f.aLim ?? 0.4).CL * (f.grip ?? 1) * f.q * f.s.S) / (f.mass * G0 * (f.nMax ?? 7)); }
export function stallSpeed(f, flap = 1) { const CL = polar(f.P, 0.2, 0, f.P.acl, _pol).CL + flap * (f.s.hl ?? 0.5); return Math.sqrt((2 * f.mass * G0) / (1.225 * f.s.S * CL)); }
/** Speed at which a jet can leave the runway with the flaps out this far. */
export const offSpeed = (f, flap = 0.5) => clamp(stallSpeed(f, flap) * 0.98, 56, 96);
const _pol = { CL: 0, CD: 0, cla: 0 };

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _L = new THREE.Vector3(), _S = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _t = new THREE.Vector3(), _p = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _i = new THREE.Quaternion();

export class Flight {
  /** gear: wheel positions in body coordinates [{x,y,z}] (nose wheel first). */
  constructor(id, { fuel = 0.6, stores = [], wheels = null, len = 15, hull = null } = {}) {
    this.id = id; this.P = perf(id); this.s = this.P.s; this.big = this.s.m > 5e4; this.len = len; const hs = this.s.span * 0.48; this.hull = hull ?? [[0, -0.75, -len * 0.42], [0, -0.75, 0], [0, -0.2, len * 0.36], [hs, 0, len * 0.12], [-hs, 0, len * 0.12]]; // where the airframe meets the ground
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.w = new THREE.Vector3(); // body rates
    this.ctl = { pitch: 0, roll: 0, yaw: 0, thr: 0.8, brake: 0, flap: 0, over: false, steer: 0, wheel: 0 };
    this.fuel = this.s.fuel * fuel; this.tankFuel = 0; this.stores = stores; this.spool = 0.8; this.ab = 0; this.gear = 0; this.gearT = 0; this.flap = 0; this.brake = 0; this.sweep = 0; this.nozzle = 0; this.nozT = 0; this.conv = 0; this.aid = null; this.exit = false; this.slow = 0; this.trim = 0; this.lup = 0; this.ref = null; this.deckV = new THREE.Vector3(); this.deck = null; this.gspeed = 0; this.hook = 0; this.hookT = 0;
    this.hurt = { eng: [0, 0], wingL: 0, wingR: 0, tail: 0, ctl: 0, fuel: 0 }; this.leak = 0;
    this.alpha = 0; this.beta = 0; this.n = 1; this.mach = 0; this.speed = 0; this.ias = 0; this.q = 0; this.thrust = 0; this.onGround = false; this.wheels = wheels ?? [{ x: 0, y: -2, z: -4 }, { x: 1.6, y: -2, z: 1.1 }, { x: -1.6, y: -2, z: 1.1 }]; this.main = this.wheels.filter((w) => Math.abs(w.x) < this.s.span * 0.3).reduce((a, w) => (w.z > a.z ? w : a), this.wheels[0]); this.A = {}; this.fwd = new THREE.Vector3(0, 0, -1); this.up = new THREE.Vector3(0, 1, 0); this.right = new THREE.Vector3(1, 0, 0); this.bank = 0; this.climb = 0; this.acc = new THREE.Vector3(); this.sink = 0; this.stall = 0; this.tally();
  }
  tally() { let m = 0, d = 0; for (const x of this.stores) { m += x.m; d += x.cda; } this.storeM = m; this.storeCd = d / this.s.S; }
  get mass() { return this.s.m + this.fuel + this.storeM + 100; }
  set(pos, heading, speed, pitch = 0) { this.pos.copy(pos); this.quat.setFromEuler(_e.set(pitch, -heading, 0, 'YXZ')); this.vel.set(0, 0, -speed).applyQuaternion(this.quat); this.speed = speed; this.w.set(0, 0, 0); this.axes(); return this; }
  axes() { this.fwd.set(0, 0, -1).applyQuaternion(this.quat); this.up.set(0, 1, 0).applyQuaternion(this.quat); this.right.set(1, 0, 0).applyQuaternion(this.quat); }

  /** Largest load factor available right now, and the angle that gives it. */
  limits() { const s = this.s, h = this.hurt, nS = s.g[0] * (this.storeM > s.m * 0.16 ? 0.82 : 1) * (1 - 0.5 * Math.max(h.wingL, h.wingR)); this.nMax = nS * (this.ctl.over ? 1.12 : 1); this.aLim = this.ctl.over ? this.P.amax : this.P.acl * (1 - 0.22 * smooth(0.95, 1.5, this.mach)); }

  step(dt, terrain) {
    const s = this.s, P = this.P, c = this.ctl, A = air(this.pos.y, this.A), h = this.hurt; this.axes();
    const V = this.vel.length(), v1 = Math.max(V, 0.1), M = V / A.a, q = 0.5 * A.rho * V * V; this.speed = V; this.mach = M; this.q = q; this.ias = Math.sqrt((2 * q) / 1.225);
    // ---- slow systems
    this.gear = approach(this.gear, this.gearT, dt / 4.2); this.flap = approach(this.flap, c.flap, dt * 0.7); this.brake = approach(this.brake, Math.max(c.brake, this.slow), dt * 2.4); this.hook = approach(this.hook, this.hookT, dt / 1.4); this.gspeed = _t.copy(this.vel).sub(this.deckV).length();
    if (s.vtol) { // the F-35B first opens its doors and spins up its fan, then turns the nozzle; it does the same in reverse
      if (s.stovl && (this.nozT > 4 || this.nozzle < 4)) this.conv = approach(this.conv, this.nozT > 4 ? 1 : 0, dt / 3.4); 
      if (this.nozT > 30 && this.nozT < 70 && !this.onGround && V > 20) this.exit = true; // off the deck after a short run
      let to = this.nozT + (this.nozT > 60 ? this.trim : 0); if (this.exit) { // back to forward flight: hold the height first, push with whatever is left
        const w = this.mass * G0 * (1 + clamp((2 - this.vel.y) * 0.09, -0.2, 0.28)) - this.lup; to = (Math.asin(clamp(w / Math.max(1, this.thrust), 0, 0.985)) / DEG) * smooth(78, 66, V); if (V > 70 && this.nozzle < 5) { this.exit = false; this.nozT = 0; } }
      this.nozzle = approach(this.nozzle, !s.stovl || this.conv > 0.5 || this.nozT < 4 ? to : 0, dt * (s.stovl ? 36 : 75)); if (this.nozT < 60 && !this.exit) this.aid = null; }
    if (s.sweep) this.sweep = approach(this.sweep, table(s.sweep.sched, M), dt * 0.28);
    const out = this.fuel <= 0 && this.tankFuel <= 0, e0 = (h.eng[0] + (s.n > 1 ? h.eng[1] : h.eng[0])) / 2, dryC = out ? 0 : clamp(c.thr), lift = s.stovl ? 1 + s.stovl * smooth(0.5, 1, this.conv) : 1, abC = !out && P.ab && c.thr > 1.001 && this.conv < 0.05 ? clamp((c.thr - 1) * 10, 0.15, 1) : 0;
    const hov = this.aid && !out && !this.exit ? this.hover ?? 0 : 0; let ask = dryC, rate = 0.22 + 0.3 * this.spool; if (this.exit) { ask = 1; rate = 1; }
    if (hov > 0.05) { // the hover computer works the throttle: the levers set speeds, not power, and the wing's own lift counts too
      const a = this.aid, m = this.mass, na = this.nozzle * DEG, up = Math.max(0.5, this.fwd.y * Math.cos(na) + this.up.y * Math.sin(na)), max = P.thrust(M, A, 1) * lift * (1 - e0), need = this.onGround && a.vy < 0.3 ? 0 : (Math.max(0, m * (G0 + clamp((a.vy - this.vel.y + this.deckV.y) * 1.3, -4, 4.5)) - this.lup)) / up / Math.max(1, max); ask = lerp(dryC, Math.max(this.onGround ? 0.12 : 0.3 + this.slow * 0.25, Math.pow(clamp((need - 0.03) / 0.97), 0.8)), hov); rate = lerp(rate, 2.4, hov); this.spare = 1 - (m * G0 - this.lup) / up / Math.max(1, max); if (!s.stovl || this.conv > 0.95) { this.dump = this.spare < (this.onGround ? 0.065 : 0.05) && this.fuel > s.fuel * 0.09; if (this.dump) this.fuel -= dt * (this.onGround ? 420 : 75); } } else this.dump = false;
    this.spool = approach(this.spool, ask, dt * rate); this.ab = approach(this.ab, this.spool > 0.96 ? abC : 0, dt * 1.6);
    const dry = P.thrust(M, A, 1), wet = P.ab ? P.thrust(M, A, 2) : dry, health = 1 - e0;
    const T = ((0.03 + 0.97 * Math.pow(this.spool, 1.25)) * dry * lift * (out ? 0 : 1) + this.ab * Math.max(0, wet - dry)) * health * (this.boost ?? 1) * (this.big && this.onGround && !this.deck && c.thr > 0.95 ? 1.7 : 1); this.thrust = T; // bombers get a push down the runway
    const burn = (T - this.ab * Math.max(0, wet - dry) * health) * 2.3e-5 + this.ab * wet * health * 3.4e-5; let used = (burn + this.leak) * dt; if (this.tankFuel > 0) { const u = Math.min(this.tankFuel, used); this.tankFuel -= u; used -= u; } this.fuel = Math.max(0, this.fuel - used);
    const m = this.mass;
    // ---- airflow
    _v.copy(this.vel).applyQuaternion(_q.copy(this.quat).conjugate()); const al = V > 3 ? Math.atan2(-_v.y, -_v.z) : 0, be = V > 3 ? Math.asin(clamp(_v.x / v1, -1, 1)) : 0; this.alpha = al; this.beta = be;
    const aa = Math.abs(al), sg = al < 0 ? -1 : 1, acl = P.acl, pol = polar(P, M, this.sweep, aa), cla = pol.cla, wingLoss = (1 - 0.42 * h.wingL - 0.42 * h.wingR) * (this.grip ?? 1), flapCL = this.flap * (0.5 + ((s.hl ?? 0.5) - 0.5) * smooth(0, acl * 0.6, al)) * (1 - smooth(0.45, 0.8, M));
    const CL = (pol.CL * sg + flapCL) * wingLoss, CD = pol.CD + this.gear * 0.022 + this.flap * 0.05 + this.brake * 0.055 + this.storeCd + this.conv * 0.03 + be * be * 0.9 + (s.vmo ? Math.max(0, this.ias / (s.vmo * (s.valt > 1.1 ? lerp(1, 1.2, smooth(5000, 11000, this.pos.y)) : 1)) - 1) * 0.5 : 0) + (h.wingL + h.wingR + h.tail) * 0.03; this.stall = clamp((aa / acl - 0.8) / 0.3) * smooth(35, 70, V);
    const qS = q * s.S; this.CL = CL; this.CD = CD; this.lup = CL * qS * Math.max(0, this.up.y);
    // ---- forces
    const F = _f.set(0, -m * G0, 0); if (V > 0.5) { _v.copy(this.vel).divideScalar(v1); _L.crossVectors(this.right, _v); const l = _L.length(); if (l > 1e-3) _L.divideScalar(l); else _L.copy(this.up); _S.crossVectors(_v, _L); F.addScaledVector(_L, CL * qS); F.addScaledVector(_v, -CD * qS); F.addScaledVector(_S, -be * qS * 0.95); } else { _L.copy(this.up); _S.copy(this.right); }
    const na = this.nozzle * DEG, cn = Math.cos(na), sn = Math.sin(na); F.addScaledVector(this.fwd, T * cn); if (sn) F.addScaledVector(this.up, T * sn);
    // load factor felt by the pilot (everything except gravity)
    this.acc.copy(F).divideScalar(m); _a.copy(this.acc); _a.y += G0; const nz = _a.dot(this.up) / G0; this.n += (nz - this.n) * Math.min(1, dt * 12);
    // ---- control laws
    this.limits(); const pathP = clamp(this.acc.dot(_L) / Math.max(V, 28), -2.5, 2.5), pathY = clamp(this.acc.dot(_S) / Math.max(V, 28), -2, 2), hc = 1 - 0.65 * h.ctl, tv = s.tvc ? 0.55 * clamp(T / (m * G0 * 0.9)) : 0, qa = clamp(q / 9500) * hc, auth = clamp(Math.pow(qa, 0.8) + tv, 0, 1.15);
    const g1 = clamp(_L.y, -1, 1), lvl = clamp(g1 * 1, -0.2, 1), n0 = this.gear > 0.5 && this.onGround ? 0.2 : lvl, nCmd = c.pitch >= 0 ? lerp(n0, this.nMax, c.pitch) : lerp(n0, s.g[1], -c.pitch);
    const need = (nCmd * m * G0 - T * (sn + cn * Math.sin(Math.max(0, al)))) / Math.max(qS, 1); let ac = (need - flapCL) / (cla * wingLoss); { const x = Math.min(1, Math.abs(ac) / acl); ac /= 1 - 0.24 * x * x * x; } const aHi = this.aLim, aLo = -Math.min(acl * 0.55, 0.3); if (c.over && s.tvc && c.pitch > 0.9 && V < 190) ac = aHi; ac = clamp(ac, aLo, aHi); this.aCmd = ac;
    const w = this.w, kA = (3.4 + 1.2 * (s.pit - 3)) * Math.sqrt(clamp(auth)); let wx = pathP + kA * clamp(ac - al, -0.5, 0.5);
    const rMax = s.roll * DEG * Math.pow(clamp(q / 14000), 0.55) * (1 - 0.5 * clamp(aa / P.amax) ** 1.5) * (1 - 0.35 * smooth(65000, 120000, q)) * (1 - 0.4 * Math.max(h.wingL, h.wingR)) * (1 - this.storeM / (s.m * 1.6)) + tv * 0.6; this.rollMax = rMax;
    let pR = c.roll * rMax + (h.wingL - h.wingR) * -0.9 * clamp(q / 9000); const bMax = lerp(9, 3, smooth(120, 330, V)) * DEG; let yR = pathY + 2.6 * Math.sqrt(clamp(auth)) * (be + c.yaw * bMax) + pR * Math.sin(clamp(al, 0, 1.1));
    if (!s.fbw && aa > acl * 0.97 && V > 30) { this.drop = (this.drop ?? 0) + (Math.random() - 0.5) * dt * 26; this.drop *= 1 - dt * 1.4; pR += this.drop * smooth(acl * 0.97, acl * 1.2, aa); }
    let aP = s.pit * auth, aR = Math.max(rMax, 0.6) * 4.6, aY = s.pit * 0.5 * auth;
    if (s.vtol && this.nozzle > 15) { // reaction controls take over as the wing gives up; with the hover computer on, it flies the whole change
      const A0 = this.exit ? null : this.aid, k = (A0 ? 1 : smooth(82, 42, V)) * smooth(15, 60, this.nozzle); if (k > 0) {
        const pit = Math.asin(clamp(this.fwd.y, -1, 1)), rol = Math.atan2(-this.right.y, Math.max(0.1, this.up.y)), R0 = this.ref ?? this.deckV, hd = Math.atan2(this.fwd.x, -this.fwd.z), rvx = this.vel.x - R0.x, rvz = this.vel.z - R0.z, vF = rvx * Math.sin(hd) - rvz * Math.cos(hd), vS = rvx * Math.cos(hd) + rvz * Math.sin(hd), eF = A0 ? A0.vf - vF : 0, eS = A0 ? A0.vs - vS : 0, still = A0 && !this.onGround, fast = smooth(22, 55, V); this.iF = still && Math.abs(eF) < 4 ? clamp((this.iF ?? 0) + eF * dt * 0.3, -2.4, 2.4) : (this.iF ?? 0) * (1 - dt); this.iS = still && Math.abs(eS) < 4 ? clamp((this.iS ?? 0) + eS * dt * 0.3, -2, 2) : (this.iS ?? 0) * (1 - dt); const dF = eF + (A0 ? this.iF : 0), dS = eS + (A0 ? this.iS : 0);
        this.relF = vF; this.relS = vS; this.slow = A0 && dF < -25 && V > 40 ? 1 : 0; this.trim = A0 && !this.onGround ? clamp(-dF * 3.4, -17, 12) : 0;
        const bank = A0 ? lerp(clamp(dS * 3.2, -14, 14), A0.yaw * 30, fast) : c.roll * 22, eP = (A0 ? 3 - clamp(dF * 0.7, -4, 8) + fast * clamp((A0.vy - this.vel.y) * 1.3, -8, 2) : c.pitch * 16 + 5) * DEG - pit, eR = bank * DEG - rol, turn = A0 ? lerp(A0.yaw * 0.75, (G0 * Math.tan(rol)) / Math.max(V, 30), fast) : c.yaw * 0.75;
        wx = lerp(wx, clamp(eP * 2.2, -0.6, 0.6) + (A0 ? turn * Math.sin(rol) * fast : 0), k); pR = lerp(pR, clamp(eR * 2.4, -1.1, 1.1), k); yR = lerp(yR, turn, k); aP = lerp(aP, 1.7, k); aR = lerp(aR, 3, k); aY = lerp(aY, 1.3, k); this.hover = k; } else { this.hover = this.trim = this.slow = 0; } } else this.hover = this.slow = 0;
    const g = (cur, want, lim) => cur + clamp((want - cur) * Math.min(1, dt * 9), -lim * dt, lim * dt);
    w.x = g(w.x, wx, Math.max(0.05, aP)); w.z = g(w.z, -pR, Math.max(0.05, aR * clamp(auth + 0.15))); w.y = g(w.y, -yR, Math.max(0.05, aY));
    // ---- wheels, belly and ground
    this.touch(dt, m, F, terrain);
    // ---- integrate
    this.acc.copy(F).divideScalar(m); this.vel.addScaledVector(this.acc, dt); this.pos.addScaledVector(this.vel, dt);
    const wl = w.length(); if (wl > 1e-5) { this.quat.multiply(_i.setFromAxisAngle(_w.copy(w).divideScalar(wl), wl * dt)).normalize(); }
    this.bank = Math.atan2(-this.right.y, this.up.y); this.climb = this.vel.y;
  }

  touch(dt, m, F, terrain) {
    const was = this.onGround; this.onGround = false; this.hit = null; if (!terrain) return; const gy = terrain.surface(this.pos.x, this.pos.z, this.pos.y), agl = this.pos.y - gy; this.agl = agl; if (agl > 40) return;
    const flat = terrain.normal ? terrain.normal(this.pos.x, this.pos.z, _n, this.pos.y) : _n.set(0, 1, 0);
    if (this.gear > 0.92) {
      const W = m * G0; let hitN = 0; this.squat = 0;
      for (let i = 0; i < this.wheels.length; i++) {
        const wh = this.wheels[i]; _p.set(wh.x, wh.y, wh.z).applyQuaternion(this.quat); const y = this.pos.y + _p.y, gh = terrain.surface(this.pos.x + _p.x, this.pos.z + _p.z, y), d = gh - y; if (d <= -0.02) continue; const pen = Math.max(0, d + 0.02);
        _t.set(this.w.x, this.w.y, this.w.z).cross(_v.set(wh.x, wh.y, wh.z)).applyQuaternion(this.quat).add(this.vel).sub(this.deckV); const vn = _t.dot(flat); if (!was && this.deck && pen > 0.7) this.hit = { kind: 'ship', v: this.speed }; else if (!was && vn < -9.5) this.hit = { kind: 'gear', v: -vn }; else if (!was && vn < -5.5) this.hard = -vn;
        const share = i ? 0.62 : 0.3, N = clamp((W * share * pen) / 0.09 - vn * W * share * 0.42, 0, W * 5); hitN += N; this.sink = Math.max(this.sink, pen);
        // friction: free along the nose, stiff sideways
        _S.copy(this.right).addScaledVector(flat, -this.right.dot(flat)).normalize(); _a.crossVectors(flat, _S).normalize(); const vf = _t.dot(_a), vs = _t.dot(_S), mu = 0.018 + (i ? this.ctl.wheel * 0.5 : 0), ff = -Math.tanh(vf / 1.2) * mu * N, fs = -Math.tanh(vs / 1.6) * 0.75 * N;
        _t.set(0, 0, 0).addScaledVector(flat, N).addScaledVector(_a, ff).addScaledVector(_S, fs); F.add(_t);
        // the same push also turns the aircraft
        _t.applyQuaternion(_q.copy(this.quat).conjugate()); const Ix = m * (this.len * 0.2) ** 2, Iz = m * (this.s.span * 0.16) ** 2, Iy = Ix * 1.1; const tx = wh.y * _t.z - wh.z * _t.y, tz = wh.x * _t.y - wh.y * _t.x, ty = wh.z * _t.x - wh.x * _t.z; this.w.x = clamp(this.w.x + (tx / Ix) * dt, -3, 3); this.w.z = clamp(this.w.z + (tz / Iz) * dt, -4, 4); this.w.y = clamp(this.w.y + (ty / Iy) * dt * 0.35, -2, 2);
      }
      if (hitN > 0) { this.onGround = true; const V = this.gspeed, sm = Math.min(1, dt * 5); this.w.y += (-this.ctl.yaw * clamp(V / 7, 0, 1) * lerp(0.75, 0.07, smooth(12, 90, V)) - this.w.y) * sm; this.w.x *= 1 - dt * 1.6; this.w.z *= 1 - dt * 2.6; if (!this.s.vtol || this.nozzle < 30) this.w.z += -this.right.y * dt * 3;
        if (this.ctl.wheel > 0.5 && this.ctl.thr < 0.1 && V > 14 && !this.deck) { const k = 1 - (dt * 3.4) / V; this.vel.x *= k; this.vel.z *= k; } // a brake parachute, or the engines in reverse
        if (this.ctl.wheel > 0.9 && this.ctl.thr < 0.1 && this.gspeed < 0.6 && !(this.nozT > 60)) { this.vel.x = this.deckV.x; this.vel.z = this.deckV.z; } // brakes on: it stays where it stands
        // on the wheels the nose stops rising just before the tail would scrape
        const mw = this.main, tl = this.hull[2], lim = Math.atan2(tl[1] - mw.y - 0.15, tl[2] - mw.z), up = Math.asin(clamp(this.fwd.dot(flat), -1, 1)); if (up > lim * 0.55) this.w.x = Math.min(this.w.x, (lim * 0.86 - up) * 5); }
      if (!terrain.water(this.pos.x, this.pos.z, this.pos.y)) this.settle = true; else if (agl < 1.2) this.hit = { kind: 'water', v: this.speed };
    }
    // airframe against the ground
    if (!this.hit) { for (const [x, y, z] of this.hull) { const tail = z === this.hull[2][2] && this.gear > 0.92; _p.set(x, y, z).applyQuaternion(this.quat); const hy = this.pos.y + _p.y, g = terrain.surface(this.pos.x + _p.x, this.pos.z + _p.z, hy); if (hy < g) { _t.copy(this.vel).sub(this.deckV); const vn = -_t.dot(flat); if (tail && vn < 9.5) { this.w.x = Math.min(this.w.x, -0.12); this.hard = Math.max(this.hard ?? 0, 6); continue; } this.hit = { kind: terrain.water(this.pos.x, this.pos.z, this.pos.y) ? 'water' : 'ground', v: Math.max(vn, this.onGround ? 0 : this.gspeed * 0.2), scrape: this.onGround && vn < 6 }; break; } } }
  }
}
const _e = new THREE.Euler();
