// Mesin episode: potongan shot, aktor, kamera, lampu. Semua dihitung ulang dari awal shot, jadi render bisa dipecah.
import { THREE, V3, lerp, clamp, rng, TAU, inkMaterial, addInk, Tube, roundBox, ease } from './geo.mjs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { canvasTex } from './gl.mjs';
import { Zib, EXPRESSIONS as ZX } from '../../repo/zib/src/zib.js';
import { Gumpo, EXPRESSIONS as GX } from '../../repo/gumpo/src/gumpo.js';
import { Bobble, EXPRESSIONS as BX } from '../../repo/bobble/src/bobble.js';
import { Peep, EXPRESSIONS as PX } from '../../repo/peep/src/peep.js';
import { Munch, EXPRESSIONS as MX } from '../../repo/munch/src/munch.js';
import { RoomEnvironment } from '../../repo/shared/vendor/RoomEnvironment.js';
GlobalFonts.registerFromPath(new URL('../../node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2', import.meta.url).pathname, 'Big');
export { THREE, V3, lerp, clamp, rng, TAU, Tube, roundBox, ease, canvasTex, createCanvas };
export const FPS = 30;
export const bump = (a, b, x) => (x > a && x < b ? Math.sin(((x - a) / (b - a)) * Math.PI) : 0);
export const ink = inkMaterial(0.014, '#1d1420'), inkThin = inkMaterial(0.007, '#1d1420');
export const mat = (color, o) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 0.7, ...o });
export const basic = (color, o) => new THREE.MeshBasicMaterial({ color, ...o });
// Garis tepi barang bersudut: normal digabung per titik supaya garisnya nggak putus-putus.
const halus = (g) => { const p = g.attributes.position, q = g.attributes.normal, M = new Map(), K = (i) => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`, h = new THREE.BufferGeometry(); for (let i = 0; i < p.count; i++) { const k = K(i), v = M.get(k) || M.set(k, new V3()).get(k); const n = new V3(q.getX(i), q.getY(i), q.getZ(i)); if (!v.L) v.L = []; if (!v.L.some((a) => a.dot(n) > 0.98)) { v.L.push(n); v.add(n); } } const a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) M.get(K(i)).clone().normalize().toArray(a, i * 3); h.setAttribute('position', p); h.setAttribute('normal', new THREE.BufferAttribute(a, 3)); if (g.index) h.setIndex(g.index); return h; };
export function put(parent, geo, m, p = [0, 0, 0], r = [0, 0, 0], line = ink) { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; if (line) { const n = o.children.length, k = addInk(o, line); if (geo.type === 'ExtrudeGeometry') o.children.slice(n).forEach((c) => (c.geometry = halus(geo))); void k; } parent.add(o); return o; }
export const grp = (f) => { const g = new THREE.Group(); f(g); return g; };
export const cyl = (a, b, h, n = 36) => new THREE.CylinderGeometry(a, b, h, n);
export const sph = (r, a = 28, b = 20) => new THREE.SphereGeometry(r, a, b);
export const place = (o, p, r = [0, 0, 0], s = 1) => { o.visible = true; o.position.set(...p); o.rotation.set(...r); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; };
export const dice = (i) => { let h = Math.imul(Math.floor(i) + 1, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); const r = rng(((h ^ (h >>> 16)) >>> 0) % 2147483645 + 1); r(); return r; };
export const card = (w, h, draw) => { const c = createCanvas(w, h); draw(c.getContext('2d')); return canvasTex(c); };
export const words = (lines, bg, fg, w = 512, h = 256, size = 90) => card(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${size}px Big`; const L = lines.split('|'); L.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * size * 1.05, w * 0.92)); });
const KIND = { zib: [Zib, ZX, 1.0], gumpo: [Gumpo, GX, 0.88], bobble: [Bobble, BX, 0.92], peep: [Peep, PX, 0.7], munch: [Munch, MX, 0.64] };

