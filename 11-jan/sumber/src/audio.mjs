// Semua suara disintesis dari nol mengikuti catatan waktu adegan (sfx.json). Keluaran: WAV stereo 48 kHz, 24 detik.
import fs from 'node:fs';
const SR = 48000, N = 24 * SR, out = [new Float32Array(N), new Float32Array(N)], rev = [new Float32Array(N), new Float32Array(N)];
let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, rr = (a, b) => a + (b - a) * R(), TAU = Math.PI * 2;
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const put = (t, buf, g = 1, pan = 0, wet = 0.12) => { const o = Math.round(t * SR), L = Math.cos((pan + 1) * Math.PI / 4) * g * 1.2, Q = Math.sin((pan + 1) * Math.PI / 4) * g * 1.2; for (let i = 0; i < buf.length; i++) { const k = (o + i + N) % N; out[0][k] += buf[i] * L; out[1][k] += buf[i] * Q; rev[0][k] += buf[i] * L * wet; rev[1][k] += buf[i] * Q * wet; } };
const mk = (d, f) => { const b = new Float32Array(Math.round(d * SR)); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); const e = Math.min(300, b.length >> 2); for (let i = 0; i < e; i++) { b[b.length - 1 - i] *= i / e; if (i < 40) b[i] *= i / 40; } return b; };
// Filter SVF dengan frekuensi yang bisa gerak.
const svf = () => { let l = 0, b = 0; return (x, f, q = 1) => { const g = Math.tan(Math.PI * cl(f, 20, 20000) / SR), k = 1 / q, a = 1 / (1 + g * (g + k)), v1 = a * (b + g * (x - l)), v2 = l + g * v1; b = 2 * v1 - b; l = 2 * v2 - l; return { lp: v2, bp: v1 * k, hp: x - k * v1 - v2 }; }; };
const ph = () => { let p = 0; return (f) => (p = (p + f / SR) % 1); };
// Suara mulut: pita suara (gergaji lembut) lewat formant.
const voice = (d, f0, F, env, breath = 0.1) => { const p = ph(), f = [svf(), svf(), svf()]; return mk(d, (t) => { const u = t / d, x = p(f0(u, t)), s = (1 - 2 * x) * 0.6 + Math.sin(TAU * x) * 0.4 + (R() - 0.5) * breath, w = F(u); return (f[0](s, w[0], 7).bp + 0.7 * f[1](s, w[1], 9).bp + 0.35 * f[2](s, w[2] || 2700, 9).bp) * env(u); }); };
const wet = (d, lo, hi, n) => { // gelembung basah
  const b = new Float32Array(Math.round(d * SR)); for (let k = 0; k < n; k++) { const o = Math.floor(R() * R() * b.length * 0.8), f = rr(lo, hi), L = Math.floor(rr(0.012, 0.05) * SR), a = rr(0.3, 1); let p = 0; for (let i = 0; i < L && o + i < b.length; i++) { const u = i / L; p += (f * (1 + 1.6 * u * u)) / SR; b[o + i] += Math.sin(TAU * p) * Math.sin(Math.PI * Math.min(1, u * 6) / 2) * Math.exp(-4 * u) * a; } } return b; };
