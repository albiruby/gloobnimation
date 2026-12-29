import * as THREE from 'three';
import { V3, lerp, clamp, rng, TAU, ell, smin, gradient, castOut, meshFromSdf, skinProps, inkMaterial, Tube, addInk } from '../../shared/kit.js';

// Satuan: 1 = kira-kira 100 px di model sheet. y = 0 adalah lantai, +z adalah depan.
// Kepala dimodel di ruangnya sendiri, titik nol di tengah kepala.

const HEAD = [
  [0, 0.04, 0, 0.7, 0.62, 0.64, 0],
  [0, -0.28, 0.12, 0.56, 0.36, 0.5, 0.2],
  [-0.4, -0.12, 0.34, 0.26, 0.22, 0.24, 0.14],
  [0.4, -0.12, 0.34, 0.26, 0.22, 0.24, 0.14],
  [-0.31, 0.36, 0.44, 0.24, 0.09, 0.14, 0.1],
  [0.32, 0.31, 0.44, 0.2, 0.08, 0.13, 0.1],
  [0.02, 0.05, 0.62, 0.075, 0.08, 0.13, 0.09],
  [-0.05, 0.02, 0.64, 0.05, 0.045, 0.06, 0.05],
  [0.09, 0.02, 0.64, 0.05, 0.045, 0.06, 0.05],
  [-0.25, 0.1, -0.5, 0.2, 0.2, 0.17, 0.1],
  [0.3, -0.2, -0.46, 0.22, 0.17, 0.16, 0.1],
];
function sdBase(x, y, z) {
  let d = 9;
  for (const b of HEAD) {
    const e = ell(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5]);
    d = b[6] ? smin(d, e, b[6]) : e;
  }
  return d + 0.008 * Math.sin(x * 9 + 1) * Math.sin(y * 10) * Math.sin(z * 8 + 2);
}
const frontZ = (x, y) => castOut(sdBase, x, y, 0, 0, 0, 1, 1.4);
const LUMPS = (() => {
  const r = rng(61), out = [];
  while (out.length < 26) {
    const az = r() * TAU, y = -0.35 + r() * 0.85, dx = Math.sin(az), dz = Math.cos(az), d = castOut(sdBase, 0, y, 0, dx, 0, dz);
    if (dz > 0.1 && y < 0.5) continue;
    out.push([dx * d, y, dz * d, 0.04 + r() * 0.05]);
  }
  return out;
})();
function wrinkle(x, y, z) {
  if (z < 0.05) return 0;
  const line = (d, w) => Math.exp(-Math.pow(d / w, 2)), ax = Math.abs(x), fade = clamp((0.3 - Math.abs(x + 0.02)) / 0.16, 0, 1);
  let m = 0;
  for (const y0 of [0.45, 0.51]) m = Math.max(m, 0.5 * fade * line(y - y0 - 0.012 * Math.sin(x * 11 + y0 * 20) + x * x * 0.3, 0.016));
  // Garis senyum di pipi.
  const c = Math.hypot((ax - 0.36) / 0.3, (y + 0.22) / 0.34);
  const f = clamp((z - 0.12) / 0.2, 0, 1) * clamp((ax - 0.42) / 0.08, 0, 1) * clamp((0.05 - y) / 0.12, 0, 1) * clamp((y + 0.44) / 0.1, 0, 1);
  m = Math.max(m, 0.7 * f * line((c - 1) * 0.3, 0.016));
  return m;
}
function sdHead(x, y, z) {
  let d = sdBase(x, y, z);
  if (d > 0.1) return d;
  for (const b of LUMPS) d = smin(d, Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3] * 0.12, 0.12);
  // Lubang hidung.
  for (const nx of [-0.028, 0.068]) d += 0.03 * Math.exp(-(Math.pow((x - nx) / 0.02, 2) + Math.pow((y + 0.025) / 0.018, 2))) * (z > 0.4 ? 1 : 0);
  return d + 0.016 * wrinkle(x, y, z);
}

// ---------- Material ----------

const SKIN = new THREE.Color('#e67e28');
const SKIN_LIGHT = new THREE.Color('#f39a42');
const SKIN_DARK = new THREE.Color('#a34a16');
const INK = '#35150a';
const INK_MAT = inkMaterial(0.013, INK);
const INK_THIN = inkMaterial(0.008, INK);
const HOT = new THREE.Color(1.0, 0.42, 0.62);
const WHITE = new THREE.Color(1, 1, 1);

function paint(c, x, y, z, ao, n, w = 0, hole = 0) {
  const mott = 0.5 + 0.5 * Math.sin(x * 6.1 + 2 * Math.sin(z * 5.1)) * Math.sin(y * 7.3 + x * 3);
  c.copy(SKIN).lerp(SKIN_LIGHT, clamp(n.y * 0.5 + mott * 0.35 - 0.1, 0, 0.75));
  c.lerp(SKIN_DARK, clamp((1 - ao) * 0.8 + clamp(-n.y, 0, 1) * 0.4 + w * 0.75, 0, 0.92));
  if (hole) c.multiplyScalar(0.25);
}
const paintHead = (c, x, y, z, ao, n) => paint(c, x, y, z, ao, n, wrinkle(x, y, z),
  z > 0.4 && [-0.028, 0.068].some((nx) => Math.hypot((x - nx) / 0.02, (y + 0.025) / 0.016) < 1));

