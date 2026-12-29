import * as THREE from 'three';
import { V3, lerp, clamp, rng, TAU, ell, smin, gradient, castOut, meshFromSdf, skinProps, inkMaterial, Tube, addInk, veinTexture, eyeMaterial } from '../../shared/kit.js';

// Satuan: 1 = kira-kira 100 px di model sheet. y = 0 adalah lantai, +z adalah depan.
const TOP = 2.13;

// ---------- Bentuk ----------

const BODY = [
  [0, 1.53, 0, 0.6, 0.6, 0.56, 0],
  [0, 0.98, 0, 0.8, 0.66, 0.72, 0.3],
  [0, 0.42, 0, 0.98, 0.5, 0.88, 0.3],
  [-0.86, 0.84, 0.02, 0.15, 0.25, 0.2, 0.12],
  [0.87, 0.82, 0.02, 0.15, 0.25, 0.2, 0.12],
  [-0.32, 1.6, 0.34, 0.27, 0.27, 0.24, 0.12],
  [0.66, 1.08, 0.36, 0.13, 0.13, 0.14, 0.1],
  [0.04, 1.33, 0.52, 0.42, 0.06, 0.1, 0.12],
];
function sdBase(x, y, z) {
  let d = 9;
  for (const b of BODY) {
    const e = ell(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5]);
    d = b[6] ? smin(d, e, b[6]) : e;
  }
  // Kaki genangan: pinggirnya berlekuk nggak rata.
  const a = Math.atan2(z, x), lobe = 1 + 0.07 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2) + 0.045 * Math.sin(a * 9 + 1);
  d = smin(d, ell(x, y, z, 0, 0.05, 0, 1.2 * lobe, 0.17, 1.08 * lobe), 0.2);
  return d + 0.008 * Math.sin(x * 7 + 1) * Math.sin(y * 8) * Math.sin(z * 7 + 2);
}
const frontZ = (x, y) => castOut(sdBase, x, y, 0, 0, 0, 1, 1.6);

// Lelehan timbul: [azimut derajat dari depan, y atas, y bawah, tebal]
const DRIPS = [
  [18, 1.98, 1.74, 0.04], [30, 1.93, 1.58, 0.05], [43, 1.86, 1.68, 0.04], [-62, 0.66, 0.24, 0.05], [58, 0.62, 0.2, 0.055],
  [-88, 1.35, 0.72, 0.065], [-104, 1.42, 1.02, 0.045], [150, 1.95, 1.62, 0.05], [172, 2.0, 1.76, 0.04], [-165, 1.94, 1.5, 0.055],
  [128, 1.2, 0.8, 0.05], [96, 1.5, 1.14, 0.05], [-140, 1.1, 0.7, 0.05],
].flatMap(([deg, y0, y1, r]) => {
  const a = (deg * Math.PI) / 180, dx = Math.sin(a), dz = Math.cos(a), out = [];
  const n = Math.ceil((y0 - y1) / 0.028);
  for (let i = 0; i <= n; i++) {
    const u = i / n, y = lerp(y0, y1, u), d = castOut(sdBase, 0, y, 0, dx, 0, dz);
    out.push([dx * d, y, dz * d, r * (0.62 + 0.25 * u + 0.45 * Math.exp(-Math.pow((u - 0.93) / 0.13, 2)))]);
  }
  return out;
});
function sdSkin(x, y, z) {
  let d = sdBase(x, y, z);
  if (d > 0.12) return Math.max(d, 0.014 - y);
  for (const b of DRIPS) {
    if (Math.abs(y - b[1]) > 0.16) continue;
    d = smin(d, Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3], 0.045);
  }
  return Math.max(d, 0.014 - y);
}

// ---------- Deformasi lendir ----------
// Satu rumus dipakai di shader (kulit) dan di JS (mata, mulut, isi perut), jadi semuanya ikut melar bareng.

// uD1 = lebar bawah, lebar atas, tinggi, riak. uD2 = condong x, condong z, fase riak, ekor.
const GLSL_DEFORM = `
  uniform vec4 uD1; uniform vec4 uD2;
  vec3 gooD(vec3 p) {
    float u = p.y / ${TOP.toFixed(3)};
    float R = mix(uD1.x, uD1.y, u) * (1.0 + uD1.w * sin(p.y * 6.5 - uD2.z));
    R *= mix(1.0, 0.34 + 0.66 * smoothstep(0.0, 0.55, u), uD2.w);
    float rho = min(1.0, length(p.xz) / 1.2), az = atan(p.z, p.x + 1e-5);
    float f = 0.5 + 0.5 * cos(az * 5.0 + 0.6 * sin(az * 2.0) + 1.0);
    float strand = 0.1 + 0.85 * f * f * (0.65 + 0.35 * sin(az * 2.0 + uD2.z * 0.8));
    float pull = uD2.w * pow(clamp(1.0 - u, 0.0, 1.0), 5.0) * mix(0.55, strand, rho * rho);
    return vec3(p.x * R + uD2.x * u * u, p.y * uD1.z - pull, p.z * R + uD2.y * u * u);
  }
  vec3 gooPos(vec3 p, inout vec3 n) {
    vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(n, t), o = gooD(p);
    n = normalize(cross(gooD(p + t * 0.006) - o, gooD(p + b * 0.006) - o));
    return o;
  }`;

function goo(mat, uniforms, push = 0, extra) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj;${GLSL_DEFORM}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec3 q = gooPos(position, objectNormal); }')
      .replace('#include <begin_vertex>', `vObj = position;
        vec3 gn = normalize(normal);
        vec3 transformed = gooPos(position, gn);
        transformed += gn * ${push.toFixed(4)};`);
    if (extra) s.fragmentShader = extra(s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;'));
  };
  mat.customProgramCacheKey = () => `goo${push}${extra ? extra.name : ''}`;
  return mat;
}

// ---------- Material ----------

