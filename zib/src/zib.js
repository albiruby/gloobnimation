import * as THREE from 'three';
import { V3, lerp, clamp, rng, TAU, ell, smin, gradient, castOut, meshFromSdf, skinProps, inkMaterial, Tube, addInk, veinTexture, eyeMaterial } from '../../shared/kit.js';

// Satuan: 1 = kira-kira 100 px di model sheet (tinggi 3,85), lalu semuanya dikecilkan SCALE biar pas di panggung.
// y = 0 adalah lantai, +z adalah depan. Kepala dimodel di ruangnya sendiri, titik nol di tengah kepala.
const SCALE = 0.68;

// ---------- Kepala ----------

const HEAD = [
  [0, 0.16, -0.08, 0.45, 0.4, 0.45, 0],
  [0, -0.14, 0.12, 0.33, 0.34, 0.32, 0.2],
  [0, -0.46, 0.2, 0.2, 0.18, 0.23, 0.12],
  [0, -0.37, 0.28, 0.25, 0.13, 0.17, 0.1],
  [-0.23, -0.21, 0.24, 0.11, 0.08, 0.13, 0.08],
  [0.23, -0.21, 0.24, 0.11, 0.08, 0.13, 0.08],
  [-0.17, 0.07, 0.3, 0.17, 0.07, 0.12, 0.1],
  [0.17, 0.07, 0.3, 0.17, 0.07, 0.12, 0.1],
  [0, -0.17, 0.42, 0.055, 0.1, 0.07, 0.07],
];
function sdBase(x, y, z) {
  let d = 9;
  for (const b of HEAD) {
    const e = ell(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5]);
    d = b[6] ? smin(d, e, b[6]) : e;
  }
  return d + 0.006 * Math.sin(x * 11 + 1) * Math.sin(y * 12) * Math.sin(z * 10 + 2);
}
const frontZ = (x, y) => 0.15 + castOut(sdBase, x, y, 0.15, 0, 0, 1, 0.9);
const WARTS = (() => {
  const r = rng(44), out = [];
  while (out.length < 17) {
    const az = r() * TAU, el = 0.1 + r() * 1.0, d = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    if (d[2] > 0.45 && el < 0.85) continue;
    const t = castOut(sdBase, 0, 0.05, 0, ...d);
    out.push([d[0] * t, 0.05 + d[1] * t, d[2] * t, 0.018 + r() * 0.026]);
  }
  return out;
})();
const NOSTRIL = [-0.03, 0.03];
const nostril = (x, y, nx) => Math.pow((x - nx) / 0.017, 2) + Math.pow((y + 0.215) / 0.03, 2);
function wrinkle(x, y, z) {
  if (z < 0.05) return 0;
  const line = (d, w) => Math.exp(-Math.pow(d / w, 2)), ax = Math.abs(x);
  let m = 0;
  for (const y0 of [0.2, 0.245, 0.29]) m = Math.max(m, clamp((0.27 - ax) / 0.1, 0, 1) * 0.8 * line(y - y0 + 0.012 * Math.sin(ax * 22) + x * x * 0.5, 0.009));
  // Garis dari hidung ke sudut mulut.
  const s = clamp((-0.2 - y) / 0.27, 0, 1);
  m = Math.max(m, 0.4 * Math.sin(Math.min(1, s * 1.5) * Math.PI) * line(ax - 0.085 - 0.15 * Math.sqrt(s), 0.013));
  return m;
}
function sdHead(x, y, z) {
  let d = sdBase(x, y, z);
  if (d > 0.1) return d;
  for (const w of WARTS) d = smin(d, Math.hypot(x - w[0], y - w[1], z - w[2]) - w[3], 0.025);
  if (z > 0.25) for (const nx of NOSTRIL) d += 0.03 * Math.exp(-nostril(x, y, nx));
  // Pelipis cekung.
  d += 0.02 * Math.exp(-(Math.pow((Math.abs(x) - 0.4) / 0.08, 2) + Math.pow((y - 0.02) / 0.1, 2) + Math.pow((z - 0.16) / 0.1, 2)));
  return d + 0.014 * wrinkle(x, y, z);
}

// ---------- Material ----------

const SKIN = new THREE.Color('#8e68a4');
const SKIN_LIGHT = new THREE.Color('#b996c8');
const SKIN_DARK = new THREE.Color('#4c2a66');
const INK = '#21102c';
const INK_MAT = inkMaterial(0.017, INK);
const INK_THIN = inkMaterial(0.01, INK);
const HOT = new THREE.Color(1.5, 0.72, 0.62);
const WHITE = new THREE.Color(1, 1, 1);

function paint(c, x, y, z, ao, n, w = 0) {
  const mott = 0.5 + 0.5 * Math.sin(x * 9.1 + 2 * Math.sin(z * 7.1)) * Math.sin(y * 8.3 + x * 4);
  c.copy(SKIN).lerp(SKIN_LIGHT, clamp(n.y * 0.5 + mott * 0.35 - 0.08, 0, 0.8));
  c.lerp(SKIN_DARK, clamp((1 - ao) * 0.75 + clamp(-n.y, 0, 1) * 0.4 + w * 0.8, 0, 0.92));
}
function paintHead(c, x, y, z, ao, n) {
  // Lingkar gelap di sekitar mata, plus lubang hidung.
  const e = z > 0.1 ? Math.exp(-Math.pow(Math.hypot((Math.abs(x) - 0.175) / 0.2, (y + 0.08) / 0.17), 4)) : 0;
  paint(c, x, y, z, ao, n, Math.max(wrinkle(x, y, z), e * 0.55));
  if (z > 0.3 && NOSTRIL.some((nx) => nostril(x, y, nx) < 1)) c.multiplyScalar(0.18);
}

