import * as THREE from 'three';
import { V3, lerp, clamp, rng, TAU, ell, smin, gradient, castOut, meshFromSdf, skinProps, inkMaterial, Tube, veinTexture, eyeMaterial, addInk as addInkWith } from '../../shared/kit.js';

// Satuan: 1 = kira-kira 100 px di model sheet. y = 0 adalah lantai, +z adalah depan.

// ---------- Bentuk (signed distance field) ----------

// Urutan kiri ke kanan dilihat dari depan: 1 panjang, 2 sedang, 1 pendek.
export const EYES = [
  { base: [-0.54, 1.15, 0.08], pos: [-0.75, 2.02, 0.16], r: 0.215 },
  { base: [-0.2, 1.23, 0.26], pos: [-0.23, 1.71, 0.36], r: 0.18 },
  { base: [0.21, 1.23, 0.28], pos: [0.31, 1.71, 0.38], r: 0.18 },
  { base: [0.54, 1.07, 0.28], pos: [0.77, 1.39, 0.46], r: 0.165 },
];

const BODY = [
  [0, 0.77, 0, 0.9, 0.51, 0.78, 0],
  [0, 0.57, 0, 1.03, 0.27, 0.84, 0.2],
  [-0.88, 0.5, 0.04, 0.27, 0.21, 0.4, 0.14],
  [0.88, 0.5, 0.04, 0.27, 0.21, 0.4, 0.14],
  [0, 0.55, -0.62, 0.55, 0.26, 0.32, 0.16],
  [0, 0.7, 0.6, 0.56, 0.25, 0.27, 0.22],
  [0.42, 0.42, 0.5, 0.36, 0.16, 0.32, 0.1],
  [-0.38, 0.41, 0.5, 0.4, 0.15, 0.34, 0.1],
  [-0.6, 0.45, -0.42, 0.34, 0.18, 0.3, 0.1],
  [0.62, 0.45, -0.4, 0.34, 0.17, 0.3, 0.1],
];

function sdBase(x, y, z) {
  let d = 9;
  for (const b of BODY) {
    const e = ell(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5]);
    d = b[6] ? smin(d, e, b[6]) : e;
  }
  for (const e of EYES) {
    const s = Math.hypot(x - e.base[0], y - e.base[1], z - e.base[2]) - 0.13;
    d = smin(d, s, 0.26);
  }
  return d + 0.007 * Math.sin(x * 9 + 1) * Math.sin(y * 11) * Math.sin(z * 8 + 2);
}

const frontZ = (x, y) => castOut(sdBase, x, y, 0, 0, 0, 1, 1.6);

// ---------- Material ----------

const SKIN = new THREE.Color('#1c9fd0');
const SKIN_LIGHT = new THREE.Color('#3dbde4');
const SKIN_DARK = new THREE.Color('#155a96');
const INK = '#14304d';

const INK_MAT = inkMaterial(0.014, INK);
const INK_THIN = inkMaterial(0.008, INK);

const addInk = (mesh, mat = INK_MAT) => addInkWith(mesh, mat);

function paintSkin(c, x, y, z, ao, n) {
  const blotch = 0.5 + 0.5 * Math.sin(x * 5.1 + 2 * Math.sin(z * 3.3)) * Math.sin(y * 6.3 + x * 2);
  c.copy(SKIN).lerp(SKIN_LIGHT, clamp(n.y * 0.55 + blotch * 0.25 - 0.1, 0, 0.7));
  c.lerp(SKIN_DARK, clamp((1 - ao) * 0.85 + clamp(-n.y, 0, 1) * 0.55, 0, 0.9));
}

// ---------- Ekspresi ----------
// Mata: d = geser posisi, look = [yaw, pitch], lid = [atas, bawah] (90 terbuka, 0 menutup separuh), curl = lengkung tangkai.

const eye = (d, look, lid, extra = {}) => ({
  d, look, lid, roll: 0, iris: 0.46, pupil: 0.2, blood: 0.4, curl: [0, 0, 0], ...extra,
});
const mouth = (o) => ({
  cx: 0.02, cy: 0.73, w: 0.46, up: 0.006, dn: 0.006, curve: -0.07, tilt: 0,
  teeth: 0, teethLow: 0, clench: 0, tongue: 0, drool: 0, ...o,
});

