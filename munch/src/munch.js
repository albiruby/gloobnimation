import * as THREE from 'three';
import { V3, lerp, clamp, rng, TAU, ell, smin, gradient, castOut, meshFromSdf, skinProps, inkMaterial, Tube, addInk } from '../../shared/kit.js';

// Satuan: 1 = kira-kira 100 px di model sheet. y = 0 adalah lantai, +z adalah depan.

// ---------- Bentuk ----------

const BODY = [
  [0, 1.12, -0.12, 0.78, 0.68, 0.74, 0],
  [-0.34, 1.26, -0.52, 0.42, 0.46, 0.42, 0.05],
  [0.34, 1.26, -0.52, 0.42, 0.46, 0.42, 0.05],
  [0, 0.76, -0.3, 0.6, 0.28, 0.5, 0.14],
  [0, 1.46, 0.4, 0.7, 0.27, 0.48, 0.2],
  [-0.22, 1.64, 0.36, 0.3, 0.25, 0.36, 0.1],
  [0.22, 1.64, 0.36, 0.3, 0.25, 0.36, 0.1],
  [0, 0.7, 0.36, 0.64, 0.24, 0.52, 0.16],
  [-0.71, 1.1, -0.04, 0.16, 0.33, 0.28, 0.12],
  [0.71, 1.1, -0.04, 0.16, 0.33, 0.28, 0.12],
];

function sdBase(x, y, z) {
  let d = 9;
  for (const b of BODY) {
    const e = ell(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5]);
    d = b[6] ? smin(d, e, b[6]) : e;
  }
  // Lekuk otak: satu belahan tengah dan dua lipatan melintang di punggung.
  if (z < -0.15) {
    const back = clamp((-z - 0.15) / 0.35, 0, 1), ax = Math.abs(x);
    d += back * 0.12 * Math.exp(-Math.pow(x / 0.075, 2));
    d += back * 0.05 * Math.exp(-Math.pow((y - 0.9 - 0.28 * ax + 0.05 * Math.sin(ax * 11)) / 0.05, 2)) * clamp(ax / 0.12, 0, 1);
    d += back * 0.035 * Math.exp(-Math.pow((y - 1.42 + 0.35 * ax * ax - 0.05 * Math.sin(ax * 9)) / 0.045, 2)) * clamp((ax - 0.08) / 0.15, 0, 1);
  }
  return d + 0.008 * Math.sin(x * 8 + 1) * Math.sin(y * 9) * Math.sin(z * 7 + 2);
}
const frontZ = (x, y) => 0.12 + castOut(sdBase, x, y, 0.12, 0, 0, 1, 1.4);

// Urat timbul di punggung dan samping.
function vein(x, y, z) {
  const fade = clamp((0.2 - z) / 0.3, 0, 1);
  if (!fade) return 0;
  const a = Math.abs(Math.sin(3.6 * x + 1.5 * Math.sin(3.1 * y + z * 2) + 0.6));
  const b = Math.abs(Math.sin(3.9 * y + 1.6 * Math.sin(3.3 * x + 2 * z) + 1.1));
  const gate = clamp(0.5 + Math.sin(x * 2.3 + y * 3.7 + z * 2.9), 0, 1);
  return fade * gate * clamp(1 - Math.min(a, b) / 0.085, 0, 1);
}
const sdSkin = (x, y, z) => {
  const d = sdBase(x, y, z);
  return d > 0.1 ? d : d - 0.011 * vein(x, y, z);
};

// ---------- Material ----------

const SKIN = new THREE.Color('#cf4470');
const SKIN_LIGHT = new THREE.Color('#e8708f');
const SKIN_DARK = new THREE.Color('#7a1c44');
const VEIN = new THREE.Color('#a62b58');
const INK = '#3d0f22';
const INK_MAT = inkMaterial(0.014, INK);
const INK_THIN = inkMaterial(0.009, INK);

function paintSkin(c, x, y, z, ao, n) {
  const blotch = 0.5 + 0.5 * Math.sin(x * 4.3 + 2 * Math.sin(z * 3.1)) * Math.sin(y * 5.7 + x * 2);
  c.copy(SKIN).lerp(SKIN_LIGHT, clamp(n.y * 0.5 + blotch * 0.3 - 0.1, 0, 0.7));
  c.lerp(VEIN, vein(x, y, z) * 0.75);
  c.lerp(SKIN_DARK, clamp((1 - ao) * 0.9 + clamp(-n.y, 0, 1) * 0.5, 0, 0.9));
}

// ---------- Ekspresi ----------
// Lidah = 5 titik dari pangkal ke ujung. Mata selalu dua titik hitam; alisnya cuma lipatan kulit.

const mouth = (o) => ({ cx: 0, cy: 1.08, w: 0.7, up: 0.33, dn: 0.43, curve: 0.03, tilt: 0, clench: 0, sy: 1, drool: 1, ...o });
const face = (o) => ({ brow: 0, by: 0, rot: 0, low: 0, sq: 1, ...o });
const both = (o) => [face(o), face({ ...o, rot: -(o.rot || 0) })];

