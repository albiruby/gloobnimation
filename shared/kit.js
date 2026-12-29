import * as THREE from 'three';

// Alat bersama untuk semua karakter GLOOBNIMATION.

export const V3 = THREE.Vector3;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const TAU = Math.PI * 2;

// ---------- Bentuk (signed distance field) ----------

export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

export function gradient(f, x, y, z, out, e = 0.004) {
  out.set(
    f(x + e, y, z) - f(x - e, y, z),
    f(x, y + e, z) - f(x, y - e, z),
    f(x, y, z + e) - f(x, y, z - e),
  );
  return out.normalize();
}

// Jarak dari titik (di dalam badan) ke permukaan sepanjang arah.
export function castOut(f, ox, oy, oz, dx, dy, dz, max = 2) {
  let a = 0, b = max;
  for (let i = 0; i < 20; i++) {
    const m = (a + b) / 2;
    if (f(ox + dx * m, oy + dy * m, oz + dz * m) < 0) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
export function meshFromSdf(f, center, seg, rings, paint) {
  const g = new THREE.SphereGeometry(1, seg, rings);
  const p = g.attributes.position, n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const v = new V3(), g3 = new V3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const t = castOut(f, center[0], center[1], center[2], v.x, v.y, v.z);
    const x = center[0] + v.x * t, y = center[1] + v.y * t, z = center[2] + v.z * t;
    p.setXYZ(i, x, y, z);
    gradient(f, x, y, z, g3);
    n.setXYZ(i, g3.x, g3.y, g3.z);
    const ao = clamp(f(x + g3.x * 0.14, y + g3.y * 0.14, z + g3.z * 0.14) / 0.14, 0, 1);
    paint(c, x, y, z, ao, g3);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// ---------- Material ----------

export const skinProps = {
  vertexColors: true,
  roughness: 0.46,
  clearcoat: 0.75,
  clearcoatRoughness: 0.16,
  envMapIntensity: 0.45,
};

export function inkMaterial(width, color) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`,
    );
  };
  m.customProgramCacheKey = () => 'ink' + width;
  return m;
}
export function addInk(mesh, mat) {
  const o = new THREE.Mesh(mesh.geometry, mat);
  o.frustumCulled = false;
  mesh.add(o);
  return o;
}

// ---------- Tabung lentur (tangkai mata dan bibir) ----------

export class Tube {
  constructor(rings, sides, material, closed = false) {
    this.rings = rings;
    this.sides = sides;
    this.closed = closed;
    const count = rings * (sides + 1);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('color', this.col);
    const idx = [], w = sides + 1;
    for (let i = 0; i < (closed ? rings : rings - 1); i++) {
      const a = i * w, b = ((i + 1) % rings) * w;
      for (let j = 0; j < sides; j++) idx.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
    }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  ring(i, c, N, B, r, slope = 0, T = null) {
    for (let j = 0; j <= this.sides; j++) {
      const a = (j / this.sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let nx = N.x * ca + B.x * sa, ny = N.y * ca + B.y * sa, nz = N.z * ca + B.z * sa;
      const k = i * (this.sides + 1) + j;
      this.pos.setXYZ(k, c.x + nx * r, c.y + ny * r, c.z + nz * r);
      if (T) {
        nx -= T.x * slope; ny -= T.y * slope; nz -= T.z * slope;
        const l = Math.hypot(nx, ny, nz);
        nx /= l; ny /= l; nz /= l;
      }
      this.nor.setXYZ(k, nx, ny, nz);
    }
  }
  done() {
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

// ---------- Bola mata ----------

export function veinTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 256);
  g.lineCap = 'round';
  const r = rng(77);
  const branch = (x, y, w, len) => {
    for (let i = 0; i < len; i++) {
      const nx = x + (r() - 0.5) * 34, ny = y - 7 - r() * 7;
      if (ny < 34) return;
      g.strokeStyle = `rgba(255,255,255,${0.55 + r() * 0.45})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      if (r() < 0.3 && w > 1.2) branch(nx, ny, w * 0.65, len - i - 1);
      x = nx;
      y = ny;
      w *= 0.88;
    }
  };
  for (let i = 0; i < 20; i++) branch(30 + (i / 20) * 964 + r() * 26, 122, 6, 5 + r() * 9);
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 8;
  return t;
}

const EYE_COLORS = {
  sclera: '0.93, 0.83, 0.50', edge: '0.86, 0.52, 0.16',
  iris: '0.78, 0.05, 0.16', irisDark: '0.42, 0.01, 0.10', irisRim: '0.17, 0.0, 0.05',
};

export function eyeMaterial(veins, colors = EYE_COLORS) {
  const u = {
    uIris: { value: 0.46 },
    uPupil: { value: 0.2 },
    uBlood: { value: 0.4 },
    uVeins: { value: veins },
  };
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.4,
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vEye;
        uniform float uIris, uPupil, uBlood;
        uniform sampler2D uVeins;`)
      .replace('#include <color_fragment>', `
        vec3 e = normalize(vEye);
        float th = acos(clamp(e.z, -1.0, 1.0));
        float an = atan(e.y, e.x) / 6.2831853 + 0.5;
        float aa = 0.02;
        vec3 scl = mix(vec3(${colors.sclera}), vec3(${colors.edge}), smoothstep(0.55, 1.35, th));
        scl = mix(scl, vec3(0.85, 0.20, 0.08), smoothstep(0.35, 1.15, th) * clamp((uBlood - 0.4) * 1.2, 0.0, 0.9));
        float vn = textureLod(uVeins, vec2(an, 1.0 - th / 3.14159265), 0.0).r;
        scl = mix(scl, vec3(0.60, 0.01, 0.03), vn * min(uBlood, 1.0) * smoothstep(uIris, uIris + 0.25, th));
        float ray = 0.5 + 0.5 * sin(an * 6.2831853 * 17.0 + sin(an * 40.0) * 2.0);
        vec3 iris = mix(vec3(${colors.iris}), vec3(${colors.irisDark}), ray * 0.6);
        iris = mix(iris, vec3(${colors.irisRim}), smoothstep(uIris * 0.72, uIris, th));
        vec3 ec = mix(iris, scl, smoothstep(uIris - aa, uIris + aa, th));
        ec = mix(vec3(0.012, 0.004, 0.02), ec, smoothstep(uPupil - aa, uPupil + aa, th));
        diffuseColor.rgb = ec;`);
  };
  m.userData.u = u;
  return m;
}