export const EXPRESSIONS = {
  neutral: {
    label: 'Netral', shake: 0,
    eyes: [
      eye([0, 0, 0], [0.04, -0.02], [50, 62]),
      eye([0, 0, 0], [0.02, -0.02], [50, 62]),
      eye([0, 0, 0], [-0.02, -0.02], [50, 62]),
      eye([0, 0, 0], [-0.04, 0], [50, 62]),
    ],
    mouth: mouth({}),
  },
  smug: {
    label: 'Songong', shake: 0,
    eyes: [
      eye([0.06, -0.34, 0], [0.45, -0.08], [6, 40], { roll: -0.1 }),
      eye([0, 0, 0], [0.45, -0.08], [4, 40], { roll: -0.06 }),
      eye([0, -0.02, 0], [0.45, -0.08], [4, 40], { roll: 0.06 }),
      eye([0.02, 0.04, 0], [0.45, -0.08], [6, 40], { roll: 0.14 }),
    ],
    mouth: mouth({ w: 0.44, curve: 0.13, tilt: 0.05, cx: 0.05, cy: 0.67 }),
  },
  confused: {
    label: 'Bingung', shake: 0,
    eyes: [
      eye([0.02, -0.28, 0], [0.1, 0.05], [58, 66]),
      eye([0.02, -0.06, 0], [0.4, -0.1], [10, 48], { roll: 0.15 }),
      eye([0.06, 0.24, 0], [0.35, 0.25], [66, 70], { curl: [-0.18, 0, 0] }),
      eye([0.02, -0.02, 0], [-0.3, 0.05], [55, 60]),
    ],
    mouth: mouth({ w: 0.21, up: 0.075, dn: 0.05, curve: -0.05, tilt: 0.05, cx: 0.04, teeth: 0.4 }),
  },
  disgusted: {
    label: 'Jijik', shake: 0.15,
    eyes: [
      eye([-0.2, -0.52, 0], [-0.25, -0.1], [8, 22], { roll: 0.25, curl: [0.22, 0.2, 0] }),
      eye([-0.06, 0.12, 0], [-0.3, 0.05], [10, 26], { roll: 0.15, curl: [0.2, 0, 0] }),
      eye([0.08, 0.02, 0], [0.35, 0.05], [8, 24], { roll: -0.2, curl: [-0.22, 0.05, 0] }),
      eye([0.2, -0.12, 0.05], [0.35, -0.1], [8, 24], { roll: -0.3, curl: [-0.15, 0.2, 0] }),
    ],
    mouth: mouth({ w: 0.29, up: 0.13, dn: 0.05, curve: -0.13, tilt: -0.02, cy: 0.75, teeth: 0.75, tongue: 0.7, drool: 1 }),
  },
  terrified: {
    label: 'Panik', shake: 1,
    eyes: [
      eye([-0.12, -0.18, 0], [-0.05, 0.03], [88, 88], { iris: 0.2, pupil: 0.11, blood: 0.6 }),
      eye([-0.1, 0.36, 0], [-0.03, 0.03], [88, 88], { iris: 0.2, pupil: 0.11, blood: 0.6 }),
      eye([0.12, 0.32, 0], [0.03, 0.03], [88, 88], { iris: 0.2, pupil: 0.11, blood: 0.6 }),
      eye([0.14, 0.14, 0], [0.05, 0.03], [88, 88], { iris: 0.2, pupil: 0.11, blood: 0.6 }),
    ],
    mouth: mouth({ w: 0.25, up: 0.21, dn: 0.17, curve: -0.06, cy: 0.76, teeth: 0.85, teethLow: 0.4, tongue: 1 }),
  },
  furious: {
    label: 'Ngamuk', shake: 0.6,
    eyes: [
      eye([-0.12, -0.36, 0.05], [0.3, -0.05], [60, 74], { roll: -0.35, iris: 0.3, pupil: 0.15, blood: 1.15, curl: [0.2, 0.12, 0] }),
      eye([-0.04, 0.2, 0.05], [0.15, -0.05], [60, 74], { roll: -0.3, iris: 0.3, pupil: 0.15, blood: 1.15, curl: [0.14, 0, 0] }),
      eye([0.05, 0.22, 0.05], [-0.15, -0.05], [60, 74], { roll: 0.3, iris: 0.3, pupil: 0.15, blood: 1.15, curl: [-0.14, 0, 0] }),
      eye([0.14, 0.02, 0.05], [-0.3, -0.05], [60, 74], { roll: 0.35, iris: 0.3, pupil: 0.15, blood: 1.15, curl: [-0.2, 0.12, 0] }),
    ],
    mouth: mouth({ w: 0.33, up: 0.1, dn: 0.1, curve: -0.09, cy: 0.74, teeth: 1, teethLow: 1, clench: 1 }),
  },
};

const SCREAM = mouth({ w: 0.33, up: 0.17, dn: 0.15, curve: -0.09, tilt: 0.05, cy: 0.74, teeth: 0.8, teethLow: 0.4, tongue: 1 });

// ---------- Pose ----------
// Tiap pose mengembalikan keadaan badan pada waktu t.

const legs = (l, r) => [{ pitch: 0, lift: 0, side: 0, fwd: 0, ...l }, { pitch: 0, lift: 0, side: 0, fwd: 0, ...r }];
const pose = (o) => ({
  y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, sx: 1, sy: 1, puddle: 0, legScale: 1,
  legs: legs(), eyes: null, ...o,
});