const T_HANG = [[0, 0.74, 0.1], [0.02, 0.93, 0.55], [0.04, 0.88, 1.0], [0.06, 0.62, 1.17], [0.07, 0.4, 1.12]];
const T_RIGHT = [[0, 0.76, 0.1], [0.1, 0.96, 0.55], [0.3, 0.92, 0.98], [0.47, 0.72, 1.08], [0.56, 0.53, 1.03]];
const T_IN = [[0, 0.72, 0.0], [0, 0.78, 0.2], [0, 0.84, 0.4], [0, 0.84, 0.55], [0, 0.8, 0.66]];
const T_OUT = [[0, 0.74, 0.1], [0, 0.92, 0.6], [0, 0.98, 1.05], [0, 1.02, 1.5], [0, 1.14, 1.92]];

export const EXPRESSIONS = {
  neutral: { label: 'Netral', shake: 0, eyes: both({}), mouth: mouth({}), tongue: T_HANG },
  smug: {
    label: 'Songong', shake: 0, eyes: both({ brow: 1, by: 0.012, rot: 0.05, low: 0.7, sq: 0.8 }),
    mouth: mouth({ w: 0.74, up: 0.12, dn: 0.2, curve: 0.25, cy: 1.02, clench: 0.75, sy: 0.9, drool: 0 }), tongue: T_RIGHT,
  },
  confused: {
    label: 'Bingung', shake: 0, eyes: [face({ brow: 1, by: 0.05, rot: 0.3 }), face({ brow: 1, by: 0.085, rot: -0.25 })],
    mouth: mouth({ w: 0.66, up: 0.25, dn: 0.36, curve: -0.04, tilt: 0.16, drool: 0.5 }), tongue: T_RIGHT,
  },
  disgusted: {
    label: 'Jijik', shake: 0.15, eyes: both({ brow: 1, by: 0.02, rot: 0.32, low: 1, sq: 0.55 }),
    mouth: mouth({ up: 0.24, dn: 0.27, curve: -0.16, cy: 1.1, sy: 0.96, drool: 0.7 }), tongue: T_RIGHT,
  },
  terrified: {
    label: 'Panik', shake: 1, eyes: both({ sq: 1.15 }),
    mouth: mouth({ w: 0.62, up: 0.4, dn: 0.5, curve: -0.06, sy: 1.12, drool: 1.3 }), tongue: T_IN,
  },
  furious: {
    label: 'Ngamuk', shake: 0.6, eyes: both({ brow: 1.25, by: 0.012, rot: -0.5, low: 0.7, sq: 0.8 }),
    mouth: mouth({ w: 0.68, up: 0.25, dn: 0.27, curve: -0.07, clench: 1, sy: 0.95, drool: 1 }), tongue: T_IN,
  },
};

// ---------- Pose ----------

const pose = (o) => ({
  y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, sx: 1, sy: 1, fist: 0,
  arms: [[-0.95, 0.42, 0.08], [0.95, 0.42, 0.08]], elbow: 0.13,
  feet: [[-0.4, 0, 0.02, 0], [0.4, 0, 0.02, 0]], ...o,
});