const SKIN = new THREE.Color('#79b829');
const SKIN_LIGHT = new THREE.Color('#aede3c');
const SKIN_DARK = new THREE.Color('#3a7322');
const PURPLE = new THREE.Color('#7a3a9e');
const GLOW = new THREE.Color('#c9ec4c');
const INK = '#1f3a18';
const INK_MAT = inkMaterial(0.014, INK);
const INK_THIN = inkMaterial(0.009, INK);

const BLOTCH = [
  [0.3, 1.86, 0.42, 0.15], [-0.82, 0.92, 0.3, 0.15], [-0.72, 0.62, 0.55, 0.12], [0.86, 0.78, 0.3, 0.15], [0.94, 0.45, 0.35, 0.12],
  [-0.62, 1.45, -0.05, 0.13], [0.2, 1.12, -0.7, 0.2], [0.42, 0.72, -0.72, 0.13], [-0.55, 1.5, -0.3, 0.09], [-0.6, 0.6, -0.68, 0.14],
  [-0.45, 0.24, 0.92, 0.09], [0.55, 0.3, 0.86, 0.1], [0.7, 1.35, -0.2, 0.11],
];
function blotch(x, y, z) {
  let m = 0;
  const w = 0.05 * Math.sin(x * 17 + y * 9) + 0.04 * Math.sin(y * 21 + z * 13);
  for (const b of BLOTCH) m = Math.max(m, clamp(1.25 - (Math.hypot(x - b[0], y - b[1], z - b[2]) + w) / b[3], 0, 1));
  return Math.min(1, m * 1.6);
}
function paintSkin(c, x, y, z, ao, n) {
  const mott = 0.5 + 0.5 * Math.sin(x * 4.6 + 2 * Math.sin(z * 3.4)) * Math.sin(y * 5.2 + x * 2);
  c.copy(SKIN).lerp(SKIN_LIGHT, clamp(n.y * 0.55 + mott * 0.35 - 0.08, 0, 0.85));
  c.lerp(PURPLE, blotch(x, y, z) * 0.95);
  c.lerp(SKIN_DARK, clamp((1 - ao) * 0.8 + clamp(-n.y, 0, 1) * 0.5, 0, 0.85));
}

// ---------- Ekspresi ----------
// Mata: [besar, kecil]. lid = [atas, bawah] (90 terbuka, 0 menutup separuh).

const eye = (look, lid, o) => ({ yaw: look[0], pitch: look[1], lu: lid[0], ll: lid[1], roll: 0, iris: 0.4, pupil: 0.2, blood: 0.55, ...o });
const mouth = (o) => ({ cx: 0.02, cy: 1.1, w: 0.42, up: 0.15, dn: 0.15, curve: -0.11, tilt: 0, teeth: 1, clench: 0, tongue: 0, drool: 0, ...o });

export const EXPRESSIONS = {
  neutral: { label: 'Netral', shake: 0, eyes: [eye([0.02, -0.03], [64, 66]), eye([-0.05, 0], [52, 55])], mouth: mouth({}) },
  smug: {
    label: 'Songong', shake: 0, eyes: [eye([0.4, -0.06], [6, 34], { roll: -0.12 }), eye([0.3, 0], [8, 30])],
    mouth: mouth({ w: 0.46, up: 0.07, dn: 0.1, curve: 0.17, tilt: 0.05, cy: 1.02, clench: 0.85 }),
  },
  confused: {
    label: 'Bingung', shake: 0, eyes: [eye([0.35, 0.22], [72, 70], { roll: 0.12 }), eye([-0.35, 0.05], [30, 40])],
    mouth: mouth({ w: 0.34, up: 0.1, dn: 0.09, curve: -0.09, tilt: -0.05, cx: 0.06, drool: 1 }),
  },
  disgusted: {
    label: 'Jijik', shake: 0.15, eyes: [eye([0.2, -0.1], [2, 22], { roll: 0.16 }), eye([-0.2, -0.1], [2, 18])],
    mouth: mouth({ w: 0.4, up: 0.12, dn: 0.13, curve: -0.19, cy: 1.14, clench: 0.6, drool: 0.5 }),
  },
  terrified: {
    label: 'Panik', shake: 1, eyes: [eye([0, 0.02], [88, 88], { iris: 0.24, pupil: 0.11, blood: 0.75 }), eye([0, 0], [80, 80], { iris: 0.26, pupil: 0.12, blood: 0.75 })],
    mouth: mouth({ w: 0.34, up: 0.2, dn: 0.27, curve: -0.08, tongue: 1, drool: 0.6 }),
  },
  furious: {
    label: 'Ngamuk', shake: 0.6, eyes: [eye([0.12, -0.06], [36, 60], { roll: -0.42, iris: 0.3, pupil: 0.13, blood: 1.2 }), eye([-0.15, 0], [26, 50], { roll: 0.35, iris: 0.3, pupil: 0.14, blood: 1.2 })],
    mouth: mouth({ w: 0.42, up: 0.14, dn: 0.15, curve: -0.07, clench: 1, drool: 0.7 }),
  },
};

// ---------- Pose ----------
// rb/rt = lebar bawah/atas, sy = tinggi, rip = riak, wx/wz = condong.

const pose = (o) => ({
  x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, sy: 1, rb: 1, rt: 1, rip: 0.012, wx: 0, wz: 0, trail: 0, finger: 0, vomit: 0, ...o,
});