// Tangan menggenggam buat Bobble: telapak, tiga jari melingkar, jempol menutup dari sisi lain. Lubang genggam sejajar sumbu x, di z negatif.
export function curlHand(mat0, side, r = 0.03, k = 1) { const g = new THREE.Group(), cap = (a, b, w) => { const d = new V3().subVectors(b, a), m = new THREE.Mesh(new THREE.CapsuleGeometry(w, d.length(), 5, 10), mat0); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); m.castShadow = true; addInk(m, inkThin); g.add(m); }; const pm = put(g, new THREE.SphereGeometry(1, 20, 14).scale(0.05, 0.058, 0.03), mat0, [0, -0.04, 0], [0, 0, 0], inkThin); pm.scale.setScalar(k); const q = r + 0.012; for (let i = 0; i < 3; i++) { const x = (-0.034 + i * 0.034) * k, c = new V3(x, -0.07, -q), P = [0.2, 1.25, 2.3, 3.3].map((a) => new V3(x, c.y - Math.sin(a) * q * 1.05, c.z + Math.cos(a) * q * 1.05)); P[0].set(x, -0.07, 0.0); for (let j = 0; j < 3; j++) cap(P[j], P[j + 1], 0.0165 * k); } cap(new V3(side * -0.05 * k, -0.03, -0.01), new V3(side * -0.045 * k, -0.045, -q * 1.5), 0.0165 * k); cap(new V3(side * -0.045 * k, -0.045, -q * 1.5), new V3(side * -0.012 * k, -0.06, -q * 2.15), 0.0165 * k); return g; }
export const isi = (who, list) => { // Ganti isi perut bawaan.
  who.items.forEach((it) => (it.g.visible = false)); who.items = list.map(([o, p, rz, s, ph = 1]) => { const g = new THREE.Group(); o.scale.setScalar(s); g.add(o); who.rig.add(g); return { g, o, p, rz, ph, s: 1 }; }); return who.items; };