const noise = (d, f, q, env, type = 'bp') => { const s = svf(); return mk(d, (t) => s(R() * 2 - 1, f(t / d), q)[type] * env(t / d)); };
const dec = (k) => (u) => Math.exp(-k * u);
const duck = (v, slow = 1) => { const d = 0.34 * slow, p = ph(), a = svf(), b = svf(); return mk(d, (t) => { const u = t / d, f = (u < 0.45 ? lerp(620, 1150, Math.sin((u / 0.45) * Math.PI / 2)) : lerp(980, 560, (u - 0.45) / 0.55)) / slow ** 0.6, x = p(f * (1 + 0.02 * Math.sin(t * 190))), s = (x < 0.32 ? 1 : -0.45) + (R() - 0.5) * 0.25; return (a(s, 1900, 4).bp + b(s, 3300, 5).bp * 0.7) * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.5 * (u > 0.43 && u < 0.5 ? 0.25 : 1) * 0.5 * v; }); };
const P = {
  pew: () => { const k = rr(0.92, 1.1); return [[voice(0.26, (u) => (760 * Math.exp(-3.4 * u) + 110) * k, (u) => [lerp(500, 330, u), lerp(2100, 750, u)], (u) => Math.min(1, u * 40) * Math.exp(-3.2 * u), 0.35), 1.5], [noise(0.07, () => 2600, 1, dec(6)), 0.55], [wet(0.2, 300, 900, 6), 0.35]]; },
  pop: () => { const k = rr(0.9, 1.15); return [[mk(0.11, (t) => Math.sin(TAU * (380 * k * t + 2600 * t * t)) * Math.exp(-t * 42)), 1.2], [noise(0.05, () => 1500, 1.5, dec(7)), 0.7], [wet(0.25, 500, 1500, 9), 0.4]]; },
  splat: () => { const k = rr(0.85, 1.2); return [[noise(0.3, (u) => 1900 * k * Math.exp(-4 * u) + 220, 1.3, (u) => Math.min(1, u * 60) * Math.exp(-6 * u)), 1.5], [mk(0.16, (t) => Math.sin(TAU * (130 * k * t - 190 * t * t)) * Math.exp(-t * 26)), 1.0], [wet(0.4, 220, 950, 16), 0.5]]; },
  swell: () => [[voice(0.3, (u) => 150 + 260 * u * u, (u) => [300 + 400 * u, 900 + 900 * u], (u) => Math.sin(Math.PI * Math.min(1, u * 1.1)) * 0.5), 0.5]],
  swellBig: () => [[voice(0.85, (u, t) => 110 + 420 * u * u + 14 * Math.sin(t * 70), (u) => [280 + 500 * u, 800 + 1300 * u], (u) => u ** 0.5 * (u > 0.94 ? (1 - u) / 0.06 : 1)), 0.9], [wet(0.8, 300, 1200, 26), 0.35]],
  squeeze: (e) => [[voice(0.2, (u, t) => (210 + 150 * u + 30 * Math.sin(t * 160)) * e.f, () => [420, 1700], (u) => Math.sin(Math.PI * u) * 0.8, 0.4), 0.6], [wet(0.16, 500 * e.f, 1100 * e.f, 7), 0.5]],
  grow: () => [[noise(0.5, (u) => 260 + 1500 * u * u, 3, (u) => Math.sin(Math.PI * u) ** 0.7), 0.9], [wet(0.55, 200, 800, 30), 0.7], [voice(0.45, (u) => 90 + 190 * u, (u) => [350 + 250 * u, 900 + 700 * u], (u) => Math.sin(Math.PI * u) * 0.7), 0.7]],
  cock: () => [[noise(0.03, () => 3200, 4, dec(5)), 1.3], [mk(0.05, (t) => Math.sin(TAU * 1250 * t) * Math.exp(-t * 130)), 0.5]].concat([[mk(0.13, (t) => (t < 0.085 ? 0 : Math.sin(TAU * 820 * (t - 0.085)) * Math.exp(-(t - 0.085) * 120) + (R() - 0.5) * Math.exp(-(t - 0.085) * 150))), 0.9]]),
  growl: (e) => { const k = e.w === 'g' ? 62 : 104; return [[voice(0.55, (u, t) => k * (1 + 0.25 * Math.sin(t * 150)) * (1 + 0.15 * u), (u) => [430 + 150 * Math.sin(u * 3), 1150], (u) => Math.sin(Math.PI * u) ** 0.6, 0.5), 1.5]]; },
  dry: () => [[voice(0.13, (u) => 190 - 70 * u, () => [380, 900], (u) => Math.exp(-4 * u), 1.3), 0.9], [noise(0.1, () => 900, 2, dec(5)), 0.4], [mk(0.03, (t) => Math.sin(TAU * 1500 * t) * Math.exp(-t * 200)), 0.5]],
  droop: () => [[voice(0.6, (u, t) => 430 * Math.exp(-1.5 * u) * (1 + 0.05 * Math.sin(t * 44)), (u) => [lerp(620, 300, u), lerp(1500, 700, u)], (u) => Math.min(1, u * 12) * (1 - u) ** 0.5), 0.9]],
  laugh: () => { const b = new Float32Array(SR * 1.15); for (let k = 0; k < 6; k++) { const v = voice(0.13, (u) => (270 - k * 9) * (1 + 0.25 * (1 - u)), () => [680, 1350], (u) => Math.sin(Math.PI * Math.min(1, u * 1.2)) , 0.7), o = Math.floor(k * 0.165 * SR); for (let i = 0; i < v.length; i++) b[o + i] += v[i] * (1 - k * 0.07); } return [[b, 1.1]]; },
  slurp: () => [[noise(0.75, (u) => 420 + 1700 * u * u + 240 * Math.sin(u * 60), 5, (u) => Math.sin(Math.PI * u) ** 0.6), 1.2], [wet(0.9, 180, 700, 44), 0.85]],
  popout: () => [[mk(0.2, (t) => Math.sin(TAU * (190 * t + 1500 * t * t)) * Math.exp(-t * 22)), 1.4], [wet(0.3, 300, 1200, 20), 0.6]],
  boom: () => [[mk(0.9, (t) => Math.sin(TAU * (42 * t + 9 * (1 - Math.exp(-t * 16)))) * Math.exp(-t * 7)), 1.15], [noise(0.5, (u) => 2400 * Math.exp(-5 * u) + 160, 0.8, (u) => Math.exp(-7 * u), 'lp'), 1.1], [P.pew()[0][0], 1.3], [wet(0.5, 200, 900, 30), 0.6]],
  gasp: () => [[noise(0.35, (u) => 900 + 1300 * u, 3, (u) => u ** 1.2 * (1 - u) ** 0.2), 0.9], [voice(0.35, (u) => 330 + 420 * u, () => [750, 1700], (u) => Math.sin(Math.PI * u), 0.6), 0.8]],
  bigsplat: () => [[noise(1.0, (u) => 2600 * Math.exp(-6 * u) + 190, 0.9, (u) => Math.exp(-5.5 * u), 'lp'), 1.3], [mk(0.5, (t) => Math.sin(TAU * (95 * t - 60 * t * t)) * Math.exp(-t * 11)), 1.1], [wet(1.5, 140, 900, 120), 0.9], [voice(0.5, (u, t) => 520 * Math.exp(-2.2 * u) * (1 + 0.06 * Math.sin(t * 80)), () => [700, 1500], (u) => (1 - u), 0.5), 0.9]],
  blow: () => [[noise(0.75, (u) => 1500 - 500 * u, 1.6, (u) => Math.sin(Math.PI * u) ** 0.8), 0.85]],
  munch: () => { const b = new Float32Array(SR * 0.4); for (const o of [0, 0.15]) { const v = noise(0.11, () => 1300, 2, dec(5)); v.forEach((x, i) => (b[Math.floor(o * SR) + i] += x)); } return [[b, 0.9], [wet(0.35, 400, 1200, 16), 0.5]]; },
  lift: () => [[noise(0.22, (u) => 500 + 900 * u, 4, (u) => Math.sin(Math.PI * u)), 0.9], [wet(0.3, 300, 1000, 12), 0.5]],
  duck: (e) => [[duck(e.v, e.slow ? 1.9 : 1), 1]],
  roll: () => [[mk(2.5, (() => { const s = svf(); return (t) => { const u = t / 2.5, q = Math.abs(Math.sin((u * 2.5 + 0.2) / 2.7 * 15)); return s(R() * 2 - 1, 2600, 1).bp * (0.25 + 1.1 * (1 - q) ** 6) * Math.sin(Math.PI * u); }; })()), 0.4]],
  wind: () => [[mk(6.4, (() => { const s = svf(); return (t) => s(R() * 2 - 1, 520 + 210 * Math.sin(t * 1.3) + 90 * Math.sin(t * 3.1), 7).bp * Math.sin(Math.PI * cl(t / 6.4, 0, 1)) ** 0.6; })()), 0.55]],
  bell: () => [[mk(2.6, (t) => [1, 2.02, 2.76, 5.4].reduce((a, m, i) => a + Math.sin(TAU * 196 * m * t) * Math.exp(-t * (1.3 + i * 1.5)) / (i + 1), 0)), 0.17]],
  fly: () => { const p = ph(), q = svf(); return [[mk(2.3, (t) => { const on = cl((1.02 - t) * 12, 0, 1) + cl((t - 1.32) * 10, 0, 1), up = Math.max(0, t - 1.45), f = 185 + 22 * Math.sin(t * 9) + 14 * Math.sin(t * 23) + up * 75, x = p(f); return q((1 - 2 * x) + 0.4 * (x < 0.5 ? 1 : -1), 1500 + up * 900, 1.2).bp * on * (t < 1.1 ? cl(t * 1.4, 0, 1) : cl((2.3 - t) * 2, 0, 1)); }), 0.55]]; },
  sting: () => [],
};
const pan = { g: -0.12, p: 0.12 };
for (const e of JSON.parse(fs.readFileSync(process.argv[2]))) { const T = { pew: 0.95, splat: 0.62, pop: 0.8, squeeze: 1, droop: 0.95, laugh: 1.05, slurp: 1, duck: 0.9, blow: 1, gasp: 1, cock: 1 }[e.type] ?? 0.75; for (const [b, g] of P[e.type](e)) put(e.t, b, g * T, e.type === 'roll' ? 0 : pan[e.w] || 0, { boom: 0.3, bell: 0.5, bigsplat: 0.25, wind: 0.2 }[e.type] ?? 0.1); }