export const POSES = {
  idle: {
    label: 'Diam', at: 0.4,
    run(t) {
      const b = Math.sin(t * 2.1);
      return pose({ sy: 1 + b * 0.014, sx: 1 - b * 0.008 });
    },
  },
  scoot: {
    label: 'Ngacir', at: 0.13, expr: 'neutral',
    mouth: mouth({ w: 0.36, up: 0.03, dn: 0.05, curve: -0.07, tilt: 0.05, teeth: 0.3 }),
    run(t) {
      const p = t * TAU * 1.9, s = Math.sin(p);
      return pose({
        y: 0.2 + Math.abs(Math.cos(p)) * 0.1, pitch: 0.12, yaw: 0.85, roll: s * 0.04,
        sy: 0.95, sx: 1.03,
        legs: legs(
          { pitch: -s * 0.85, lift: Math.max(0, Math.cos(p)) * 0.12 - 0.12, fwd: s * 0.72, side: -0.06 },
          { pitch: s * 0.85, lift: Math.max(0, -Math.cos(p)) * 0.12 - 0.12, fwd: -s * 0.72, side: 0.06 },
        ),
        eyes: [[-0.05, -0.3, -0.55], [0, -0.12, -0.35], [0.05, 0.08, 0.1], [0, 0.08, 0.15]],
      });
    },
  },
  splat: {
    label: 'Meleyot', at: 1.2, expr: 'disgusted',
    mouth: mouth({ w: 0.5, up: 0.09, dn: 0.07, curve: -0.08, teeth: 0.35, cy: 0.78 }),
    run(t) {
      const b = Math.sin(t * 1.6);
      return pose({
        y: -0.13, sy: 0.52 + b * 0.02, sx: 1.2 - b * 0.012, puddle: 1, legScale: 0,
        eyes: [[-0.2, 0.1, 0.1], [-0.05, -0.12, 0], [0.12, 0.02, 0], [0.22, 0.04, 0.05]],
      });
    },
  },
  bounce: {
    label: 'Mantul', at: 0.36, expr: 'terrified', mouth: SCREAM, open: true,
    run(t) {
      const u = (t / 0.85) % 1, air = clamp((u - 0.16) / 0.68, 0, 1);
      const h = 4 * air * (1 - air);
      const sq = u < 0.16 ? Math.sin((u / 0.16) * Math.PI) : 0;
      const dir = u > 0.16 && u < 0.84 ? Math.abs(1 - 2 * air) : 0;
      const sy = 1 - sq * 0.26 + dir * 0.1;
      return pose({
        y: h * 0.72 - sq * 0.03, yaw: 0.35, roll: Math.sin(t * TAU / 1.7) * 0.1,
        sy, sx: 1 / Math.sqrt(sy),
        legs: legs({ pitch: h * 0.5, side: -h * 0.06, lift: sq * 0.03 }, { pitch: -h * 0.75, side: h * 0.08, lift: sq * 0.03 }),
        eyes: [[-0.22, -0.3, 0], [-0.1, 0.1, 0], [0.15, 0.05, 0], [0.25, 0.05, 0]],
      });
    },
  },
  recoil: {
    label: 'Kaget mundur', at: 0.5, expr: 'terrified', mouth: SCREAM, open: true,
    run(t) {
      const k = Math.sin(t * 17) * 0.012;
      return pose({
        y: 0.05, z: -0.12, pitch: -0.36 + k, yaw: 0.5, roll: 0.05, sy: 1.02,
        legs: legs({ pitch: 0.5, lift: 0.02, fwd: -0.1 }, { pitch: -1.0, lift: 0.0, fwd: 0.6 }),
        eyes: [[-0.2, -0.28, -0.15], [-0.05, 0.16, -0.2], [0.12, 0.12, -0.25], [0.2, 0.1, -0.12]],
      });
    },
  },
};

// ---------- Peep ----------