// Mata spiral: garis pilin yang muter terus.
function spiralMaterial() {
  const u = { uIris: { value: 0.5 }, uSpin: { value: 0 }, uBlood: { value: 0 }, uTurns: { value: 2.6 } };
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEye;\nuniform float uIris, uSpin, uBlood, uTurns;')
      .replace('#include <color_fragment>', `
        vec3 e = normalize(vEye);
        float th = acos(clamp(e.z, -1.0, 1.0)), an = atan(e.y, e.x) / 6.2831853;
        vec3 scl = mix(vec3(0.90, 0.84, 0.58), vec3(0.72, 0.56, 0.22), smoothstep(0.5, 1.3, th));
        scl = mix(scl, vec3(0.85, 0.25, 0.12), uBlood * smoothstep(0.35, 1.2, th));
        float q = th / uIris;
        float arm = abs(fract(q * uTurns - an + uSpin) - 0.5) * 2.0;
        float line = smoothstep(0.42, 0.56, arm) * smoothstep(0.04, 0.1, q);
        vec3 iris = mix(vec3(0.03, 0.02, 0.015), vec3(0.62, 0.55, 0.24), line);
        iris = mix(iris, vec3(0.03, 0.02, 0.015), smoothstep(0.84, 0.9, q));
        diffuseColor.rgb = mix(iris, scl, smoothstep(0.97, 1.03, q));`);
  };
  m.userData.u = u;
  return m;
}

// ---------- Ekspresi ----------

const eye = (look, lid, o) => ({ yaw: look[0], pitch: look[1], lu: lid[0], ll: lid[1], roll: 0, iris: 0.5, ...o });
const mouth = (o) => ({
  cx: 0, cy: -0.32, w: 0.55, up: 0.12, dn: 0.17, curve: 0.25, tilt: 0,
  teeth: 1, teethLow: 1, over: 0, tongue: 0, lick: 0, drool: 1, heat: 0, sweat: 0, ...o,
});

export const EXPRESSIONS = {
  grin: { label: 'Nyengir', shake: 0, eyes: [eye([0, 0], [76, 76]), eye([0, 0], [70, 72])], mouth: mouth({}) },
  neutral: {
    label: 'Netral', shake: 0, eyes: [eye([0, 0], [70, 72]), eye([0, 0], [58, 62])],
    mouth: mouth({ w: 0.36, up: 0.008, dn: 0.008, curve: -0.05, cy: -0.27, over: 1, teethLow: 0, drool: 0 }),
  },
  smug: {
    label: 'Songong', shake: 0, eyes: [eye([0.2, -0.12], [8, 34], { roll: -0.08 }), eye([0.2, -0.12], [4, 32], { roll: 0.1 })],
    mouth: mouth({ w: 0.44, up: 0.012, dn: 0.014, curve: 0.15, tilt: 0.05, cy: -0.32, over: 0.75, teethLow: 0, drool: 1.2 }),
  },
  confused: {
    label: 'Bingung', shake: 0, eyes: [eye([0.3, -0.22], [52, 60], { roll: 0.2 }), eye([-0.1, 0.3], [84, 80])],
    mouth: mouth({ w: 0.28, up: 0.075, dn: 0.085, curve: -0.12, tilt: 0.03, cy: -0.27, drool: 0 }),
  },
  disgusted: {
    label: 'Jijik', shake: 0.15, eyes: [eye([0.2, -0.04], [14, 16], { roll: -0.25 }), eye([-0.1, -0.04], [12, 16], { roll: 0.3 })],
    mouth: mouth({ w: 0.3, up: 0.085, dn: 0.11, curve: -0.13, cy: -0.27, lick: 1, drool: 0.5 }),
  },
  terrified: {
    label: 'Panik', shake: 1, eyes: [eye([0, 0], [90, 90], { iris: 0.42 }), eye([0, 0], [90, 90], { iris: 0.42 })],
    mouth: mouth({ w: 0.34, up: 0.12, dn: 0.13, curve: -0.13, cy: -0.27, drool: 0, sweat: 1 }),
  },
  furious: {
    label: 'Ngamuk', shake: 0.7, eyes: [eye([0.08, -0.04], [40, 70], { roll: -0.4, iris: 0.38 }), eye([-0.08, -0.04], [40, 70], { roll: 0.4, iris: 0.38 })],
    mouth: mouth({ w: 0.36, up: 0.2, dn: 0.18, curve: -0.08, cy: -0.29, tongue: 1, drool: 0.6, heat: 1 }),
  },
};

// ---------- Pose ----------
// Tangan relatif ke badan; kaki terhadap lantai. len = panjang per leher.

const pose = (o) => ({
  x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0, len: 0.15, hx: 0, hz: 0, hr: 0, hp: 0, spin: 2.2, free: 0, fx: 0, fy: 0,
  hands: [[-0.27, 0.2, 0.06], [0.27, 0.2, 0.06]],
  feet: [[-0.15, 0, 0.03, 0, -0.35], [0.15, 0, 0.03, 0, 0.35]], ...o,
});