// ---------- Musik orisinal: gitar petik bergetar, drum tangan, tempo 120 (1 ketuk 0,5 detik; 48 ketuk = 24 detik, jadi loop pas) ----------
const mus = [new Float32Array(N), new Float32Array(N)];
const putM = (t, b, g, p = 0) => { const o = Math.round(t * SR), L = Math.cos((p + 1) * Math.PI / 4) * g, Q = Math.sin((p + 1) * Math.PI / 4) * g; for (let i = 0; i < b.length; i++) { const k = (o + i) % N; mus[0][k] += b[i] * L; mus[1][k] += b[i] * Q; } };
const pluck = (f, d, br = 0.5, vib = 0) => { const L = Math.ceil(SR / f) + 60, dl = new Float32Array(L); let w = 0, last = 0; for (let i = 0; i < L; i++) { const n = R() * 2 - 1; last = lerp(last, n, br); dl[i] = last; } let y1 = 0; return mk(d, (t) => { const D = SR / (f * (1 + vib * 0.006 * Math.sin(TAU * 5.2 * t) * Math.min(1, t * 3))) - 0.5; let r = w - D; while (r < 0) r += L; const i = Math.floor(r), x = lerp(dl[i % L], dl[(i + 1) % L], r - i), y = (x + y1) * 0.5 * 0.9965; y1 = x; dl[w] = y; w = (w + 1) % L; return x * Math.exp(-t * 1.1) * (1 + 0.25 * vib * Math.sin(TAU * 6 * t)); }); };
const n = (m) => 440 * 2 ** ((m - 69) / 12);
const kick = () => mk(0.28, (t) => Math.sin(TAU * (54 * t + 4.5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 13));
const clap = () => noise(0.13, () => 1500, 1.4, (u) => Math.exp(-7 * u) * (0.6 + 0.4 * Math.sign(Math.sin(u * 50))));
const shk = () => noise(0.05, () => 7000, 1, dec(5), 'hp');
const B = (b) => b * 0.5;
// Tegang (ketuk 0-12): bas menggantung di E, petikan jarang.
for (const b of [0, 4, 8]) putM(B(b), pluck(n(40), 2.2, 0.35), 0.8, -0.2);
for (const [b, m] of [[1, 64], [1.5, 65], [2, 64], [3, 59], [5, 64], [5.5, 68], [6, 69], [7, 65], [7.5, 64], [9, 71], [9.5, 72], [10, 71], [10.5, 68], [11, 65], [11.5, 64]]) putM(B(b), pluck(n(m), 1.3, 0.6, 1), 0.42, 0.25);
for (let b = 0; b < 12; b += 2) putM(B(b), kick(), 0.35);
// Baku tembak (13-24): ngebut.
const bass = [40, 40, 41, 40, 44, 41, 40, 38, 40, 40, 41, 44];
for (let b = 13; b < 24; b++) { const fast = b >= 19, m = bass[b - 13]; putM(B(b), pluck(n(m), 0.5, 0.4), 0.75, -0.15); putM(B(b + 0.5), pluck(n(m + 12), 0.3, 0.5), 0.4, 0.1); putM(B(b), kick(), fast ? 0.75 : 0.5); if (b % 2 === 0 || fast) putM(B(b + 0.5), clap(), fast ? 0.42 : 0.25); for (let k = 0; k < (fast ? 4 : 2); k++) putM(B(b + k / (fast ? 4 : 2)), shk(), 0.16, 0.3); }
for (const [b, m] of [[19, 76], [19.5, 77], [20, 76], [20.5, 74], [21, 72], [21.5, 71], [22, 72], [22.5, 74], [23, 71], [23.5, 68]]) { putM(B(b), pluck(n(m), 0.5, 0.75, 1), 0.42, 0.3); putM(B(b + 0.25), pluck(n(m), 0.3, 0.6), 0.25, 0.3); }
// Kosong canggung (24-30), naik pelan (30-33.5), ledakan, lalu santai (37-45).
putM(B(24), pluck(n(40), 1.5, 0.3), 0.5);
for (const [b, m] of [[27, 52], [28, 53], [29, 55]]) putM(B(b), pluck(n(m), 0.8, 0.5, 1), 0.45);
for (let b = 30; b < 33.5; b += 0.5) { putM(B(b), pluck(n(52 + (b - 30) * 2), 0.4, 0.6), 0.3 + (b - 30) * 0.05); putM(B(b), kick(), 0.25 + (b - 30) * 0.1); }
for (const [b, m] of [[38, 64], [38.5, 68], [39, 71], [39.5, 69], [40, 68], [40.5, 65], [41, 64]]) putM(B(b), pluck(n(m), 1, 0.55, 1), 0.42, 0.25);
for (const b of [38, 39, 40, 41, 42, 43, 44]) { putM(B(b), pluck(n(b % 2 ? 47 : 40), 0.6, 0.35), 0.5, -0.15); putM(B(b + 0.5), clap(), 0.12); }
for (const [b, m] of [[45, 65], [45.5, 64], [46, 59], [47, 53]]) putM(B(b), pluck(n(m), 1.4, 0.6, 1), 0.45, 0.2);

// ---------- Gema, campur, batas ----------
const comb = (x, D, g) => { const y = new Float32Array(N); let lp = 0; for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { const d = y[(i - D + N) % N]; lp = lerp(d, lp, 0.35); y[i] = x[i] + lp * g; } return y; };
for (let c = 0; c < 2; c++) { const src = new Float32Array(N); for (let i = 0; i < N; i++) src[i] = rev[c][i] + mus[c][i] * 0.16; for (const D of [1687, 1931, 2203, 2539]) { const y = comb(src, D + c * 37, 0.78); for (let i = 0; i < N; i++) out[c][i] += y[i] * 0.2; } }
// Musik mengalah sedikit saat efek suara keras.
let env = 0, pk = 0; for (let i = 0; i < N; i++) { const a = Math.abs(out[0][i]) + Math.abs(out[1][i]); env = a > env ? lerp(env, a, 0.01) : env * 0.99994; const g = 0.5 / (1 + env * 0.8); for (let c = 0; c < 2; c++) { out[c][i] = Math.tanh((out[c][i] * 0.8 + mus[c][i] * g) * 1.1); pk = Math.max(pk, Math.abs(out[c][i])); } }
const b = Buffer.alloc(44 + N * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40);
let bad = 0; for (let i = 0; i < N; i++) for (let c = 0; c < 2; c++) { const v = out[c][i] / pk * 0.89; if (!Number.isFinite(v)) bad++; b.writeInt16LE(Math.round(cl(v || 0, -1, 1) * 32767), 44 + i * 4 + c * 2); }
fs.writeFileSync(process.argv[3], b); console.log('puncak', pk.toFixed(2), 'rusak', bad);
