// Ruang tamu kumuh. x -5..5, z -7..7, tinggi 7.
import { createCanvas } from '@napi-rs/canvas';
import { canvasTex } from './gl.mjs';
import { THREE, V3, rng, TAU, roundBox, merge, lerp } from './geo.mjs';
const r = rng(31);
const stain = (x, X, Y, R, col, n = 5) => {
  for (let i = 0; i < n; i++) {
    const a = X + (r() - 0.5) * R, b = Y + (r() - 0.5) * R, q = R * (0.4 + r() * 0.6), g = x.createRadialGradient(a, b, q * 0.1, a, b, q);
    g.addColorStop(0, `rgba(${col},0.16)`); g.addColorStop(0.82, `rgba(${col},0.2)`); g.addColorStop(0.9, `rgba(${col},0.34)`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(a, b, q, 0, TAU); x.fill();
  }
};
function wallpaper(seedN) {
  const W = 2048, H = 1024, c = createCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#7d5a86'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? '#8a6691' : '#735080'; x.fillRect(i * 64, 0, 64, H); x.fillStyle = 'rgba(214,160,90,.35)'; x.fillRect(i * 64, 0, 3, H); }
  for (let i = 0; i < 32; i++) for (let j = 0; j < 14; j++) {
    const X = i * 64 + 32, Y = j * 80 + (i % 2) * 40; x.fillStyle = i % 2 ? 'rgba(220,160,96,.55)' : 'rgba(60,34,74,.5)';
    for (let k = 0; k < 5; k++) { x.save(); x.translate(X, Y); x.rotate((k / 5) * TAU); x.beginPath(); x.ellipse(0, -11, 5, 10, 0, 0, TAU); x.fill(); x.restore(); }
    x.beginPath(); x.arc(X, Y, 4, 0, TAU); x.fill();
  }
  for (let i = 0; i < 15 + seedN; i++) stain(x, r() * W, r() * H * 0.8, 60 + r() * 150, '58,38,16');
  for (let i = 0; i < 6; i++) stain(x, r() * W, H * (0.85 + r() * 0.15), 120, '40,56,20');
  // Sobekan
  for (let i = 0; i < 6; i++) {
    const X = r() * W, Y = r() * H * 0.6, h = 60 + r() * 120, w = 60 + r() * 90;
    x.fillStyle = '#8f7468'; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k <= 8; k++) x.lineTo(X + w + Math.sin(k * 2.3) * 7 - k * k * 0.9, Y + (h * k) / 8); for (let k = 8; k >= 0; k--) x.lineTo(X + Math.sin(k * 1.7 + 2) * 7 + k * k * 0.5, Y + (h * k) / 8); x.fill();
    x.strokeStyle = 'rgba(40,20,30,.6)'; x.lineWidth = 4; x.stroke();
  }
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(25,10,30,.55)'); g.addColorStop(0.35, 'rgba(25,10,30,0)'); g.addColorStop(0.8, 'rgba(25,10,10,0)'); g.addColorStop(1, 'rgba(25,10,10,.5)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  return canvasTex(c);
}
function planks() {
  const W = 2048, c = createCanvas(W, W), x = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    let y = -r() * 700;
    while (y < W) {
      const L = 500 + r() * 700, k = 0.75 + r() * 0.4; x.fillStyle = `rgb(${132 * k},${80 * k},${46 * k})`; x.fillRect(i * 128, y, 128, L);
      for (let q = 0; q < 26; q++) { x.strokeStyle = `rgba(50,24,10,${0.08 + r() * 0.18})`; x.lineWidth = 1 + r() * 3; const X = i * 128 + r() * 128, s = r() * 9; x.beginPath(); x.moveTo(X, y); x.bezierCurveTo(X + s, y + L / 3, X - s, y + (L * 2) / 3, X, y + L); x.stroke(); }
      x.fillStyle = '#26130b'; x.fillRect(i * 128, y + L - 5, 128, 6); x.beginPath(); x.arc(i * 128 + 20, y + L - 22, 5, 0, TAU); x.arc(i * 128 + 108, y + L - 22, 5, 0, TAU); x.fill();
      y += L;
    }
    x.fillStyle = '#26130b'; x.fillRect(i * 128, 0, 6, W);
  }
  for (let i = 0; i < 16; i++) stain(x, r() * W, r() * W, 70 + r() * 150, '34,22,8');
  for (let i = 0; i < 5; i++) stain(x, r() * W, r() * W, 90, '86,110,24');
  return canvasTex(c);
}
export function buildRoom(scene) {
  const room = new THREE.Group(); scene.add(room);
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, envMapIntensity: 0.5, ...o });
  const add = (geo, mat, p, rot = [0, 0, 0], parent = room) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...rot); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const fl = add(new THREE.PlaneGeometry(10, 14), std('#ffffff', { map: planks(), roughness: 0.55 }), [0, 0, 0], [-Math.PI / 2, 0, 0]); fl.castShadow = false;
  const wp = [wallpaper(0), wallpaper(3)], trim = std('#5b4034'), walls = {};
  for (const [n, w, p, ry, k] of [['zn', 10, [0, 3.5, -7], 0, 0], ['zp', 10, [0, 3.5, 7], Math.PI, 1], ['xn', 14, [-5, 3.5, 0], Math.PI / 2, 1], ['xp', 14, [5, 3.5, 0], -Math.PI / 2, 0]]) {
    const g = new THREE.Group(); g.position.set(p[0], 0, p[2]); g.rotation.y = ry; room.add(g); walls[n] = g;
    const geo = new THREE.PlaneGeometry(w, 7); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (w / 14));
    const m = add(geo, std('#ffffff', { map: wp[k], roughness: 0.9 }), [0, 3.5, 0], [0, 0, 0], g); m.castShadow = false;
    add(roundBox(w, 0.42, 0.14, 0.04), trim, [0, 0.21, 0.07], [0, 0, 0], g);
    add(roundBox(w, 0.12, 0.1, 0.03), trim, [0, 2.9, 0.05], [0, 0, 0], g);
  }
  const ceil = add(new THREE.PlaneGeometry(10, 14), std('#6c5a55'), [0, 7, 0], [Math.PI / 2, 0, 0]); ceil.castShadow = false; walls.ceil = ceil;
  // --- Di belakang Peep: jendela senja, radiator, TV di atas peti.
  const zn = walls.zn;
  const sky = createCanvas(64, 256), sx = sky.getContext('2d'), sg = sx.createLinearGradient(0, 0, 0, 256); sg.addColorStop(0, '#ff8a2a'); sg.addColorStop(0.6, '#ffc04a'); sg.addColorStop(1, '#ffe08a'); sx.fillStyle = sg; sx.fillRect(0, 0, 64, 256);
  const wg = new THREE.Group(); wg.position.set(-1.1, 4.1, 0.05); zn.add(wg);
  add(new THREE.PlaneGeometry(3, 2.5), new THREE.MeshBasicMaterial({ map: canvasTex(sky) }), [0, 0, 0], [0, 0, 0], wg).castShadow = false;
  for (const [w, h, x, y] of [[3.4, 0.22, 0, 1.3], [3.6, 0.26, 0, -1.3], [0.22, 2.8, -1.6, 0], [0.22, 2.8, 1.6, 0], [0.12, 2.5, 0, 0]]) add(roundBox(w, h, 0.24, 0.05), std('#9a8a74'), [x, y, 0.08], [0, 0, 0], wg);
  for (let i = 0; i < 9; i++) add(roundBox(3, 0.17, 0.03, 0.012), std('#c9a06a'), [i === 5 ? 0.05 : 0, 1.08 - i * 0.19, 0.2], [0.75, 0, i === 5 ? -0.16 : i === 8 ? 0.1 : (r() - 0.5) * 0.02], wg);
  for (let i = 0; i < 9; i++) add(roundBox(0.22, 1.5, 0.3, 0.09), std('#a89a86', { roughness: 0.5 }), [-2.2 + i * 0.27, 1.0, 0.3], [0, 0, 0], zn);
  const crate = new THREE.Group(); crate.position.set(3.1, 0, 1.3); crate.rotation.y = -0.45; zn.add(crate);
  for (const y of [0.3, 0.75, 1.2]) for (const z of [-0.55, 0.55]) add(roundBox(1.9, 0.34, 0.08, 0.02), std('#8a5a30'), [0, y, z], [0, 0, (r() - 0.5) * 0.04], crate);
  add(roundBox(1.8, 1.3, 1.0, 0.03), std('#3a2214'), [0, 0.68, 0], [0, 0, 0], crate);
  add(roundBox(1.8, 1.4, 1.1, 0.16), std('#4a3b46', { roughness: 0.45 }), [0, 2.08, 0], [0, 0, 0.03], crate);
  add(roundBox(1.25, 1.0, 0.1, 0.05), new THREE.MeshStandardMaterial({ color: '#1a1420', roughness: 0.12, emissive: '#5a2a80', emissiveIntensity: 0.7 }), [-0.2, 2.1, 0.55], [0, 0, 0.03], crate);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 8), std('#999'), [s * 0.35, 3.35, 0], [0, 0, -s * 0.55], crate);
  // --- Di belakang Gumpo: sofa jebol, bingkai miring, lampu.
  const zp = walls.zp, so = new THREE.Group(); so.position.set(0.3, 0, 1.25); zp.add(so);
  const fab = std('#b0532a', { roughness: 0.95 }), fab2 = std('#9a4424', { roughness: 0.95 });
  add(roundBox(5.6, 0.9, 1.9, 0.18), fab2, [0, 0.75, 0], [0, 0, 0], so); add(roundBox(5.6, 2.1, 0.6, 0.26), fab, [0, 1.95, -0.75], [-0.1, 0, 0], so);
  for (const s of [-1, 1]) { add(roundBox(0.7, 1.55, 2.0, 0.3), fab, [s * 2.9, 1.1, 0.02], [0, 0, 0], so); add(roundBox(2.5, 0.5, 1.6, 0.22), fab, [s * 1.27, 1.35, 0.16], [0, 0, s * 0.05], so); add(new THREE.CylinderGeometry(0.1, 0.07, 0.34, 12), std('#2e1a10'), [s * 2.5, 0.16, 0.7], [0, 0, 0], so); }
  add(roundBox(0.8, 0.7, 0.06, 0.03), std('#6a7a3a'), [-1.4, 1.95, -0.42], [-0.1, 0, 0.2], so);
  const coil = new THREE.CatmullRomCurve3(Array.from({ length: 50 }, (_, i) => new V3(Math.cos(i * 0.75) * 0.1, i * 0.013, Math.sin(i * 0.75) * 0.1)));
  add(new THREE.TubeGeometry(coil, 160, 0.016, 6), std('#b8b8b8', { metalness: 0.8, roughness: 0.3 }), [1.3, 1.55, 0.3], [0.2, 0, -0.25], so);
  const frame = new THREE.Group(); frame.position.set(-1.2, 4.6, 0.06); frame.rotation.z = -0.2; zp.add(frame);
  add(roundBox(2.1, 1.6, 0.12, 0.05), std('#b88a3a', { roughness: 0.4, metalness: 0.3 }), [0, 0, 0], [0, 0, 0], frame);
  const art = createCanvas(256, 192), ax = art.getContext('2d'); ax.fillStyle = '#d8c79a'; ax.fillRect(0, 0, 256, 192); ax.fillStyle = '#6f8f3a'; ax.fillRect(0, 130, 256, 62); ax.fillStyle = '#e8a23a'; ax.beginPath(); ax.arc(190, 52, 24, 0, TAU); ax.fill(); ax.fillStyle = '#8a4a7a'; ax.beginPath(); ax.moveTo(20, 132); ax.lineTo(80, 50); ax.lineTo(140, 132); ax.fill(); ax.fillStyle = '#5f3a66'; ax.beginPath(); ax.moveTo(90, 132); ax.lineTo(140, 80); ax.lineTo(200, 132); ax.fill();
  add(new THREE.PlaneGeometry(1.75, 1.25), std('#fff', { map: canvasTex(art) }), [0, 0, 0.07], [0, 0, 0], frame);
  const lamp = new THREE.Group(); lamp.position.set(3.95, 0, 1.0); zp.add(lamp);
  add(new THREE.CylinderGeometry(0.4, 0.46, 0.12, 24), std('#3a2a24'), [0, 0.06, 0], [0, 0, 0], lamp); add(new THREE.CylinderGeometry(0.05, 0.05, 3.9, 12), std('#8a6a3a', { metalness: 0.5 }), [0, 2, 0], [0, 0, 0.03], lamp);
  add(new THREE.CylinderGeometry(0.42, 0.78, 0.95, 28, 1, true), new THREE.MeshStandardMaterial({ color: '#e8b45a', emissive: '#ff9a3a', emissiveIntensity: 0.85, side: THREE.DoubleSide, roughness: 0.9 }), [-0.08, 4.1, 0], [0.05, 0, 0.16], lamp);
  // --- Dinding samping: pintu dan rak.
  const xn = walls.xn;
  add(roundBox(2.5, 5.2, 0.16, 0.04), trim, [1.2, 2.6, 0.06], [0, 0, 0], xn); add(roundBox(2.1, 4.9, 0.14, 0.03), std('#77604a'), [1.2, 2.5, 0.12], [0, 0, 0], xn);
  for (const y of [1.35, 3.6]) add(roundBox(1.5, 1.7, 0.08, 0.05), std('#6a5340'), [1.2, y, 0.18], [0, 0, 0], xn);
  add(new THREE.SphereGeometry(0.13, 20, 14), std('#c79a3a', { metalness: 0.7, roughness: 0.3 }), [0.4, 2.4, 0.32], [0, 0, 0], xn);
  const xp = walls.xp;
  for (const y of [1.6, 3.0, 4.3]) add(roundBox(3, 0.12, 0.7, 0.03), std('#6a4026'), [-0.5, y, 0.38], [0, 0, (r() - 0.5) * 0.05], xp);
  for (const y of [1.66, 3.06]) { let X = -1.9; while (X < 0.7) { const w = 0.12 + r() * 0.16, h = 0.6 + r() * 0.5; add(roundBox(w, h, 0.5, 0.02), std(['#8a3a2a', '#4a6a3a', '#5a3a7a', '#c08a3a', '#3a5a6a'][Math.floor(r() * 5)]), [X, y + h / 2, 0.38], [0, 0, r() < 0.2 ? 0.16 : 0], xp); X += w + 0.02; } }
  // --- Sampah di lantai.
  const can = (x, z, ry, c) => { const g = new THREE.Group(); g.position.set(x, 0.17, z); g.rotation.set(Math.PI / 2, 0, ry); add(new THREE.CylinderGeometry(0.17, 0.17, 0.55, 24), std(c, { metalness: 0.5, roughness: 0.3 }), [0, 0, 0], [0, 0, 0], g); add(new THREE.CylinderGeometry(0.15, 0.15, 0.57, 24), std('#bbb', { metalness: 0.8, roughness: 0.3 }), [0, 0, 0], [0, 0, 0], g); room.add(g); };
  can(-3.2, -3.6, 0.6, '#c0392b'); can(3.0, 3.2, 1.9, '#7a3a9e'); can(-3.6, 1.6, 2.6, '#e07a1a');
  const pg = new THREE.IcosahedronGeometry(0.28, 3), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const v = new V3().fromBufferAttribute(pp, i), q = 1 + 0.16 * Math.sin(v.x * 23 + v.y * 17) * Math.sin(v.z * 21 + 1); pp.setXYZ(i, v.x * q, v.y * q * 0.85, v.z * q); } pg.computeVertexNormals();
  for (const [x, z, c] of [[2.9, -2.6, '#e4dcc8'], [-2.7, 3.9, '#e4dcc8'], [-4.1, -0.9, '#d9c27a'], [3.7, 0.6, '#e4dcc8']]) add(pg, std(c, { flatShading: true }), [x, 0.22, z], [x, z, 0]);
  return { room, walls };
}
// Potongan pizza terakhir, sudah berjamur.
export function buildPizza() {
  const g = new THREE.Group(), phys = (c, o) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.5, ...o });
  const tri = (s, k) => { const a = new THREE.Shape(), w = 0.46 * s; a.moveTo(0, -0.72 * s); a.quadraticCurveTo(w * 0.5 + k, -0.1, w, 0.5); a.quadraticCurveTo(0, 0.66, -w, 0.5); a.quadraticCurveTo(-w * 0.5 - k, -0.1, 0, -0.72 * s); return a; };
  const ex = (s, k, h, b) => new THREE.ExtrudeGeometry(tri(s, k), { depth: h, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 5, curveSegments: 20 }).rotateX(-Math.PI / 2).scale(1, 1, -1).scale(1, 1, -1);
  const ink = (w) => new THREE.MeshBasicMaterial({ color: '#3a1c0c', side: THREE.BackSide });
  const add = (geo, mat, p = [0, 0, 0], line = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.castShadow = m.receiveShadow = true; g.add(m); if (line) { geo.computeBoundingBox(); const o = new THREE.Mesh(geo, ink()); o.scale.set(1.035, 1.05, 1.03); m.add(o); } return m; };
  add(ex(1, 0, 0.05, 0.03), phys('#d79a4a', { clearcoat: 0.1, roughness: 0.8 }), [0, 0.03, 0]);
  add(ex(0.93, 0.02, 0.025, 0.03), phys('#ffc63a'), [0, 0.11, 0]);
  const crust = new THREE.CatmullRomCurve3([-0.5, -0.25, 0, 0.25, 0.5].map((x) => new V3(x, 0.12, -0.56 - 0.1 * (1 - (x / 0.5) ** 2))));
  add(new THREE.TubeGeometry(crust, 30, 0.105, 14), phys('#b8702c', { clearcoat: 0.15, roughness: 0.75 })); for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.105, 18, 14), phys('#b8702c', { clearcoat: 0.15, roughness: 0.75 }), [s * 0.5, 0.12, -0.56]);
  for (const [x, z, s] of [[-0.17, -0.3, 0.13], [0.2, -0.22, 0.12], [0.0, 0.1, 0.12]]) { add(new THREE.CylinderGeometry(s, s * 1.05, 0.035, 26), phys('#c23a22'), [x, 0.19, z]); }
  const mold = phys('#7f9a5a', { roughness: 0.95, clearcoat: 0 }), q = rng(4);
  for (let i = 0; i < 34; i++) { const a = q() * TAU, d = q() * 0.13, s = 0.012 + q() * 0.025, c = i % 2 ? [0.24, -0.38] : [-0.1, -0.06]; add(new THREE.SphereGeometry(s, 10, 8), mold, [c[0] + Math.cos(a) * d, 0.18, c[1] + Math.sin(a) * d], false); }
  return g;
}
// Gulungan rambut dan debu, pengganti tumbleweed.
export function buildHairball() {
  const q = rng(12), L = [];
  for (let i = 0; i < 110; i++) {
    const ax = new V3(q() - 0.5, q() - 0.5, q() - 0.5).normalize(), u = new V3(0, 1, 0).cross(ax).normalize(), w = ax.clone().cross(u), R = 0.2 + q() * 0.27, a0 = q() * TAU, sp = 2 + q() * 4, off = ax.clone().multiplyScalar((q() - 0.5) * 0.3);
    L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, k) => { const a = a0 + (k / 11) * sp, rr = R * (1 + 0.16 * Math.sin(k * 1.3 + i)); return u.clone().multiplyScalar(Math.cos(a) * rr).addScaledVector(w, Math.sin(a) * rr).add(off); })), 26, 0.0085, 5));
  }
  const g = new THREE.Group(), m = new THREE.Mesh(merge(L), new THREE.MeshStandardMaterial({ color: '#4a3c44', roughness: 0.9 })); m.castShadow = true; g.add(m);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 4), new THREE.MeshStandardMaterial({ color: '#6a5c60', roughness: 1 })); c.castShadow = true; g.add(c);
  const gum = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#f07a1a', clearcoat: 1, roughness: 0.3 })); gum.position.set(0.3, 0.16, 0.12); g.add(gum);
  return g;
}
