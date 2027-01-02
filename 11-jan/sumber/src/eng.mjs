// Mesin episode: potongan shot, aktor, kamera, lampu. Semua dihitung ulang dari awal shot, jadi render bisa dipecah.
import { THREE, V3, lerp, clamp, rng, TAU, inkMaterial, addInk, Tube, roundBox, ease } from './geo.mjs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { canvasTex } from './gl.mjs';
import { buildRoom } from './room.mjs';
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
export function put(parent, geo, m, p = [0, 0, 0], r = [0, 0, 0], line = ink) { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; if (line) addInk(o, line); parent.add(o); return o; }
export const grp = (f) => { const g = new THREE.Group(); f(g); return g; };
export const cyl = (a, b, h, n = 36) => new THREE.CylinderGeometry(a, b, h, n);
export const sph = (r, a = 28, b = 20) => new THREE.SphereGeometry(r, a, b);
export const place = (o, p, r = [0, 0, 0], s = 1) => { o.visible = true; o.position.set(...p); o.rotation.set(...r); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; };
export const dice = (i) => { let h = Math.imul(Math.floor(i) + 1, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); const r = rng(((h ^ (h >>> 16)) >>> 0) % 2147483645 + 1); r(); return r; };
export const card = (w, h, draw) => { const c = createCanvas(w, h); draw(c.getContext('2d')); return canvasTex(c); };
export const words = (lines, bg, fg, w = 512, h = 256, size = 90) => card(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${size}px Big`; const L = lines.split('|'); L.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * size * 1.05, w * 0.92)); });
const KIND = { zib: [Zib, ZX, 1.0], gumpo: [Gumpo, GX, 0.88], bobble: [Bobble, BX, 0.92], peep: [Peep, PX, 0.7], munch: [Munch, MX, 0.64] };

export function episode(renderer, { data, tail = 0.7, cast, setup }) {
  const DUR = data.dur + tail, scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a0f18');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
  const hemi = new THREE.HemisphereLight('#fff0e0', '#54407a', 0.85), key = new THREE.DirectionalLight('#ffe9c8', 2.1), rim = new THREE.DirectionalLight('#ff9a4a', 1.4); scene.add(hemi, key, key.target, rim, rim.target);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.03; key.shadow.radius = 5; Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 5, bottom: -4, near: 1, far: 26 });
  const { room, walls } = buildRoom(scene), cam = new THREE.PerspectiveCamera(30, 9 / 16, 0.05, 80);
  // Latar: dinding mana yang ada di belakang pemain.
  const BG = { win: [0, [0, 0, 4.1]], sofa: [Math.PI, [0, 0, 3.6]], door: [-Math.PI / 2, [0, 0, 2.4]], shelf: [Math.PI / 2, [0, 0, 2.4]] }, HID = { win: 'zp', sofa: 'zn', door: 'xp', shelf: 'xn' };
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
    add, many, env, say, A, scene, walls, room, hemi, key, rim, cam, now,
    hand(T, i, x, y, z, r = [0, 0, 0.42, 0]) { T.pose.hands[i] = [x, y, z, ...r]; },
    // Pergelangan ke titik dunia.
    reach(name, T, i, w, r = [0, 0, 0.42, 0]) { const a = A[name]; a.g.updateMatrixWorld(true); const p = (a.who.rig || a.who.root).worldToLocal(w.clone()); T.pose.hands[i] = [p.x, p.y, p.z, ...r]; },
    look(T, x, y) { T.eyes = T.eyes.map((e) => (e.look ? { ...e, look: [x, y] } : { ...e, yaw: x, pitch: y })); },
    wrist: (name, i, off = [0, -0.14, 0.02]) => { const h = A[name].who.arms[i].hand; h.updateWorldMatrix(true, false); return h.localToWorld(new V3(...off)); },
    burst(list, at, t0, t, { spd = 1.5, up = 2, life = 1, seed = 1, floor = 0.03, s = 1, dir = [0, 0, 0] } = {}) { const a = t - t0; list.forEach((o, i) => { const r = dice(i * 3 + seed), L = life * (0.6 + 0.5 * r()); if (a < 0 || a > L) return; const an = r() * TAU, v = spd * (0.4 + r() * 0.8); place(o, [at.x + (Math.cos(an) * v + dir[0]) * a, Math.max(floor, at.y + (up * (0.4 + r() * 0.8) + dir[1]) * a - 4.2 * a * a), at.z + (Math.sin(an) * v * 0.8 + dir[2]) * a], [a * 7, a * 5, 0], s * (0.5 + r()) * Math.min(1, (L - a) * 6)); }); },
    chain(n, m, rad) { const t = new Tube(n, 14, m); t.mesh.castShadow = true; addInk(t.mesh, inkThin); add(t.mesh); t.along = (pts, w = () => 1) => { t.mesh.visible = true; const c = new THREE.CatmullRomCurve3(pts), N = new V3(0.3, 0.2, 1), B = new V3(), T = new V3(), p = new V3(); for (let i = 0; i < n; i++) { const u = i / (n - 1); c.getPoint(u, p); c.getTangent(u, T).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); const q = Math.min(1, Math.sqrt(Math.max(0, Math.min(u, 1 - u) * n * 0.5)) + 0.02); t.ring(i, p, N, B, rad * w(u) * q + 0.0004); } t.done(); }; return t; },
  };
  const E = setup(H), shots = E.shots, v = new V3(), val = (x, u, t) => (typeof x === 'function' ? x(u, t) : x);
  let cur = -1;
  const idx = (t) => { let i = 0; while (i < shots.length - 1 && shots[i + 1][0] <= t + 1e-6) i++; return i; };
  const step = (h) => { now.t += h; const c0 = cur; tick(h); if (cur !== c0) for (let k = 0; k < 14; k++) tick(1 / 60); };
  const tick = (h) => {
    const i = idx(now.t), [t0, S] = shots[i]; now.u = Math.max(0, now.t - t0);
    if (i !== cur) { cur = i; for (const k in A) { const a = A[k]; a.who.reset(); a.who.t = k.length * 1.7 + i * 0.37; a.cfg = S[k] || null; a.g.visible = !!a.cfg; if (a.who.vel) a.who.lastVy = 0; } const [ry, p] = BG[S.bg || 'sofa']; room.rotation.y = ry; room.position.set(...p); if (S.room) room.position.add(v.set(...S.room)); for (const k in walls) walls[k].visible = k !== HID[S.bg || 'sofa'] && !(S.hide || []).includes(k); if (S.start) S.start(); }
    for (const o of props) o.visible = false;
    if (E.pre) E.pre(now.t, now.u, S);
    for (const k in A) { const a = A[k], o = a.cfg; if (!o) continue; const p = val(o.at || [0, 0, 0], now.u, now.t), r = val(o.rot || [0, 0, 0], now.u, now.t), s = val(o.s ?? 1, now.u, now.t) ; a.g.position.set(...p); a.g.rotation.set(r[0], r[1] + (val(o.yaw || 0, now.u, now.t)), r[2], 'YXZ'); Array.isArray(s) ? a.g.scale.set(s[0] * a.s, s[1] * a.s, s[2] * a.s) : a.g.scale.setScalar(a.s * s); a.g.updateMatrixWorld(true); a.who.update(h); a.g.updateMatrixWorld(true); }
    if (S.run) S.run(now.u, now.t);
  };
  const finish = () => {
    const S = shots[cur][1], { u, t } = now, c = S.cam, L = val(c.look, u, t), d = val(c.d, u, t), hh = val(c.h, u, t), y = val(c.yaw || 0, u, t), p = val(c.pitch ?? 0.06, u, t), sh = val(c.shake || 0, u, t);
    cam.position.set(L[0] + Math.sin(y) * Math.cos(p) * d, L[1] + Math.sin(p) * d, L[2] + Math.cos(y) * Math.cos(p) * d); cam.position.x += Math.sin(t * 91) * sh; cam.position.y += Math.sin(t * 117 + 1) * sh; cam.fov = (2 * Math.atan(hh / 2 / d) * 180) / Math.PI; cam.lookAt(v.set(...L)); cam.rotateZ(val(c.roll || 0, u, t) + Math.sin(t * 73) * sh * 0.25);
    const Q = { hemi: 0.85, key: 2.1, rim: 1.4, hc: '#fff0e0', kc: '#ffe9c8', rc: '#ff9a4a', env: 0.42, ...(E.light ? E.light(t, u, S) : 0), ...(S.light ? val(S.light, u, t) : 0) }; hemi.intensity = Q.hemi; key.intensity = Q.key; rim.intensity = Q.rim; hemi.color.set(Q.hc); key.color.set(Q.kc); rim.color.set(Q.rc); scene.environmentIntensity = Q.env;
    key.target.position.set(L[0], 0.7, L[2]); rim.target.position.copy(key.target.position); key.position.set(L[0] - 3.6, 7.4, L[2] + 6); rim.position.set(L[0] + 5, 3.6, L[2] - 2.2);
  };
  return { scene, cam, DUR, FPS, step, finish, now, shots, startOf: (t) => shots[idx(t)][0] , jump(t) { now.t = t; cur = -1; } };
}