export const POSES = {
  idle: {
    label: 'Diam', at: 0.4,
    run(t) {
      const b = Math.sin(t * 2.3);
      return pose({ sy: 1 + b * 0.015, sx: 1 - b * 0.008, arms: [[-0.95, 0.42 + b * 0.012, 0.08], [0.95, 0.42 + b * 0.012, 0.08]] });
    },
  },
  leap: {
    label: 'Nyaplok', at: 0.38, expr: 'neutral',
    mouth: mouth({ up: 0.38, dn: 0.48, sy: 1.04 }), tongue: T_OUT,
    run(t) {
      const u = (t / 0.95) % 1, air = clamp((u - 0.18) / 0.64, 0, 1), h = 4 * air * (1 - air);
      const sq = u < 0.18 ? Math.sin((u / 0.18) * Math.PI) : 0, sy = 1 - sq * 0.2 + h * 0.03;
      return pose({
        y: h * 0.62 - sq * 0.05, yaw: 0.85, pitch: 0.12 - h * 0.34, sy, sx: 1 / Math.sqrt(sy),
        arms: [[-0.85, 0.55 + h * 0.15, -0.35 * h], [0.85, 0.55 + h * 0.15, -0.35 * h]],
        feet: [[-0.38, h * 0.62, -0.55 * h, h * 1.1], [0.38, h * 0.5, -0.12 * h, h * 0.9]],
      });
    },
  },
  sprint: {
    label: 'Ngebut', at: 0.12, expr: 'neutral',
    mouth: mouth({ up: 0.3, dn: 0.4 }), tongue: T_IN,
    run(t) {
      const p = t * TAU * 2.05, s = Math.sin(p), c = Math.cos(p);
      return pose({
        y: 0.1 + Math.abs(c) * 0.1, yaw: 0.85, pitch: 0.12, roll: s * 0.04, fist: 1, elbow: 0.24,
        arms: [[-1.12, 1.0 - s * 0.12, -s * 0.55], [1.12 - s * 0.12, 1.02 + s * 0.14, s * 0.85]],
        feet: [
          [-0.34, 0.06 + Math.max(0, c) * 0.28 + Math.max(0, -s) * 0.22, s * 0.68, -s * 0.75],
          [0.34, 0.06 + Math.max(0, -c) * 0.28 + Math.max(0, s) * 0.22, -s * 0.68, s * 0.75],
        ],
      });
    },
  },
  lick: {
    label: 'Jilat', at: 1.0, expr: 'neutral',
    mouth: mouth({ up: 0.34, dn: 0.42 }), wave: true,
    tongue: [[0, 0.74, 0.1], [0, 0.9, 0.65], [0, 0.88, 1.2], [0, 1.2, 1.58], [0, 1.68, 1.5]],
    run(t) {
      const b = Math.sin(t * 3.1);
      return pose({ yaw: 0.8, pitch: -0.05 + b * 0.05, y: 0.01, arms: [[-0.98, 0.46, 0.0], [0.98, 0.46, 0.0]] });
    },
  },
  tantrum: {
    label: 'Tantrum', at: 0.2, expr: 'furious',
    mouth: mouth({ up: 0.33, dn: 0.44, curve: -0.05, tilt: 0.05, drool: 1.2 }), tongue: T_IN,
    eyes: both({ brow: 1, by: 0.01, rot: -0.45, low: 1, sq: 0.16 }),
    run(t) {
      const p = t * TAU * 1.6, s = Math.sin(p), a = Math.sin(p * 2);
      return pose({
        y: 0.05 + Math.abs(s) * 0.06, yaw: 0.35, roll: s * 0.12, fist: 1, elbow: 0.2,
        arms: [[-1.08, 1.62 + a * 0.13, 0.12], [1.08, 1.72 - a * 0.13, 0.12]],
        feet: [[-0.42, Math.max(0, s) * 0.34, 0.12, -Math.max(0, s) * 0.5], [0.42, Math.max(0, -s) * 0.34, 0.12, -Math.max(0, -s) * 0.5]],
      });
    },
  },
};

// ---------- Munch ----------

const M = 80, R = 10, TONGUE = 36;
const UPPER = [['f', 0.17], ['f', 0.31], ['b', 0.22], ['b', 0.26], ['b', 0.265], ['b', 0.225], ['f', 0.32], ['f', 0.17]];
const LOWER = [['b', 0.13], ['f', 0.2], ['b', 0.16], ['b', 0.12], ['b', 0.13], ['f', 0.17], ['f', 0.24], ['b', 0.14]];