// Motif jubah: labirin oranye dan toska.
function robeTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#d5732f';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#4b9d9c';
  g.lineWidth = 34;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const ox of [-256, 0, 256]) {
    for (const oy of [-256, 0, 256]) {
      for (const pts of [
        [[0, 0], [64, 48], [64, 112], [0, 160], [0, 256]],
        [[128, -30], [128, 30], [190, 74], [190, 138], [128, 186], [128, 226]],
        [[64, 112], [104, 142]], [[190, 74], [226, 44]], [[190, 138], [222, 164], [222, 214]], [[0, 160], [40, 192], [66, 176]],
      ]) {
        g.beginPath();
        pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + ox, y + oy));
        g.stroke();
      }
    }
  }
  const r = rng(9);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(60,30,10,0.07)' : 'rgba(255,240,210,0.07)';
    g.fillRect(r() * 256, r() * 256, 2 + r() * 7, 2 + r() * 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const TILE = 0.56;

// Lembar kain: titiknya dihitung ulang tiap frame.
class Sheet {
  constructor(rows, cols, material) {
    this.rows = rows;
    this.cols = cols;
    const n = rows * cols, g = new THREE.BufferGeometry(), idx = [];
    for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s).fill(k === 'color' ? 1 : 0), s));
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j; idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); }
    g.setIndex(idx);
    this.p = g.attributes.position;
    this.n = g.attributes.normal;
    this.uv = g.attributes.uv;
    this.c = g.attributes.color;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  fill(fn) {
    const { rows, cols, p } = this, o = new V3();
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { fn(i / (rows - 1), j / (cols - 1), o, i * cols + j); p.setXYZ(i * cols + j, o.x, o.y, o.z); }
    const a = p.array, n = this.n.array;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const l = (i * cols + Math.max(0, j - 1)) * 3, r = (i * cols + Math.min(cols - 1, j + 1)) * 3, d = (Math.max(0, i - 1) * cols + j) * 3, u = (Math.min(rows - 1, i + 1) * cols + j) * 3;
        const ax = a[r] - a[l], ay = a[r + 1] - a[l + 1], az = a[r + 2] - a[l + 2], bx = a[u] - a[d], by = a[u + 1] - a[d + 1], bz = a[u + 2] - a[d + 2];
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, q = 1 / (Math.hypot(x, y, z) || 1), k = (i * cols + j) * 3;
        n[k] = x * q; n[k + 1] = y * q; n[k + 2] = z * q;
      }
    }
    p.needsUpdate = this.n.needsUpdate = true;
  }
}
function tubeUV(tube, ru, rv) {
  const uv = new Float32Array(tube.rings * (tube.sides + 1) * 2);
  for (let i = 0; i < tube.rings; i++) for (let j = 0; j <= tube.sides; j++) uv.set([(j / tube.sides) * ru, (i / (tube.rings - 1)) * rv], (i * (tube.sides + 1) + j) * 2);
  tube.mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---------- Ekspresi ----------
// brow = [naik, miring]; miring positif = sedih, negatif = marah. nx/ny/nr = leher geser dan kepala miring.

const eye = (look, lid, brow, o) => ({ yaw: look[0], pitch: look[1], lu: lid[0], ll: lid[1], roll: 0, up: brow[0], tilt: brow[1], iris: 0.27, pupil: 0.17, blood: 0.35, ...o });
const mouth = (o) => ({
  cx: 0, cy: -0.395, w: 0.2, up: 0.035, dn: 0.045, curve: -0.075, tilt: 0,
  teeth: 1, teethLow: 1, tongue: 0, lick: 0, drool: 0, heat: 0, sweat: 0, nx: 0, ny: 0, nr: 0, np: 0, ...o,
});

export const EXPRESSIONS = {
  neutral: { label: 'Netral', shake: 0, eyes: [eye([0.05, -0.05], [12, 42], [0, 0.35]), eye([0.05, -0.05], [10, 42], [0, 0.35])], mouth: mouth({ drool: 1 }) },
  smug: {
    label: 'Songong', shake: 0, eyes: [eye([0.25, -0.05], [4, 34], [-0.015, -0.12], { roll: -0.06 }), eye([0.25, -0.05], [16, 34], [0.1, 0.3], { roll: 0.1 })],
    mouth: mouth({ w: 0.17, up: 0.005, dn: 0.005, curve: 0.06, tilt: 0.035, teeth: 0, teethLow: 0, nr: -0.05 }),
  },
  confused: {
    label: 'Bingung', shake: 0, eyes: [eye([-0.2, 0.05], [86, 84], [0.05, 0.3]), eye([0.3, -0.12], [70, 72], [0.02, 0.1])],
    mouth: mouth({ w: 0.12, up: 0.035, dn: 0.045, curve: -0.03, tilt: -0.03, cx: 0.03, drool: 1.2, nx: 0.17, ny: 0.05, nr: 0.26 }),
  },
  disgusted: {
    label: 'Jijik', shake: 0.15, eyes: [eye([0.2, -0.1], [10, 16], [-0.035, -0.32], { roll: -0.2 }), eye([-0.05, -0.1], [12, 16], [-0.03, -0.32], { roll: 0.2 })],
    mouth: mouth({ w: 0.19, up: 0.06, dn: 0.085, curve: -0.06, lick: 1, drool: 0.8, np: -0.08 }),
  },
  terrified: {
    label: 'Panik', shake: 1, eyes: [eye([0, 0], [90, 90], [0.06, 0.45], { iris: 0.17, pupil: 0.1 }), eye([0, 0], [90, 90], [0.06, 0.45], { iris: 0.17, pupil: 0.1 })],
    mouth: mouth({ cy: -0.4, w: 0.15, up: 0.1, dn: 0.17, curve: -0.03, tongue: 0.6, sweat: 1, ny: 0.05 }),
  },
  furious: {
    label: 'Ngamuk', shake: 0.7, eyes: [eye([0.08, -0.04], [42, 66], [-0.03, -0.5], { roll: -0.4, iris: 0.2, pupil: 0.12, blood: 1.1 }), eye([-0.08, -0.04], [42, 66], [-0.03, -0.5], { roll: 0.4, iris: 0.2, pupil: 0.12, blood: 1.1 })],
    mouth: mouth({ w: 0.21, up: 0.1, dn: 0.13, curve: -0.035, tongue: 1, drool: 0.7, heat: 1 }),
  },
};

// ---------- Pose ----------
// hands = pergelangan [x, y, z, puter, tekuk, genggam, nunjuk]; elbow = arah siku; feet = [x, y, z, jinjit, serong].

const HAND = [0, 0, 0.42, 0];
const pose = (o) => ({
  x: 0, y: 1.32, z: 0, yaw: 0, pitch: 0, roll: 0, tw: 0, hx: 0, hy: 0, hz: 0, hp: 0, hr: 0, hw: 0,
  skx: 0, skz: 0, fx: 1, fz: 1, cheek: 0, chest: 0, spray: 0,
  hands: [[-0.61, 1.28, 0.14, ...HAND], [0.61, 1.28, 0.14, ...HAND]],
  elbow: [[-0.6, 0, -0.7], [0.6, 0, -0.7]],
  feet: [[-0.35, 0, 0.02, 0, -0.45], [0.35, 0, 0.02, 0, 0.45]], ...o,
});

export const POSES = {
  idle: {
    label: 'Diam', at: 0.4,
    run(t) {
      const b = Math.sin(t * 1.5), s = Math.sin(t * 0.8);
      return pose({ y: 1.32 + b * 0.008, x: s * 0.02, roll: s * 0.025, pitch: b * 0.015, hx: s * 0.03, hp: b * 0.03 });
    },
  },
  scratch: {
    label: 'Garuk', at: 1.0, expr: 'neutral',
    eyes: [eye([0, 0], [-4, 14], [0.03, 0.5]), eye([0, 0], [-4, 14], [0.03, 0.5])],
    mouth: mouth({ cy: -0.4, w: 0.15, up: 0.1, dn: 0.16, curve: -0.02, tongue: 0.7, drool: 0.6 }),
    run(t) {
      const s = Math.sin(t * 15) * (Math.sin(t * 1.6) > -0.6 ? 1 : 0), b = Math.sin(t * 1.3);
      return pose({
        yaw: 0.6, y: 1.24, z: -0.2, pitch: 0.5 + b * 0.03, hy: -0.12, hz: 0.1, hp: 0.14, hr: -0.08, cheek: 1,
        hands: [[-0.5, 1.5, -0.12, 1.4, 0.5, 0.8, 0], [0.36, -0.7 + s * 0.035, 0.3 + s * 0.02, Math.PI - 0.4, -0.35, 0.75 + s * 0.2, 0]],
        elbow: [[-1, 0.2, -0.8], [0.7, -0.8, 0.1]],
        feet: [[-0.3, 0, 0.12, 0, -0.35], [0.36, 0, -0.1, 0, 0.45]],
      });
    },
  },
  sprint: {
    label: 'Kabur', at: 0.22, expr: 'terrified',
    run(t) {
      const p = t * 8.4, s = Math.sin(p);
      const leg = (a, side) => {
        const z = Math.sin(a), lift = Math.max(0, Math.cos(a));
        return [side * 0.17, 0.04 + lift * 0.3 + Math.max(0, -z) * 0.62 + Math.max(0, z) * 0.26, z * 0.88, z < 0 ? -z * 1.35 : -z * 0.5, side * 0.08];
      };
      return pose({
        yaw: 1.02, y: 1.42 - Math.abs(Math.cos(p)) * 0.17, z: -0.1, pitch: 0.42, tw: s * 0.28, hz: 0.06, hy: -0.06, hp: -0.12, hw: -0.4,
        skz: -0.2, fx: 1.04, fz: 1.25,
        hands: [[-0.66, 2.0 + s * 0.2, 0.15 + s * 0.95, 0.6, -0.5, 0.18, 0], [0.66, 2.0 - s * 0.2, 0.15 - s * 0.95, -0.6, -0.5, 0.18, 0]],
        elbow: [[-0.8, -0.5, -0.5], [0.8, -0.5, -0.5]],
        feet: [leg(p + Math.PI, -1), leg(p, 1)],
      });
    },
  },
  cough: {
    label: 'Batuk', at: 0.62, expr: 'disgusted',
    eyes: [eye([0, 0], [-6, 8], [-0.04, -0.25]), eye([0, 0], [-6, 8], [-0.04, -0.25])],
    run(t) {
      const u = (t / 1.7) % 1, hit = (a) => (u > a ? Math.exp(-(u - a) * 13) : 0), k = Math.min(1, hit(0.24) + hit(0.44) * 0.8);
      const inh = Math.sin(clamp(u / 0.24, 0, 1) * Math.PI);
      return pose({
        yaw: 0.7, y: 1.2, z: -0.35, pitch: 0.74 - inh * 0.12 + k * 0.1, hy: -0.24 + inh * 0.06 - k * 0.05, hz: 0.12 + k * 0.05, hp: 0.3 - inh * 0.15 + k * 0.1,
        chest: 1, spray: u > 0.24 && u < 0.72 ? 1 : 0, open: k,
        hands: [[0, 0, 0, -1.2, -0.2, 0.35, 0], [0.5, 1.02, 0.72, 0, 0.1, 0.4, 0]],
        elbow: [[-1, -0.4, -0.2], [0.8, 0, -0.5]],
        feet: [[-0.32, 0, 0.1, 0, -0.4], [0.36, 0, -0.12, 0, 0.45]],
      });
    },
    mouthAt: (p) => mouth({ cy: -0.4, w: 0.19, up: 0.04 + 0.05 * p.open, dn: 0.06 + 0.09 * p.open, curve: -0.06, tongue: 0.5, drool: 1.2 }),
  },
  rant: {
    label: 'Ngomel', at: 0.7, expr: 'furious',
    run(t) {
      const s = Math.sin(t * 7), c = Math.sin(t * 3.5);
      return pose({
        y: 1.2 + Math.abs(s) * 0.03, pitch: 0.12 + s * 0.05, roll: -0.08 + c * 0.05, tw: c * 0.18, hy: -0.06 + s * 0.025, hp: 0.05 + s * 0.08, hw: -0.45, hr: c * 0.08, hz: 0.04,
        fx: 1.12,
        hands: [[-0.95, 2.16 + s * 0.12, 0.42, Math.PI, -0.5, 0.38, 0], [1.3, 2.42 + s * 0.05, 0.3 + s * 0.05, 1.2, 0, 1.45, 1]],
        elbow: [[-0.3, -1, -0.3], [0.2, -1, -0.2]],
        feet: [[-0.46, 0, 0.04, 0, -0.5], [0.46, 0, 0.0, 0, 0.5]],
      });
    },
  },
};

// ---------- Badan ----------

const H_TOP = 1.33, H_HEM = -0.48, BELT = 0.44, K = 26;
// Profil jubah: [tinggi, setengah lebar, setengah tebal]
const ROBE = [[-0.6, 0.44, 0.34], [-0.48, 0.43, 0.335], [-0.1, 0.395, 0.315], [0.24, 0.35, 0.29], [0.44, 0.3, 0.25], [0.64, 0.335, 0.275], [0.86, 0.36, 0.285], [1.02, 0.355, 0.27], [1.14, 0.3, 0.235], [1.24, 0.215, 0.195], [1.33, 0.165, 0.17], [1.42, 0.14, 0.16]];
function profile(h, k) {
  let i = 1;
  while (i < ROBE.length - 3 && ROBE[i + 1][0] < h) i++;
  const a = ROBE[i - 1], b = ROBE[i], c = ROBE[i + 1], d = ROBE[i + 2], t = clamp((h - b[0]) / (c[0] - b[0]), 0, 1), t2 = t * t, t3 = t2 * t;
  const m0 = ((c[k] - a[k]) / (c[0] - a[0])) * (c[0] - b[0]), m1 = ((d[k] - b[k]) / (d[0] - b[0])) * (c[0] - b[0]);
  return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1;
}
// Bukaan depan jubah: V di dada, tumpang tindih mulai dari tali.
const gap = (h) => (h > 0.58 ? 0.92 * Math.pow((h - 0.58) / (H_TOP - 0.58), 0.75) : -0.2 * clamp((0.58 - h) / 0.12, 0, 1));

const M = 68, R = 9, UP = new V3(0, 1, 0);

export class Zib {
  constructor() {
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.rig.scale.setScalar(SCALE);
    this.head = new THREE.Group();
    this.rig.add(this.head);
    this.root.add(this.rig);
    this.t = 0;
    this.expr = 'neutral';
    this.pose = 'idle';
    const skin = (o) => new THREE.MeshPhysicalMaterial({ ...skinProps, ...o });
    this.vc = skin();
    this.headMat = skin();
    this.headVc = skin();
    this.headFlat = skin({ vertexColors: false, side: THREE.DoubleSide });
    this.bagMat = skin({ vertexColors: false });
    this.flat = skin({ vertexColors: false, color: SKIN.clone().lerp(SKIN_LIGHT, 0.2) });
    this.mu = { uM1: { value: new THREE.Vector4() }, uM2: { value: new THREE.Vector4() } };
    this.spine = Array.from({ length: K + 1 }, () => ({ p: new V3(), T: new V3(), X: new V3(), F: new V3() }));
    this.fr = { p: new V3(), T: new V3(), X: new V3(), F: new V3() };
    this.buildHead();
    this.buildMouth();
    this.buildEyes();
    this.buildRobe();
    this.buildLimbs();
    this.buildDrops();
    this.reset();
  }

  mesh(parent, geo, mat, ink = INK_MAT) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    if (ink) addInk(m, ink);
    parent.add(m);
    return m;
  }
  tube(rings, sides, mat, ink = INK_MAT, closed = false) {
    const t = new Tube(rings, sides, mat, closed);
    t.mesh.castShadow = t.mesh.receiveShadow = true;
    if (ink) addInk(t.mesh, ink);
    this.rig.add(t.mesh);
    return t;
  }

  buildHead() {
    this.headMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.mu);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nuniform vec4 uM1, uM2;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vObj.z > 0.1) {
            float ms = (vObj.x - uM1.x) / uM1.z;
            if (abs(ms) < 1.0) {
              float mc = uM1.y + uM2.z * ms * ms + uM2.w * ms, mp = pow(1.0 - ms * ms, 0.45);
              if (vObj.y < mc + uM2.x * mp && vObj.y > mc - uM2.y * mp) discard;
            }
          }`);
    };
    this.mesh(this.head, meshFromSdf(sdHead, [0, -0.03, 0.03], 300, 230, paintHead), this.headMat);

    const ear = meshFromSdf((x, y, z) => Math.max(ell(x, y, z, 0, 0, 0, 0.1, 0.165, 0.05), -ell(x, y, z, 0.01, 0.02, 0.052, 0.06, 0.11, 0.042)), [0, 0, -0.018], 56, 44,
      (c, x, y, z, ao, n) => paint(c, x, y, z, ao, n, z > 0 && Math.hypot(x / 0.06, (y - 0.02) / 0.11) < 1 ? 0.6 : 0));
    for (const side of [-1, 1]) {
      const m = this.mesh(this.head, ear, this.headVc);
      m.position.set(side * 0.445, -0.15, 0.0);
      m.rotation.set(0, side * 0.45, side * -0.2);
      m.scale.x = side;
    }

    // Rambut jarang yang berdiri nggak keruan.
    const r = rng(31), hair = new THREE.MeshBasicMaterial({ color: INK });
    for (let i = 0; i < 30; i++) {
      const az = r() * TAU, el = 0.35 + r() * 1.05, d = new V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      if (d.z > 0.5) continue;
      const t = castOut(sdBase, 0, 0.05, 0, d.x, d.y, d.z), a = d.clone().multiplyScalar(t - 0.01).add(new V3(0, 0.05, 0)), L = 0.07 + r() * 0.12;
      const side = new V3(r() - 0.5, r() * 0.5, r() - 0.5).multiplyScalar(L * 1.3), b = a.clone().addScaledVector(d, L * 0.6), c = a.clone().addScaledVector(d, L).add(side);
      const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, b, c), 7, 0.0065, 5);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const u = Math.floor(k / 6) / 7, q = new THREE.QuadraticBezierCurve3(a, b, c).getPoint(u);
        p.setXYZ(k, lerp(q.x, p.getX(k), 1.1 - u * 0.75), lerp(q.y, p.getY(k), 1.1 - u * 0.75), lerp(q.z, p.getZ(k), 1.1 - u * 0.75));
      }
      this.head.add(new THREE.Mesh(g, hair));
    }

    // Urat jidat, nongol pas ngamuk.
    this.veins = new THREE.Group();
    const vm = skinVein();
    for (const pts of [[[-0.3, 0.2], [-0.24, 0.29], [-0.27, 0.37], [-0.18, 0.45]], [[-0.24, 0.29], [-0.15, 0.32]], [[0.31, 0.17], [0.25, 0.27], [0.29, 0.34], [0.2, 0.42]], [[0.25, 0.27], [0.17, 0.3]]]) {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V3(x, y, castOut(sdBase, x, y, 0, 0, 0, 1, 0.9))));
      this.veins.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.011, 7), vm));
    }
    this.head.add(this.veins);
  }

  buildMouth() {
    this.lip = new Tube(M, 12, this.headFlat, true);
    this.head.add(this.lip.mesh);
    this.rim = Array.from({ length: M }, () => new V3());
    const g = new THREE.BufferGeometry(), idx = [], col = new Float32Array(M * R * 3);
    this.cavPos = new THREE.BufferAttribute(new Float32Array(M * R * 3), 3);
    const a = new THREE.Color('#7a2f3d'), b = new THREE.Color('#1c070c'), k = new THREE.Color();
    for (let j = 0; j < R; j++) {
      for (let i = 0; i < M; i++) {
        k.copy(a).lerp(b, Math.min(1, (j / (R - 1)) * 2.2)).toArray(col, (j * M + i) * 3);
        if (j < R - 1) {
          const n = (i + 1) % M, p = j * M;
          idx.push(p + i, p + n, p + M + i, p + n, p + M + n, p + M + i);
        }
      }
    }
    g.setAttribute('position', this.cavPos);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    const cav = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    cav.frustumCulled = false;
    this.head.add(cav);

    const tg = new THREE.SphereGeometry(1, 18, 14), p = tg.attributes.position, pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, pw(p.getX(i)), pw(p.getY(i)), pw(p.getZ(i)));
    tg.computeVertexNormals();
    const mats = ['#d9c584', '#c9b06a', '#b89a55'].map((color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.6, envMapIntensity: 0.4 }));
    const ink = new THREE.MeshBasicMaterial({ color: '#2a1014', side: THREE.BackSide }), r = rng(29);
    // [posisi, lebar, panjang]
    const up = [[-0.8, 0.02, 0.035], [-0.56, 0.023, 0.05], [-0.3, 0.024, 0.045], [-0.03, 0.026, 0.055], [0.24, 0.024, 0.04], [0.52, 0.024, 0.055], [0.78, 0.02, 0.035]];
    const low = [[-0.68, 0.02, 0.035], [-0.42, 0.023, 0.045], [-0.12, 0.021, 0.034], [0.36, 0.023, 0.05], [0.66, 0.02, 0.034]];
    this.teeth = [up, low].flatMap((list, row) => list.map(([s, w, len]) => {
      const m = new THREE.Mesh(tg, mats[Math.floor(r() * 3)]);
      m.userData = { row, s, w, len, tilt: (r() - 0.5) * 0.55 };
      addInk(m, ink).scale.setScalar(1.18);
      this.head.add(m);
      return m;
    }));
    const tm = new THREE.MeshPhysicalMaterial({ color: '#a9525f', roughness: 0.38, clearcoat: 0.9, envMapIntensity: 0.4 });
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), tm);
    this.head.add(this.tongue);
    this.lick = new Tube(24, 18, tm);
    addInk(this.lick.mesh, INK_THIN);
    this.head.add(this.lick.mesh);

    const spit = new THREE.MeshPhysicalMaterial({ color: '#d3dfcf', roughness: 0.08, transparent: true, opacity: 0.85, clearcoat: 1 });
    this.drool = [[0.68, 0.13, 0], [-0.6, 0.05, 2]].map(([s, len, ph]) => {
      const grp = new THREE.Group();
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.008, 1, 10).translate(0, -0.5, 0), spit), drop = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 10), spit);
      grp.add(line, drop);
      this.head.add(grp);
      return { g: grp, line, drop, s, len, ph };
    });
  }

  buildEyes() {
    const veins = veinTexture(), colors = { sclera: '0.90, 0.80, 0.46', edge: '0.78, 0.50, 0.22', iris: '0.42, 0.24, 0.05', irisDark: '0.20, 0.10, 0.02', irisRim: '0.06, 0.03, 0.01' };
    this.eyes = [-1, 1].map((side) => {
      const d = { x: side * 0.175, y: -0.075, r: 0.142 }, g = new THREE.Group(), r = d.r, mat = eyeMaterial(veins, colors);
      g.position.set(d.x, d.y, frontZ(d.x, d.y) - r * 0.5);
      g.rotation.y = side * 0.2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.94, 44, 30), mat);
      ball.receiveShadow = true;
      const open = 1.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(open) * r * 1.02, r * 0.085, 12, 52).translate(0, 0, Math.cos(open) * r), this.headFlat);
      const hood = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 40, 28, 0, TAU, open, Math.PI - open).rotateX(Math.PI / 2), this.headFlat);
      addInk(ring, INK_THIN);
      g.add(ball, ring, hood);
      // Kantung mata dua lapis.
      for (const [q, w] of [[1.22, 0.1], [1.5, 0.075]]) {
        const pts = Array.from({ length: 15 }, (_, n) => {
          const a = lerp(0.6, Math.PI - 0.6, n / 14), x = d.x + Math.cos(a) * r * q, y = d.y - Math.sin(a) * r * q * 0.92;
          return new V3(x, y, frontZ(x, y) - r * w * 0.25 - (n % 14 ? 0 : 0.02));
        });
        const bag = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, r * w, 10), this.bagMat);
        addInk(bag, inkMaterial(0.005, INK));
        this.head.add(bag);
      }
      const lid = (sign) => {
        const pv = new THREE.Group(), lr = r * 0.98, edge = new THREE.Mesh(new THREE.TorusGeometry(lr, r * 0.045, 10, 52).rotateX(Math.PI / 2), this.headFlat);
        addInk(edge, INK_THIN);
        pv.add(new THREE.Mesh(new THREE.SphereGeometry(lr, 40, 20, 0, TAU, 0, Math.PI / 2), this.headFlat), edge);
        pv.scale.y = sign;
        return pv;
      };
      const roll = new THREE.Group(), upper = lid(1), lower = lid(-1);
      roll.add(upper, lower);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.08, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(-0.3, 0.32, 0.9).normalize().multiplyScalar(r * 0.92);
      g.add(roll, glint);
      this.head.add(g);
      // Alis: gundukan kulit yang bisa naik, turun, dan miring.
      const brow = this.mesh(this.head, new THREE.SphereGeometry(1, 30, 18).scale(0.165, 0.036, 0.06), this.headFlat, INK_THIN);
      brow.userData = { x: side * 0.17, y: 0.1 };
      brow.castShadow = false;
      return { d, side, g, ball, u: mat.userData.u, roll, upper, lower, glint, brow, cur: null };
    });
  }

  buildRobe() {
    const map = robeTexture();
    this.robeMat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    const cloth = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    this.orange = cloth('#d06c2c');
    const rope = cloth('#a08864'), dark = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide });

    // Badan jubah, satu lembar dari ujung bawah sampai kerah.
    const s = (this.robe = new Sheet(42, 112, this.robeMat)), r = rng(12);
    s.mesh.castShadow = s.mesh.receiveShadow = true;
    addInk(s.mesh, INK_MAT);
    this.rig.add(s.mesh);
    this.torn = Array.from({ length: s.cols }, () => 0);
    for (let j = 0; j < s.cols;) {
      const n = 4 + Math.floor(r() * 6), d = 0.02 + r() * 0.05;
      for (let q = 0; q < n && j < s.cols; q++, j++) this.torn[j] = d * (1 - Math.abs((q / n) * 2 - 1));
    }
    const c = new THREE.Color();
    for (let i = 0; i < s.rows; i++) {
      for (let j = 0; j < s.cols; j++) {
        const h = lerp(H_HEM, H_TOP, i / (s.rows - 1)), a = (j / (s.cols - 1)) * TAU, k = i * s.cols + j;
        const dirt = clamp(1 - (h - H_HEM) / 0.35, 0, 1) * 0.35 + 0.25 * clamp(Math.sin(a * 3 + 1) * Math.sin(h * 7 + 2) - 0.55, 0, 1) + 0.25 * Math.exp(-Math.pow((h - BELT) / 0.06, 2));
        c.setRGB(1, 1, 1).lerp(new THREE.Color('#7a5a3c'), dirt).toArray(s.c.array, k * 3);
        s.uv.setXY(k, (a / TAU) * 4, h / TILE);
      }
    }
    this.collar = this.tube(74, 12, this.orange, INK_THIN);
    this.belt = this.tube(60, 10, rope, INK_THIN, true);
    this.tails = [-1, 1].map((side) => ({ side, len: side < 0 ? 0.52 : 0.44, tube: this.tube(16, 10, rope, INK_THIN) }));
    this.knot = this.mesh(this.rig, new THREE.SphereGeometry(1, 20, 14).scale(0.06, 0.055, 0.045), rope, INK_THIN);
    this.pockets = [-1, 1].map((side) => {
      const mk = (mat) => { const q = new Sheet(7, 9, mat); q.mesh.receiveShadow = true; this.rig.add(q.mesh); return q; };
      const o = { side, edge: mk(dark), face: mk(this.robeMat), band: mk(this.orange) };
      for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) o.face.uv.setXY(i * 9 + j, 0.3 + (j / 8) * 0.55, 0.2 + (i / 6) * 0.6);
      return o;
    });
    // Dada kurus di balik kerah.
    this.chest = this.mesh(this.rig, meshFromSdf((x, y, z) => {
      let d = ell(x, y, z, 0, 0, 0, 0.27, 0.36, 0.2);
      d += z > 0 ? 0.01 * Math.sin(y * 42 + Math.abs(x) * 14) * clamp((0.2 - y) / 0.1, 0, 1) + 0.02 * Math.exp(-Math.pow(x / 0.03, 2)) : 0;
      return d;
    }, [0, 0, 0], 90, 70, (c2, x, y, z, ao, n) => paint(c2, x, y, z, ao, n, z > 0 ? 0.3 * clamp(Math.sin(y * 42 + Math.abs(x) * 14), 0, 1) : 0)), this.vc, null);
    this.neck = this.tube(26, 20, this.flat);
    this.cords = [-1, 1].map((side) => ({ side, tube: this.tube(20, 10, this.flat, null) }));
  }

  buildLimbs() {
    const flat = this.flat, r = rng(6);
    // Sandal: kiri monster hijau, kanan pink dekil.
    const sole = (x, y, z) => Math.max(ell(x, y, z, 0, 0.035, 0.06, 0.225, 0.06, 0.37), -y);
    const slipper = (side) => {
      const g = new THREE.Group(), green = side < 0;
      const f = (x, y, z) => {
        let u = ell(x, y, z, 0, 0.11, 0.19, green ? 0.2 : 0.195, green ? 0.17 : 0.135, 0.225);
        if (green) u += 0.011 * Math.sin(x * 48) * Math.sin(y * 44 + 1) * Math.sin(z * 46);
        return Math.max(smin(sole(x, y, z), u, 0.03), -y);
      };
      const A = new THREE.Color(green ? '#45ab84' : '#cf3f80'), B = new THREE.Color(green ? '#2b7a63' : '#94285c'), S = new THREE.Color('#9a6a4d');
      this.mesh(g, meshFromSdf(f, [0, 0.07, 0.1], 120, 90, (c, x, y, z, ao) => {
        c.copy(A).lerp(B, clamp((1 - ao) * 0.8 + (y < 0.065 ? 0.6 : 0), 0, 1));
        if (!green) c.lerp(S, clamp(1.6 - Math.hypot((x - 0.06) / 0.12, (z - 0.36) / 0.11) - 0.2 * Math.sin(x * 60), 0, 0.85));
        else c.lerp(new THREE.Color('#6cd0a4'), clamp(Math.sin(x * 48) * Math.sin(y * 44 + 1) * Math.sin(z * 46) * -0.6, 0, 0.5));
      }), this.vc);
      const heel = this.mesh(g, new THREE.SphereGeometry(1, 28, 20).scale(0.085, 0.1, 0.19), flat);
      heel.position.set(0, 0.14, -0.1);
      if (green) {
        const col = new THREE.MeshPhysicalMaterial({ color: '#45ab84', roughness: 0.7 }), white = new THREE.MeshPhysicalMaterial({ color: '#e9e2c4', roughness: 0.3, clearcoat: 1 }), blk = new THREE.MeshBasicMaterial({ color: '#160d12' });
        for (const s of [-1, 1]) {
          const e = this.mesh(g, new THREE.SphereGeometry(s < 0 ? 0.056 : 0.048, 20, 14), white, INK_THIN);
          e.position.set(s * 0.095, 0.235, 0.28);
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), blk);
          p.position.set(s * 0.1, 0.24, 0.28 + (s < 0 ? 0.047 : 0.039));
          g.add(p);
          const c = new THREE.QuadraticBezierCurve3(new V3(s * 0.09, 0.25, 0.17), new V3(s * 0.1, 0.38, 0.15), new V3(s * 0.19, 0.37, 0.15));
          this.mesh(g, new THREE.TubeGeometry(c, 12, 0.017, 8), col, INK_THIN);
          const tip = this.mesh(g, new THREE.SphereGeometry(0.026, 12, 10), col, INK_THIN);
          tip.position.set(s * 0.19, 0.37, 0.15);
        }
        const lipG = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14).scale(0.115, 0.034, 0.05), blk);
        lipG.position.set(0, 0.12, 0.372);
        g.add(lipG);
        for (let i = 0; i < 5; i++) {
          const t = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.035, 6), white);
          t.position.set(-0.07 + i * 0.035, i % 2 ? 0.105 : 0.135, 0.418 - Math.abs(i - 2) * 0.012);
          t.rotation.z = i % 2 ? 0 : Math.PI;
          g.add(t);
        }
      }
      this.rig.add(g);
      return g;
    };
    this.legs = [-1, 1].map((side) => ({ side, foot: slipper(side), tube: this.tube(26, 14, flat), hip: new V3(), knee: new V3(), ankle: new V3() }));

    // Tangan: telapak, empat jari kurus, dan jempol.
    const seg = (len, r0, r1) => {
      const pts = [];
      for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.sin(a) * r1, -len - Math.cos(a) * r1)); }
      for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
      return new THREE.LatheGeometry(pts, 10);
    };
    const nail = new THREE.MeshPhysicalMaterial({ color: '#4a3a3a', roughness: 0.4 });
    const finger = (hand, x, y, rz, l1, l2) => {
      const a = new THREE.Group(), b = new THREE.Group();
      a.position.set(x, y, 0);
      a.rotation.z = rz;
      this.mesh(a, seg(l1, 0.026, 0.021), flat, INK_THIN);
      b.position.y = -l1;
      this.mesh(b, seg(l2, 0.024, 0.011), flat, INK_THIN);
      const n = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.01, 0.02, 0.006), nail);
      n.position.set(0, -l2 + 0.005, 0.01);
      b.add(n);
      a.add(b);
      hand.add(a);
      return { a, b };
    };
    this.arms = [-1, 1].map((side) => {
      const hand = new THREE.Group();
      hand.scale.setScalar(1.3);
      const palm = this.mesh(hand, new THREE.SphereGeometry(1, 24, 18).scale(0.075, 0.11, 0.04), flat, INK_THIN);
      palm.position.y = -0.08;
      const fingers = [[-0.055, -0.15, -0.2, 0.1, 0.11], [-0.019, -0.172, -0.06, 0.12, 0.13], [0.019, -0.17, 0.07, 0.115, 0.125], [0.053, -0.145, 0.2, 0.09, 0.1]]
        .map(([x, y, rz, a, b]) => finger(hand, -side * -x, y, -side * -rz, a + r() * 0.01, b));
      const thumb = finger(hand, -side * 0.06, -0.05, -side * 0.75, 0.08, 0.08);
      this.rig.add(hand);
      const sleeve = this.tube(26, 18, this.robeMat), cuff = this.tube(8, 18, this.orange, INK_THIN);
      tubeUV(sleeve, 2, 2);
      return { side, hand, fingers, thumb, sleeve, cuff, skin: this.tube(16, 12, flat), S: new V3(), E: new V3(), W: new V3() };
    });
  }

  buildDrops() {
    const water = new THREE.MeshPhysicalMaterial({ color: '#a9dcf2', roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.9 });
    const goo = new THREE.MeshPhysicalMaterial({ color: '#b4cc3e', roughness: 0.15, clearcoat: 1 });
    const g = new THREE.SphereGeometry(0.03, 14, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * (1 - p.getY(i) * 26), p.getY(i) * 2.2, p.getZ(i) * (1 - p.getY(i) * 26));
    g.computeVertexNormals();
    this.sweat = Array.from({ length: 6 }, (_, i) => {
      const m = this.mesh(this.head, g, water, INK_THIN);
      m.userData = { a: ((i + 0.5) / 6) * 2.4 - 1.2, ph: (i * 0.37) % 1 };
      return m;
    });
    const r = rng(15);
    this.goo = Array.from({ length: 22 }, () => {
      const m = this.mesh(this.rig, g, goo, INK_THIN);
      m.userData = { ph: r(), sx: (r() - 0.5) * 0.8, sy: (r() - 0.35) * 0.9, sp: 1.3 + r() * 1.1, s: 0.6 + r() * 0.9 };
      return m;
    });
    this.sprayOn = 0;
  }

  setExpression(name) { this.expr = name; this.exprLocked = true; }
  setPose(name) {
    this.pose = name;
    this.poseT = 0;
    this.exprLocked = false;
    this.expr = POSES[name].expr || 'neutral';
  }
  target() {
    const P = this.exprLocked ? {} : POSES[this.pose], E = EXPRESSIONS[this.expr], body = POSES[this.pose].run(this.poseT);
    return { pose: body, mouth: P.mouthAt ? P.mouthAt(body) : P.mouth || E.mouth, eyes: P.eyes || E.eyes, shake: P.expr ? E.shake * 0.4 : E.shake };
  }
  reset() {
    this.poseT = 0;
    this.poseCur = this.mouthCur = null;
    this.exprLocked = false;
    this.sprayOn = 0;
    for (const e of this.eyes) e.cur = null;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.t += dt;
    this.poseT += dt;
    const T = this.target(), first = !this.poseCur, k = first ? 1 : 1 - Math.exp(-dt * 11), kp = first ? 1 : 1 - Math.exp(-dt * 22);
    delete T.pose.open;
    if (first) {
      this.poseCur = structuredClone(T.pose);
      this.mouthCur = { ...T.mouth };
    }
    const c = this.poseCur;
    for (const key in c) {
      if (Array.isArray(c[key])) c[key].forEach((a, i) => a.forEach((v, j) => { a[j] = lerp(v, T.pose[key][i][j], kp); }));
      else c[key] = lerp(c[key], T.pose[key], kp);
    }
    for (const key in this.mouthCur) this.mouthCur[key] = lerp(this.mouthCur[key], T.mouth[key], k);

    this.root.rotation.y = c.yaw;
    this.updateSpine(c);
    this.updateHead(c, dt, first, T.shake);
    this.updateMouth();
    this.updateEyes(T.eyes, k);
    this.updateLegs(c);
    this.updateRobe(c, dt, first);
    this.updateArms(c);
    this.updateDrops(c, dt);

    const heat = this.mouthCur.heat, tint = WHITE.clone().lerp(HOT, heat);
    this.headMat.color.copy(tint);
    this.headVc.color.copy(tint);
    this.headFlat.color.copy(SKIN).lerp(SKIN_LIGHT, 0.1).multiply(tint);
    this.bagMat.color.copy(SKIN).lerp(SKIN_DARK, 0.4).multiply(tint);
    this.veins.visible = heat > 0.15;
    this.veins.scale.setScalar(0.97 + 0.035 * heat + 0.006 * Math.sin(this.t * 11));
  }

  // Tulang punggung: makin ke atas makin bungkuk.
  updateSpine(c) {
    const p = new V3(c.x, c.y, c.z), step = H_TOP / K;
    for (let i = 0; i <= K; i++) {
      const u = i / K, a = c.pitch * (0.35 + 0.65 * u) + 0.03 + 0.42 * u * u, r = c.roll * (0.4 + 0.6 * u), s = this.spine[i], w = c.tw * u;
      s.T.set(Math.sin(r) * Math.cos(a), Math.cos(r) * Math.cos(a), Math.sin(a));
      s.X.set(Math.cos(w), 0, -Math.sin(w));
      s.X.addScaledVector(s.T, -s.X.dot(s.T)).normalize();
      s.F.crossVectors(s.X, s.T);
      s.p.copy(p);
      p.addScaledVector(s.T, step);
    }
    this.hem = this.hem || new THREE.Vector2();
  }
  frame(h) {
    const o = this.fr;
    if (h <= 0) {
      const b = this.spine[0], q = Math.pow(-h / 0.48, 1.3), up = clamp(-h / 0.2, 0, 1);
      o.p.copy(b.p);
      o.p.addScaledVector(b.T, -Math.min(-h, 0.1));
      o.p.y -= Math.max(0, -h - 0.1);
      o.p.x += this.hem.x * q;
      o.p.z += this.hem.y * q;
      o.T.copy(b.T).lerp(UP, up).normalize();
      o.X.copy(b.X);
      o.F.crossVectors(o.X, o.T).normalize();
      return o;
    }
    const f = Math.min(K, (h / H_TOP) * K), i = Math.min(K - 1, Math.floor(f)), t = f - i, a = this.spine[i], b = this.spine[i + 1];
    o.p.lerpVectors(a.p, b.p, t);
    o.T.lerpVectors(a.T, b.T, t);
    o.X.lerpVectors(a.X, b.X, t);
    o.F.lerpVectors(a.F, b.F, t);
    if (h > H_TOP) o.p.addScaledVector(o.T, h - H_TOP);
    return o;
  }
  // Titik di permukaan jubah pada sudut a (0 = depan) dan tinggi h.
  cloth(a, h, off, out, f = this.frame(h)) {
    const c = this.poseCur, q = clamp(-(h - 0.2) / 0.68, 0, 1), sx = Math.sin(a), cz = Math.cos(a);
    const fold = 1 + (0.012 + 0.05 * q) * (0.6 * Math.sin(a * 7 + 1) + 0.4 * Math.sin(a * 12 + 2.3)) + 0.02 * Math.exp(-Math.pow((h - BELT) / 0.1, 2)) * Math.sin(a * 19);
    const w = profile(h, 1) * lerp(1, c.fx, q) * fold + off, d = profile(h, 2) * lerp(1, c.fz, q) * fold + off;
    out.copy(f.p).addScaledVector(f.X, sx * w).addScaledVector(f.F, cz * d);
    // Kain kedorong paha dan betis.
    if (h < 0.15) {
      for (const l of this.legs) {
        for (const [A, B] of [[l.hip, l.knee], [l.knee, l.ankle]]) {
          const bx = B.x - A.x, by = B.y - A.y, bz = B.z - A.z, s = clamp(((out.x - A.x) * bx + (out.y - A.y) * by + (out.z - A.z) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
          const dx = out.x - A.x - bx * s, dz = out.z - A.z - bz * s, dy = out.y - A.y - by * s, need = 0.15 + off;
          // Dorong ke arah luar jubah kalau titiknya di belakang permukaan kaki.
          const side = dx * (sx * f.X.x + cz * f.F.x) + dz * (sx * f.X.z + cz * f.F.z), r2 = dx * dx + dy * dy + dz * dz - side * side;
          if (r2 < need * need) {
            const push = (Math.sqrt(need * need - r2) - side) * Math.min(1, (need * need - r2) / (need * need * 0.45));
            if (push > 0 && push < 0.75) { out.x += (sx * f.X.x + cz * f.F.x) * push; out.z += (sx * f.X.z + cz * f.F.z) * push; }
          }
        }
      }
    }
    return out;
  }

  updateRobe(c, dt, first) {
    const t = this.t, hipX = c.x, hipZ = c.z, hipY = c.y;
    if (first) this.cl = { x: c.skx, z: c.skz, vx: 0, vz: 0, px: hipX, pz: hipZ, py: hipY };
    const s = this.cl;
    s.x -= (hipX - s.px) * 1.4;
    s.z -= (hipZ - s.pz) * 1.4;
    s.vz += (hipY - s.py) * 1.2;
    s.px = hipX; s.pz = hipZ; s.py = hipY;
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      s.vx += ((c.skx + Math.sin(t * 1.1) * 0.01 - s.x) * 60 - s.vx * 6) * h;
      s.vz += ((c.skz + Math.sin(t * 0.9) * 0.01 - s.z) * 60 - s.vz * 6) * h;
      s.x = clamp(s.x + s.vx * h, -0.4, 0.4);
      s.z = clamp(s.z + s.vz * h, -0.4, 0.4);
    }
    this.hem.set(s.x, s.z);

    let row = -1, f = null, g = 0, h0 = 0;
    const cols = this.robe.cols;
    this.robe.fill((v, u, o, k) => {
      const i = Math.floor(k / cols);
      if (i !== row) { row = i; h0 = lerp(H_HEM, H_TOP, v); g = gap(h0); }
      const h = i === 0 ? h0 - this.torn[k % cols] : h0;
      if (i === 0 || k % cols === 0) f = this.frame(h);
      const over = g < 0 ? 0.022 * clamp((u - 0.93) / 0.03, 0, 1) - 0.012 * clamp((0.07 - u) / 0.03, 0, 1) : 0;
      this.cloth(lerp(g, TAU - g, u), h, over, o, f);
    });

    // Kerah, tali, dan kantong nempel ke permukaan jubah.
    const p = new V3(), a = new V3(), b = new V3(), T = new V3(), N = new V3(), B = new V3();
    const at = (fn, u, o) => { const [an, h, off] = fn(u); return this.cloth(an, h, off, o); };
    const strip = (tube, fn, wide, r, closed) => {
      const n = tube.rings;
      for (let i = 0; i < n; i++) {
        const u = i / (closed ? n : n - 1);
        at(fn, closed ? u + 0.01 : Math.min(1, u + 0.012), a);
        at(fn, closed ? u - 0.01 : Math.max(0, u - 0.012), b);
        T.subVectors(a, b).normalize();
        at(fn, u, p);
        const [an, h] = fn(u), fr = this.frame(h);
        N.copy(fr.X).multiplyScalar(Math.sin(an) / profile(h, 1)).addScaledVector(fr.F, Math.cos(an) / profile(h, 2)).normalize();
        B.crossVectors(N, T).normalize();
        const q = closed ? 1 : Math.min(1, Math.sqrt(Math.min(u, 1 - u) * n * 0.45) + 0.05);
        tube.ring(i, p, B.multiplyScalar(wide), N, r * q);
      }
      tube.done();
    };
    const gT = gap(H_TOP);
    strip(this.collar, (u) => {
      if (u < 0.36) { const h = lerp(0.47, H_TOP, u / 0.36); return [-Math.max(-0.12, gap(h)), h, 0.028]; }
      if (u > 0.64) { const h = lerp(H_TOP, 0.47, (u - 0.64) / 0.36); return [-TAU + Math.max(-0.12, gap(h)), h, 0.012]; }
      return [lerp(-gT, -TAU + gT, (u - 0.36) / 0.28), H_TOP + 0.02 * Math.sin(((u - 0.36) / 0.28) * Math.PI), 0.02];
    }, 2.0, 0.036);
    strip(this.belt, (u) => [u * TAU, BELT, 0.012], 1.35, 0.03, true);
    for (const l of this.tails) strip(l.tube, (u) => [0.05 + l.side * (0.03 + 0.2 * Math.sqrt(u)) + 0.03 * Math.sin(t * 1.7 + l.side), BELT - l.len * u, 0.045 + 0.02 * u], 1.4, 0.026);
    this.cloth(0.05, BELT, 0.045, this.knot.position);
    for (const o of this.pockets) {
      const put = (sheet, a0, a1, h0b, h1b, off) => sheet.fill((v, u, q) => this.cloth(o.side * lerp(a0, a1, o.side > 0 ? u : 1 - u), lerp(h0b, h1b, v) - 0.02 * Math.pow(Math.abs(u * 2 - 1), 3) * (v < 0.1 ? -1 : 0), off, q));
      put(o.edge, 0.44, 1.12, -0.165, 0.175, 0.012);
      put(o.face, 0.47, 1.09, -0.15, 0.16, 0.018);
      put(o.band, 0.47, 1.09, 0.105, 0.16, 0.024);
    }
    const fr = this.frame(0.96);
    this.chest.position.copy(fr.p);
    this.chest.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fr.X, fr.T, fr.F));
  }

  updateHead(c, dt, first, shake) {
    const m = this.mouthCur, t = this.t, top = this.spine[K], tgt = new V3(c.hx + m.nx, 0.68 + c.hy + m.ny, 0.36 + c.hz).add(top.p);
    if (first) { this.hp = tgt.clone(); this.hv = new V3(); }
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      this.hv.addScaledVector(tgt.clone().sub(this.hp).multiplyScalar(260).addScaledVector(this.hv, -19), h);
      this.hp.addScaledVector(this.hv, h);
    }
    const lag = this.hp.clone().sub(tgt);
    this.head.position.copy(this.hp);
    this.head.position.x += Math.sin(t * 50) * 0.009 * shake;
    this.head.rotation.set(c.hp + m.np + clamp(lag.z, -0.3, 0.3), c.hw + Math.sin(t * 0.6) * 0.04, c.hr - m.nr * 0.8 - clamp(lag.x, -0.3, 0.3), 'YXZ');
    this.head.updateMatrix();

    // Leher: keluar dari kerah, melengkung maju ke pangkal tengkorak.
    const f = this.frame(1.14), a = f.p.clone(), F = f.F.clone(), X = f.X.clone(), b = new V3(0, -0.22, -0.02).applyMatrix4(this.head.matrix), hu = new V3(0, 1, -0.15).normalize().transformDirection(this.head.matrix);
    const L = a.distanceTo(b), p1 = a.clone().addScaledVector(f.T, L * 0.42), p2 = b.clone().addScaledVector(hu, -L * 0.36);
    const at = (u, o) => { const w = 1 - u; return o.set(0, 0, 0).addScaledVector(a, w * w * w).addScaledVector(p1, 3 * w * w * u).addScaledVector(p2, 3 * w * u * u).addScaledVector(b, u * u * u); };
    const run = (tube, off, rad) => {
      const p = new V3(), q0 = new V3(), q1 = new V3(), T = new V3(), N = X.clone(), B = new V3(), n = tube.rings;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        T.subVectors(at(Math.min(1, u + 0.02), q1), at(Math.max(0, u - 0.02), q0)).normalize();
        N.addScaledVector(T, -N.dot(T)).normalize();
        B.crossVectors(N, T);
        at(u, p);
        if (off) p.addScaledVector(N, off(u)[0]).addScaledVector(B, off(u)[1]);
        tube.ring(i, p, N, B.negate(), rad(u));
      }
      tube.done();
    };
    run(this.neck, null, (u) => lerp(0.15, 0.125, Math.min(1, u * 2)) + 0.03 * u * u + 0.004 * Math.sin(u * 40));
    for (const k of this.cords) run(k.tube, (u) => [k.side * lerp(0.035, 0.1, u), lerp(0.125, 0.07, u)], () => 0.03);
    this.neckF = F;
  }

  updateMouth() {
    const q = { ...this.mouthCur }, t = this.t, open = clamp((q.up + q.dn - 0.08) / 0.12, 0, 1);
    q.dn += Math.sin(t * 6) * 0.006 * open;
    this.mu.uM1.value.set(q.cx, q.cy, q.w, 0);
    this.mu.uM2.value.set(q.up, q.dn, q.curve, q.tilt);
    const mid = (s) => q.cy + q.curve * s * s + q.tilt * s, prof = (s) => Math.pow(Math.max(0, 1 - s * s), 0.45);
    const top = (s) => mid(s) + q.up * prof(s), bot = (s) => mid(s) - q.dn * prof(s);
    const n = new V3(), tan = new V3(), B = new V3(), at = new V3(), center = new V3();
    for (let i = 0; i < M; i++) {
      const a = (i / M) * TAU, s = Math.cos(a), sn = Math.sin(a), x = q.cx + q.w * s;
      const y = Math.abs(sn) < 1e-6 ? mid(s) : sn > 0 ? top(s) : bot(s);
      this.rim[i].set(x, y, frontZ(x, y));
      center.add(this.rim[i]);
    }
    center.divideScalar(M);
    const depth = 0.02 + Math.min(0.24, (q.up + q.dn) * 1.3);
    for (let i = 0; i < M; i++) {
      const p = this.rim[i];
      tan.subVectors(this.rim[(i + 1) % M], this.rim[(i + M - 1) % M]).normalize();
      gradient(sdBase, p.x, p.y, p.z, n, 0.02);
      B.crossVectors(tan, n).normalize();
      n.crossVectors(B, tan).normalize();
      const s = clamp((p.x - q.cx) / q.w, -1, 1), r = lerp(0.012, 0.02, prof(s));
      at.copy(p).addScaledVector(B, r * 0.9);
      this.lip.ring(i, at, n, B, r);
      const cx = lerp(p.x, q.cx, 0.6), cs = (cx - q.cx) / q.w;
      for (let j = 0; j < R; j++) {
        const u = j / (R - 1);
        this.cavPos.setXYZ(j * M + i, lerp(p.x, cx, u), lerp(p.y, mid(cs), u), lerp(p.z, center.z, u) - 0.006 - depth * Math.sqrt(1 - (1 - u) * (1 - u)));
      }
    }
    this.lip.done();
    this.cavPos.needsUpdate = true;

    for (const m of this.teeth) {
      const { row, s, w, len, tilt } = m.userData, H = top(s) - bot(s), L = Math.min(len * lerp(1, 1.5, open), H * 0.55) * (row ? q.teethLow : q.teeth);
      m.visible = L > 0.012;
      if (!m.visible) continue;
      const x = q.cx + q.w * s, y = row ? bot(s) + L / 2 - 0.005 : top(s) - L / 2 + 0.006;
      m.position.set(x, y, frontZ(x, y) - 0.018);
      m.rotation.set(0, -Math.atan2(frontZ(x + 0.03, y) - frontZ(x - 0.03, y), 0.06), tilt);
      m.scale.set(w * Math.min(1.15, q.w / 0.18), L / 2 + 0.004, 0.018);
    }
    this.tongue.visible = q.dn > 0.05 && q.lick < 0.5;
    const ty = mid(0) - q.dn * 0.7;
    this.tongue.position.set(q.cx, ty, frontZ(q.cx, ty) - 0.1);
    this.tongue.scale.set(q.w * lerp(0.45, 0.6, q.tongue), q.dn * lerp(0.25, 0.42, q.tongue) + 0.006, 0.075);

    this.lick.mesh.visible = q.lick > 0.1;
    if (this.lick.mesh.visible) {
      const y0 = mid(0.2) - q.dn * 0.45, x0 = q.cx + 0.04, z = frontZ(x0, y0), sw = Math.sin(t * 3) * 0.012;
      const curve = new THREE.CatmullRomCurve3([new V3(x0 - 0.02, y0, z - 0.12), new V3(x0, y0, z + 0.015), new V3(x0 + 0.025, y0 - 0.07, z + 0.06), new V3(x0 + 0.04 + sw, y0 - 0.17 * q.lick, z + 0.045)]), N = new V3(1, 0, 0), c = new V3();
      for (let i = 0; i < 24; i++) {
        const u = i / 23;
        curve.getPoint(u, c);
        curve.getTangent(u, tan);
        N.addScaledVector(tan, -N.dot(tan)).normalize();
        B.crossVectors(tan, N);
        this.lick.ring(i, c, N.clone().multiplyScalar(2.2), B, 0.025 * (u > 0.75 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.75) / 0.25, 2))) : 1) + 0.001);
      }
      this.lick.done();
    }
    for (const d of this.drool) {
      d.g.visible = q.drool > 0.05;
      const x = q.cx + q.w * d.s, y = bot(d.s) - 0.008, L = d.len * q.drool * (1 + 0.3 * Math.sin(t * 1.8 + d.ph));
      d.g.position.set(x, y, frontZ(x, y) + 0.02);
      d.g.rotation.set(-this.head.rotation.x, 0, -this.head.rotation.z);
      d.line.scale.y = L;
      d.drop.position.y = -L;
      d.drop.scale.set(1, 1.4, 1);
    }
  }

  updateEyes(targets, k) {
    this.eyes.forEach((e, i) => {
      const g = targets[i];
      if (!e.cur) e.cur = { ...g };
      for (const key in g) e.cur[key] = lerp(e.cur[key], g[key], k);
      const s = e.cur, t = this.t, dart = Math.sin(t * 0.7) > 0.95 ? 0.14 : 0;
      e.ball.rotation.set(-s.pitch, s.yaw + dart - e.g.rotation.y * 0.7, 0);
      e.u.uIris.value = s.iris;
      e.u.uPupil.value = s.pupil;
      e.u.uBlood.value = s.blood;
      const ph = (t + i * 0.12) % 3.9, blink = this.noBlink ? 0 : ph < 0.24 ? Math.sin((ph / 0.24) * Math.PI) : 0;
      const lu = lerp(s.lu, -10, blink), ll = lerp(s.ll, 10, blink);
      e.roll.rotation.z = s.roll - e.side * s.tilt * 0.25;
      e.upper.rotation.x = (-lu * Math.PI) / 180;
      e.lower.rotation.x = (ll * Math.PI) / 180;
      e.glint.visible = lu > 26;
      const { x, y } = e.brow.userData, by = y + s.up - blink * 0.01;
      e.brow.position.set(x, by, frontZ(x, Math.min(by, 0.2)) - 0.012);
      e.brow.rotation.set(-0.2, e.side * 0.35, -e.side * s.tilt);
    });
  }

  // Lutut/siku: dua tulang, ditarik ke arah hint. Kalau kejauhan, tulangnya ikut molor.
  joint(a, b, l1, l2, hint, out) {
    const d = new V3().subVectors(b, a), D = Math.max(0.05, d.length()), s = Math.max(1, D / (l1 + l2 - 0.004));
    l1 *= s; l2 *= s;
    d.divideScalar(D);
    const x = (D * D + l1 * l1 - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = hint.clone().addScaledVector(d, -hint.dot(d)).normalize();
    return out.copy(a).addScaledVector(d, x).addScaledVector(p, h);
  }
  along(tube, a, m, b, u0, u1, rad, sharp = 0.5) {
    const p1 = m.clone().multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(b, -0.5), n = tube.rings, T = new V3(), N = new V3(0.2, 0.1, 1), B = new V3(), p = new V3(), q0 = new V3(), q1 = new V3();
    const at = (u, o) => {
      const w = 1 - u, k = u < 0.5 ? u * 2 : u * 2 - 1, A = u < 0.5 ? a : m, C = u < 0.5 ? m : b;
      o.set(0, 0, 0).addScaledVector(a, w * w).addScaledVector(p1, 2 * w * u).addScaledVector(b, u * u);
      return o.multiplyScalar(1 - sharp).addScaledVector(A, (1 - k) * sharp).addScaledVector(C, k * sharp);
    };
    for (let i = 0; i < n; i++) {
      const u = lerp(u0, u1, i / (n - 1));
      T.subVectors(at(u + 0.05, q1), at(u - 0.05, q0)).normalize();
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      tube.ring(i, at(u, p), N, B, rad(u, i / (n - 1)));
    }
    tube.done();
    return T;
  }

  updateLegs(c) {
    const base = this.spine[0], hint = new V3();
    this.legs.forEach((l, i) => {
      const f = c.feet[i];
      l.foot.position.set(f[0], f[1], f[2]);
      l.foot.rotation.set(f[3], f[4], 0, 'YXZ');
      l.hip.copy(base.p).addScaledVector(base.X, l.side * 0.165);
      l.hip.y -= 0.08;
      l.ankle.set(0, 0.19, -0.12).applyEuler(l.foot.rotation).add(l.foot.position);
      hint.set(Math.sin(f[4]) * 0.7, 0, 1);
      this.joint(l.hip, l.ankle, 0.57, 0.52, hint, l.knee);
      this.along(l.tube, l.hip, l.knee, l.ankle, 0, 1, (u) => lerp(0.085, 0.058, u) + 0.022 * Math.exp(-Math.pow((u - 0.5) / 0.06, 2)) + 0.018 * Math.exp(-Math.pow((u - 0.68) / 0.1, 2)) + 0.02 * Math.exp(-Math.pow((u - 1) / 0.06, 2)), 0.7);
    });
  }

  updateArms(c) {
    const f = this.frame(1.0), P = f.p.clone(), X = f.X.clone(), F = f.F.clone(), T0 = f.T.clone(), hint = new V3(), Y = new V3(), Z = new V3(), Xh = new V3(), mat = new THREE.Matrix4(), tmp = new V3();
    const ch = this.frame(0.84), chest = ch.p.clone().addScaledVector(ch.F, 0.36).addScaledVector(ch.X, -0.2);
    this.arms.forEach((a, i) => {
      const h = c.hands[i];
      a.S.copy(P).addScaledVector(X, a.side * 0.22).addScaledVector(T0, 0.05);
      a.W.set(h[0], h[1], h[2]);
      if (i === 1 && c.cheek > 0.01) a.W.lerp(tmp.set(h[0], h[1], h[2]).applyMatrix4(this.head.matrix), c.cheek);
      if (i === 0 && c.chest > 0.01) a.W.lerp(chest, c.chest);
      hint.set(...c.elbow[i]);
      this.joint(a.S, a.W, 0.58, 0.58, hint, a.E);
      this.along(a.skin, a.S, a.E, a.W, 0.62, 1, (u) => lerp(0.066, 0.046, (u - 0.62) / 0.38), 0.2);
      this.along(a.sleeve, a.S, a.E, a.W, 0, 0.87, (u) => lerp(0.15, 0.13, Math.min(1, u * 2.2)) * Math.sqrt(clamp(u / 0.16 + 0.12, 0, 1)) + 0.03 * clamp((u - 0.5) / 0.35, 0, 1) + 0.006 * Math.sin(u * 42) * Math.exp(-Math.pow((u - 0.5) / 0.18, 2)), 0.2);
      const dir = this.along(a.cuff, a.S, a.E, a.W, 0.75, 0.9, (u, v) => 0.166 + 0.014 * Math.sin(v * Math.PI) - (v === 0 || v === 1 ? 0.012 : 0), 0.2);
      dir.subVectors(a.W, a.E).normalize();
      a.hand.position.copy(a.W);
      Y.copy(dir).negate();
      Z.set(0, 0, 1).addScaledVector(F, 0.3).addScaledVector(dir, 0);
      if (Math.abs(dir.z) > 0.8) Z.set(0, 1, 0);
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      Xh.crossVectors(Y, Z);
      a.hand.quaternion.setFromRotationMatrix(mat.makeBasis(Xh, Y, Z));
      a.hand.rotateY(h[3]);
      a.hand.rotateX(h[4]);
      const wig = Math.sin(this.t * 1.3 + i) * 0.05;
      a.fingers.forEach((g, j) => {
        const curl = h[5] * lerp(1, 0.05, j === (a.side > 0 ? 0 : 0) ? h[6] : 0) * (1 + 0.12 * Math.sin(j * 2.1)) + wig;
        g.a.rotation.x = curl * 0.75;
        g.b.rotation.x = curl * 1.15;
      });
      a.thumb.a.rotation.x = h[5] * 0.5;
      a.thumb.b.rotation.x = h[5] * 0.6;
    });
  }

  updateDrops(c, dt) {
    const t = this.t;
    for (const m of this.sweat) {
      const { a, ph } = m.userData, u = (t * 1.5 + ph) % 1, d = 0.5 + u * 0.24;
      m.visible = this.mouthCur.sweat > 0.3;
      m.position.set(Math.sin(a) * d * 1.05, Math.cos(a) * d * 0.95 + 0.12 - u * u * 0.1, 0.1);
      m.rotation.z = -a;
      m.scale.setScalar(Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.8) * this.mouthCur.sweat + 0.01);
    }
    // Dahak: muncrat dari mulut lalu jatuh.
    this.sprayOn = lerp(this.sprayOn, c.spray > 0.5 ? 1 : 0, 1 - Math.exp(-dt * 14));
    const y = this.mouthCur.cy, o = new V3(0, y - 0.02, frontZ(0, y) + 0.01).applyMatrix4(this.head.matrix), dir = new V3(0, -0.15, 1).normalize().transformDirection(this.head.matrix), vel = new V3();
    for (const m of this.goo) {
      const d = m.userData, u = (t * 1.9 + d.ph) % 1, s = u * 0.62;
      m.visible = this.sprayOn > 0.06;
      if (!m.visible) continue;
      vel.copy(dir).multiplyScalar(d.sp);
      vel.x += d.sx * 0.7;
      vel.y += d.sy * 0.7;
      m.position.copy(o).addScaledVector(vel, s);
      m.position.y -= 1.7 * s * s;
      m.position.y = Math.max(0.03, m.position.y);
      vel.y -= 3.4 * s;
      m.quaternion.setFromUnitVectors(UP, vel.normalize().negate());
      m.scale.setScalar((0.35 + 0.75 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.6)) * d.s * this.sprayOn);
    }
  }

  // Maju sekian detik dengan langkah tetap (untuk sheet dan screenshot).
  settle(expr, poseName, at) {
    this.reset();
    this.setPose(poseName);
    if (expr) this.setExpression(expr);
    this.noBlink = true;
    this.t = 0;
    const loops = { cough: 1.7, sprint: TAU / 8.4 }[poseName] || 1.2, steps = Math.round((loops + at) * 60);
    for (let i = 0; i < steps; i++) this.update(1 / 60);
    this.noBlink = false;
  }
}

function skinVein() {
  return new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: '#8a2138' });
}
