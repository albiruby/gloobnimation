import * as THREE from 'three';
import { V3, lerp, clamp, rng, TAU, ell, smin, gradient, skinProps, inkMaterial, Tube, addInk } from '../../repo/shared/kit.js';
export { V3, lerp, clamp, rng, TAU, ell, smin, skinProps, inkMaterial, Tube, addInk, THREE };
export const ease = (a, b, x) => { const q = clamp((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); };

// Surface nets: SDF bebas jadi mesh halus.
export function nets(f, lo, hi, n) {
  const d = [0, 1, 2].map((i) => (hi[i] - lo[i]) / n), N = n + 1, v = new Float32Array(N * N * N), id = (i, j, k) => i + N * (j + N * k);
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) v[id(i, j, k)] = f(lo[0] + i * d[0], lo[1] + j * d[1], lo[2] + k * d[2]);
  const cell = new Int32Array(N * N * N).fill(-1), P = [], I = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    const e = (a, b, c0, a1, b1, c1) => { const p = v[id(i + a, j + b, k + c0)], q = v[id(i + a1, j + b1, k + c1)]; if (p < 0 !== q < 0) { const t = p / (p - q); x += lerp(a, a1, t); y += lerp(b, b1, t); z += lerp(c0, c1, t); c++; } };
    for (const a of [0, 1]) for (const b of [0, 1]) { e(0, a, b, 1, a, b); e(a, 0, b, a, 1, b); e(a, b, 0, a, b, 1); }
    if (c) { cell[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * d[0], lo[1] + (j + y / c) * d[1], lo[2] + (k + z / c) * d[2]); }
  }
  const quad = (a, b, c, e, flip) => { if (flip) I.push(a, c, b, a, e, c); else I.push(a, b, c, a, c, e); };
  for (let k = 1; k < n; k++) for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const s = v[id(i, j, k)] < 0;
    if (s !== v[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !s);
    if (s !== v[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !s);
    if (s !== v[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry(), nn = new Float32Array(P.length), t = new V3();
  for (let i = 0; i < P.length; i += 3) gradient(f, P[i], P[i + 1], P[i + 2], t).toArray(nn, i);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  g.setIndex(I);
  return g;
}
export function roundBox(w, h, d, r, s = 5) {
  const g = new THREE.BoxGeometry(w, h, d, s, s, s), p = g.attributes.position, n = g.attributes.normal, a = new V3(), b = new V3();
  const snap = (v, H) => { const q = v / H; return Math.abs(q) > 0.999 ? v : Math.sign(q) * (H - r * (1 - Math.abs(q) * 0)) * (Math.abs(q) > 0.5 ? 1 : Math.abs(q) * 2 * 0.98); };
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i);
    a.set(snap(a.x, w / 2), snap(a.y, h / 2), snap(a.z, d / 2));
    b.set(clamp(a.x, -w / 2 + r, w / 2 - r), clamp(a.y, -h / 2 + r, h / 2 - r), clamp(a.z, -d / 2 + r, d / 2 - r));
    a.sub(b); if (a.lengthSq() < 1e-9) a.fromBufferAttribute(n, i); a.normalize();
    n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z);
  }
  return g;
}
export function merge(list) {
  const P = [], N = [], I = []; let o = 0;
  for (const g of list) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (const i of g.index.array) I.push(i + o); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  return g;
}
// Cipratan lendir: gumpalan tengah, lelehan berujung bulat, dan tetesan lepas. +y = normal permukaan.
export function splatGeo(seed) {
  const r = rng(seed), B = [[0, 0, 0.46]], S = [];
  const n = 8 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.7) / n) * TAU, L = 0.5 + r() * 0.42, w = 0.075 + r() * 0.05;
    for (let k = 0; k < 7; k++) { const u = k / 6; B.push([Math.cos(a) * lerp(0.3, L, u), Math.sin(a) * lerp(0.3, L, u), w * (k === 6 ? 1.45 : 1.25 - 0.6 * u)]); }
    if (r() < 0.55) S.push([Math.cos(a) * (L + 0.24), Math.sin(a) * (L + 0.24), 0.035 + r() * 0.045]);
  }
  const f = (x, y, z) => {
    let d = 9; const Y = y / 0.42;
    for (let i = 0; i < B.length; i++) { const b = B[i], q = i ? Math.hypot(x - b[0], Y * 0.9, z - b[1]) - b[2] : Math.hypot(x, Y * 1.25, z) - b[2]; d = i ? smin(d, q, 0.1) : q; }
    for (const b of S) d = Math.min(d, Math.hypot(x - b[0], Y, z - b[1]) - b[2]);
    return d * 0.6;
  };
  return nets(f, [-1.3, -0.12, -1.3], [1.3, 0.24, 1.3], 74);
}
// Lengkungkan cipratan supaya nempel di permukaan bulat berjari-jari R.
export function bend(geo, R) {
  const g = geo.clone(), q = g.attributes.position, n = g.attributes.normal;
  for (let j = 0; j < q.count; j++) { const x = q.getX(j), y = q.getY(j), z = q.getZ(j), d = Math.hypot(x, z) + 1e-6, a = d / R, s = Math.sin(a), c = Math.cos(a), h = R + y, ux = x / d, uz = z / d; q.setXYZ(j, ux * s * h, c * h - R, uz * s * h); const nr = n.getX(j) * ux + n.getZ(j) * uz, nt = n.getZ(j) * ux - n.getX(j) * uz, ny = n.getY(j), r2 = nr * c + ny * s, y2 = ny * c - nr * s; n.setXYZ(j, ux * r2 - uz * nt, y2, uz * r2 + ux * nt); }
  return g;
}
export const spring = (x = 0, k = 190, c = 13) => ({ x, v: 0, to: x, k, c, step(h) { this.v += ((this.to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; return this.x; } });
