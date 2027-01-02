// Gumpo vs Peep: rebutan potongan pizza terakhir. Durasi 24 detik, loop.
import { THREE, V3, lerp, clamp, rng, TAU, ell, smin, skinProps, inkMaterial, Tube, addInk, nets, splatGeo, bend, spring, ease } from './geo.mjs';
import { buildRoom, buildPizza, buildHairball } from './room.mjs';
import { Gumpo, EXPRESSIONS as GE, POSES as GP } from '../../repo/gumpo/src/gumpo.js';
import { Peep, EXPRESSIONS as PE, POSES as PP } from '../../repo/peep/src/peep.js';
import { RoomEnvironment } from '../../repo/shared/vendor/RoomEnvironment.js';
export const DUR = 24, FPS = 30;

export function createShow(renderer) {
  const scene = new THREE.Scene(), R = rng(99);
  scene.background = new THREE.Color('#1a0f18');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.4;
  const hemi = new THREE.HemisphereLight('#fff0e0', '#54407a', 0.7); scene.add(hemi);
  const key = new THREE.DirectionalLight('#ffe9c8', 2.1), rim = new THREE.DirectionalLight('#ff9a4a', 1.5); scene.add(key, key.target, rim, rim.target);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.03; key.shadow.radius = 5; Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -4, near: 1, far: 24 });
  const { walls } = buildRoom(scene), pizza = buildPizza(), hair = buildHairball(); scene.add(pizza, hair);

  // ---------- Pemain ----------
  const g = new Gumpo(), p = new Peep(), gh = new THREE.Group(), ph = new THREE.Group();
  gh.position.set(0, 0.014, 3); gh.rotation.y = Math.PI; gh.add(g.root); ph.position.z = -3; ph.add(p.root); scene.add(gh, ph);
  // Mata dua karakter memakai rumus warna beda; tanpa kunci ini shadernya ketuker.
  for (const e of g.eyes) e.ball.material.customProgramCacheKey = () => 'eyeG';
  for (const e of p.eyes) e.ball.material.customProgramCacheKey = () => 'eyeP';
  const GZ = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, sy: 1, rb: 1, rt: 1, rip: 0.012, wx: 0, wz: 0, trail: 0, finger: 0, vomit: 0 };
  const leg = () => [{ pitch: 0, lift: 0, side: 0, fwd: 0 }, { pitch: 0, lift: 0, side: 0, fwd: 0 }];
  const PZ = { y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, sx: 1, sy: 1, puddle: 0, legScale: 1, legs: leg(), eyes: null };
  const gp = { ...GZ }, pp = { ...PZ }, pk = { pitch: spring(0, 160, 10), sy: spring(0, 200, 10), y: spring(0, 200, 14) };
  GP.ctl = { label: '', run: (t) => ({ ...gp, sy: gp.sy + Math.sin(t * 2.1) * 0.02, wx: gp.wx + Math.sin(t * 0.9) * 0.02 }) };
  PP.ctl = { label: '', run: (t) => ({ ...pp, legs: pp.legs, pitch: pp.pitch + pk.pitch.x, y: pp.y + pk.y.x, sy: pp.sy * (1 + pk.sy.x) + Math.sin(t * 2.3) * 0.014, sx: pp.sx * (1 - pk.sy.x * 0.5) }) };
  const mix = (E, n, o = {}) => ({ label: '', shake: o.shake ?? E[n].shake, eyes: E[n].eyes.map((q, i) => ({ ...q, ...(o.all || {}), ...((o.eyes || [])[i] || {}) })), mouth: { ...E[n].mouth, ...(o.mouth || {}) } });
  const gx = (n, o) => { GE.ctl = mix(GE, n, o); }, px = (n, o) => { PE.ctl = mix(PE, n, o); };
  gx('neutral'); px('neutral'); g.setPose('ctl'); p.setPose('ctl'); g.expr = p.expr = 'ctl';

  const warts = []; p.body.children.forEach((m, i) => { if (m.material?.color && m.material.color.getHexString() === 'f0489a') { const rm = p.body.children[i + 1]; warts.push({ m, rm, s0: m.scale.clone(), r0: rm.scale.clone(), s: spring(1, 260, 14) }); } });

  // ---------- Bahan dan cipratan ----------
  const goo = (c, o) => new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: c, roughness: 0.28, clearcoat: 1, ...o });
  const MAT = { g: goo('#8fd12c'), p: goo('#f0489a'), b: goo('#2aa9da'), w: goo('#e6f2c4') }, INK = { g: '#1f3a18', p: '#6a1650', b: '#14304d', w: '#5a6a3a' };
  const ball = new THREE.SphereGeometry(1, 24, 18), blobG = new THREE.SphereGeometry(1, 40, 28), splats = [3, 8, 15, 23].map(splatGeo);
  const N = 700, drops = {};
  for (const k in MAT) { const a = new THREE.InstancedMesh(ball, MAT[k], N), b = new THREE.InstancedMesh(new THREE.SphereGeometry(1.2, 20, 14), new THREE.MeshBasicMaterial({ color: INK[k], side: THREE.BackSide }), N); b.instanceMatrix = a.instanceMatrix; a.frustumCulled = b.frustumCulled = false; a.castShadow = true; a.count = b.count = 0; scene.add(a, b); drops[k] = { a, b, L: [] }; }
  const burst = (k, pos, n, dir, sp, size = 0.05, spread = 1) => { for (let i = 0; i < n; i++) { const v = new V3(R() - 0.5, R() - 0.35, R() - 0.5).normalize().multiplyScalar(spread * (0.4 + R() * 0.9)).add(dir).multiplyScalar(sp * (0.5 + R() * 0.8)); drops[k].L.push({ p: pos.clone(), v, r: size * (0.35 + R() * R() * 1.5), f: 0 }); } };
  const decals = [];
  // Cipratan nempel di dinding atau lantai.
  const wallSplat = (k, pos, n, s) => {
    const o = new THREE.Group(), geo = splats[Math.floor(R() * 4)], m = new THREE.Mesh(geo, MAT[k]); m.receiveShadow = true; addInk(m, inkMaterial(0.02, INK[k])); o.add(m); m.rotation.y = R() * TAU;
    o.position.copy(pos); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), n); scene.add(o);
    const dr = []; if (Math.abs(n.y) < 0.5) for (let i = 0; i < 4; i++) { const c = new THREE.Group(), L = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1, 10).translate(0, -0.5, 0), MAT[k]), b = new THREE.Mesh(ball, MAT[k]); addInk(L, inkMaterial(0.01, INK[k])); b.scale.set(0.05, 0.065, 0.05); c.add(L, b); c.position.copy(pos).addScaledVector(n, 0.03); const side = new V3(0, 1, 0).cross(n); c.position.addScaledVector(side, (R() - 0.5) * s * 0.9); c.position.y -= s * 0.25; scene.add(c); dr.push({ L, b, len: 0.3 + R() * 1.1, sp: 0.5 + R() }); }
    decals.push({ o, s, t0: T, dr });
  };
  const rc = new THREE.Raycaster(), probe = new THREE.Mesh(p.bodyMesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const peepSplat = (k, x, y, s) => { rc.set(new V3(x, y, 3), new V3(0, 0, -1)); const h = rc.intersectObject(probe)[0]; if (!h) return; const m = new THREE.Mesh(bend(splats[Math.floor(R() * 4)], 0.72 / s), MAT[k]); addInk(m, inkMaterial(0.03, INK[k])); m.position.copy(h.point).addScaledVector(h.face.normal, -0.01); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), h.face.normal.clone().setY(h.face.normal.y * 0.5).normalize()); p.body.add(m); decals.push({ o: m, s, t0: T, dr: [] }); };
  const eyeSplat = (i, seed) => { // lendir nutupin bola mata
    const r = p.eyes[i].def.r, geo = bend(splatGeo(seed), 0.72);
    const m = new THREE.Mesh(geo, MAT.g); m.scale.setScalar(r * 1.35); m.position.z = r * 1.0; addInk(m, inkMaterial(0.04, INK.g)); m.rotation.set(Math.PI / 2, 0, 0); const o = new THREE.Group(); o.add(m); o.rotation.set(-0.12, 0.1, 0.4); p.eyes[i].g.add(o); decals.push({ o, s: 1, t0: T, dr: [] });
  };

  // ---------- Tangan pistol Gumpo ----------
  const arm = { ext: spring(0, 130, 9), rec: spring(0, 260, 15), droop: spring(0, 90, 7), cock: spring(0, 300, 16), up: 0, bulge: -1, big: spring(1, 160, 10), pos: new V3(), tip: new V3(), dir: new V3(0, 0, 1), on: false, H: new V3(1.02, 0.98, 1.3) };
  const inkA = inkMaterial(0.014, INK.g);
  const fist = new THREE.Mesh(nets((x, y, z) => { let d = ell(x, y, z, 0, -0.05, -0.02, 0.135, 0.2, 0.17); for (let k = 0; k < 3; k++) d = smin(d, ell(x, y, z, -0.01, 0.01 - k * 0.095, 0.14 - k * 0.012, 0.135, 0.052, 0.075), 0.022); return smin(d, ell(x, y, z, 0, -0.02, -0.17, 0.11, 0.12, 0.1), 0.1); }, [-0.3, -0.4, -0.4], [0.3, 0.3, 0.35], 56), g.flat); fist.castShadow = true; addInk(fist, inkA);
  const mk = (n) => { const t = new Tube(n, 16, g.flat); t.mesh.castShadow = true; addInk(t.mesh, inkA); return t; };
  const aT = mk(40), iT = mk(26), tT = mk(18), hand = new THREE.Group(); hand.add(fist, iT.mesh, tT.mesh); g.root.add(aT.mesh, hand);
  const sweep = (tube, f, rad) => { const n = tube.rings, NN = new V3(1, 0, 0), B = new V3(), t = new V3(), a = new V3(), b = new V3(), c = new V3(); for (let i = 0; i < n; i++) { const u = i / (n - 1); f(u, c); t.subVectors(f(Math.min(1, u + 0.02), a), f(Math.max(0, u - 0.02), b)).normalize(); NN.addScaledVector(t, -NN.dot(t)).normalize(); B.crossVectors(t, NN); tube.ring(i, c, NN, B, rad(u) + 0.0005, (rad(Math.min(1, u + 0.01)) - rad(Math.max(0, u - 0.01))) / 0.01, t); } tube.done(); };
  const cap = (u, e = 0.14) => (u > 1 - e ? Math.sqrt(Math.max(0, 1 - ((u - 1 + e) / e) ** 2)) : 1);
  const armUpdate = (t) => {
    const e = arm.ext.x; arm.on = e > 0.03; aT.mesh.visible = hand.visible = arm.on; if (!arm.on) return;
    const P0 = g.D(0.72, 0.86, 0.2, new V3()), H = arm.H.clone(); H.x += Math.sin(t * 2.2) * 0.02; H.y += Math.sin(t * 2.9) * 0.025 - arm.droop.x * 0.1; H.z -= arm.rec.x * 0.3; H.y += arm.rec.x * 0.12;
    const A = new V3().lerpVectors(P0, H, e); arm.pos.copy(A);
    hand.position.copy(A); hand.rotation.set(-arm.rec.x * 0.7 - arm.up * 1.2 + arm.droop.x * 0.25, arm.up * 1.25, 0, 'YXZ'); hand.scale.setScalar(1.3 * clamp(e, 0.02, 1.25) * arm.big.x);
    const back = new V3(0, 0, -1).applyEuler(hand.rotation), W = A.clone().addScaledVector(back, 0.2 * e), c1 = P0.clone().add(new V3(0.5 * e, 0.05, 0.12)), c2 = W.clone().addScaledVector(back, 0.45 * e).add(new V3(0.1, -0.1, 0));
    sweep(aT, (u, o) => { const w = 1 - u; return o.set(0, 0, 0).addScaledVector(P0, w * w * w).addScaledVector(c1, 3 * w * w * u).addScaledVector(c2, 3 * w * u * u).addScaledVector(W, u * u * u); },
      (u) => (0.125 + 0.2 * Math.pow(1 - u, 6) + 0.014 * Math.sin(u * 15 - t * 7) + 0.17 * Math.exp(-(((u - arm.bulge) / 0.12) ** 2))) * clamp(e * 1.3, 0, 1));
    const dr = arm.droop.x, bu = (arm.bulge - 1.15) / 0.45, L = 0.44 * (1 + 0.12 * arm.rec.x), fp = (u, o) => { const a = -dr * 2.1 * u; return o.set(0, 0.1 + L * (Math.abs(dr) > 0.01 ? (Math.cos(dr * 2.1 * u) - 1) / (dr * 2.1) : 0), 0.04 + (Math.abs(dr) > 0.01 ? (L * Math.sin(-a)) / (dr * 2.1) : L * u)); };
    sweep(iT, fp, (u) => (0.072 - 0.012 * u + 0.014 * Math.exp(-(((u - 0.86) / 0.1) ** 2)) + 0.1 * Math.exp(-(((u - bu) / 0.22) ** 2)) + (arm.open || 0) * 0.05 * ease(0.5, 1, u)) * cap(u));
    const ck = arm.cock.x; sweep(tT, (u, o) => o.set(0.03, 0.06 + 0.25 * u, -0.03 - ck * 0.16 * u * u + (1 - ck) * 0.07 * u), (u) => (0.062 - 0.008 * u) * cap(u, 0.25));
    hand.updateWorldMatrix(true, false); fp(1, arm.tip).applyMatrix4(hand.matrixWorld); arm.dir.set(0, 0, 1).transformDirection(hand.matrixWorld);
  };

  // ---------- Bebek, lalat ----------
  const duckItem = g.items[0], duck = duckItem.g.clone(); scene.add(duck); duck.visible = false;
  const fly = new THREE.Group(), fm = g.items[2].g.clone(); fm.scale.setScalar(1); fm.position.set(0, 0, 0); fm.rotation.set(0, 0, 0); fly.add(fm); fly.scale.setScalar(2.3); scene.add(fly);
  const wings = fm.children.filter((m) => m.material.opacity === 0.6); const wr = wings.map((w) => w.rotation.clone());
  const speed = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0.55 }), 46); speed.frustumCulled = false; speed.visible = false; scene.add(speed); const spd = Array.from({ length: 46 }, () => [R(), R(), R(), R()]);
  const puffs = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ color: '#dfe8c0', transparent: true, opacity: 0, roughness: 1, depthWrite: false })); m.visible = false; scene.add(m); return { m, t0: -9, v: new V3(), s: 1 }; }); let pi = 0;
  const puff = (pos, v, s = 0.14) => { const q = puffs[pi++ % puffs.length]; q.t0 = T; q.p = pos.clone(); q.v = v.clone(); q.s = s; };

  // ---------- Tembakan ----------
  const shots = [], sfx = []; const S = (type, o = {}) => sfx.push({ t: +T.toFixed(3), type, ...o });
  const blob = (k, r) => { const o = new THREE.Group(), m = new THREE.Mesh(blobG, MAT[k]); m.castShadow = true; m.add(new THREE.Mesh(blobG, new THREE.MeshBasicMaterial({ color: INK[k], side: THREE.BackSide }))); m.children[0].scale.setScalar(1.09); o.add(m); for (let i = 1; i < 4; i++) { const d = new THREE.Mesh(ball, MAT[k]); d.scale.setScalar(0.42 / i); d.position.set(Math.sin(i * 2) * 0.16, Math.cos(i * 3) * 0.14, -1.1 - i * 0.62); o.add(d); } o.scale.setScalar(r); o.m = m; scene.add(o); return o; };
  const shoot = (k, from, to, d, hit, r, arc = 0.15) => shots.push({ k, a: from.clone(), b: to.clone(), t0: T, d, hit, arc, o: blob(k, r), r });
  let shake = 0; const PV = (x, y, z) => new V3(x, y, z - 3), GV = (x, y, z) => new V3(-x, y, 3 - z);
  const gFire = (to, d, hit) => { S('pew', { w: 'g' }); arm.rec.v += 15; arm.cock.x = 0; arm.cock.v = 0; g.vel.wz -= 1.6; g.vel.sy -= 0.5; burst('g', arm.tip, 9, arm.dir.clone().multiplyScalar(1.2), 2.2, 0.032); shoot('g', arm.tip, to, d, hit, 0.15); };
  const pFire = (i, to, d, hit) => { const w = warts[i], q = w.m.getWorldPosition(new V3()); S('pop', { w: 'p' }); w.s.x = 0; w.s.v = 0; w.s.to = 0; w.re = T + 0.55; burst('p', q, 10, new V3(0, 0.3, 0.9), 1.9, 0.034); burst('w', q, 5, new V3(0, 0.3, 0.9), 1.6, 0.03); pk.pitch.v -= 1.3; pk.sy.v -= 1.2; shoot('p', q, to, d, hit, 0.14); };
  const swell = (i, s = 2.3) => { warts[i].s.to = s; S('swell'); };
  let sl = 0; const SL = [[0.02, 0.36, 0.5], [-0.52, 0.4, 0.38], [0.5, 0.74, 0.34], [-0.45, 0.84, 0.34], [0.56, 0.34, 0.36], [-0.14, 0.7, 0.5]];
  const hitG = (x, y) => () => { S('splat', { w: 'g' }); const at = GV(x, y, 0.85); burst('p', at, 16, new V3(0, 0.3, -0.8), 2.4, 0.045); burst('g', at, 12, new V3(0, 0.3, -0.8), 2.2, 0.045); g.vel.wz -= 3.4; g.vel.sy -= 1.6; g.vel.rb += 1; shake += 0.5;
    const m = new THREE.Group(), s = new THREE.Mesh(ball, MAT.p); addInk(s, new THREE.MeshBasicMaterial({ color: INK.p, side: THREE.BackSide })).scale.setScalar(1.12); m.add(s); m.scale.setScalar(0.1); g.rig.add(m); g.items.push({ g: m, p: [x, y, 0.78], goal: SL[sl++ % SL.length], rz: 0, ph: x * 9, s: 0.095 + R() * 0.03 }); };
  const hitP = (x, y, s) => () => { S('splat', { w: 'p' }); burst('g', PV(x, y, 0.9), 22, new V3(0, 0.35, 0.8), 2.5, 0.05); peepSplat('g', x, y, s); pk.pitch.v -= 3; pk.sy.v -= 2; shake += 0.5; };
  const hitEye = (i) => () => { S('splat', { w: 'p', hi: 1 }); const e = p.eyes[i]; burst('g', e.p.clone().add(new V3(0, 0, -2.8)), 22, new V3(0, 0.3, 0.9), 2.4, 0.045); eyeSplat(i, 40 + i); e.v.z -= 17; e.v.y += 4; e.v.x -= 5; pk.pitch.v -= 1.6; shake += 0.6; };
  const hitW = (k, n, s) => (pos) => { S('splat', { w: 'w' }); wallSplat(k, pos, n, s); burst(k, pos, 14, n.clone(), 2.2, 0.045); };
  const nN = new V3(0, 0, 1), nP = new V3(0, 0, -1);

  // ---------- Naskah ----------
  let T = 0; const EV = []; const at = (t, f) => EV.push([t, f]);
  const half = (i) => ({ lid: [[7, 34], [5, 32], [5, 32], [7, 34]][i], look: [[0.12, -0.04], [0.06, -0.04], [-0.06, -0.04], [-0.12, -0.04]][i], roll: [-0.2, -0.16, 0.16, 0.2][i] });
  const sq = { lu: 9, ll: 24, roll: -0.16, yaw: 0, pitch: -0.02 }, gGrim = { shake: 0, eyes: [{ ...sq }, { ...sq, roll: 0.16 }], mouth: { curve: -0.06, up: 0.05, dn: 0.07, clench: 0.9, cy: 1.06, w: 0.36 } };
  at(0, () => { g.noBlink = p.noBlink = true; gx('neutral', { eyes: [{ yaw: 0, pitch: 0, lu: 64, ll: 60 }] }); px('neutral'); S('sting'); S('wind'); });
  at(0.42, () => { gx('neutral', gGrim); S('squeeze', { f: 1 }); });
  at(0.95, () => { gx('neutral', { ...gGrim, eyes: [{ ...sq, lu: 4, ll: 14, pupil: 0.11, iris: 0.33, blood: 1.1 }, { ...sq, roll: 0.16 }] }); S('squeeze', { f: 1.3 }); });
  const pe = [{}, {}, {}, {}]; [1.42, 1.72, 2.02, 2.3].forEach((t, i) => at(t, () => { pe[i] = half(i); px('neutral', { eyes: pe }); S('squeeze', { f: 1.5 + i * 0.25 }); }));
  at(2.7, () => { g.noBlink = p.noBlink = false; S('bell'); S('roll'); });
  at(5.1, () => { arm.ext.to = 1; S('grow'); gx('neutral', { ...gGrim, eyes: [{ ...sq, yaw: 0.35, pitch: -0.25, lu: 30 }, { ...sq, roll: 0.16, pitch: -0.3, lu: 30 }] }); });
  at(5.85, () => { arm.cock.to = 1; S('cock'); });
  at(6.0, () => gx('furious', { eyes: [{ yaw: 0, pitch: -0.05 }, { yaw: 0 }] }));
  at(6.45, () => { gFire(p.eyes[1].p.clone().add(new V3(0, 0, -2.8)), 0.55, hitEye(1)); arm.cock.to = 0; });
  at(7.05, () => px('terrified', { eyes: [{}, { look: [0.2, 0.2] }] }));
  at(7.35, () => { px('furious'); S('growl', { w: 'p' }); });
  at(7.45, () => swell(2)); at(7.95, () => pFire(2, GV(0.28, 0.72, 0.8), 0.5, hitG(0.28, 0.72)));
  at(8.5, () => gx('terrified', { eyes: [{ pitch: -0.45, yaw: 0.15 }, { pitch: -0.5, yaw: -0.3 }], mouth: { w: 0.24, up: 0.1, dn: 0.13, tongue: 0 } }));
  at(8.95, () => { gx('furious'); S('growl', { w: 'g' }); });
  at(9.35, () => { arm.cock.to = 1; S('cock'); });
  // Baku tembak
  const G = [[9.7, PV(-0.58, 0.95, 0.6), hitP(-0.58, 0.95, 0.3)], [10.0, new V3(1.7, 2.7, -6.95), hitW('g', nN, 0.75)], [10.25, PV(0.58, 0.48, 0.8), hitP(0.58, 0.48, 0.28)], [10.5, new V3(-3.3, 2.0, -6.95), hitW('g', nN, 0.8)], [10.72, null, hitEye(3)], [10.95, PV(0, 1.1, 0.6), hitP(0.1, 1.1, 0.27)], [11.2, new V3(1.7, 0.02, -0.9), hitW('g', new V3(0, 1, 0), 0.6)], [11.42, PV(-0.6, 0.6, 0.6), hitP(-0.62, 0.5, 0.27)]];
  for (const [t, to, h] of G) at(t, () => { gFire(to || p.eyes[3].p.clone().add(new V3(0, 0, -2.8)), 0.34, h); });
  [[9.85, 0, [-0.35, 0.85]], [10.15, 3, null, new V3(-2.6, 3.6, 6.95)], [10.42, 1, [0.1, 0.42]], [10.66, 2, [0.5, 0.6]], [10.9, 0, null, new V3(2.3, 3.0, 6.95)], [11.15, 3, [-0.15, 0.95]], [11.38, 2, [-0.5, 0.5]]].forEach(([t, i, b, w]) => { at(t - 0.16, () => swell(i, 2)); at(t, () => pFire(i, b ? GV(b[0], b[1], 0.8) : w, 0.34, b ? hitG(...b) : hitW('p', nP, 0.7))); });
  at(9.7, () => { gx('furious', { mouth: { clench: 0, up: 0.17, dn: 0.2, tongue: 0.8 } }); px('furious', { mouth: { clench: 0, up: 0.16, dn: 0.15, tongue: 0.8 } }); });
  // Amunisi habis
  const dry = () => { S('dry'); arm.rec.v += 5; burst('g', arm.tip, 3, arm.dir.clone().multiplyScalar(0.6), 0.9, 0.03, 0.4); };
  at(12.0, () => { gx('furious', { eyes: [{ yaw: 0 }] }); }); at(12.15, dry); at(12.5, dry);
  at(12.6, () => gx('confused', { eyes: [{ yaw: 0.5, pitch: -0.3 }, { yaw: -0.1, pitch: -0.3 }] })); at(12.85, () => { arm.droop.to = 1; S('droop'); });
  at(13.2, () => gx('terrified', { eyes: [{ pitch: 0, yaw: 0 }, {}] }));
  at(13.5, () => { px('smug', { all: { look: [0, -0.05] }, mouth: { w: 0.5, curve: 0.2, up: 0.07, dn: 0.05, teeth: 1, teethLow: 1, clench: 1, tilt: 0.02 } }); });
  at(13.7, () => S('laugh')); at(14.0, () => { warts.forEach((w, i) => (w.s.to = i < 4 ? 2.5 : 2)); S('swellBig'); });
  // Bebek jadi peluru
  at(14.9, () => { gx('confused', { eyes: [{ pitch: -0.6, yaw: -0.05, lu: 50 }, { pitch: -0.6, yaw: -0.5, lu: 50 }], mouth: { curve: 0.02 } }); S('duck', { v: 0.5 }); });
  at(15.3, () => { gx('smug', { eyes: [{ pitch: -0.3 }] }); S('slurp'); });
  at(15.75, () => { arm.droop.to = 0; S('grow'); }); at(16.25, () => { gx('smug', { eyes: [{ yaw: 0.05, pitch: 0 }, { yaw: 0 }] }); S('popout'); S('duck', { v: 1 }); arm.big.v += 3; burst('g', arm.tip, 14, arm.dir, 1.6, 0.035); });
  at(16.5, () => { arm.cock.to = 1; S('cock'); });
  at(16.85, () => { S('boom'); arm.rec.v += 24; arm.cock.x = 0; arm.cock.to = 0; g.vel.wz -= 5; burst('g', arm.tip, 40, arm.dir.clone().multiplyScalar(1.3), 3.4, 0.055); shake += 0.9; warts.forEach((w) => (w.s.to = 1)); });
  at(17.25, () => S('duck', { v: 0.8, slow: 1 }));
  at(17.8, () => { px('terrified'); S('gasp'); });
  at(18.25, () => { S('bigsplat'); S('duck', { v: 1.2 }); burst('b', PV(0, 0.9, 0.5), 170, new V3(0, 0.65, 0.3), 3.9, 0.05); burst('p', PV(0, 0.9, 0.5), 45, new V3(0, 0.6, 0.25), 3.7, 0.045); burst('g', PV(0, 0.9, 0.5), 40, new V3(0, 0.6, 0.25), 3.6, 0.045); shake += 1.3; pk.sy.v -= 7; px('disgusted', { mouth: { w: 0.5, up: 0.09, dn: 0.07, curve: -0.08, teeth: 0.35, cy: 0.78 } }); Object.assign(pp, { y: -0.13, sy: 0.5, sx: 1.2, puddle: 1, legScale: 0, eyes: [[-0.32, -0.62, 0.3], [-0.14, -0.3, 0.3], [0.2, -0.22, 0.2], [0.35, -0.32, 0.25]] }); warts.forEach((w) => (w.s.to = 0.8)); });
  at(18.95, () => S('duck', { v: 0.6 }));
  // Tiup ujung jari
  at(19.25, () => { arm.up = 0; gx('smug', { eyes: [{ yaw: 0.25, pitch: -0.1 }, { yaw: 0 }], mouth: { w: 0.13, up: 0.07, dn: 0.07, curve: 0, tilt: 0, clench: 0, teeth: 0, cy: 1.1, cx: 0.1 } }); });
  at(19.65, () => S('blow')); for (let i = 0; i < 8; i++) at(19.65 + i * 0.07, () => puff(arm.tip.clone().add(new V3(0, 0.05, 0)), new V3(-0.5 - R() * 0.5, 0.35 + R() * 0.4, -0.5), 0.1 + R() * 0.09));
  at(20.25, () => gx('smug', { eyes: [{ yaw: 0 }, { yaw: 0 }] })); at(20.3, () => S('fly', { d: 3.0 })); at(21.35, () => S('munch')); at(21.75, () => S('lift'));
  at(20.5, () => px('disgusted', { shake: 0, all: { look: [0, -0.1], lid: [30, 40] }, mouth: { w: 0.5, up: 0.05, dn: 0.05, curve: -0.08, teeth: 0.35, cy: 0.78 } }));
  at(21.8, () => { px('terrified', { shake: 0, all: { look: [0, 0.5] }, mouth: { w: 0.24, up: 0.12, dn: 0.1 } }); });
  at(22.6, () => { S('sting', { q: 1 }); gx('neutral', { eyes: [{ yaw: -0.1, pitch: 0.55, lu: 84, ll: 76, pupil: 0.14 }, { pitch: 0.5 }] }); g.noBlink = true; });
  at(23.45, () => gx('neutral', { eyes: [{ yaw: 0, pitch: 0, lu: 64, ll: 60 }] }));
  EV.sort((a, b) => a[0] - b[0]); let ei = 0;

  // ---------- Kamera ----------
  const eyeA = (u) => ({ fov: 36, pos: [0.36 - 0.05 * u, 1.66, 0.85 + 0.16 * u], look: [0.3, 1.6, 2.5] });
  const cuts = [
    [0, (u) => eyeA(u)],
    [1.3, (u, t) => { const X = [-0.78, -0.25, 0.3, 0.8], Y = [2.02, 1.72, 1.72, 1.42], q = clamp((t - 1.42) / 0.3, 0, 3), i = Math.min(2, Math.floor(q)), f = ease(0.55, 1, q - i), x = lerp(X[i], X[i + 1], f), y = lerp(Y[i], Y[i + 1], f); return { fov: 34, pos: [x * 0.9, y - 0.02, -1.1], look: [x, y - 0.02, -2.7] }; }],
    [2.6, (u) => ({ fov: 40, pos: [2.5 - 0.4 * u, 5.0, -7.5 + 0.3 * u], look: [-0.05, 0.7, 0.15], hide: ['zn', 'ceil'] })],
    [5.0, (u) => ({ fov: 39, pos: [-1.0, 0.95, -2.5 + 0.45 * u], look: [-0.38, 1.08, 2.6] })],
    [6.72, (u) => ({ fov: 38, pos: [0.45 - 0.25 * u, 1.1, 2.3 - 0.35 * u], look: [0.02, 1.12, -3], np: 1 })],
    [8.15, (u) => ({ fov: 39, pos: [-0.5 - 0.25 * u, 1.2, -2.3 + 0.3 * u], look: [-0.3, 1.05, 2.8] })],
    [9.6, (u) => ({ fov: 46, pos: [1.5 - 1.1 * u, 6.0, 7.8 - 0.3 * u], look: [-0.1, 0.9, -0.9], hide: ['zp', 'ceil'] })],
    [10.58, (u) => ({ fov: 42, pos: [-0.9 + 0.3 * u, 0.6, 1.6], look: [0.05, 1.15, -3], np: 1 })],
    [11.1, (u) => ({ fov: 44, pos: [-0.9 + 0.2 * u, 0.6, -1.9], look: [-0.25, 1.1, 2.8], np: 1 })],
    [11.95, (u) => ({ fov: 37, pos: [-2.35, 1.5, -1.3 + 0.2 * u], look: [-0.5, 1.12, 2.2] })],
    [13.4, (u) => ({ fov: 38, pos: [0.1, 0.85 - 0.15 * u, 2.3 - 0.9 * u], look: [0, 1.1, -3], np: 1 })],
    [14.8, (u) => ({ fov: 38, pos: [-1.9 - 0.3 * u, 1.35, -1.7], look: [-0.42, 1.05, 2.4] })],
    [16.95, (u) => { const d = duck.position; return { fov: 36, pos: [d.x - 2.0, d.y + 0.12, d.z - 0.9 + 0.4 * u], look: [d.x, d.y, d.z - 0.1], roll: -0.06 }; }],
    [17.75, (u) => ({ fov: 42, pos: [0.25, 1.35, 1.7 - 0.15 * u], look: [0, 0.95, -3], np: 1 })],
    [19.2, (u) => ({ fov: 36, pos: [-0.3, 1.2, -2.1 + 0.15 * u], look: [-0.16, 1.08, 3] })],
    [20.4, (u) => ({ fov: 42, pos: [0.7 - 0.15 * u, 0.95, 2.9], look: [0, 0.55 + 0.5 * ease(0.6, 1, u), -1.2], ng: 1 })],
    [22.5, () => eyeA(0)], [DUR, null],
  ];
  const cam = new THREE.PerspectiveCamera(36, 9 / 16, 0.05, 60), v1 = new V3();
  const camUpdate = () => {
    let i = 0; while (cuts[i + 1][0] <= T + 1e-6 && i < cuts.length - 2) i++;
    const c = cuts[i][1]((T - cuts[i][0]) / (cuts[i + 1][0] - cuts[i][0]), T), s = shake * shake * 0.05;
    cam.fov = c.fov; cam.position.set(...c.pos); cam.position.x += Math.sin(T * 91) * s; cam.position.y += Math.sin(T * 117 + 1) * s; cam.lookAt(v1.set(...c.look)); cam.rotateZ((c.roll || 0) + Math.sin(T * 73) * s * 0.3); cam.updateProjectionMatrix();
    for (const k in walls) walls[k].visible = !(c.hide || []).includes(k);
    const az = Math.atan2(c.pos[0] - c.look[0], c.pos[2] - c.look[2]), put = (L, x, y, z) => { L.position.set(Math.sin(az) * z + Math.cos(az) * x, y, Math.cos(az) * z - Math.sin(az) * x).add(L.target.position); };
    const tg = i === 2 || i === 6 || i === 15 ? [0, 0, 0] : [0, 0.6, c.look[2] > 0 ? 2.4 : -2.4]; key.target.position.set(...tg); rim.target.position.set(...tg); put(key, -4, 7, 6); put(rim, 5, 3.4, -5);
    const wide = i === 6; const q = wide ? 7 : 4.5; Object.assign(key.shadow.camera, { left: -q, right: q, top: q, bottom: -q }); key.shadow.camera.updateProjectionMatrix();
    if (c.np) pizza.visible = false; gh.visible = !c.ng;
    return i;
  };

  // ---------- Maju satu langkah ----------
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new V3(), dv = new V3(), zA = new V3(0, 0, 1), dTo = PV(0.02, 0.85, 1.0);
  let dFrom = null, dSeat = null;
  const step = (h) => {
    while (ei < EV.length && EV[ei][0] <= T + 1e-6) EV[ei++][1]();
    for (const s of [arm.ext, arm.rec, arm.droop, arm.cock, arm.big, pk.pitch, pk.sy, pk.y]) s.step(h);
    arm.rec.x = clamp(arm.rec.x, -0.5, 1.3); shake *= Math.exp(-h * 7); if (shake > 1.5) shake = 1.5;
    // Tangan naik ke mulut waktu niup.
    const bl = ease(19.15, 19.55, T) * (1 - ease(22, 22.3, T)); arm.up = bl; arm.H.set(lerp(0.9, 0.62, bl), lerp(0.98, 0.74, bl), lerp(1.3, 1.3, bl));
    gp.wz = 0.05 * ease(5, 6, T) + (T > 19.5 && T < 20.2 ? 0.12 : 0);
    if (T > 15.1 && T < 16.3) gp.wx = 0.1 * Math.sin((T - 15.1) * 5);
    // Bebek merambat dari perut ke ujung jari.
    const du = ease(15.2, 15.75, T); duckItem.p = [lerp(-0.27, 0.72, du), lerp(0.52, 0.86, du) + 0.1 * Math.sin(du * Math.PI), lerp(0.42, 0.25, du)]; duckItem.s = 1.12 * (1 - 0.35 * du); duckItem.g.visible = T < 15.74; arm.bulge = T < 15.6 || T > 16.4 ? -1 : lerp(-0.1, 1.55, (T - 15.6) / 0.65); arm.open = ease(16.18, 16.3, T) * (1 - ease(16.95, 17.2, T));
    for (const it of g.items) if (it.goal) for (let i = 0; i < 3; i++) it.p[i] = lerp(it.p[i], it.goal[i], 1 - Math.exp(-h * 2.5));
    g.update(h); p.update(h); gh.updateMatrixWorld(true); ph.updateMatrixWorld(true); armUpdate(T);
    for (const w of warts) { if (w.re && T > w.re) { w.s.to = Math.max(1, w.s.to); w.re = 0; if (T > 18.3) w.s.to = 0.8; } const s = Math.max(0.001, w.s.step(h)); w.m.scale.copy(w.s0).multiplyScalar(s); w.rm.scale.copy(w.r0).multiplyScalar(s); }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i], u = (T - s.t0) / s.d; if (u >= 1) { s.hit(s.b); scene.remove(s.o); shots.splice(i, 1); continue; }
      s.o.position.lerpVectors(s.a, s.b, u); s.o.position.y += s.arc * 4 * u * (1 - u); dv.subVectors(s.b, s.a); dv.y += s.arc * 4 * (1 - 2 * u); s.o.quaternion.setFromUnitVectors(zA, dv.normalize()); const w = 1 + 0.14 * Math.sin(T * 50); s.o.m.scale.set(0.85 * w, 0.85 / w, 1.5);
    }
    for (const k in drops) { const L = drops[k].L; for (const d of L) { if (!d.f) { d.v.y -= 9.5 * h; d.p.addScaledVector(d.v, h); if (d.p.y < 0.01) { d.p.y = 0.008; d.f = T; } if (Math.abs(d.p.x) > 4.9) d.v.x = 0; } } while (L.length > N) L.shift(); }
    for (const d of decals) { const a = T - d.t0, s = d.s * (1 - Math.exp(-a * 22) * Math.cos(a * 30)); d.o.scale.setScalar(Math.max(0.001, s)); for (const q of d.dr) { const l = q.len * (1 - Math.exp(-a * q.sp)); q.L.scale.y = l + 0.001; q.b.position.y = -l; } }
    for (const q of puffs) { const a = T - q.t0; q.m.visible = a < 1; if (a < 1) { q.m.position.copy(q.p).addScaledVector(q.v, a); q.m.scale.setScalar(q.s * (0.5 + 1.6 * a)); q.m.material.opacity = 0.55 * (1 - a); } }
    // Gulungan rambut
    const hu = (T - 2.5) / 2.7; hair.visible = hu > 0 && hu < 1; if (hair.visible) { const x = lerp(5.2, -5.2, hu); hair.position.set(x, 0.42 + Math.abs(Math.sin(hu * 15)) * 0.35, 0.75 - 0.5 * hu); hair.rotation.set(0.3, 0, -x * 2.1); hair.scale.setScalar(1.05); }
    // Bebek: nongol, terbang, mendarat
    duck.visible = T > 16.24;
    if (T <= 16.86 && duck.visible) { const o = ease(16.22, 16.36, T); duck.position.copy(arm.tip).addScaledVector(arm.dir, lerp(-0.1, 0.13, o)); duck.rotation.set(0, -Math.PI / 2, 0); duck.scale.setScalar(lerp(0.5, 1.75, o)); dFrom = duck.position.clone(); }
    else if (T > 16.86 && T < 18.25) { const u = (T - 16.86) / 1.39, w = T < 16.96 ? u : u; duck.position.lerpVectors(dFrom, dTo, w); duck.position.y += 0.9 * w * (1 - w); duck.rotation.set(Math.sin(T * 5) * 0.2, -Math.PI / 2, (T - 16.86) * (T < 17.75 ? 2.2 : 2.6) - 0.3); duck.scale.setScalar(1.75); if (R() < 0.35) burst('g', duck.position, 1, new V3(0, 0.1, 0.6), 0.9, 0.03, 0.4); }
    else if (T >= 18.25) { const a = T - 18.25; const top = new V3(0.06, 0.86, -2.45); const u = clamp(a / 0.62, 0, 1); duck.position.lerpVectors(dTo, top, u); duck.position.y += 2.1 * u * (1 - u) * 1.6 + 0.05 * Math.exp(-Math.max(0, a - 0.62) * 5) * Math.abs(Math.sin(a * 14)); duck.rotation.set(0, lerp(-Math.PI / 2, Math.PI * 0.16, u), u < 1 ? -u * TAU * 1 : 0.05 * Math.sin(T * 3)); duck.scale.setScalar(1.75); }
    // Lalat maling
    fly.visible = T > 20.2 && T < 22.6; const land = ease(20.25, 21.3, T), up = ease(21.75, 22.65, T), bz = (1 - ease(21.25, 21.35, T)) + ease(21.6, 21.75, T);
    fly.position.set(lerp(-1.5, -0.02, land) + Math.sin(T * 7) * 0.13 * bz * (1 - 0.6 * up), lerp(2.2, 0.42, land) + Math.sin(T * 11) * 0.06 * bz + up * up * 3.4, lerp(-0.6, 0.06, land) - up * 0.5); fly.rotation.set(0, -0.5 + Math.PI * 0.0 + up * 0.3, -0.1 * up + (bz < 0.1 ? Math.sin(T * 38) * 0.05 : 0));
    wings.forEach((w, i) => { w.rotation.copy(wr[i]); if (bz > 0.3) w.rotation.x += Math.sin(T * 260 + i) * 0.9; });
    const gl = ease(21.75, 21.95, T); pizza.position.set(lerp(0, fly.position.x, gl), T > 21.75 ? Math.max(0, fly.position.y - 0.42) : 0, lerp(0.05, fly.position.z, gl)); pizza.rotation.set(0.5 * gl + Math.sin(T * 13) * 0.05 * gl, 0.35, 0.22 * gl * Math.sin(T * 9)); pizza.visible = T < 22.7; pizza.scale.setScalar(1.25);
    if (T > 21.8 && T < 22.6) p.eyes.forEach((e, i) => { PE.ctl.eyes[i].look = [0, clamp((fly.position.y - 1) * 0.5, 0, 0.9)]; });
    speed.visible = T > 16.96 && T < 17.74;
    T += h;
  };
  const finish = () => { // matriks instans, dipanggil sebelum render
    for (const k in drops) { const D = drops[k]; D.L.forEach((d, i) => { const f = d.f ? 1 : 0, st = f ? 0 : Math.min(1.2, d.v.length() * 0.12); if (f) { qt.identity(); sc.set(d.r * 1.5, d.r * 0.35, d.r * 1.5); } else { qt.setFromUnitVectors(zA, dv.copy(d.v).normalize()); sc.set(d.r, d.r, d.r * (1 + st)); } D.a.setMatrixAt(i, m4.compose(d.p, qt, sc)); }); D.a.count = D.b.count = D.L.length; D.a.instanceMatrix.needsUpdate = true; }
    if (speed.visible) spd.forEach((s, i) => { qt.identity(); sc.set(0.008 + s[3] * 0.012, 0.008 + s[3] * 0.014, 0.7 + s[3] * 1.6); dv.set(duck.position.x + 0.6 + s[0] * 1.6, duck.position.y + (s[1] - 0.5) * 3.4, duck.position.z + (((s[2] + T * (2.4 + s[3])) % 1) - 0.5) * 6); speed.setMatrixAt(i, m4.compose(dv, qt, sc)); speed.instanceMatrix.needsUpdate = true; });
    return camUpdate();
  };
  return { scene, cam, step, finish, sfx, time: () => T };
}