export class Peep {
  constructor() {
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.rig);
    this.rig.add(this.body);
    this.t = 0;
    this.expr = 'neutral';
    this.pose = 'idle';
    this.skin = new THREE.MeshPhysicalMaterial(skinProps);
    this.mu = {
      uM1: { value: new THREE.Vector4() },
      uM2: { value: new THREE.Vector4() },
    };
    this.buildBody();
    this.buildLegs();
    this.buildMouth();
    this.buildEyes();
    this.buildPuddle();
    this.reset();
  }

  buildBody() {
    const r = rng(4242), bumps = [];
    while (bumps.length < 24) {
      const az = r() * TAU, y = 0.45 + r() * 0.72;
      const dx = Math.sin(az), dz = Math.cos(az);
      const d = castOut(sdBase, 0, y, 0, dx, 0, dz);
      const x = dx * d, z = dz * d;
      if (z > 0 && Math.abs(x) < 0.7) continue;
      if (bumps.some((b) => Math.hypot(b[0] - x, b[1] - y, b[2] - z) < 0.17)) continue;
      const s = 0.024 + r() * 0.022, q = 1 - (s * 0.55) / d;
      bumps.push([x * q, y, z * q, s]);
    }
    const f = (x, y, z) => {
      let d = sdBase(x, y, z);
      if (d > 0.12) return d;
      for (const b of bumps) d = smin(d, Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3], 0.06);
      return d;
    };
    const geo = meshFromSdf(f, [0, 0.72, 0], 220, 140, paintSkin);
    const mat = new THREE.MeshPhysicalMaterial(skinProps);
    // Lubang mulut: potong permukaan depan di dalam garis bibir.
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.mu);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nuniform vec4 uM1, uM2;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vObj.z > 0.0) {
            float ms = (vObj.x - uM1.x) / uM1.z;
            if (abs(ms) < 1.0) {
              float mc = uM1.y + uM2.z * ms * ms + uM2.w * ms;
              float mp = pow(1.0 - ms * ms, 0.38);
              if (vObj.y < mc + uM2.x * mp && vObj.y > mc - uM2.y * mp) discard;
            }
          }`);
    };
    this.bodyMesh = new THREE.Mesh(geo, mat);
    this.bodyMesh.castShadow = this.bodyMesh.receiveShadow = true;
    addInk(this.bodyMesh);
    this.body.add(this.bodyMesh);

    // Kutil: [azimut derajat dari depan, tinggi, ukuran]
    const warts = [
      [-52, 0.66, 0.088], [-78, 0.9, 0.085], [51, 0.63, 0.092], [76, 0.89, 0.09],
      [160, 1.08, 0.075], [-155, 1.0, 0.095], [146, 0.69, 0.1], [-122, 0.64, 0.075],
      [108, 0.72, 0.06], [-100, 0.52, 0.05], [28, 0.42, 0.036],
    ];
    const wartMat = new THREE.MeshPhysicalMaterial({
      color: '#f0489a', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.5,
    });
    const wg = new THREE.SphereGeometry(1, 32, 24), n = new V3(), up = new V3(0, 1, 0);
    for (const [deg, y, s] of warts) {
      const a = (deg * Math.PI) / 180, dx = Math.sin(a), dz = Math.cos(a);
      const d = castOut(sdBase, 0, y, 0, dx, 0, dz);
      gradient(sdBase, dx * d, y, dz * d, n);
      const w = new THREE.Mesh(wg, wartMat);
      w.position.set(dx * d, y, dz * d).addScaledVector(n, s * 0.02);
      w.quaternion.setFromUnitVectors(up, n);
      w.scale.set(s * 1.14, s * 0.9, s * 1.08);
      w.castShadow = true;
      this.body.add(w);
      const rim = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#7c1f63', side: THREE.BackSide }));
      rim.position.copy(w.position);
      rim.quaternion.copy(w.quaternion);
      rim.scale.copy(w.scale).addScalar(0.011);
      this.body.add(rim);
    }
  }

  buildLegs() {
    const toes = [[-0.125, 0.045, 0.15, 0.047], [-0.047, 0.05, 0.205, 0.052], [0.04, 0.052, 0.21, 0.055], [0.125, 0.056, 0.16, 0.06]];
    const f = (x, y, z) => {
      const leg = Math.hypot(x, z) - (0.125 + Math.max(0, y - 0.2) * 0.22);
      let d = Math.max(leg, y - 0.5);
      d = smin(d, ell(x, y, z, 0, 0.07, 0.05, 0.165, 0.1, 0.16), 0.1);
      let t = 9;
      for (const q of toes) t = Math.min(t, Math.hypot(x - q[0], y - q[1], z - q[2]) - q[3]);
      d = smin(d, t, 0.025);
      return Math.max(d, -y);
    };
    const geo = meshFromSdf(f, [0, 0.09, 0.05], 120, 90, paintSkin);
    geo.translate(0, -0.42, 0);
    this.legs = [-0.47, 0.47].map((x, i) => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(geo, this.skin);
      m.castShadow = m.receiveShadow = true;
      if (i === 0) m.scale.x = -1;
      addInk(m);
      m.rotation.y = i ? 0.12 : -0.12;
      g.add(m);
      g.userData.x = x;
      this.rig.add(g);
      return g;
    });
  }

  buildMouth() {
    this.M = 72;
    this.R = 9;
    this.lip = new Tube(this.M, 10, this.skin, true);
    const c = SKIN.clone().lerp(SKIN_DARK, 0.28);
    for (let i = 0; i < this.lip.col.count; i++) this.lip.col.setXYZ(i, c.r, c.g, c.b);
    this.body.add(this.lip.mesh);

    const g = new THREE.BufferGeometry(), count = this.M * this.R;
    this.cavPos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const col = new Float32Array(count * 3), a = new THREE.Color('#8d1f3b'), b = new THREE.Color('#1c0612'), k = new THREE.Color();
    const idx = [];
    for (let j = 0; j < this.R; j++) {
      for (let i = 0; i < this.M; i++) {
        k.copy(a).lerp(b, Math.min(1, (j / (this.R - 1)) * 2.4)).toArray(col, (j * this.M + i) * 3);
        if (j < this.R - 1) {
          const n = (i + 1) % this.M, p = j * this.M;
          idx.push(p + i, p + n, p + this.M + i, p + n, p + this.M + n, p + this.M + i);
        }
      }
    }
    g.setAttribute('position', this.cavPos);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    const cav = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    cav.frustumCulled = false;
    this.body.add(cav);

    // Gigi: kotak membulat, ukurannya sengaja nggak rata.
    const tg = new THREE.SphereGeometry(1, 20, 16), p = tg.attributes.position;
    const pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, pw(p.getX(i)), pw(p.getY(i)), pw(p.getZ(i)));
    tg.computeVertexNormals();
    const tm = new THREE.MeshPhysicalMaterial({ color: '#f1e7bf', roughness: 0.35, clearcoat: 0.8, envMapIntensity: 0.4 });
    const r = rng(99);
    this.teeth = [];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(tg, tm);
        m.userData = { row, i, len: 0.72 + r() * 0.45, tilt: (r() - 0.5) * 0.16, gap: row === 0 ? i === 2 || i === 5 : i % 3 !== 1 };
        addInk(m, new THREE.MeshBasicMaterial({ color: '#3a1420', side: THREE.BackSide })).scale.setScalar(1.12);
        this.body.add(m);
        this.teeth.push(m);
      }
    }
    this.tongue = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.MeshPhysicalMaterial({ color: '#d9486b', roughness: 0.4, clearcoat: 0.8, envMapIntensity: 0.4 }),
    );
    this.body.add(this.tongue);

    const inkFlat = new THREE.MeshBasicMaterial({ color: INK });
    const cg = new THREE.CapsuleGeometry(0.0055, 0.05, 4, 8);
    this.creases = [-0.86, -0.55, -0.24, 0.08, 0.36, 0.62, 0.88].map((s, i) => {
      const m = new THREE.Mesh(cg, inkFlat);
      m.userData = { s, len: [1.3, 0.7, 0.9, 0.7, 1, 0.75, 1.3][i], rot: [-0.5, 0.2, -0.15, 0.1, -0.2, 0.2, 0.5][i] };
      this.body.add(m);
      return m;
    });

    const dm = new THREE.MeshPhysicalMaterial({ color: '#d9f3ee', roughness: 0.1, transparent: true, opacity: 0.82, clearcoat: 1 });
    this.drool = new THREE.Group();
    this.droolString = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 1, 10).translate(0, -0.5, 0), dm);
    this.droolDrop = new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 12), dm);
    this.drool.add(this.droolString, this.droolDrop);
    this.body.add(this.drool);
    this.rim = Array.from({ length: this.M }, () => new V3());
  }

  buildEyes() {
    const veins = veinTexture();
    this.eyes = EYES.map((d) => {
      const g = new THREE.Group(), r = d.r;
      const skin = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN.clone().lerp(SKIN_LIGHT, 0.25) });
      const lidMat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN.clone().lerp(SKIN_DARK, 0.12), side: THREE.DoubleSide });

      const ballMat = eyeMaterial(veins);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 48, 32), ballMat);
      ball.receiveShadow = true;
      g.add(ball);

      // Tudung: cangkang belakang dengan bukaan bulat di depan.
      const open = 1.2, hr = r * 1.03;
      const hoodGeo = new THREE.SphereGeometry(hr, 48, 32, 0, TAU, open, Math.PI - open).rotateX(Math.PI / 2);
      const hood = new THREE.Mesh(hoodGeo, skin);
      hood.castShadow = true;
      addInk(hood);
      const rimGeo = new THREE.TorusGeometry(Math.sin(open) * hr * 0.975, r * 0.085, 14, 56).translate(0, 0, Math.cos(open) * hr);
      const rim = new THREE.Mesh(rimGeo, skin);
      addInk(rim, INK_THIN);
      g.add(hood, rim);

      const lid = (sign) => {
        const pv = new THREE.Group(), lr = r * 0.955;
        const shell = new THREE.Mesh(new THREE.SphereGeometry(lr, 40, 20, 0, TAU, 0, Math.PI / 2), lidMat);
        const edge = new THREE.Mesh(new THREE.TorusGeometry(lr, r * 0.05, 10, 56).rotateX(Math.PI / 2), lidMat);
        addInk(edge, INK_THIN);
        pv.add(shell, edge);
        pv.scale.y = sign;
        g.add(pv);
        return pv;
      };
      const roll = new THREE.Group();
      const upper = lid(1), lower = lid(-1);
      roll.add(upper, lower);
      g.add(roll);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.085, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(-0.3, 0.34, 0.89).normalize().multiplyScalar(r * 0.88);
      g.add(glint);

      const tube = new Tube(34, 20, this.skin);
      tube.mesh.castShadow = tube.mesh.receiveShadow = true;
      const c = new THREE.Color();
      for (let i = 0; i < 34; i++) {
        c.copy(SKIN).lerp(SKIN_LIGHT, 0.12 + 0.2 * (i / 33));
        for (let j = 0; j <= 20; j++) tube.col.setXYZ(i * 21 + j, c.r, c.g, c.b);
      }
      addInk(tube.mesh);
      this.root.add(tube.mesh, g);
      return {
        def: d, g, ball, u: ballMat.userData.u, roll, upper, lower, tube, glint,
        p: new V3(...d.pos), v: new V3(), cur: null,
      };
    });
  }

  buildPuddle() {
    const seg = 160, rings = 14, g = new THREE.SphereGeometry(1, seg, rings * 2, 0, TAU, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), q = Math.hypot(x, z);
      const lobes = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 5 + 2.4) + 0.07 * Math.sin(a * 8);
      const R = 1.62 * lobes * Math.pow(q, 0.8);
      p.setXYZ(i, Math.cos(a) * R, 0.17 * Math.pow(y, 0.6) + 0.004, Math.sin(a) * R * 0.86);
    }
    g.computeVertexNormals();
    this.puddle = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN });
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    addInk(m);
    this.puddle.add(m);
    for (const [x, z, s] of [[1.72, 0.85, 0.13], [-1.8, 0.55, 0.1], [1.93, 0.35, 0.07], [-1.45, 1.2, 0.08]]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
      d.scale.set(s, s * 0.32, s * 0.7);
      d.position.set(x, s * 0.2, z);
      addInk(d, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })).scale.setScalar(1.13);
      this.puddle.add(d);
    }
    this.root.add(this.puddle);
  }

  setExpression(name) { this.expr = name; this.exprLocked = true; }
  setPose(name) {
    this.pose = name;
    this.poseT = 0;
    this.exprLocked = false;
    this.expr = POSES[name].expr || 'neutral';
  }

  // Keadaan target dari ekspresi + pose.
  target() {
    const P = POSES[this.pose], E = EXPRESSIONS[this.expr];
    return { pose: P.run(this.poseT), mouth: (!this.exprLocked && P.mouth) || E.mouth, eyes: E.eyes, shake: E.shake, open: P.open && !this.exprLocked };
  }

  reset() {
    this.poseT = 0;
    this.mouthCur = null;
    this.poseCur = null;
    this.exprLocked = false;
    for (const e of this.eyes) e.cur = null;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.t += dt;
    this.poseT += dt;
    const T = this.target(), k = 1 - Math.exp(-dt * 11), first = !this.poseCur;

    // Badan
    if (first) this.poseCur = structuredClone(T.pose);
    const c = this.poseCur, kp = first ? 1 : 1 - Math.exp(-dt * 26);
    for (const key of ['y', 'z', 'pitch', 'roll', 'yaw', 'sx', 'sy', 'puddle', 'legScale']) c[key] = lerp(c[key], T.pose[key], kp);
    this.root.rotation.y = c.yaw;
    this.rig.position.set(0, c.y, c.z);
    this.rig.rotation.set(c.pitch, 0, c.roll);
    this.body.scale.set(c.sx, c.sy, c.sx);
    this.legs.forEach((g, i) => {
      const a = c.legs[i], b = T.pose.legs[i];
      for (const key in a) a[key] = lerp(a[key], b[key], kp);
      g.position.set(g.userData.x * c.sx + a.side, 0.42 * lerp(1, c.sy, 0.4) + a.lift, a.fwd);
      g.rotation.x = a.pitch;
      g.scale.setScalar(Math.max(0.001, c.legScale));
      g.visible = c.legScale > 0.03;
    });
    this.puddle.scale.set(c.puddle, Math.max(0.001, c.puddle), c.puddle);
    this.puddle.visible = c.puddle > 0.02;
    this.rig.updateMatrix();
    this.body.updateMatrix();

    this.updateMouth(T.mouth, first ? 1 : k);
    this.updateEyes(T, first ? 1 : k, dt, first);
  }

  updateMouth(target, k) {
    if (!this.mouthCur) this.mouthCur = { ...target };
    const m = this.mouthCur;
    for (const key in m) m[key] = lerp(m[key], target[key], k);
    const q = { ...m };
    const gape = clamp((m.up + m.dn - 0.03) / 0.2, 0, 1);
    q.up += Math.sin(this.t * 9) * 0.008 * gape;
    q.dn += Math.sin(this.t * 7 + 1) * 0.01 * gape;
    this.mu.uM1.value.set(q.cx, q.cy, q.w, 0);
    this.mu.uM2.value.set(q.up, q.dn, q.curve, q.tilt);

    const mid = (s) => q.cy + q.curve * s * s + q.tilt * s;
    const prof = (s) => Math.pow(Math.max(0, 1 - s * s), 0.38);
    const n = new V3(), tan = new V3(), B = new V3(), at = new V3(), center = new V3();
    for (let i = 0; i < this.M; i++) {
      const a = (i / this.M) * TAU, s = Math.cos(a), sn = Math.sin(a);
      const x = q.cx + q.w * s, y = mid(s) + (sn >= 0 ? q.up : -q.dn) * (Math.abs(sn) < 1e-6 ? 0 : prof(s));
      this.rim[i].set(x, y, frontZ(x, y));
      center.add(this.rim[i]);
    }
    center.divideScalar(this.M);
    const depth = Math.min(0.42, 0.03 + (q.up + q.dn) * 1.3);
    for (let i = 0; i < this.M; i++) {
      const p = this.rim[i];
      tan.subVectors(this.rim[(i + 1) % this.M], this.rim[(i + this.M - 1) % this.M]).normalize();
      gradient(sdBase, p.x, p.y, p.z, n, 0.02);
      B.crossVectors(tan, n).normalize();
      n.crossVectors(B, tan).normalize();
      const s = (p.x - q.cx) / q.w, r = 0.017 + 0.013 * prof(clamp(s, -1, 1));
      at.copy(p).addScaledVector(B, r * 0.95).addScaledVector(n, -r * 0.35);
      this.lip.ring(i, at, n, B, r);
      for (let j = 0; j < this.R; j++) {
        const u = j / (this.R - 1);
        const z = lerp(p.z, center.z, u) - 0.006 - depth * Math.sqrt(1 - (1 - u) * (1 - u));
        this.cavPos.setXYZ(j * this.M + i, lerp(p.x, center.x, u), lerp(p.y, center.y, u), z);
      }
    }
    this.lip.done();
    this.cavPos.needsUpdate = true;

    const H = q.up + q.dn;
    for (const t of this.teeth) {
      const { row, i, len, tilt, gap } = t.userData;
      const amt = row ? q.teethLow : q.teeth;
      const s = ((i + 0.5) / 8) * 1.7 - 0.85;
      const x = q.cx + q.w * s, top = mid(s) + q.up * prof(s), bot = mid(s) - q.dn * prof(s);
      const natural = Math.min(0.095, H * 0.42) * len * amt * (gap ? clamp(q.clench * 1.6 - 0.6, 0, 1) : 1);
      const L = lerp(natural, (top - bot) * 0.52, q.clench * amt);
      t.visible = L > 0.012;
      if (!t.visible) continue;
      const y = row ? bot + L / 2 - 0.006 : top - L / 2 + 0.006;
      t.position.set(x, y, frontZ(x, clamp(y, 0.4, 1.1)) - 0.045);
      t.rotation.set(0, s * 0.5, tilt * (1 - q.clench * 0.6));
      t.scale.set(((q.w * 1.7) / 8) * 0.47, L / 2 + 0.006, 0.03);
    }
    this.tongue.visible = q.tongue > 0.05 && H > 0.08;
    const ty = mid(0) - q.dn * 0.62;
    this.tongue.position.set(q.cx, ty, frontZ(q.cx, ty) - 0.15);
    this.tongue.scale.set(q.w * 0.56 * q.tongue + 0.001, q.dn * 0.55 + 0.02, 0.13);

    const closed = clamp(1 - H / 0.05, 0, 1);
    for (const cr of this.creases) {
      const { s, len, rot } = cr.userData, x = q.cx + q.w * s, y = mid(s);
      cr.visible = closed > 0.05;
      cr.position.set(x, y, frontZ(x, y) + 0.012);
      cr.rotation.set(-0.15, 0, rot);
      cr.scale.set(1, len * closed + 0.001, 1);
    }
    this.drool.visible = q.drool > 0.05;
    if (this.drool.visible) {
      const s = 0.62, x = q.cx + q.w * s, y = mid(s) - q.dn * prof(s) + 0.01;
      const L = (0.15 + 0.05 * Math.sin(this.t * 1.8)) * q.drool;
      this.drool.position.set(x, y, frontZ(x, y - 0.06) + 0.035);
      this.droolString.scale.y = L;
      this.droolDrop.position.y = -L;
      this.droolDrop.scale.set(1, 1.35, 1);
    }
  }

  updateEyes(T, k, dt, first) {
    const rigQ = this.rig.quaternion, wide = { iris: 0.24, pupil: 0.12 };
    const tgt = new V3(), base = new V3(), up = new V3(), acc = new V3(), end = new V3();
    const p1 = new V3(), p2 = new V3(), c = new V3(), tan = new V3(), N = new V3(), B = new V3(), prev = new V3();
    this.eyes.forEach((e, i) => {
      const d = T.eyes[i], po = T.pose.eyes ? T.pose.eyes[i] : null;
      const goal = {
        x: po ? po[0] : d.d[0], y: po ? po[1] : d.d[1], z: po ? po[2] : d.d[2],
        yaw: d.look[0], pitch: d.look[1], lu: d.lid[0], ll: d.lid[1], roll: d.roll,
        iris: d.iris, pupil: d.pupil, blood: d.blood, cx: d.curl[0], cy: d.curl[1], cz: d.curl[2],
        ...(T.open ? wide : null),
      };
      if (!e.cur) e.cur = { ...goal };
      for (const key in goal) e.cur[key] = lerp(e.cur[key], goal[key], k);
      const s = e.cur, t = this.t;

      base.set(e.def.base[0], e.def.base[1] - 0.13, e.def.base[2]).applyMatrix4(this.body.matrix).applyMatrix4(this.rig.matrix);
      up.set(0, 1, 0).applyQuaternion(rigQ);
      tgt.set(e.def.pos[0] + s.x - e.def.base[0], e.def.pos[1] + s.y - e.def.base[1] + 0.13, e.def.pos[2] + s.z - e.def.base[2]);
      tgt.applyQuaternion(rigQ).add(base);
      tgt.x += Math.sin(t * 1.3 + i * 1.9) * 0.018;
      tgt.y += Math.sin(t * 1.7 + i * 2.6) * 0.012;
      if (T.shake) {
        tgt.x += Math.sin(t * 47 + i * 2) * 0.013 * T.shake;
        tgt.y += Math.sin(t * 53 + i * 3) * 0.01 * T.shake;
      }
      // Per: mata telat ngikutin badan, jadi goyang sendiri.
      if (first) { e.p.copy(tgt); e.v.set(0, 0, 0); }
      const sub = 3, h = dt / sub;
      for (let q = 0; q < sub; q++) {
        acc.subVectors(tgt, e.p).multiplyScalar(210 - i * 12).addScaledVector(e.v, -13);
        e.v.addScaledVector(acc, h);
        e.p.addScaledVector(e.v, h);
      }

      e.g.position.copy(e.p);
      e.g.rotation.set(-s.pitch * 0.35 + this.rig.rotation.x * 0.4, s.yaw * 0.45, s.roll * 0.25 + this.rig.rotation.z);
      const dart = Math.sin(t * 0.9 + i) > 0.96 ? 0.12 : 0;
      e.ball.rotation.set(-s.pitch * 0.65, s.yaw * 0.6 + dart, 0);
      e.u.uIris.value = s.iris;
      e.u.uPupil.value = s.pupil;
      e.u.uBlood.value = s.blood;

      // Kedip: tiap mata punya jadwal sendiri.
      const ph = (t + i * 0.83) % (3.4 + i * 0.7);
      const blink = this.noBlink ? 0 : ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
      const lu = lerp(s.lu, -8, blink), ll = lerp(s.ll, 8, blink);
      e.roll.rotation.z = s.roll;
      e.upper.rotation.x = (lu - 0) * -Math.PI / 180;
      e.lower.rotation.x = ll * Math.PI / 180;
      e.glint.visible = lu > 24;

      // Tangkai
      end.copy(e.p).addScaledVector(up, -e.def.r * 0.45);
      end.z -= e.def.r * 0.25;
      const L = base.distanceTo(end);
      p1.copy(base).addScaledVector(up, L * 0.5);
      p2.copy(end).addScaledVector(up, -L * 0.34);
      p2.x += s.cx; p2.y += s.cy * 0.6; p2.z += s.cz;
      N.set(1, 0, 0);
      const n = e.tube.rings, thin = 0.078 + e.def.r * 0.09;
      const rad = (u) => thin + 0.14 * Math.pow(1 - u, 5) + 0.03 * Math.pow(u, 6);
      prev.copy(base);
      for (let j = 0; j < n; j++) {
        const u = j / (n - 1), w = 1 - u;
        c.set(0, 0, 0).addScaledVector(base, w * w * w).addScaledVector(p1, 3 * w * w * u)
          .addScaledVector(p2, 3 * w * u * u).addScaledVector(end, u * u * u);
        tan.set(0, 0, 0).addScaledVector(base, -3 * w * w).addScaledVector(p1, 3 * w * w - 6 * w * u)
          .addScaledVector(p2, 6 * w * u - 3 * u * u).addScaledVector(end, 3 * u * u).normalize();
        N.addScaledVector(tan, -N.dot(tan)).normalize();
        B.crossVectors(tan, N);
        const slope = (rad(Math.min(1, u + 0.01)) - rad(Math.max(0, u - 0.01))) / (0.02 * L);
        e.tube.ring(j, c, N, B, rad(u), slope, tan);
      }
      e.tube.done();
    });
  }

  // Maju sekian detik dengan langkah tetap (untuk sheet dan screenshot).
  settle(expr, poseName, at) {
    this.reset();
    this.setPose(poseName);
    if (expr) this.setExpression(expr);
    this.noBlink = true;
    this.t = 0;
    this.poseT = 0;
    const loops = poseName === 'scoot' ? 4 / 1.9 : poseName === 'bounce' ? 0.85 * 3 : 1;
    const steps = Math.round((loops + at) * 120);
    for (let i = 0; i < steps; i++) this.update(1 / 120);
    this.noBlink = false;
  }
}