export const POSES = {
  idle: {
    label: 'Diam', at: 0.4, expr: 'grin',
    run(t) {
      return pose({ hx: Math.sin(t * 2.1) * 0.035, hz: Math.sin(t * 1.4) * 0.02, len: 0.15 + Math.sin(t * 4.2) * 0.012 });
    },
  },
  press: {
    label: 'Mental', at: 0.62, expr: 'grin',
    run(t) {
      // Per ditekan pelan, lepas, lalu fisika per yang ngurus sisanya.
      const u = (t / 2.2) % 1, sq = clamp(u / 0.2, 0, 1) * (u < 0.36 ? 1 : 0), jig = u > 0.24 && u < 0.36 ? Math.sin(t * 60) * 0.008 : 0;
      return pose({
        y: -0.17, pitch: 0.1, len: u < 0.36 ? lerp(0.15, -0.09, sq) + jig : 0.17, spin: u < 0.36 ? 1 : 9,
        hands: [[-0.15, 0.2, 0.3], [0.15, 0.2, 0.3]],
        feet: [[-0.47, 0.07, 0.26, -1.15, -0.55], [0.47, 0.07, 0.26, -1.15, 0.55]],
      });
    },
  },
  wobble: {
    label: 'Oleng', at: 0.95, expr: 'grin',
    run(t) {
      const p = t * 4.6, s = Math.sin(p), c = Math.cos(p);
      return pose({
        x: -s * 0.07, y: 0.04 + Math.abs(c) * 0.03, roll: s * 0.22, len: 0.24, hx: s * 0.34, hz: c * 0.12, spin: 6,
        hands: [[-0.46, 0.5 + s * 0.12, 0.1], [0.46, 0.5 - s * 0.12, 0.1]],
        feet: [[-0.21, Math.max(0, s) * 0.12, 0.05, 0, -0.4], [0.21, Math.max(0, -s) * 0.12, 0.05, 0, 0.4]],
      });
    },
  },
  trip: {
    label: 'Nyungsep', at: 0.5, expr: 'terrified', mouth: mouth({ w: 0.42, up: 0.14, dn: 0.18, curve: 0.02, drool: 1, tongue: 0.6 }),
    run(t) {
      const k = t * 9, r = Math.sin(t * 2.4) * 0.07;
      return pose({
        x: 1.08, y: 0.34, z: -0.05, roll: 1.42, free: 1, fx: -0.32 + r * 0.6, fy: 0.68, hr: 0.8 + r, spin: 0.8,
        hands: [[-1.2, -0.28, 0.42], [-0.62, -0.26, 0.4]],
        feet: [[1.5, 0.62 + Math.sin(k) * 0.13, 0.08, -1.2, 1.3], [1.42, 0.98 + Math.sin(k + 2.2) * 0.15, -0.02, -1.4, 1.3]],
      });
    },
  },
  hover: {
    label: 'Terbang', at: 0.8, expr: 'grin',
    run(t) {
      const b = Math.sin(t * 2.6), y = 0.62 + b * 0.08;
      return pose({
        y, len: 0.2, hx: Math.sin(t * 1.7) * 0.06, spin: 34, roll: Math.sin(t * 1.7) * 0.1,
        hands: [[-0.4, 0.36 + b * 0.05, 0.1], [0.4, 0.4 - b * 0.05, 0.1]],
        feet: [[-0.13, y - 0.08 + b * 0.03, -0.02 + Math.sin(t * 3) * 0.06, 0.55, -0.2], [0.13, y - 0.04 - b * 0.03, 0.0 - Math.sin(t * 3) * 0.06, 0.45, 0.2]],
      });
    },
  },
};

// ---------- Bobble ----------

const M = 76, R = 9, COIL = 150;