export const POSES = {
  idle: {
    label: 'Diam', at: 0.4,
    run(t) {
      const b = Math.sin(t * 1.9);
      return pose({ sy: 1 + b * 0.02, rb: 1 - b * 0.01, rt: 1 - b * 0.018, wx: Math.sin(t * 0.9) * 0.03 });
    },
  },
  melt: {
    label: 'Leleh', at: 1.4, expr: 'neutral',
    eyes: [eye([0.05, -0.1], [22, 40], { roll: 0.22 }), eye([-0.2, 0.05], [44, 50])],
    mouth: mouth({ w: 0.4, up: 0.22, dn: 0.27, curve: -0.2, cy: 1.08 }),
    run(t) {
      const b = Math.sin(t * 1.5);
      return pose({ sy: 0.5 + b * 0.025, rb: 1.36 - b * 0.02, rt: 1.02, rip: 0.03, wx: Math.sin(t * 0.8) * 0.04 });
    },
  },
  leap: {
    label: 'Loncat', at: 0.78, expr: 'terrified',
    mouth: mouth({ w: 0.4, up: 0.16, dn: 0.18, tongue: 0.6 }),
    run(t) {
      const u = (t / 1.9) % 1, ease = (a, b, x) => { const q = clamp((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); };
      // 0-0.24 ancang-ancang, 0.24-0.68 di udara, sisanya mendarat dan goyang.
      const crouch = ease(0, 0.17, u) * (1 - ease(0.2, 0.26, u));
      const a = clamp((u - 0.24) / 0.44, 0, 1), air = a > 0 && a < 1 ? 1 : 0;
      const land = ease(0.67, 0.7, u) * (1 - ease(0.72, 0.84, u));
      const h = 4 * a * (1 - a);
      // Badan muter ngikutin arah terbang, lalu alasnya nyusul ke depan sebelum mendarat.
      const roll = air * (-1.12 * ease(0, 0.4, a) * (1 - ease(0.5, 0.92, a)) + 0.16 * Math.sin(ease(0.72, 1, a) * Math.PI));
      const go = air * ease(0, 0.14, a) * (1 - ease(0.52, 0.9, a)), fast = air * Math.pow(Math.abs(1 - 2 * a), 1.2);
      const sy = 1 - 0.36 * crouch - 0.44 * land + 0.2 * go + 0.12 * fast, wide = 1 / Math.sqrt(Math.max(0.5, sy));
      const c = 0.95 * sy;
      return pose({
        x: Math.sin(roll) * c, y: c + h * 0.9 - Math.cos(roll) * c, yaw: 0.12, roll, sy,
        rb: wide * (1 + 0.12 * land), rt: wide * (1 - 0.05 * go), rip: 0.012 + 0.03 * go + 0.02 * land,
        wx: -0.18 * crouch, trail: go,
      });
    },
  },
  retch: {
    label: 'Muntah', at: 0.95, expr: 'disgusted',
    eyes: [eye([0, -0.1], [-6, 10], { roll: -0.25 }), eye([0, 0], [2, 12])],
    run(t) {
      const u = (t / 2.4) % 1, on = clamp((u - 0.22) / 0.06, 0, 1) * clamp((0.72 - u) / 0.08, 0, 1);
      const heave = Math.sin(clamp(u / 0.22, 0, 1) * Math.PI);
      return pose({
        yaw: 0.8, sy: 0.93 + heave * 0.1 - on * 0.07, rb: 1.02, rt: 1.03 - heave * 0.08,
        wz: 0.12 + on * 0.42 - heave * 0.2, rip: 0.02 + on * 0.025, vomit: on,
      });
    },
    mouthAt(p) {
      return mouth({ w: 0.36, up: lerp(0.08, 0.18, p.vomit), dn: lerp(0.08, 0.2, p.vomit), curve: -0.14, drool: 0.8, clench: 0 });
    },
  },
  stretch: {
    label: 'Melar', at: 1.1, expr: 'terrified',
    mouth: mouth({ w: 0.36, up: 0.18, dn: 0.24, tilt: 0.05, tongue: 0.7 }),
    run(t) {
      const b = Math.sin(t * 2);
      return pose({ yaw: 0.2, sy: 1.34 + b * 0.05, rb: 0.82 - b * 0.02, rt: 0.52 - b * 0.02, rip: 0.05, wx: 0.42 + Math.sin(t * 1.3) * 0.12, finger: 1 });
    },
  },
};

// ---------- Gumpo ----------

const M = 72, R = 9;

export class Gumpo {
  constructor() {
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.root.add(this.rig);
    this.t = 0;
    this.expr = 'neutral';
    this.pose = 'idle';
    this.u = {
      uD1: { value: new THREE.Vector4(1, 1, 1, 0) }, uD2: { value: new THREE.Vector4() },
      uM1: { value: new THREE.Vector4() }, uM2: { value: new THREE.Vector4() },
    };
    this.flat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN.clone().lerp(SKIN_LIGHT, 0.45) });
    this.buildBody();
    this.buildBelly();
    this.buildMouth();
    this.buildEyes();
    this.buildTendrils();
    this.buildVomit();
    this.reset();
  }

  buildBody() {
    const geo = meshFromSdf(sdSkin, [0, 0.32, 0], 280, 230, paintSkin);
    const cut = `
      if (vObj.z > 0.0) {
        float ms = (vObj.x - uM1.x) / uM1.z;
        if (abs(ms) < 1.0) {
          float mc = uM1.y + uM2.z * ms * ms + uM2.w * ms;
          float mp = pow(1.0 - ms * ms, 0.4);
          if (vObj.y < mc + uM2.x * mp && vObj.y > mc - uM2.y * mp) discard;
        }
      }`;
    const mesh = (mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      this.rig.add(m);
      return m;
    };
    // Tiga lapis: garis tinta, cahaya di dalam (sisi belakang), lalu kulit tembus pandang di depan.
    mesh(goo(new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), this.u, 0.014));
    mesh(goo(new THREE.MeshBasicMaterial({ side: THREE.BackSide }), this.u, -0.012, function glow(f) {
      return f.replace('#include <color_fragment>', `
        float gy = vObj.y / ${TOP.toFixed(3)};
        vec3 g1 = vec3(${GLOW.r.toFixed(3)}, ${GLOW.g.toFixed(3)}, ${GLOW.b.toFixed(3)});
        diffuseColor.rgb = mix(g1 * 0.42, g1 * 0.9, smoothstep(0.0, 0.75, gy));`);
    }));
    const skin = mesh(goo(new THREE.MeshPhysicalMaterial({ ...skinProps, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.17, transparent: true }), this.u, 0, function skin(f) {
      return f
        .replace('#include <common>', '#include <common>\nuniform vec4 uM1, uM2;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut}`)
        .replace('#include <opaque_fragment>', `
          float fr = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          float belly = 1.0 - smoothstep(0.75, 1.15, vObj.y);
          float al = mix(mix(0.8, 0.36, belly), 0.98, smoothstep(0.25, 0.85, fr));
          vec3 ol = outgoingLight;
          diffuseColor.a = max(al, smoothstep(0.85, 1.25, max(ol.r, ol.b * 1.6)));
          #include <opaque_fragment>`);
    }));
    skin.castShadow = skin.receiveShadow = true;
    skin.customDepthMaterial = goo(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.u);
    skin.renderOrder = 2;
  }

  buildBelly() {
    const phys = (color, o) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, envMapIntensity: 0.5, ...o });
    const ink = inkMaterial(0.009, '#2a2410'), ball = new THREE.SphereGeometry(1, 28, 20);
    const add = (g, geo, mat, p, s = [1, 1, 1], r = [0, 0, 0], line = true) => {
      const gg = geo.clone().scale(...s);
      const m = new THREE.Mesh(gg, mat);
      m.position.set(...p);
      m.rotation.set(...r);
      if (line) addInk(m, ink);
      g.add(m);
      return m;
    };
    // Bebek karet, menghadap kiri.
    const duck = new THREE.Group(), yel = phys('#ffc81e'), org = phys('#f07a1a'), blk = phys('#1a1206', { roughness: 0.1 });
    add(duck, ball, yel, [0.02, -0.06, 0], [0.17, 0.115, 0.125]);
    add(duck, ball, yel, [0.16, 0.0, 0], [0.07, 0.05, 0.06], [0, 0, 0.7]);
    add(duck, ball, yel, [-0.075, 0.105, 0], [0.095, 0.092, 0.09]);
    add(duck, ball, org, [-0.18, 0.09, 0], [0.055, 0.022, 0.05]);
    add(duck, ball, yel, [0.05, -0.04, 0.11], [0.085, 0.06, 0.03], [0, 0, 0.25]);
    add(duck, ball, blk, [-0.11, 0.135, 0.072], [0.017, 0.022, 0.014], [0, 0, 0], false);
    // Kunci karatan.
    const key = new THREE.Group(), rust = phys('#9a6433', { roughness: 0.75, metalness: 0.35, clearcoat: 0 }), rust2 = phys('#7a4722', { roughness: 0.9, clearcoat: 0 });
    add(key, new THREE.TorusGeometry(0.07, 0.022, 14, 32), rust, [0, 0.17, 0]);
    add(key, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 14), rust, [0, -0.05, 0]);
    add(key, new THREE.CylinderGeometry(0.032, 0.032, 0.028, 14), rust2, [0, 0.085, 0]);
    add(key, new THREE.BoxGeometry(0.075, 0.032, 0.028), rust, [0.045, -0.18, 0]);
    add(key, new THREE.BoxGeometry(0.055, 0.03, 0.028), rust2, [0.04, -0.125, 0]);
    // Lalat mati, telentang miring.
    const fly = new THREE.Group(), dark = phys('#3b434a', { roughness: 0.3 }), red = phys('#c0263a');
    const wing = new THREE.MeshPhysicalMaterial({ color: '#e8f0f2', transparent: true, opacity: 0.6, roughness: 0.2, side: THREE.DoubleSide });
    add(fly, ball, dark, [0.03, 0, 0], [0.085, 0.05, 0.05]);
    add(fly, ball, dark, [-0.065, 0.005, 0], [0.042, 0.042, 0.042]);
    for (const z of [-0.028, 0.028]) add(fly, ball, red, [-0.085, 0.018, z], [0.022, 0.026, 0.02], [0, 0, 0], false);
    for (const z of [-1, 1]) add(fly, ball, wing, [0.06, 0.07, z * 0.045], [0.085, 0.006, 0.036], [z * 0.5, z * 0.35, 0.55], false);
    const legGeo = new THREE.CapsuleGeometry(0.005, 0.07, 3, 6), legMat = new THREE.MeshBasicMaterial({ color: '#1c2226' });
    for (let i = 0; i < 6; i++) add(fly, legGeo, legMat, [-0.03 + (i % 3) * 0.035, -0.06, i < 3 ? 0.03 : -0.03], [1, 1, 1], [i < 3 ? -0.4 : 0.4, 0, ((i % 3) - 1) * 0.5], false);

    this.items = [
      { g: duck, p: [-0.27, 0.52, 0.42], rz: 0.05, ph: 0, s: 1.12 },
      { g: key, p: [0.31, 0.5, 0.42], rz: -0.8, ph: 2, s: 1.12 },
      { g: fly, p: [0.13, 0.78, 0.38], rz: -0.15, ph: 4, s: 1.2 },
    ];
    for (const it of this.items) {
      it.g.scale.setScalar(it.s);
      this.rig.add(it.g);
    }
    // Gelembung di dalam lendir.
    const r = rng(5), bm = new THREE.MeshPhysicalMaterial({ color: '#efffb0', transparent: true, opacity: 0.6, roughness: 0.05, clearcoat: 1 });
    this.bubbles = Array.from({ length: 22 }, () => {
      const m = new THREE.Mesh(ball, bm), a = r() * TAU, q = 0.25 + r() * 0.4;
      m.scale.setScalar(0.012 + r() * 0.022);
      m.userData = { x: Math.cos(a) * q, z: Math.sin(a) * q, y: r(), sp: 0.03 + r() * 0.05 };
      this.rig.add(m);
      return m;
    });
  }

  buildMouth() {
    this.lip = new Tube(M, 12, this.flat, true);
    this.lip.mesh.castShadow = true;
    this.rig.add(this.lip.mesh);
    this.rim = Array.from({ length: M }, () => new V3());

    const g = new THREE.BufferGeometry(), idx = [], col = new Float32Array(M * R * 3);
    this.cavPos = new THREE.BufferAttribute(new Float32Array(M * R * 3), 3);
    const a = new THREE.Color('#6e2a22'), b = new THREE.Color('#1c0a08'), k = new THREE.Color();
    for (let j = 0; j < R; j++) {
      for (let i = 0; i < M; i++) {
        k.copy(a).lerp(b, Math.min(1, (j / (R - 1)) * 2.4)).toArray(col, (j * M + i) * 3);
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
    this.rig.add(cav);

    const tg = new THREE.SphereGeometry(1, 20, 16), p = tg.attributes.position;
    const pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, pw(p.getX(i)), pw(p.getY(i)), pw(p.getZ(i)));
    tg.computeVertexNormals();
    const tooth = (color, o) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.6, envMapIntensity: 0.4, ...o });
    const mats = [tooth('#e4dcae'), tooth('#d3c48c'), tooth('#c9b478')];
    const gold = tooth('#f0ab1e', { metalness: 0.75, roughness: 0.22, envMapIntensity: 1.8 });
    const ink = new THREE.MeshBasicMaterial({ color: '#2c140c', side: THREE.BackSide }), r = rng(17);
    this.teeth = [];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 7; i++) {
        const isGold = row === 0 && i === 4, m = new THREE.Mesh(tg, isGold ? gold : mats[Math.floor(r() * 3)]);
        m.userData = { row, i, len: isGold ? 1.25 : 0.6 + r() * 0.65, wide: 0.8 + r() * 0.3, tilt: (r() - 0.5) * 0.4, gap: row === 0 ? i === 2 : i === 4 };
        addInk(m, ink).scale.setScalar(1.13);
        this.rig.add(m);
        this.teeth.push(m);
      }
    }
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshPhysicalMaterial({ color: '#b5493f', roughness: 0.4, clearcoat: 0.8, envMapIntensity: 0.4 }));
    this.rig.add(this.tongue);

    const spit = new THREE.MeshPhysicalMaterial({ color: '#dff2b0', roughness: 0.08, transparent: true, opacity: 0.85, clearcoat: 1 });
    this.drool = [[0.55, 0.17, 0], [-0.4, 0.1, 2]].map(([s, len, ph]) => {
      const grp = new THREE.Group();
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.011, 1, 10).translate(0, -0.5, 0), spit);
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), spit);
      line.renderOrder = drop.renderOrder = 3;
      grp.add(line, drop);
      this.rig.add(grp);
      return { g: grp, line, drop, s, len, ph };
    });
  }

  buildEyes() {
    const veins = veinTexture();
    const colors = { sclera: '0.90, 0.84, 0.74', edge: '0.80, 0.45, 0.36', iris: '0.33, 0.30, 0.05', irisDark: '0.14, 0.13, 0.02', irisRim: '0.04, 0.05, 0.01' };
    const lidMat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: SKIN.clone().lerp(SKIN_LIGHT, 0.2), side: THREE.DoubleSide });
    const socket = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: new THREE.Color('#8a7a3a') });
    this.eyes = [{ x: -0.32, y: 1.6, r: 0.235, out: -0.085 }, { x: 0.68, y: 1.08, r: 0.1, out: -0.02 }].map((d) => {
      const g = new THREE.Group(), r = d.r, n = new V3();
      d.z = frontZ(d.x, d.y);
      gradient(sdBase, d.x, d.y, d.z, n, 0.03);
      const yaw = Math.atan2(n.x, n.z) * 0.6, tip = -Math.asin(n.y) * 0.55;
      const mat = eyeMaterial(veins, colors);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.93, 48, 32), mat);
      ball.receiveShadow = true;
      g.add(ball);
      const open = 1.32;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(open) * r * 1.02, r * 0.11, 14, 56).translate(0, 0, Math.cos(open) * r), socket);
      const outer = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(open) * r * 1.13, r * 0.13, 14, 56).translate(0, 0, Math.cos(open) * r - r * 0.1), lidMat);
      addInk(outer, INK_THIN);
      const hood = new THREE.Mesh(new THREE.SphereGeometry(r * 1.16, 40, 28, 0, TAU, open - 0.05, Math.PI - open).rotateX(Math.PI / 2), lidMat);
      addInk(hood, INK_THIN);
      g.add(hood);
      g.add(ring, outer);
      const lid = (sign) => {
        const pv = new THREE.Group(), lr = r * 0.975;
        const shell = new THREE.Mesh(new THREE.SphereGeometry(lr, 40, 20, 0, TAU, 0, Math.PI / 2), lidMat);
        const edge = new THREE.Mesh(new THREE.TorusGeometry(lr, r * 0.055, 10, 56).rotateX(Math.PI / 2), lidMat);
        addInk(edge, INK_THIN);
        pv.add(shell, edge);
        pv.scale.y = sign;
        return pv;
      };
      const roll = new THREE.Group(), upper = lid(1), lower = lid(-1);
      roll.add(upper, lower);
      g.add(roll);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(-0.3, 0.34, 0.89).normalize().multiplyScalar(r * 0.92);
      g.add(glint);
      this.rig.add(g);
      return { d, g, yaw, tip, ball, u: mat.userData.u, roll, upper, lower, glint, cur: null };
    });
  }

  buildTendrils() {
    // Jari lendir saat melar.
    const mk = (kind, base, dir, len, r, ph) => {
      const tube = new Tube(22, 12, this.flat);
      tube.mesh.castShadow = true;
      addInk(tube.mesh, INK_MAT);
      this.rig.add(tube.mesh);
      return { kind, base, dir: new V3(...dir).normalize(), len, r, ph, tube };
    };
    this.tendrils = [
      mk('finger', [-0.34, 1.62, 0.0], [-0.3, 1, 0], 0.85, 0.15, 0.5), mk('finger', [-0.12, 1.75, 0.0], [-0.08, 1, 0], 1.12, 0.16, 1.7),
      mk('finger', [0.14, 1.75, 0.0], [0.1, 1, 0], 1.0, 0.16, 2.9), mk('finger', [0.36, 1.62, 0.0], [0.36, 1, 0], 0.78, 0.15, 4.2),
    ];
  }

  buildVomit() {
    const mat = new THREE.MeshPhysicalMaterial({ ...skinProps, vertexColors: false, color: '#b9d63a', roughness: 0.25, clearcoat: 1 });
    this.puke = new Tube(26, 16, mat);
    this.puke.mesh.castShadow = true;
    addInk(this.puke.mesh, INK_MAT);
    this.root.add(this.puke.mesh);
    const g = new THREE.SphereGeometry(1, 90, 16, 0, TAU, 0, Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), q = Math.hypot(x, z), l = 1 + 0.16 * Math.sin(a * 4) + 0.12 * Math.sin(a * 7 + 1);
      p.setXYZ(i, Math.cos(a) * q * l * 0.48, 0.07 * Math.sqrt(p.getY(i)) + 0.004, Math.sin(a) * q * l * 0.42);
    }
    g.computeVertexNormals();
    this.splat = new THREE.Mesh(g, mat);
    this.splat.receiveShadow = true;
    addInk(this.splat, INK_THIN);
    this.root.add(this.splat);
    const r = rng(8), cm = new THREE.MeshPhysicalMaterial({ color: '#8a9a3a', roughness: 0.5, clearcoat: 0.6 });
    this.chunks = Array.from({ length: 9 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.02 + r() * 0.022, 1), cm);
      m.userData = { off: r(), sp: 1.1 + r() * 0.5, dx: (r() - 0.5) * 0.22, dy: (r() - 0.3) * 0.16 };
      addInk(m, INK_THIN);
      this.root.add(m);
      return m;
    });
    this.splatSize = 0;
  }

  // Rumus yang sama dengan gooD dan gooPos di shader.
  D(x, y, z, out, n) {
    const d = this.u.uD1.value, e = this.u.uD2.value, u = y / TOP, q = clamp(u / 0.55, 0, 1);
    const R0 = lerp(d.x, d.y, u) * (1 + d.w * Math.sin(y * 6.5 - e.z)) * lerp(1, 0.34 + 0.66 * q * q * (3 - 2 * q), e.w);
    const rho = Math.min(1, Math.hypot(x, z) / 1.2), az = Math.atan2(z, x + 1e-5), f = 0.5 + 0.5 * Math.cos(az * 5 + 0.6 * Math.sin(az * 2) + 1);
    const strand = 0.1 + 0.85 * f * f * (0.65 + 0.35 * Math.sin(az * 2 + e.z * 0.8));
    const pull = e.w * Math.pow(clamp(1 - u, 0, 1), 5) * lerp(0.55, strand, rho * rho);
    out.set(x * R0 + e.x * u * u, y * d.z - pull, z * R0 + e.y * u * u);
    if (n) {
      const t = new V3(0, 1, 0);
      if (Math.abs(n.y) >= 0.9) t.set(1, 0, 0);
      t.crossVectors(n, t).normalize();
      const b = new V3().crossVectors(n, t), h = 0.006;
      const a1 = this.D(x + t.x * h, y + t.y * h, z + t.z * h, new V3()).sub(out), b1 = this.D(x + b.x * h, y + b.y * h, z + b.z * h, new V3()).sub(out);
      n.crossVectors(a1, b1).normalize();
    }
    return out;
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
    this.splatSize = 0;
    for (const e of this.eyes) e.cur = null;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.t += dt;
    this.poseT += dt;
    const T = this.target(), first = !this.poseCur, t = this.t;
    const k = first ? 1 : 1 - Math.exp(-dt * 11), kp = first ? 1 : 1 - Math.exp(-dt * 24);
    if (first) {
      this.poseCur = { ...T.pose };
      this.mouthCur = { ...T.mouth };
      this.vel = { sy: 0, rb: 0, rt: 0, wx: 0, wz: 0 };
    }
    const c = this.poseCur, v = this.vel, y0 = c.y, x0 = c.x;
    for (const key of ['x', 'y', 'z', 'pitch', 'roll', 'yaw', 'rip', 'trail', 'finger', 'vomit']) c[key] = lerp(c[key], T.pose[key], kp);
    // Bentuk badan pakai per kurang redam: tiap gerakan bikin lendirnya goyang.
    const n = 3, h = dt / n, hit = clamp((c.y - y0) / Math.max(dt, 1e-4), -6, 6) - (this.lastVy || 0);
    this.lastVy = clamp((c.y - y0) / Math.max(dt, 1e-4), -6, 6);
    if (!first) {
      v.sy -= hit * 0.12;
      v.wx -= clamp((c.x - x0) / Math.max(dt, 1e-4), -5, 5) * dt * 2;
    }
    for (let i = 0; i < n; i++) {
      for (const key in v) {
        v[key] += ((T.pose[key] - c[key]) * 190 - v[key] * 13) * h;
        c[key] += v[key] * h;
      }
    }
    c.sy = clamp(c.sy, 0.3, 1.8);
    for (const key in this.mouthCur) this.mouthCur[key] = lerp(this.mouthCur[key], T.mouth[key], k);

    this.root.rotation.y = c.yaw;
    this.rig.position.set(c.x + Math.sin(t * 49) * 0.009 * T.shake, c.y, c.z);
    this.rig.rotation.set(c.pitch, 0, c.roll);
    this.rig.updateMatrix();
    this.u.uD1.value.set(c.rb, c.rt, c.sy, c.rip);
    this.u.uD2.value.set(c.wx, c.wz, t * 2.4, c.trail);

    this.updateMouth();
    this.updateEyes(T.eyes, k);
    this.updateBelly();
    this.updateTendrils(c);
    this.updateVomit(c, dt);
  }

  updateMouth() {
    const q = { ...this.mouthCur }, t = this.t, open = clamp((q.up + q.dn - 0.2) / 0.2, 0, 1) * (1 - q.clench);
    q.dn += Math.sin(t * 4) * 0.01 * open;
    this.u.uM1.value.set(q.cx, q.cy, q.w, 0);
    this.u.uM2.value.set(q.up, q.dn, q.curve, q.tilt);
    const mid = (s) => q.cy + q.curve * s * s + q.tilt * s;
    const prof = (s) => Math.pow(Math.max(0, 1 - s * s), 0.4);
    const top = (s) => mid(s) + q.up * prof(s), bot = (s) => mid(s) - q.dn * prof(s);
    const n = new V3(), tan = new V3(), B = new V3(), at = new V3(), o = new V3(), center = new V3();
    for (let i = 0; i < M; i++) {
      const a = (i / M) * TAU, s = Math.cos(a), sn = Math.sin(a);
      const x = q.cx + q.w * s, y = Math.abs(sn) < 1e-6 ? mid(s) : sn > 0 ? top(s) : bot(s);
      this.rim[i].set(x, y, frontZ(x, y));
      center.add(this.rim[i]);
    }
    center.divideScalar(M);
    const depth = 0.05 + Math.min(0.42, (q.up + q.dn) * 1.2);
    for (let i = 0; i < M; i++) {
      const p = this.rim[i];
      tan.subVectors(this.rim[(i + 1) % M], this.rim[(i + M - 1) % M]).normalize();
      gradient(sdBase, p.x, p.y, p.z, n, 0.03);
      B.crossVectors(tan, n).normalize();
      n.crossVectors(B, tan).normalize();
      const s = clamp((p.x - q.cx) / q.w, -1, 1), r = lerp(0.024, 0.036, prof(s)) * (1 + 0.12 * Math.sin(i * 0.8));
      at.copy(p).addScaledVector(B, r * 0.85).addScaledVector(n, r * 0.1);
      this.D(at.x, at.y, at.z, o, n);
      B.addScaledVector(n, -B.dot(n)).normalize();
      this.lip.ring(i, o, n, B, r);
      for (let j = 0; j < R; j++) {
        const u = j / (R - 1);
        this.D(lerp(p.x, center.x, u), lerp(p.y, center.y, u), lerp(p.z, center.z, u) - 0.008 - depth * Math.sqrt(1 - (1 - u) * (1 - u)), o);
        this.cavPos.setXYZ(j * M + i, o.x, o.y, o.z);
      }
    }
    this.lip.done();
    this.cavPos.needsUpdate = true;

    const sy = this.u.uD1.value.z, ts = lerp(1, sy, 0.7), e = this.u.uD2.value;
    for (const m of this.teeth) {
      const { row, i, len, wide, tilt, gap } = m.userData;
      const s = lerp(-0.86, 0.86, i / 6), x = q.cx + q.w * s, H = top(s) - bot(s);
      const L = lerp(Math.min(0.115, H * 0.42) * len * (gap ? 0 : 1), H * 0.53, q.clench) * q.teeth;
      m.visible = L > 0.014;
      if (!m.visible) continue;
      const y = row ? bot(s) + L / 2 - 0.012 : top(s) - L / 2 + 0.012, z = frontZ(x, y) - 0.04;
      this.D(x, y, z, m.position);
      const yaw = -Math.atan2(frontZ(x + 0.04, y) - frontZ(x - 0.04, y), 0.08);
      m.rotation.set(Math.atan((2 * e.y * y) / (TOP * TOP) / sy), yaw, tilt * (1 - q.clench * 0.6));
      m.scale.set(((q.w * 1.72) / 7) * 0.48 * wide * lerp(this.u.uD1.value.x, this.u.uD1.value.y, y / TOP), (L / 2 + 0.008) * ts, 0.034);
    }
    this.tongue.visible = q.tongue > 0.05;
    const ty = mid(0) - q.dn * 0.6;
    this.D(q.cx, ty, frontZ(q.cx, ty) - 0.15, this.tongue.position);
    this.tongue.scale.set(q.w * 0.55 * q.tongue + 0.001, (q.dn * 0.42 + 0.01) * ts, 0.12);

    for (const d of this.drool) {
      d.g.visible = q.drool > 0.05;
      if (!d.g.visible) continue;
      const x = q.cx + q.w * d.s, y = bot(d.s) - 0.03;
      this.D(x, y, frontZ(x, y) + 0.035, d.g.position);
      const L = d.len * q.drool * (1 + 0.3 * Math.sin(t * 1.7 + d.ph));
      d.line.scale.y = L;
      d.drop.position.y = -L;
      d.drop.scale.set(1, 1.4, 1);
      d.g.rotation.z = -this.rig.rotation.z;
    }
    this.mouthPos = this.D(q.cx, mid(0) - q.dn * 0.2, frontZ(q.cx, mid(0)) - 0.1, new V3());
  }

  updateEyes(targets, k) {
    const e2 = this.u.uD2.value, sy = this.u.uD1.value.z;
    this.eyes.forEach((e, i) => {
      const g = targets[i], d = e.d;
      if (!e.cur) e.cur = { ...g };
      for (const key in g) e.cur[key] = lerp(e.cur[key], g[key], k);
      const s = e.cur, t = this.t, slope = (2 * d.y) / (TOP * TOP) / sy;
      this.D(d.x, d.y, d.z, e.g.position);
      e.g.position.z += d.out;
      e.g.rotation.set(e.tip + Math.atan(e2.y * slope) * 0.6 - (sy < 0.8 ? (0.8 - sy) * 0.9 : 0), e.yaw, -Math.atan(e2.x * slope) * 0.7);
      const dart = Math.sin(t * 0.8 + i * 2) > 0.95 ? 0.14 : 0;
      e.ball.rotation.set(-s.pitch - e.tip * 0.8, s.yaw + dart - e.yaw * 0.6, 0);
      e.u.uIris.value = s.iris;
      e.u.uPupil.value = s.pupil;
      e.u.uBlood.value = s.blood;
      const ph = (t + i * 1.1) % (3.6 + i * 0.9), blink = this.noBlink ? 0 : ph < 0.18 ? Math.sin((ph / 0.18) * Math.PI) : 0;
      const lu = lerp(s.lu, -8, blink), ll = lerp(s.ll, 8, blink);
      e.roll.rotation.z = s.roll;
      e.upper.rotation.x = (-lu * Math.PI) / 180;
      e.lower.rotation.x = (ll * Math.PI) / 180;
      e.glint.visible = lu > 26;
    });
  }

  updateBelly() {
    const t = this.t, sy = this.u.uD1.value.z;
    for (const it of this.items) {
      const b = Math.sin(t * 0.9 + it.ph);
      this.D(it.p[0] + Math.sin(t * 0.6 + it.ph) * 0.025, it.p[1] + b * 0.025, it.p[2], it.g.position);
      it.g.rotation.set(0, Math.sin(t * 0.5 + it.ph) * 0.25, it.rz + b * 0.08 - this.rig.rotation.z * 0.6);
      it.g.scale.setScalar(it.s * lerp(1, clamp(sy, 0.5, 1), 0.6));
    }
    for (const m of this.bubbles) {
      const d = m.userData, y = 0.15 + ((d.y + t * d.sp) % 1) * 1.65, w = 1 - y * 0.25;
      this.D(d.x * w, y, d.z * w, m.position);
    }
  }

  updateTendrils(c) {
    const p0 = new V3(), dir = new V3(), p = new V3(), T = new V3(), N = new V3(), B = new V3(), pts = [];
    for (const d of this.tendrils) {
      const amt = c[d.kind];
      d.tube.mesh.visible = amt > 0.04;
      if (!d.tube.mesh.visible) continue;
      this.D(...d.base, p0);
      const L = d.len * amt * (1 + 0.12 * Math.sin(this.t * 3 + d.ph)), n = d.tube.rings;
      pts.length = 0;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), w = Math.sin(this.t * 5 + d.ph - u * 4) * 0.09 * u;
        dir.copy(d.dir).multiplyScalar(L * u);
        pts.push(new V3(p0.x + dir.x + w, p0.y + dir.y, p0.z + dir.z + w * 0.5));
      }
      N.set(1, 0, 0);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        p.copy(pts[i]);
        T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
        N.addScaledVector(T, -N.dot(T)).normalize();
        B.crossVectors(T, N);
        // Pangkal lebar, leher tipis, ujung menggumpal kayak tetesan.
        const body = lerp(d.r, d.r * 0.4, Math.pow(u, 0.8)) + d.r * 0.3 * Math.exp(-Math.pow((u - 0.86) / 0.1, 2));
        d.tube.ring(i, p, N, B, body * (u > 0.88 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.88) / 0.12, 2))) : 1) + 0.001, u > 0.88 ? -(u - 0.88) * 14 : 0, T);
      }
      d.tube.done();
    }
  }

  updateVomit(c, dt) {
    const on = c.vomit > 0.03, t = this.t;
    this.puke.mesh.visible = on;
    this.splatSize = lerp(this.splatSize, on ? 1 : 0, 1 - Math.exp(-dt * (on ? 5 : 1.6)));
    this.splat.visible = this.splatSize > 0.05;
    this.splat.scale.set(this.splatSize, Math.max(0.05, this.splatSize), this.splatSize);
    for (const m of this.chunks) m.visible = on;
    const a = this.mouthPos.clone().applyMatrix4(this.rig.matrix), end = new V3(a.x, 0.03, a.z + 0.78);
    if (on) this.splat.position.set(end.x, 0, end.z + 0.03);
    if (!on) return;
    const n = this.puke.rings, T = new V3(), N = new V3(1, 0, 0), B = new V3(), p = new V3();
    const path = (u, o) => o.set(a.x, a.y + 0.06 * Math.sin(Math.PI * Math.min(1, u * 2)) - (a.y - 0.03) * Math.pow(u, 2.1), a.z + 0.78 * Math.pow(u, 0.72));
    const q0 = new V3(), q1 = new V3();
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      path(u, p);
      T.subVectors(path(Math.min(1, u + 0.03), q1), path(Math.max(0, u - 0.03), q0)).normalize();
      N.set(1, 0, 0);
      B.crossVectors(T, N);
      const r = (0.13 + 0.05 * u + 0.025 * Math.sin(u * 17 - t * 22) + 0.014 * Math.sin(u * 31 - t * 30)) * c.vomit;
      this.puke.ring(i, p, N, B, r);
    }
    this.puke.done();
    for (const m of this.chunks) {
      const d = m.userData, u = (d.off + t * d.sp) % 1;
      path(u, p);
      m.position.set(p.x + d.dx * (0.6 + u), p.y + 0.1 + d.dy, p.z + 0.1);
      m.rotation.set(t * 5 + d.off * 9, t * 4, 0);
    }
  }

  // Maju sekian detik dengan langkah tetap (untuk sheet dan screenshot).
  settle(expr, poseName, at) {
    this.reset();
    this.setPose(poseName);
    if (expr) this.setExpression(expr);
    this.noBlink = true;
    this.t = 0;
    this.lastVy = 0;
    const loops = { leap: 1.9, retch: 2.4 }[poseName] || 1.5;
    const steps = Math.round((loops + at) * 120);
    for (let i = 0; i < steps; i++) this.update(1 / 120);
    this.noBlink = false;
  }
}