export function episode(renderer, { data, tail = 0.7, cast, sets, setup }) {
  const DUR = data.dur + tail, scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a0f18');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
  const hemi = new THREE.HemisphereLight('#fff0e0', '#54407a', 0.85), key = new THREE.DirectionalLight('#ffe9c8', 2.1), rim = new THREE.DirectionalLight('#ff9a4a', 1.4); scene.add(hemi, key, key.target, rim, rim.target);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.03; key.shadow.radius = 5; Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 5, bottom: -4, near: 1, far: 26 });
  const SET = {}; for (const k in sets) { SET[k] = sets[k](); scene.add(SET[k]); } const cam = new THREE.PerspectiveCamera(30, 9 / 16, 0.05, 80);
  const A = {};
  for (const [name, kind, s] of cast) {
    const [C, EX, s0] = KIND[kind], who = new C(), g = new THREE.Group(); g.add(who.root); scene.add(g);
    for (const e of who.eyes) { const m = e.ball?.material; if (m?.onBeforeCompile) m.customProgramCacheKey = () => 'eye-' + kind; }
    const a = (A[name] = { who, g, EX, kind, s: s ?? s0, cfg: null }), base = who.target.bind(who);
    who.target = () => {
      const T = base(), o = a.cfg, q = o.expr ? (typeof o.expr === 'function' ? o.expr(now.u, now.t) : o.expr) : who.expr; const E = EX[q];
      T.eyes = E.eyes.map((e) => ({ ...e })); T.mouth = { ...E.mouth }; T.shake = E.shake; if (E.tongue) T.tongue = structuredClone(E.tongue);
      T.pose = structuredClone(T.pose); T.pose.yaw = 0; if (o.mod) o.mod(T, now.u, now.t); return T;
    };
  }
  const now = { t: 0, u: 0 }, env = (t) => { const f = t * 30, i = Math.floor(f); return lerp(data.env[i] || 0, data.env[i + 1] || 0, f - i); };
  // Gerak bibir Zib ikut volume narasi.
  const say = (f) => (T, u, t) => { const e = env(t + 0.03), m = T.mouth, j = 0.5 + 0.5 * Math.sin(t * 23); if (f) f(T, u, t); const k = Math.min(1, e * 1.15); m.up = lerp(Math.min(m.up, 0.03), 0.05 + 0.03 * j, k); m.dn = lerp(Math.min(m.dn, 0.03), 0.12 + 0.06 * j, k); m.w *= lerp(1, 0.9 + 0.2 * (1 - j), k); m.teeth = Math.max(m.teeth, k); m.teethLow = Math.max(m.teethLow, k * 0.8); m.tongue = Math.max(m.tongue || 0, 0.4 * k); m.lick = (m.lick || 0) * (1 - k); };
  const props = [], add = (o) => { scene.add(o); props.push(o); return o; }, many = (n, f) => Array.from({ length: n }, (_, i) => add(f(i)));
  const H = {
    add, many, env, say, A, scene, SET, hemi, key, rim, cam, now,
    hand(T, i, x, y, z, r = [0, 0, 0.42, 0]) { T.pose.hands[i] = [x, y, z, ...r]; },
    // Pergelangan ke titik dunia.
    reach(name, T, i, w, r = [0, 0, 0.42, 0]) { const a = A[name]; a.g.updateMatrixWorld(true); const p = (a.who.rig || a.who.root).worldToLocal(w.clone()); T.pose.hands[i] = [p.x, p.y, p.z, ...r]; },
    look(T, x, y) { T.eyes = T.eyes.map((e) => (e.look ? { ...e, look: [x, y] } : { ...e, yaw: x, pitch: y })); },
    wrist: (name, i, off = [0, -0.14, 0.02]) => { const h = A[name].who.arms[i].hand; h.updateWorldMatrix(true, false); return h.localToWorld(new V3(...off)); },
    // Tempel barang ke telapak Zib: sumbu x tangan = poros genggaman. off dalam ruang tangan.
    hold(name, i, o, off = [0, -0.15, -0.045], rot = [0, 0, 0], sc = 1) { const h = name.isObject3D ? name : A[name].who.arms[i].hand; h.updateWorldMatrix(true, false); const m = new THREE.Matrix4().compose(new V3(...off), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new V3(1, 1, 1)).premultiply(h.matrixWorld), p = new V3(), q = new THREE.Quaternion(), ss = new V3(); m.decompose(p, q, ss); o.visible = true; o.position.copy(p); o.quaternion.copy(q); Array.isArray(sc) ? o.scale.set(...sc) : o.scale.setScalar(sc); return o; },
    // Tangan Zib mengunci ke batang: P titik genggam, U arah batang, D arah lengan bawah (dunia). Jari melingkar di sisi kamera.
    kunciZib(name, i, P, U, D, len = 0.44, depan = true) { const w = A[name].who, a = w.arms[i], par = a.hand.parent; A[name].g.updateMatrixWorld(true); const inv = par.matrixWorld.clone().invert(), p = P.clone().applyMatrix4(inv), u = U.clone().transformDirection(inv), d = D.clone().transformDirection(inv); d.addScaledVector(u, -d.dot(u)).normalize(); const Y = d.clone().negate(), X = u.clone(), Z = new V3().crossVectors(X, Y), zc = Z.clone().transformDirection(par.matrixWorld).z; if (depan ? zc > 0 : zc < 0) { X.negate(); Z.negate(); }
      a.W.copy(p).addScaledVector(Y, 0.13).addScaledVector(Z, 0.065); a.E.copy(a.W).addScaledVector(d, -len); const cl = (x, l, h) => Math.min(h, Math.max(l, x)), lp = (q, r, x) => q + (r - q) * x;
      w.along(a.skin, a.S, a.E, a.W, 0.62, 1, (v) => lp(0.066, 0.046, (v - 0.62) / 0.38), 0.2); w.along(a.sleeve, a.S, a.E, a.W, 0, 0.87, (v) => lp(0.15, 0.13, Math.min(1, v * 2.2)) * Math.sqrt(cl(v / 0.16 + 0.12, 0, 1)) + 0.03 * cl((v - 0.5) / 0.35, 0, 1), 0.2); w.along(a.cuff, a.S, a.E, a.W, 0.75, 0.9, (v, q) => 0.166 + 0.014 * Math.sin(q * Math.PI) - (q === 0 || q === 1 ? 0.012 : 0), 0.2);
      a.hand.position.copy(a.W); a.hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); a.hand.updateMatrixWorld(true); },
    // Tangan Bobble mengunci ke batang: P titik di batang, U arah batang, O sisi telapak, D arah datangnya lengan. g = grup jari melingkar, q = jari-jari lubang.
    kunci(name, i, g, q, P, U, O, D) { const B = A[name].who, arm = B.arms[i]; A[name].g.updateMatrixWorld(true); const rq = new THREE.Quaternion(), rs = new V3(), rp = new V3(); B.root.matrixWorld.decompose(rp, rq, rs); const X = U.clone().normalize(), Z = O.clone().addScaledVector(X, -O.dot(X)).normalize(), Y = new V3().crossVectors(Z, X); if (Y.dot(D) > 0) { X.negate(); Y.negate(); } const qw = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), W = P.clone().sub(new V3(0, -0.07, -(q + 0.012)).multiplyScalar(rs.x).applyQuaternion(qw)); const b = B.root.worldToLocal(W), a = new V3(arm.side * 0.125, 0.6, 0).applyMatrix4(B.torso.matrix), m = new V3().addVectors(a, b).multiplyScalar(0.5).add(new V3(arm.side * 0.07, -0.1, -0.02)), d = Y.clone().negate().applyQuaternion(rq.clone().invert()); b.addScaledVector(d, 0.0); B.limb(arm.tube, a, m.addScaledVector(d, -0.03), b, 0.042, 0.03); arm.hand.position.copy(b); arm.hand.quaternion.copy(rq.clone().invert().multiply(qw)); arm.hand.children.forEach((c) => (c.visible = c === g)); arm.hand.updateMatrixWorld(true); },
    // Tangan Zib menjepit lembaran: wajah kertas menghadap n, jari ke arah f di belakang kertas, jempol di depan. Balikin titik jepit di dunia.
    jepitZib(name, i, f, n = new V3(0, 0, 1), { J = [1.2, -0.7, 0.2], F = [-0.04, -0.06], tb = 1.8, off = [0, -0.17, -0.06] } = {}) { const a = A[name].who.arms[i], h = a.hand, Y = f.clone().normalize().negate(), Z = n.clone().negate(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); const X = new V3().crossVectors(Y, Z), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); h.parent.updateWorldMatrix(true, false); h.quaternion.copy(h.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); a.thumb.a.scale.setScalar(tb); H.jari(name, i, [0, 1, 2, 3].map(() => F), J); h.updateMatrixWorld(true); return h.localToWorld(new V3(...off)); },
    // Atur ruas jari satu-satu supaya pas di permukaan barang. F = [[pangkal, ujung] x4], J = [pangkal, ujung, putar] jempol.
    jari(name, i, F, J) { const a = A[name].who.arms[i]; a.fingers.forEach((g, j) => { g.a.rotation.x = F[j][0]; g.b.rotation.x = F[j][1]; }); if (J) { a.thumb.a.rotation.x = J[0]; a.thumb.b.rotation.x = J[1]; if (J[2] !== undefined) a.thumb.a.rotation.z = J[2]; } },
    burst(list, at, t0, t, { spd = 1.5, up = 2, life = 1, seed = 1, floor = 0.03, s = 1, dir = [0, 0, 0] } = {}) { const a = t - t0; list.forEach((o, i) => { const r = dice(i * 3 + seed), L = life * (0.6 + 0.5 * r()); if (a < 0 || a > L) return; const an = r() * TAU, v = spd * (0.4 + r() * 0.8); place(o, [at.x + (Math.cos(an) * v + dir[0]) * a, Math.max(floor, at.y + (up * (0.4 + r() * 0.8) + dir[1]) * a - 4.2 * a * a), at.z + (Math.sin(an) * v * 0.8 + dir[2]) * a], [a * 7, a * 5, 0], s * (0.5 + r()) * Math.min(1, (L - a) * 6)); }); },
    chain(n, m, rad) { const t = new Tube(n, 14, m); t.mesh.castShadow = true; addInk(t.mesh, inkThin); add(t.mesh); t.along = (pts, w = () => 1) => { t.mesh.visible = true; const c = new THREE.CatmullRomCurve3(pts), N = new V3(0.3, 0.2, 1), B = new V3(), T = new V3(), p = new V3(); for (let i = 0; i < n; i++) { const u = i / (n - 1); c.getPoint(u, p); c.getTangent(u, T).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); const q = Math.min(1, Math.sqrt(Math.max(0, Math.min(u, 1 - u) * n * 0.5)) + 0.02); t.ring(i, p, N, B, rad * w(u) * q + 0.0004); } t.done(); }; return t; },
  };
  const E = setup(H), shots = E.shots, v = new V3(), val = (x, u, t) => (typeof x === 'function' ? x(u, t) : x);
  let cur = -1;
  const idx = (t) => { let i = 0; while (i < shots.length - 1 && shots[i + 1][0] <= t + 1e-6) i++; return i; };
  const step = (h) => { now.t += h; const c0 = cur; tick(h); if (cur !== c0) for (let k = 0; k < 14; k++) tick(1 / 60); };
  const tick = (h) => {
    const i = idx(now.t), [t0, S] = shots[i]; now.u = Math.max(0, now.t - t0);
    if (i !== cur) { cur = i; for (const k in A) { const a = A[k]; a.who.reset(); a.who.t = k.length * 1.7 + i * 0.37; a.cfg = S[k] || null; a.g.visible = !!a.cfg; if (a.who.vel) a.who.lastVy = 0; } for (const k in SET) SET[k].visible = k === S.set; scene.background.set(SET[S.set].userData.bg || '#1a0f18'); scene.fog = SET[S.set].userData.fog || null; if (S.start) S.start(); }
    for (const o of props) o.visible = false;
    if (E.pre) E.pre(now.t, now.u, S);
    for (const k in A) { const a = A[k], o = a.cfg; if (!o) continue; const p = val(o.at || [0, 0, 0], now.u, now.t), r = val(o.rot || [0, 0, 0], now.u, now.t), s = val(o.s ?? 1, now.u, now.t) ; a.g.position.set(...p); a.g.rotation.set(r[0], r[1] + (val(o.yaw || 0, now.u, now.t)), r[2], 'YXZ'); Array.isArray(s) ? a.g.scale.set(s[0] * a.s, s[1] * a.s, s[2] * a.s) : a.g.scale.setScalar(a.s * s); a.g.updateMatrixWorld(true); a.who.update(h); a.g.updateMatrixWorld(true); }
    if (S.run) S.run(now.u, now.t);
  };
  const finish = () => {
    const S = shots[cur][1], { u, t } = now, c = S.cam, L = val(c.look, u, t), d = val(c.d, u, t), hh = val(c.h, u, t), y = val(c.yaw || 0, u, t), p = val(c.pitch ?? 0.06, u, t), sh = val(c.shake || 0, u, t);
    cam.position.set(L[0] + Math.sin(y) * Math.cos(p) * d, L[1] + Math.sin(p) * d, L[2] + Math.cos(y) * Math.cos(p) * d); cam.position.x += Math.sin(t * 91) * sh; cam.position.y += Math.sin(t * 117 + 1) * sh; cam.fov = (2 * Math.atan(hh / 2 / d) * 180) / Math.PI; cam.lookAt(v.set(...L)); cam.rotateZ(val(c.roll || 0, u, t) + Math.sin(t * 73) * sh * 0.25);
    const Q = { hemi: 0.85, key: 2.1, rim: 1.4, hc: '#fff0e0', kc: '#ffe9c8', rc: '#ff9a4a', env: 0.42, ...(SET[S.set].userData.light || 0), ...(E.light ? E.light(t, u, S) : 0), ...(S.light ? val(S.light, u, t) : 0) }; hemi.intensity = Q.hemi; key.intensity = Q.key; rim.intensity = Q.rim; hemi.color.set(Q.hc); key.color.set(Q.kc); rim.color.set(Q.rc); scene.environmentIntensity = Q.env;
    key.target.position.set(L[0], 0.7, L[2]); rim.target.position.copy(key.target.position); key.position.set(L[0] + (Q.kx ?? -3.6), Q.ky ?? 7.4, L[2] + (Q.kz ?? 6)); rim.position.set(L[0] + 5, 3.6, L[2] - 2.2);
  };
  return { scene, cam, DUR, FPS, step, finish, now, shots, startOf: (t) => shots[idx(t)][0] , jump(t) { now.t = t; cur = -1; } };
}