export class Bobble {
  constructor() {
    this.root = new THREE.Group();
    this.torso = new THREE.Group();
    this.head = new THREE.Group();
    this.root.add(this.torso, this.head);
    this.t = 0;
    this.expr = 'grin';
    this.pose = 'idle';
    this.vc = new THREE.MeshPhysicalMaterial(skinProps);
    this.headMat = new THREE.MeshPhysicalMaterial(skinProps);
    this.headVc = new THREE.MeshPhysicalMaterial(skinProps);
    this.headFlat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN, side: THREE.DoubleSide });
    this.flat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN.clone().lerp(SKIN_LIGHT, 0.25) });
    this.rust = new THREE.MeshStandardMaterial({ color: '#7d6a5e', metalness: 0.7, roughness: 0.42, envMapIntensity: 1.5 });
    this.mu = { uM1: { value: new THREE.Vector4() }, uM2: { value: new THREE.Vector4() } };
    this.buildHead();
    this.buildMouth();
    this.buildEyes();
    this.buildPropeller();
    this.buildBody();
    this.reset();
  }

  mesh(parent, geo, mat, ink = INK_MAT) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    if (ink) addInk(m, ink);
    parent.add(m);
    return m;
  }

  buildHead() {
    this.headMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.mu);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nuniform vec4 uM1, uM2;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vObj.z > 0.0) {
            float ms = (vObj.x - uM1.x) / uM1.z;
            if (abs(ms) < 1.0) {
              float mc = uM1.y + uM2.z * ms * ms + uM2.w * ms, mp = pow(1.0 - ms * ms, 0.45);
              if (vObj.y < mc + uM2.x * mp && vObj.y > mc - uM2.y * mp) discard;
            }
          }`);
    };
    this.mesh(this.head, meshFromSdf(sdHead, [0, 0, 0], 320, 220, paintHead), this.headMat);

    // Telinga: cangkang dengan cekungan.
    const ear = meshFromSdf((x, y, z) => Math.max(ell(x, y, z, 0, 0, 0, 0.14, 0.175, 0.07), -ell(x, y, z, 0.01, 0.01, 0.075, 0.085, 0.115, 0.06)), [0, 0, -0.025], 60, 44,
      (c, x, y, z, ao, n) => paint(c, x, y, z, ao, n, z > 0 && Math.hypot(x / 0.085, y / 0.115) < 1 ? 0.6 : 0));
    for (const side of [-1, 1]) {
      const m = this.mesh(this.head, ear, this.headVc);
      m.position.set(side * 0.79, -0.02, 0.0);
      m.rotation.set(0, side * 0.35, side * -0.12);
      m.scale.x = side;
    }

    // Lakban: tambalan yang nempel ngikutin permukaan kepala.
    const patch = (dir, w, h, rot, color, lift) => {
      const nx = 14, ny = 6, g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, d = new V3(...dir).normalize();
      const ux = new V3().crossVectors(new V3(0, 1, 0), d).normalize(), uy = new V3().crossVectors(d, ux), q = new V3();
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i) * w, b = p.getY(i) * h, ca = Math.cos(rot), sa = Math.sin(rot);
        q.copy(d).multiplyScalar(0.62).addScaledVector(ux, a * ca - b * sa).addScaledVector(uy, a * sa + b * ca).normalize();
        const t = castOut(sdHead, 0, 0, 0, q.x, q.y, q.z, 1.4) + lift;
        p.setXYZ(i, q.x * t, q.y * t, q.z * t);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }));
      m.receiveShadow = true;
      this.head.add(m);
    };
    for (const [d, a] of [[[0.42, 0.5, 0.2], 0.5], [[0.45, 0.36, -0.42], -0.6]]) {
      for (const [rot, k] of [[a, 0], [a + 1.45, 0.008]]) {
        patch(d, 0.335, 0.115, rot, INK, 0.007 + k);
        patch(d, 0.31, 0.092, rot, k ? '#a39b8f' : '#8d867c', 0.011 + k);
      }
    }
    const bolt = new THREE.Group(), n = new V3(0.42, 0.5, 0.2).normalize();
    const t = castOut(sdHead, 0, 0, 0, n.x, n.y, n.z, 1.4);
    this.mesh(bolt, new THREE.CylinderGeometry(0.036, 0.036, 0.09, 14).translate(0, 0.03, 0), this.rust, INK_THIN);
    this.mesh(bolt, new THREE.CylinderGeometry(0.066, 0.07, 0.042, 6).translate(0, 0.085, 0), this.rust, INK_THIN);
    this.mesh(bolt, new THREE.BoxGeometry(0.1, 0.006, 0.014).translate(0, 0.108, 0), new THREE.MeshBasicMaterial({ color: INK }), null);
    bolt.position.copy(n).multiplyScalar(t);
    bolt.quaternion.setFromUnitVectors(new V3(0, 1, 0), n);
    this.head.add(bolt);

    // Keringat panik.
    const drop = new THREE.MeshPhysicalMaterial({ color: '#a9dcf2', roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.9 });
    const dg = new THREE.SphereGeometry(0.036, 16, 12), dp = dg.attributes.position;
    for (let i = 0; i < dp.count; i++) if (dp.getY(i) > 0) dp.setXYZ(i, dp.getX(i) * (1 - dp.getY(i) * 22), dp.getY(i) * 2, dp.getZ(i) * (1 - dp.getY(i) * 22));
    dg.computeVertexNormals();
    this.sweat = Array.from({ length: 8 }, (_, i) => {
      const m = this.mesh(this.head, dg, drop, INK_THIN);
      m.userData = { a: ((i + 0.5) / 8) * 2.6 - 1.3, ph: (i * 0.37) % 1 };
      return m;
    });
  }

  buildMouth() {
    this.lip = new Tube(M, 12, this.headFlat, true);
    this.head.add(this.lip.mesh);
    this.rim = Array.from({ length: M }, () => new V3());
    const g = new THREE.BufferGeometry(), idx = [], col = new Float32Array(M * R * 3);
    this.cavPos = new THREE.BufferAttribute(new Float32Array(M * R * 3), 3);
    const a = new THREE.Color('#a8413a'), b = new THREE.Color('#240806'), k = new THREE.Color();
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

    const tg = new THREE.SphereGeometry(1, 20, 16), p = tg.attributes.position, pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.45);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, pw(p.getX(i)), pw(p.getY(i)), pw(p.getZ(i)));
    tg.computeVertexNormals();
    const mats = ['#e6d596', '#d9c37c', '#cdb468'].map((color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.7, envMapIntensity: 0.4 }));
    const ink = new THREE.MeshBasicMaterial({ color: '#33120a', side: THREE.BackSide });
    // [posisi, lebar, panjang, muncul saat mulut nutup]
    const up = [[-0.84, 0.05, 0.08], [-0.6, 0.06, 0.1], [-0.35, 0.062, 0.12], [-0.1, 0.075, 0.17, 1], [0.17, 0.068, 0.13, 1], [0.47, 0.055, 0.1], [0.68, 0.055, 0.115], [0.87, 0.045, 0.07]];
    const low = [[-0.78, 0.048, 0.07], [-0.52, 0.055, 0.09], [-0.27, 0.05, 0.07], [0.02, 0.055, 0.08], [0.3, 0.06, 0.11], [0.6, 0.05, 0.075], [0.82, 0.045, 0.06]];
    const r = rng(23);
    this.teeth = [up, low].flatMap((list, row) => list.map(([s, w, len, over]) => {
      const m = new THREE.Mesh(tg, mats[Math.floor(r() * 3)]);
      m.userData = { row, s, w, len, over, tilt: (r() - 0.5) * 0.3 };
      addInk(m, ink).scale.setScalar(1.12);
      this.head.add(m);
      return m;
    }));
    const tm = new THREE.MeshPhysicalMaterial({ color: '#c9605c', roughness: 0.38, clearcoat: 0.9, envMapIntensity: 0.4 });
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), tm);
    this.head.add(this.tongue);
    this.lick = new Tube(24, 18, tm);
    addInk(this.lick.mesh, INK_THIN);
    this.head.add(this.lick.mesh);

    const spit = new THREE.MeshPhysicalMaterial({ color: '#e6eee0', roughness: 0.08, transparent: true, opacity: 0.8, clearcoat: 1 });
    this.drool = [[0.5, 0.2, 0], [-0.62, 0.08, 2]].map(([s, len, ph]) => {
      const grp = new THREE.Group();
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.012, 1, 10).translate(0, -0.5, 0), spit), drop = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), spit);
      grp.add(line, drop);
      this.head.add(grp);
      return { g: grp, line, drop, s, len, ph };
    });
  }

  buildEyes() {
    this.eyes = [{ x: -0.32, y: 0.16, r: 0.215, dir: 1 }, { x: 0.33, y: 0.14, r: 0.155, dir: -1 }].map((d) => {
      const g = new THREE.Group(), r = d.r, z = frontZ(d.x, d.y) - r * 0.42, mat = spiralMaterial();
      g.position.set(d.x, d.y, z);
      g.rotation.y = d.x * 0.35;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.94, 48, 32), mat);
      ball.receiveShadow = true;
      const open = 1.22;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(open) * r * 1.03, r * 0.1, 14, 56).translate(0, 0, Math.cos(open) * r), this.headFlat);
      const hood = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 40, 28, 0, TAU, open, Math.PI - open).rotateX(Math.PI / 2), this.headFlat);
      addInk(ring, INK_THIN);
      g.add(ball, ring, hood);
      const lid = (sign) => {
        const pv = new THREE.Group(), lr = r * 0.98;
        const edge = new THREE.Mesh(new THREE.TorusGeometry(lr, r * 0.05, 10, 56).rotateX(Math.PI / 2), this.headFlat);
        addInk(edge, INK_THIN);
        pv.add(new THREE.Mesh(new THREE.SphereGeometry(lr, 40, 20, 0, TAU, 0, Math.PI / 2), this.headFlat), edge);
        pv.scale.y = sign;
        return pv;
      };
      const roll = new THREE.Group(), upper = lid(1), lower = lid(-1);
      roll.add(upper, lower);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.085, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(-0.32, 0.36, 0.87).normalize().multiplyScalar(r * 0.92);
      g.add(roll, glint);
      this.head.add(g);
      return { d, g, ball, u: mat.userData.u, roll, upper, lower, glint, cur: null };
    });
  }

  buildPropeller() {
    const green = new THREE.MeshPhysicalMaterial({ color: '#3fc41f', roughness: 0.28, clearcoat: 1, envMapIntensity: 0.6 });
    const ink = inkMaterial(0.01, '#123d0c');
    this.prop = new THREE.Group();
    this.prop.position.set(0, 0.63, 0);
    const pts = [];
    for (let i = 0; i <= 90; i++) pts.push(new V3(Math.cos(i * 0.28) * 0.036, (i / 90) * 0.15, Math.sin(i * 0.28) * 0.036));
    this.mesh(this.prop, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 180, 0.013, 8), this.rust, INK_THIN);
    this.blades = new THREE.Group();
    this.blades.position.y = 0.17;
    this.blades.rotation.z = 0.07;
    this.mesh(this.blades, new THREE.SphereGeometry(0.048, 20, 14), this.rust, INK_THIN);
    this.rotor = new THREE.Group();
    this.blades.add(this.rotor);
    for (const s of [-1, 1]) {
      const g = new THREE.SphereGeometry(1, 32, 16), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = (p.getX(i) + 1) / 2, w = 0.05 + 0.085 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.72);
        p.setXYZ(i, 0.03 + u * 0.52, p.getY(i) * 0.024 + p.getZ(i) * 0.055, p.getZ(i) * w);
      }
      g.computeVertexNormals();
      const m = this.mesh(this.rotor, g, green, ink);
      m.rotation.y = s > 0 ? 0 : Math.PI;
    }
    this.blur = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.56, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7ef05c', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    this.blades.add(this.blur);
    this.prop.add(this.blades);
    this.head.add(this.prop);
    this.angle = 0.2;
  }

  buildBody() {
    const f = (x, y, z) => {
      let d = ell(x, y, z, 0, 0.35, 0.03, 0.195, 0.175, 0.17);
      d = smin(d, ell(x, y, z, 0, 0.55, 0, 0.15, 0.15, 0.105), 0.12);
      d = smin(d, ell(x, y, z, 0, 0.25, -0.01, 0.155, 0.1, 0.12), 0.08);
      d = smin(d, ell(x, y, z, 0, 0.68, 0, 0.075, 0.06, 0.07), 0.05);
      return d + (z > 0 ? 0.022 * Math.exp(-(x * x + Math.pow(y - 0.33, 2)) / 0.0005) : 0);
    };
    this.mesh(this.torso, meshFromSdf(f, [0, 0.42, 0], 110, 90, (c, x, y, z, ao, n) => paint(c, x, y, z, ao, n, z > 0 && Math.hypot(x, y - 0.33) < 0.018 ? 0.8 : 0)), this.vc);

    this.coil = new Tube(COIL, 8, this.rust);
    this.coil.mesh.castShadow = true;
    addInk(this.coil.mesh, INK_THIN);
    this.root.add(this.coil.mesh);

    const limb = () => {
      const t = new Tube(20, 12, this.flat);
      t.mesh.castShadow = t.mesh.receiveShadow = true;
      addInk(t.mesh, INK_MAT);
      this.root.add(t.mesh);
      return t;
    };
    // Sepatu kets kusam.
    const shoe = meshFromSdf((x, y, z) => {
      let d = ell(x, y, z, 0, 0.055, 0.05, 0.078, 0.06, 0.135);
      d = smin(d, ell(x, y, z, 0, 0.09, -0.02, 0.062, 0.065, 0.07), 0.04);
      return Math.max(Math.min(d, Math.max(ell(x, y, z, 0, 0.02, 0.045, 0.092, 0.05, 0.15), y - 0.032)), -y);
    }, [0, 0.05, 0.03], 80, 60, (c, x, y, z, ao) => {
      c.set(y < 0.034 || z > 0.125 ? '#d8cfbb' : '#6b6259');
      if (y > 0.075 && z > 0.02 && Math.abs(x) < 0.045 && Math.sin(z * 210) > 0.1) c.set('#e6dfd0');
      c.multiplyScalar(lerp(0.65, 1, ao));
    });
    this.legs = [-1, 1].map((side) => {
      const foot = new THREE.Group();
      this.mesh(foot, shoe, this.vc);
      this.root.add(foot);
      return { side, foot, tube: limb() };
    });
    const ball = new THREE.SphereGeometry(1, 20, 14), finger = new THREE.CapsuleGeometry(0.0145, 0.062, 5, 10);
    this.arms = [-1, 1].map((side) => {
      const hand = new THREE.Group();
      this.mesh(hand, ball, this.flat, INK_THIN).scale.set(0.001, 0.001, 0.001);
      const palm = this.mesh(hand, new THREE.SphereGeometry(1, 20, 14).scale(0.044, 0.054, 0.03), this.flat, INK_THIN);
      palm.position.y = -0.035;
      for (const [x, y, rz] of [[-0.031, -0.108, -0.22], [0, -0.118, 0], [0.031, -0.108, 0.22]]) {
        const m = this.mesh(hand, finger, this.flat, INK_THIN);
        m.position.set(x, y, 0.006);
        m.rotation.set(-0.15, 0, rz);
      }
      const th = this.mesh(hand, finger, this.flat, INK_THIN);
      th.position.set(-side * 0.052, -0.05, 0.02);
      th.rotation.z = -side * 0.8;
      this.root.add(hand);
      return { side, hand, tube: limb() };
    });
  }

  setExpression(name) { this.expr = name; this.exprLocked = true; }
  setPose(name) {
    this.pose = name;
    this.poseT = 0;
    this.exprLocked = false;
    this.expr = POSES[name].expr || 'grin';
  }
  target() {
    const P = this.exprLocked ? {} : POSES[this.pose], E = EXPRESSIONS[this.expr];
    return { pose: POSES[this.pose].run(this.poseT), mouth: P.mouth || E.mouth, eyes: E.eyes, shake: P.mouth ? 0.2 : E.shake };
  }
  reset() {
    this.poseT = 0;
    this.poseCur = this.mouthCur = null;
    this.exprLocked = false;
    for (const e of this.eyes) e.cur = null;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.t += dt;
    this.poseT += dt;
    const T = this.target(), first = !this.poseCur, t = this.t;
    const k = first ? 1 : 1 - Math.exp(-dt * 11), kp = first ? 1 : 1 - Math.exp(-dt * 22);
    if (first) {
      this.poseCur = structuredClone(T.pose);
      this.mouthCur = { ...T.mouth };
    }
    const c = this.poseCur;
    for (const key in c) {
      if (Array.isArray(c[key])) c[key].forEach((a, i) => a.forEach((v, j) => { a[j] = lerp(v, T.pose[key][i][j], kp); }));
      else c[key] = lerp(c[key], T.pose[key], key === 'len' ? 1 : kp);
    }
    for (const key in this.mouthCur) this.mouthCur[key] = lerp(this.mouthCur[key], T.mouth[key], k);

    this.root.rotation.y = c.yaw;
    this.torso.position.set(c.x, c.y, c.z);
    this.torso.rotation.set(c.pitch, 0, c.roll);
    this.torso.updateMatrix();
    this.updateHead(c, dt, first, T.shake);
    this.updateMouth();
    this.updateEyes(T.eyes, k, c);
    this.updateLimbs(c);

    this.angle += c.spin * dt;
    this.rotor.rotation.y = this.angle;
    this.blur.material.opacity = clamp((c.spin - 12) / 22, 0, 1) * 0.42;
    const heat = this.mouthCur.heat, tint = WHITE.clone().lerp(HOT, heat);
    this.headMat.color.copy(tint);
    this.headVc.color.copy(tint);
    this.headFlat.color.copy(SKIN).lerp(SKIN_LIGHT, 0.12).multiply(tint);
    for (const m of this.sweat) {
      const { a, ph } = m.userData, u = (t * 1.5 + ph) % 1, d = 0.74 + u * 0.26;
      m.visible = this.mouthCur.sweat > 0.3;
      m.position.set(Math.sin(a) * d * 1.08, Math.cos(a) * d * 0.9 + 0.05 - u * u * 0.12, 0.2);
      m.rotation.z = -a;
      m.scale.setScalar(Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.8) * this.mouthCur.sweat + 0.01);
    }
  }

  updateHead(c, dt, first, shake) {
    // Kepala digantung di per: posisinya hasil simulasi, bukan animasi tangan.
    const m = this.torso.matrix, neck = new V3(0, 0.7, 0).applyMatrix4(m), up = new V3(0, 1, 0).transformDirection(m);
    const tgt = neck.clone().addScaledVector(up, c.len + 0.7).add(new V3(c.hx, 0, c.hz));
    tgt.lerp(new V3(c.fx, c.fy, 0.1), c.free);
    if (first) { this.hp = tgt.clone(); this.hv = new V3(); }
    const acc = new V3(), n = 4, h = dt / n;
    for (let i = 0; i < n; i++) {
      acc.subVectors(tgt, this.hp).multiplyScalar(lerp(150, 260, c.free)).addScaledVector(this.hv, -lerp(6.5, 24, c.free));
      this.hv.addScaledVector(acc, h);
      this.hp.addScaledVector(this.hv, h);
    }
    const off = this.hp.clone().sub(neck), t = this.t;
    this.head.position.copy(this.hp);
    this.head.position.x += Math.sin(t * 51) * 0.01 * shake;
    const k = 1 - c.free;
    this.head.rotation.set(c.hp + clamp(off.z, -0.6, 0.6) * 0.8 * k, Math.sin(t * 0.7) * 0.06 * k, c.hr - clamp(off.x, -0.6, 0.6) * 0.75 * k);
    this.head.updateMatrix();

    const a = neck.clone().addScaledVector(up, -0.03), hu = new V3(0, 1, 0).transformDirection(this.head.matrix), b = new V3(0, -0.55, 0).applyMatrix4(this.head.matrix);
    const L = a.distanceTo(b), p1 = a.clone().addScaledVector(up, L * 0.4), p2 = b.clone().addScaledVector(hu, -L * 0.4);
    const p = [], T = new V3(), N = new V3(1, 0, 0), B = new V3(), q = new V3(), tan = new V3();
    const X = new V3(1, 0, 0);
    for (let i = 0; i < COIL; i++) {
      const u = i / (COIL - 1), w = 1 - u, an = u * TAU * 5;
      q.set(0, 0, 0).addScaledVector(a, w * w * w).addScaledVector(p1, 3 * w * w * u).addScaledVector(p2, 3 * w * u * u).addScaledVector(b, u * u * u);
      tan.set(0, 0, 0).addScaledVector(p1.clone().sub(a), w * w).addScaledVector(p2.clone().sub(p1), 2 * w * u).addScaledVector(b.clone().sub(p2), u * u).normalize();
      X.addScaledVector(tan, -X.dot(tan)).normalize();
      B.crossVectors(tan, X);
      p.push(q.clone().addScaledVector(X, Math.cos(an) * 0.092).addScaledVector(B, Math.sin(an) * 0.092));
    }
    for (let i = 0; i < COIL; i++) {
      T.subVectors(p[Math.min(COIL - 1, i + 1)], p[Math.max(0, i - 1)]).normalize();
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      this.coil.ring(i, p[i], N, B, 0.021);
    }
    this.coil.done();
  }

  updateMouth() {
    const q = { ...this.mouthCur }, t = this.t, open = clamp((q.up + q.dn - 0.12) / 0.2, 0, 1);
    q.dn += Math.sin(t * 5) * 0.008 * open;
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
    const depth = 0.03 + Math.min(0.4, (q.up + q.dn) * 1.3);
    for (let i = 0; i < M; i++) {
      const p = this.rim[i];
      tan.subVectors(this.rim[(i + 1) % M], this.rim[(i + M - 1) % M]).normalize();
      gradient(sdBase, p.x, p.y, p.z, n, 0.03);
      B.crossVectors(tan, n).normalize();
      n.crossVectors(B, tan).normalize();
      const s = clamp((p.x - q.cx) / q.w, -1, 1), r = lerp(0.018, 0.03, prof(s));
      at.copy(p).addScaledVector(B, r * 0.95).addScaledVector(n, -r * 0.1);
      this.lip.ring(i, at, n, B, r);
      // Lengkung senyum bikin garis tengah ikut melengkung, jadi rongganya mengecil ke garis itu.
      const cx = lerp(p.x, q.cx, 0.55), cs = (cx - q.cx) / q.w;
      for (let j = 0; j < R; j++) {
        const u = j / (R - 1), x = lerp(p.x, cx, u);
        this.cavPos.setXYZ(j * M + i, x, lerp(p.y, mid(cs), u), lerp(p.z, center.z, u) - 0.008 - depth * Math.sqrt(1 - (1 - u) * (1 - u)));
      }
    }
    this.lip.done();
    this.cavPos.needsUpdate = true;

    for (const m of this.teeth) {
      const { row, s, w, len, over, tilt } = m.userData, H = top(s) - bot(s), fit = Math.min(1, q.w / 0.42);
      let L = Math.min(len, H * (row ? 0.42 : 0.55)) * (row ? q.teethLow : q.teeth);
      if (over && q.over > 0.05) L = Math.max(L, len * 0.72 * q.over);
      m.visible = L > 0.02;
      if (!m.visible) continue;
      const x = q.cx + q.w * s, y = row ? bot(s) + L / 2 - 0.008 : top(s) - L / 2 + 0.01;
      const out = over ? q.over * 0.055 : 0;
      m.position.set(x, y, frontZ(x, y) - 0.035 + out);
      m.rotation.set(0, -Math.atan2(frontZ(x + 0.04, y) - frontZ(x - 0.04, y), 0.08), tilt + q.curve * s * 1.1 * (q.w > 0.4 ? 1 : 0.4));
      m.scale.set(w * fit, L / 2 + 0.006, 0.032);
    }
    this.tongue.visible = q.dn > 0.09 && q.lick < 0.5;
    const ty = mid(0) - q.dn * 0.72;
    this.tongue.position.set(q.cx, ty, frontZ(q.cx, ty) - 0.17);
    this.tongue.scale.set(q.w * lerp(0.42, 0.55, q.tongue), q.dn * lerp(0.28, 0.45, q.tongue) + 0.01, 0.12);

    this.lick.mesh.visible = q.lick > 0.1;
    if (this.lick.mesh.visible) {
      const y0 = mid(0.2) - q.dn * 0.3, z = frontZ(q.cx + 0.1, y0), sw = Math.sin(t * 3) * 0.02;
      const P = [new V3(q.cx + 0.03, y0, z - 0.2), new V3(q.cx + 0.1, y0 - 0.01, z + 0.02), new V3(q.cx + 0.19, y0 - 0.1, z + 0.09), new V3(q.cx + 0.24 + sw, y0 - 0.24 * q.lick, z + 0.05)];
      const curve = new THREE.CatmullRomCurve3(P), N = new V3(1, 0, 0), c = new V3();
      for (let i = 0; i < 24; i++) {
        const u = i / 23;
        curve.getPoint(u, c);
        curve.getTangent(u, tan);
        N.addScaledVector(tan, -N.dot(tan)).normalize();
        B.crossVectors(tan, N);
        const end = u > 0.75 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.75) / 0.25, 2))) : 1;
        this.lick.ring(i, c, N.clone().multiplyScalar(2.1), B, 0.036 * end + 0.001);
      }
      this.lick.done();
    }
    for (const d of this.drool) {
      d.g.visible = q.drool > 0.05;
      const x = q.cx + q.w * d.s, y = bot(d.s) - 0.015, L = d.len * q.drool * (1 + 0.3 * Math.sin(t * 1.8 + d.ph));
      d.g.position.set(x, y, frontZ(x, y) + 0.03);
      d.g.rotation.set(-this.head.rotation.x, 0, -this.head.rotation.z);
      d.line.scale.y = L;
      d.drop.position.y = -L;
      d.drop.scale.set(1, 1.4, 1);
    }
  }

  updateEyes(targets, k, c) {
    this.eyes.forEach((e, i) => {
      const g = targets[i];
      if (!e.cur) e.cur = { ...g };
      for (const key in g) e.cur[key] = lerp(e.cur[key], g[key], k);
      const s = e.cur, t = this.t;
      e.ball.rotation.set(-s.pitch, s.yaw - e.g.rotation.y * 0.7, 0);
      e.u.uIris.value = s.iris;
      e.u.uSpin.value = t * e.d.dir * lerp(0.35, 1.6, clamp(c.spin / 20, 0, 1));
      e.u.uBlood.value = this.mouthCur.heat;
      const ph = (t + i * 0.09) % 4.1, blink = this.noBlink ? 0 : ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
      const lu = lerp(s.lu, -8, blink), ll = lerp(s.ll, 8, blink);
      e.roll.rotation.z = s.roll;
      e.upper.rotation.x = (-lu * Math.PI) / 180;
      e.lower.rotation.x = (ll * Math.PI) / 180;
      e.glint.visible = lu > 26;
    });
  }

  limb(tube, a, m, b, r0, r1) {
    const p1 = m.clone().multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(b, -0.5);
    const c = new V3(), T = new V3(), N = new V3(0, 0, 1), B = new V3(), n = tube.rings;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), w = 1 - u;
      c.set(0, 0, 0).addScaledVector(a, w * w).addScaledVector(p1, 2 * w * u).addScaledVector(b, u * u);
      T.set(0, 0, 0).addScaledVector(a, -2 * w).addScaledVector(p1, 2 * w - 2 * u).addScaledVector(b, 2 * u).normalize();
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      tube.ring(i, c, N, B, lerp(r0, r1, u) + 0.007 * Math.exp(-Math.pow((u - 0.52) / 0.13, 2)));
    }
    tube.done();
    return T;
  }

  updateLimbs(c) {
    const a = new V3(), b = new V3(), m = new V3(), down = new V3(0, -1, 0);
    this.arms.forEach((arm, i) => {
      a.set(arm.side * 0.125, 0.6, 0).applyMatrix4(this.torso.matrix);
      b.set(...c.hands[i]).add(this.torso.position);
      m.addVectors(a, b).multiplyScalar(0.5).add(new V3(arm.side * 0.06 * (1 - c.free), c.free * 0.12, -0.03));
      const dir = this.limb(arm.tube, a, m, b, 0.042, 0.03);
      arm.hand.position.copy(b);
      arm.hand.quaternion.setFromUnitVectors(down, dir);
    });
    this.legs.forEach((leg, i) => {
      const f = c.feet[i];
      leg.foot.position.set(f[0], f[1], f[2]);
      leg.foot.rotation.set(f[3], f[4], 0, 'YXZ');
      a.set(leg.side * 0.085, 0.24, 0).applyMatrix4(this.torso.matrix);
      b.set(0, 0.1, -0.02).applyEuler(leg.foot.rotation).add(leg.foot.position);
      m.addVectors(a, b).multiplyScalar(0.5).add(new V3(leg.side * 0.02, 0, 0.035));
      this.limb(leg.tube, a, m, b, 0.06, 0.04);
    });
  }

  // Maju sekian detik dengan langkah tetap (untuk sheet dan screenshot).
  settle(expr, poseName, at) {
    this.reset();
    this.setPose(poseName);
    if (expr) this.setExpression(expr);
    this.noBlink = true;
    this.t = 0;
    this.angle = 0.2;
    const loops = poseName === 'press' ? 2.2 : 1.2;
    const steps = Math.round((loops + at) * 120);
    for (let i = 0; i < steps; i++) this.update(1 / 120);
    if (poseName === 'idle') { this.rotor.rotation.y = 0.2; }
    this.noBlink = false;
  }
}