export class Munch {
  constructor() {
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.rig);
    this.rig.add(this.body);
    this.t = 0;
    this.expr = 'neutral';
    this.pose = 'idle';
    this.vc = new THREE.MeshPhysicalMaterial(skinProps);
    this.flat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN });
    this.mu = { uM1: { value: new THREE.Vector4() }, uM2: { value: new THREE.Vector4() } };
    this.buildBody();
    this.buildMouth();
    this.buildTongue();
    this.buildEyes();
    this.buildLimbs();
    this.reset();
  }

  tint(tube, color) {
    for (let i = 0; i < tube.col.count; i++) tube.col.setXYZ(i, color.r, color.g, color.b);
  }

  buildBody() {
    const geo = meshFromSdf(sdSkin, [0, 1.1, 0], 300, 190, paintSkin);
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
          if (vObj.z > 0.12) {
            float ms = (vObj.x - uM1.x) / uM1.z;
            if (abs(ms) < 1.0) {
              float mc = uM1.y + uM2.z * ms * ms + uM2.w * ms;
              float mp = pow(1.0 - ms * ms, 0.42);
              if (vObj.y < mc + uM2.x * mp && vObj.y > mc - uM2.y * mp) discard;
            }
          }`);
    };
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    addInk(m, INK_MAT);
    this.body.add(m);
  }

  buildMouth() {
    this.lip = new Tube(M, 16, this.vc, true);
    this.tint(this.lip, SKIN.clone().lerp(SKIN_LIGHT, 0.18));
    this.lip.mesh.castShadow = this.lip.mesh.receiveShadow = true;
    addInk(this.lip.mesh, INK_THIN);
    this.body.add(this.lip.mesh);
    this.rim = Array.from({ length: M }, () => new V3());

    const g = new THREE.BufferGeometry(), idx = [], col = new Float32Array(M * R * 3);
    this.cavPos = new THREE.BufferAttribute(new Float32Array(M * R * 3), 3);
    const a = new THREE.Color('#9c2848'), b = new THREE.Color('#1d0510'), k = new THREE.Color();
    for (let j = 0; j < R; j++) {
      for (let i = 0; i < M; i++) {
        k.copy(a).lerp(b, Math.min(1, (j / (R - 1)) * 2.6)).toArray(col, (j * M + i) * 3);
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
    this.body.add(cav);

    // Gigi kotak dan taring. Ujung gigi ada di -y.
    const make = (fang) => {
      const t = new THREE.SphereGeometry(1, 24, 20), p = t.attributes.position;
      const pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
      for (let i = 0; i < p.count; i++) {
        const y = pw(p.getY(i), fang ? 0.75 : 0.5), f = fang ? lerp(0.3, 1, Math.pow((y + 1) / 2, 0.7)) : lerp(0.9, 1, (y + 1) / 2);
        p.setXYZ(i, pw(p.getX(i), 0.55) * f, y, pw(p.getZ(i), 0.6) * f);
      }
      t.computeVertexNormals();
      return t;
    };
    const geo = { b: make(false), f: make(true) };
    const tm = new THREE.MeshPhysicalMaterial({ color: '#e6d9a4', roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 0.4 });
    const toothInk = new THREE.MeshBasicMaterial({ color: '#3a1420', side: THREE.BackSide });
    const metal = new THREE.MeshStandardMaterial({ color: '#aab4bb', metalness: 0.85, roughness: 0.3, envMapIntensity: 1.6 });
    const bg = new THREE.BoxGeometry(0.062, 0.058, 0.03), slot = new THREE.BoxGeometry(0.07, 0.014, 0.034);
    const dark = new THREE.MeshBasicMaterial({ color: '#434b52' });
    const r = rng(31);
    this.rows = [UPPER, LOWER].map((defs, row) => {
      const teeth = defs.map(([type, len], i) => {
        const h = new THREE.Group(), m = new THREE.Mesh(geo[type], tm);
        m.castShadow = true;
        addInk(m, toothInk).scale.set(1.09, 1.05, 1.12);
        if (row) m.rotation.z = Math.PI;
        h.add(m);
        const br = new THREE.Group();
        br.add(new THREE.Mesh(bg, metal), new THREE.Mesh(slot, dark));
        addInk(br.children[0], toothInk).scale.setScalar(1.18);
        h.add(br);
        this.body.add(h);
        return { h, m, br, len, type, tilt: (r() - 0.5) * 0.17, braced: row === 0 ? i > 0 && i < 7 : i < 5 };
      });
      const wire = new Tube(40, 6, metal);
      this.body.add(wire.mesh);
      return { teeth, wire };
    });

    const dm = new THREE.MeshPhysicalMaterial({ color: '#e4f5df', roughness: 0.08, transparent: true, opacity: 0.72, clearcoat: 1 });
    this.spit = new THREE.MeshPhysicalMaterial().copy(dm);
    this.drool = [[-0.62, 0.17, 0], [0.7, 0.13, 1.7], [-0.35, 0.09, 3.1]].map(([s, len, ph]) => this.makeDrop(s, len, ph));
    for (const d of this.drool) this.body.add(d.g);
    // Benang liur dari gigi atas ke bibir bawah.
    this.strands = [-0.8, 0.77].map((s) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 1, 8), this.spit);
      m.userData.s = s;
      this.body.add(m);
      return m;
    });
  }

  makeDrop(s, len, ph) {
    const g = new THREE.Group();
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.011, 1, 10).translate(0, -0.5, 0), this.spit);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), this.spit);
    g.add(line, drop);
    return { g, line, drop, s, len, ph };
  }
  stretchDrop(d, k) {
    const L = d.len * k * (1 + 0.3 * Math.sin(this.t * 1.7 + d.ph));
    d.line.scale.y = L;
    d.drop.position.y = -L;
    d.drop.scale.set(1, 1.4, 1);
  }

  buildTongue() {
    const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.14, envMapIntensity: 0.45 });
    this.tongue = new Tube(TONGUE, 28, mat);
    const c = new THREE.Color(), base = new THREE.Color('#8a3fae'), tip = new THREE.Color('#a45ccb'), groove = new THREE.Color('#5b2180');
    for (let i = 0; i < TONGUE; i++) {
      for (let j = 0; j <= 28; j++) {
        const an = (j / 28) * TAU, top = Math.sin(an) > 0 ? Math.exp(-Math.pow(Math.cos(an) / 0.16, 2)) : 0;
        c.copy(base).lerp(tip, i / (TONGUE - 1)).lerp(groove, top * 0.75);
        this.tongue.col.setXYZ(i * 29 + j, c.r, c.g, c.b);
      }
    }
    this.tongue.mesh.castShadow = this.tongue.mesh.receiveShadow = true;
    addInk(this.tongue.mesh, INK_THIN);
    this.body.add(this.tongue.mesh);
    this.tPts = Array.from({ length: 5 }, () => new V3());
    this.tCurve = new THREE.CatmullRomCurve3(this.tPts, false, 'centripetal');
    this.tDrop = this.makeDrop(0, 0.12, 0.6);
    this.body.add(this.tDrop.g);
    this.swing = { p: new V3(), v: new V3() };
  }

  buildEyes() {
    const black = new THREE.MeshPhysicalMaterial({ color: '#0b0508', roughness: 0.12, clearcoat: 1, envMapIntensity: 0.8 });
    const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const fold = new THREE.SphereGeometry(1, 28, 18).scale(0.125, 0.036, 0.05), line = new THREE.MeshBasicMaterial({ color: INK });
    const n = new V3();
    this.eyes = [-0.19, 0.19].map((x) => {
      const y = 1.68, z = frontZ(x, y), g = new THREE.Group();
      gradient(sdBase, x, y, z, n, 0.02);
      g.position.set(x, y, z);
      g.rotation.set(-Math.asin(n.y) * 0.75, Math.atan2(n.x, n.z) * 0.6, 0);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 28, 20), black);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), white);
      glint.position.set(-0.017, 0.02, 0.043);
      ball.add(glint);
      const brow = new THREE.Mesh(fold, this.flat), low = new THREE.Mesh(fold, this.flat);
      // Garis lipatan cuma di sisi yang menghadap mata.
      for (const [m, y0] of [[brow, -0.011], [low, 0.008]]) {
        const l = new THREE.Mesh(fold, line);
        l.position.set(0, y0, -0.004);
        l.scale.set(0.93, 0.92, 0.96);
        m.add(l);
      }
      g.add(ball, brow, low);
      this.body.add(g);
      return { g, ball, brow, low, cur: null };
    });
  }

  buildLimbs() {
    const toes = [[-0.1, 0.04, 0.15, 0.04], [-0.036, 0.043, 0.2, 0.043], [0.036, 0.045, 0.205, 0.045], [0.106, 0.05, 0.165, 0.052]];
    const f = (x, y, z) => {
      let d = Math.max(Math.hypot(x, z + 0.02) - lerp(0.074, 0.03, clamp((y - 0.1) / 0.12, 0, 1)), y - 0.24);
      d = smin(d, ell(x, y, z, 0, 0.055, 0.05, 0.125, 0.075, 0.15), 0.09);
      let t = 9;
      for (const q of toes) t = Math.min(t, Math.hypot(x - q[0], y - q[1], z - q[2]) - q[3]);
      return Math.max(smin(d, t, 0.025), -y);
    };
    const footGeo = meshFromSdf(f, [0, 0.07, 0.03], 110, 80, (c, x, y, z, ao, n) => paintSkin(c, x, y, z + 2, ao, n));
    const limb = (rings) => {
      const t = new Tube(rings, 14, this.vc);
      this.tint(t, SKIN.clone().lerp(SKIN_LIGHT, 0.12));
      t.mesh.castShadow = t.mesh.receiveShadow = true;
      addInk(t.mesh, INK_MAT);
      this.root.add(t.mesh);
      return t;
    };
    this.legs = [-1, 1].map((side) => {
      const foot = new THREE.Group(), m = new THREE.Mesh(footGeo, this.vc);
      m.scale.x = side;
      m.rotation.y = side * 0.38;
      m.castShadow = true;
      addInk(m, INK_MAT);
      foot.add(m);
      this.root.add(foot);
      return { side, foot, tube: limb(18) };
    });

    const part = (g, geo, x, y, z, rx = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, this.flat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      addInk(m, INK_THIN);
      g.add(m);
      return m;
    };
    const finger = new THREE.CapsuleGeometry(0.021, 0.1, 6, 12), knuckle = new THREE.SphereGeometry(0.036, 16, 12), ball = new THREE.SphereGeometry(1, 24, 18);
    this.arms = [-1, 1].map((side) => {
      const hand = new THREE.Group(), open = new THREE.Group(), fist = new THREE.Group();
      part(open, ball, 0, -0.055, 0).scale.set(0.062, 0.08, 0.042);
      for (const [x, y, rz] of [[-0.045, -0.165, -0.2], [0, -0.18, 0], [0.043, -0.165, 0.2]]) part(open, finger, x, y, 0.012, -0.18, rz);
      part(open, finger, -side * 0.07, -0.08, 0.035, -0.4, -side * 0.75).scale.setScalar(0.85);
      part(fist, ball, 0, -0.075, 0).scale.set(0.085, 0.09, 0.075);
      for (let i = 0; i < 4; i++) part(fist, knuckle, -0.063 + i * 0.042, -0.115, 0.055);
      part(fist, finger, -side * 0.02, -0.06, 0.085, 0, 1.2).scale.setScalar(0.9);
      hand.add(open, fist);
      this.root.add(hand);
      return { side, hand, open, fist, tube: limb(24) };
    });
  }

  setExpression(name) { this.expr = name; this.exprLocked = true; }
  setPose(name) {
    this.pose = name;
    this.poseT = 0;
    this.exprLocked = false;
    this.expr = POSES[name].expr || 'neutral';
  }
  target() {
    const P = this.exprLocked ? {} : POSES[this.pose], E = EXPRESSIONS[this.expr];
    return { pose: POSES[this.pose].run(this.poseT), mouth: P.mouth || E.mouth, tongue: P.tongue || E.tongue, eyes: P.eyes || E.eyes, wave: P.wave, shake: P.expr && !P.eyes ? 0 : E.shake };
  }
  reset() {
    this.poseT = 0;
    this.poseCur = this.mouthCur = this.tongueCur = null;
    this.exprLocked = false;
    for (const e of this.eyes) e.cur = null;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.t += dt;
    this.poseT += dt;
    const T = this.target(), first = !this.poseCur;
    const k = first ? 1 : 1 - Math.exp(-dt * 11), kp = first ? 1 : 1 - Math.exp(-dt * 26);
    if (first) {
      this.poseCur = structuredClone(T.pose);
      this.mouthCur = { ...T.mouth };
      this.tongueCur = structuredClone(T.tongue);
    }
    const c = this.poseCur, t = this.t;
    for (const key of ['y', 'z', 'pitch', 'roll', 'yaw', 'sx', 'sy', 'fist', 'elbow']) c[key] = lerp(c[key], T.pose[key], kp);
    for (const key of ['arms', 'feet']) c[key].forEach((a, i) => a.forEach((v, j) => { a[j] = lerp(v, T.pose[key][i][j], kp); }));
    for (const key in this.mouthCur) this.mouthCur[key] = lerp(this.mouthCur[key], T.mouth[key], k);
    this.tongueCur.forEach((p, i) => p.forEach((v, j) => { p[j] = lerp(v, T.tongue[i][j], k); }));

    const sy = c.sy * this.mouthCur.sy, sh = T.shake;
    this.root.rotation.y = c.yaw;
    // Badan melar dari pinggul, jadi kaki tetap di tempat.
    this.rig.position.set(Math.sin(t * 49) * 0.008 * sh, c.y + 0.55 * (1 - sy), c.z);
    this.rig.rotation.set(c.pitch, 0, c.roll);
    this.body.scale.set(c.sx, sy, c.sx);
    this.rig.updateMatrix();
    this.body.updateMatrix();

    this.updateMouth();
    this.updateTongue(dt, first, T.wave);
    this.updateEyes(T.eyes, k);
    this.updateLimbs(c);
  }

  updateMouth() {
    const q = { ...this.mouthCur }, t = this.t;
    const open = clamp((q.up + q.dn - 0.3) / 0.4, 0, 1) * (1 - q.clench);
    q.dn += Math.sin(t * 5) * 0.012 * open;
    q.up += Math.sin(t * 4 + 1) * 0.008 * open;
    this.mu.uM1.value.set(q.cx, q.cy, q.w, 0);
    this.mu.uM2.value.set(q.up, q.dn, q.curve, q.tilt);
    const mid = (s) => q.cy + q.curve * s * s + q.tilt * s;
    const prof = (s) => Math.pow(Math.max(0, 1 - s * s), 0.42);
    const top = (s) => mid(s) + q.up * prof(s), bot = (s) => mid(s) - q.dn * prof(s);

    const n = new V3(), tan = new V3(), B = new V3(), at = new V3(), center = new V3();
    for (let i = 0; i < M; i++) {
      const a = (i / M) * TAU, s = Math.cos(a), sn = Math.sin(a);
      const x = q.cx + q.w * s, y = Math.abs(sn) < 1e-6 ? mid(s) : sn > 0 ? top(s) : bot(s);
      this.rim[i].set(x, y, frontZ(x, y));
      center.add(this.rim[i]);
    }
    center.divideScalar(M);
    const depth = 0.12 + Math.min(0.85, (q.up + q.dn) * 1.15);
    for (let i = 0; i < M; i++) {
      const p = this.rim[i];
      tan.subVectors(this.rim[(i + 1) % M], this.rim[(i + M - 1) % M]).normalize();
      gradient(sdBase, p.x, p.y, p.z, n, 0.03);
      B.crossVectors(tan, n).normalize();
      n.crossVectors(B, tan).normalize();
      const s = clamp((p.x - q.cx) / q.w, -1, 1), r = lerp(0.055, 0.078, prof(s)) * (1 + 0.1 * Math.sin(i * 0.9));
      at.copy(p).addScaledVector(B, r * 0.8).addScaledVector(n, r * 0.12);
      this.lip.ring(i, at, n, B, r);
      for (let j = 0; j < R; j++) {
        const u = j / (R - 1);
        this.cavPos.setXYZ(j * M + i, lerp(p.x, center.x, u), lerp(p.y, center.y, u), lerp(p.z, center.z, u) - 0.01 - depth * Math.sqrt(1 - (1 - u) * (1 - u)));
      }
    }
    this.lip.done();
    this.cavPos.needsUpdate = true;

    const N = new V3(), BB = new V3();
    this.rows.forEach(({ teeth, wire }, row) => {
      const pts = teeth.map((_, i) => {
        const s = Math.sin(lerp(-1.2, 1.2, i / 7)) * 0.97, x = q.cx + q.w * s, y = row ? bot(s) : top(s);
        return { s, x, y, z: frontZ(x, y) - 0.05 };
      });
      const path = [];
      teeth.forEach((d, i) => {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(7, i + 1)];
        const span = Math.hypot(b.x - a.x, b.z - a.z) / (i === 0 || i === 7 ? 1 : 2);
        const gap = top(p.s) - bot(p.s);
        const L = lerp(Math.min(d.len, gap * 0.48), gap * 0.5 + 0.03, q.clench) + 0.04;
        const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
        d.h.position.set(p.x, p.y + (row ? 1 : -1) * (L / 2 - 0.04), p.z);
        d.h.rotation.set(0, yaw, d.tilt * (1 - q.clench * 0.7));
        d.m.scale.set(Math.min(0.125, span * 0.53), L / 2, 0.062);
        d.br.visible = d.braced;
        const by = (row ? 1 : -1) * (0.085 - L / 2 + 0.02);
        d.br.position.set(0, by, 0.066);
        if (d.braced) path.push(new V3(Math.sin(yaw) * 0.08, by, Math.cos(yaw) * 0.08).add(d.h.position));
      });
      const curve = new THREE.CatmullRomCurve3(path);
      for (let i = 0; i < 40; i++) {
        curve.getPoint(i / 39, at);
        curve.getTangent(i / 39, tan);
        N.set(0, 1, 0).addScaledVector(tan, -tan.y).normalize();
        BB.crossVectors(tan, N);
        wire.ring(i, at, N, BB, 0.0095);
      }
      wire.done();
    });

    for (const d of this.drool) {
      d.g.visible = q.drool > 0.05;
      const x = q.cx + q.w * d.s, y = bot(d.s) - 0.07;
      d.g.position.set(x, y, frontZ(x, y) + 0.055);
      this.stretchDrop(d, q.drool);
    }
    for (const m of this.strands) {
      const s = m.userData.s, x = q.cx + q.w * s, a = top(s) - 0.05, b = bot(s);
      m.visible = q.drool > 0.6 && a - b > 0.15;
      m.scale.y = Math.max(0.01, a - b);
      m.position.set(x, (a + b) / 2, (frontZ(x, a) + frontZ(x, b)) / 2 + 0.025);
    }
  }

  updateTongue(dt, first, wave) {
    // Ujung lidah telat ngikutin badan.
    const w = this.swing, tgt = new V3(0, 0.6, 1.1).applyMatrix4(this.body.matrix).applyMatrix4(this.rig.matrix), acc = new V3();
    if (first) { w.p.copy(tgt); w.v.set(0, 0, 0); }
    for (let i = 0; i < 3; i++) {
      acc.subVectors(tgt, w.p).multiplyScalar(130).addScaledVector(w.v, -9);
      w.v.addScaledVector(acc, dt / 3);
      w.p.addScaledVector(w.v, dt / 3);
    }
    const off = w.p.clone().sub(tgt).clampLength(0, 0.4), t = this.t;
    this.tongueCur.forEach((p, i) => {
      const k = [0, 0, 0.2, 0.65, 1][i];
      this.tPts[i].set(p[0] + off.x * k + Math.sin(t * 2.1 + i * 0.6) * 0.022 * k, p[1] + off.y * k, p[2] + off.z * k);
      if (wave) {
        this.tPts[i].x += Math.sin(t * 3.4 - i * 0.7) * 0.2 * k;
        this.tPts[i].y += Math.sin(t * 3.1 - i * 0.6) * 0.13 * k;
      }
    });
    const c = new V3(), T = new V3(), N = new V3(1, 0, 0), B = new V3(), tb = this.tongue;
    for (let i = 0; i < TONGUE; i++) {
      const u = i / (TONGUE - 1);
      this.tCurve.getPoint(u, c);
      this.tCurve.getTangent(u, T);
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      const end = u > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.8) / 0.2, 2))) : 1;
      const W = lerp(0.23, 0.18, u) * end + 0.002, H = lerp(0.085, 0.062, u) * Math.sqrt(end) + 0.002;
      for (let j = 0; j <= 28; j++) {
        const an = (j / 28) * TAU, ca = Math.cos(an), sa = Math.sin(an);
        const h = H * (sa > 0 ? 1 - 0.45 * Math.exp(-Math.pow(ca / 0.22, 2)) : 1), k = i * 29 + j;
        tb.pos.setXYZ(k, c.x + N.x * ca * W + B.x * sa * h, c.y + N.y * ca * W + B.y * sa * h, c.z + N.z * ca * W + B.z * sa * h);
        const dip = sa > 0 ? -1.1 * Math.sign(ca) * Math.exp(-Math.pow((Math.abs(ca) - 0.18) / 0.14, 2)) : 0;
        const a = ca / W + (dip / W) * 0.35, b = sa / H, e = (1 - end) * 9;
        const nx = N.x * a + B.x * b + T.x * e, ny = N.y * a + B.y * b + T.y * e, nz = N.z * a + B.z * b + T.z * e, l = Math.hypot(nx, ny, nz);
        tb.nor.setXYZ(k, nx / l, ny / l, nz / l);
      }
    }
    tb.done();
    this.tDrop.g.visible = this.tongueCur[4][2] > 0.95;
    this.tDrop.g.position.copy(c).addScaledVector(T, -0.02);
    this.stretchDrop(this.tDrop, 1);
  }

  updateEyes(targets, k) {
    this.eyes.forEach((e, i) => {
      const d = targets[i];
      if (!e.cur) e.cur = { ...d };
      for (const key in d) e.cur[key] = lerp(e.cur[key], d[key], k);
      const s = e.cur, ph = this.t % 3.7;
      const blink = this.noBlink ? 0 : ph < 0.15 ? Math.sin((ph / 0.15) * Math.PI) : 0;
      e.ball.scale.set(1, Math.max(0.1, s.sq * (1 - blink * 0.9)), 1);
      e.brow.visible = s.brow > 0.05;
      e.brow.position.set(0, 0.05 + s.by, 0.006);
      e.brow.rotation.z = s.rot;
      e.brow.scale.setScalar(Math.max(0.01, s.brow));
      e.low.visible = s.low > 0.05;
      e.low.position.set(0, -0.056, 0);
      e.low.scale.setScalar(Math.max(0.01, s.low * 0.8));
    });
  }

  limb(tube, a, m, b, r0, r1, bump) {
    // Kurva lewat sendi tengah m.
    const p1 = new V3().copy(m).multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(b, -0.5);
    const c = new V3(), T = new V3(), N = new V3(0, 0, 1), B = new V3(), n = tube.rings;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), w = 1 - u;
      c.set(0, 0, 0).addScaledVector(a, w * w).addScaledVector(p1, 2 * w * u).addScaledVector(b, u * u);
      T.set(0, 0, 0).addScaledVector(a, -2 * w).addScaledVector(p1, 2 * w - 2 * u).addScaledVector(b, 2 * u).normalize();
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      const r = lerp(r0, r1, u) + bump * Math.exp(-Math.pow((u - 0.52) / 0.13, 2)) + 0.05 * Math.pow(1 - u, 6);
      tube.ring(i, c, N, B, r);
    }
    tube.done();
    return T;
  }

  updateLimbs(c) {
    const a = new V3(), m = new V3(), b = new V3(), down = new V3(0, -1, 0), rig = this.rig.matrix;
    this.arms.forEach((arm, i) => {
      a.set(arm.side * 0.74, 1.1, -0.08).applyMatrix4(this.body.matrix).applyMatrix4(rig);
      b.set(...c.arms[i]).applyMatrix4(rig);
      m.addVectors(a, b).multiplyScalar(0.5).add(new V3(arm.side * c.elbow, -0.02 - c.elbow * 0.3, -0.05));
      const dir = this.limb(arm.tube, a, m, b, 0.066, 0.045, 0.012);
      arm.hand.position.copy(b);
      arm.hand.quaternion.setFromUnitVectors(down, dir);
      arm.open.visible = c.fist < 0.5;
      arm.fist.visible = c.fist >= 0.5;
    });
    this.legs.forEach((leg, i) => {
      const f = c.feet[i];
      leg.foot.position.set(f[0], f[1], f[2]);
      leg.foot.rotation.x = f[3];
      a.set(leg.side * 0.3, 0.64, -0.06).applyMatrix4(this.body.matrix).applyMatrix4(rig);
      b.set(0, 0.1, -0.02).applyEuler(leg.foot.rotation).add(leg.foot.position);
      m.addVectors(a, b).multiplyScalar(0.5).add(new V3(leg.side * 0.05, 0, 0.09));
      this.limb(leg.tube, a, m, b, 0.095, 0.074, 0.012);
    });
  }

  // Maju sekian detik dengan langkah tetap (untuk sheet dan screenshot).
  settle(expr, poseName, at) {
    this.reset();
    this.setPose(poseName);
    if (expr) this.setExpression(expr);
    this.noBlink = true;
    this.t = 0;
    const loops = { sprint: 3 / 2.05, leap: 0.95 * 2, tantrum: 2 / 1.6 }[poseName] || 1;
    const steps = Math.round((loops + at) * 120);
    for (let i = 0; i < steps; i++) this.update(1 / 120);
    this.noBlink = false;
  }
}
