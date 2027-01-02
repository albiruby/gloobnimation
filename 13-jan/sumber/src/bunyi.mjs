// Musik dan efek suara disintesis dari nol. node src/bunyi.mjs <id> -> out/suara/<id>/{musik,efek,campur}.wav
import fs from 'node:fs';
const ID = process.argv[2], SR = 48000, V = ID === 'outro' ? null : JSON.parse(fs.readFileSync(`../vo/out/${ID}/data.json`)), OUT = `out/suara/${ID}`; fs.mkdirSync(OUT, { recursive: true });
const { DUR, sfx, musik } = (await import(`./bunyi-${ID}.mjs`)).default(V), N = Math.round(DUR * SR);
const bus = () => [new Float32Array(N), new Float32Array(N)], FX = bus(), MU = bus(), RV = bus();
let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, rr = (a, b) => a + (b - a) * R(), TAU = Math.PI * 2;
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const put = (B, t, buf, g = 1, pan = 0, wet = 0.1) => { const o = Math.round(t * SR), L = Math.cos((pan + 1) * Math.PI / 4) * g * 1.3, Q = Math.sin((pan + 1) * Math.PI / 4) * g * 1.3; for (let i = 0; i < buf.length; i++) { const k = o + i; if (k < 0 || k >= N) continue; B[0][k] += buf[i] * L; B[1][k] += buf[i] * Q; if (wet) { RV[0][k] += buf[i] * L * wet; RV[1][k] += buf[i] * Q * wet; } } };
const mk = (d, f) => { const b = new Float32Array(Math.round(d * SR)); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); const e = Math.min(300, b.length >> 2); for (let i = 0; i < e; i++) { b[b.length - 1 - i] *= i / e; if (i < 40) b[i] *= i / 40; } return b; };
const svf = () => { let l = 0, b = 0; return (x, f, q = 1) => { const g = Math.tan(Math.PI * cl(f, 20, 20000) / SR), k = 1 / q, a = 1 / (1 + g * (g + k)), v1 = a * (b + g * (x - l)), v2 = l + g * v1; b = 2 * v1 - b; l = 2 * v2 - l; return { lp: v2, bp: v1 * k, hp: x - k * v1 - v2 }; }; };
const ph = () => { let p = 0; return (f) => (p = (p + f / SR) % 1); };
const voice = (d, f0, F, env, breath = 0.1) => { const p = ph(), f = [svf(), svf(), svf()]; return mk(d, (t) => { const u = t / d, x = p(f0(u, t)), s = (1 - 2 * x) * 0.6 + Math.sin(TAU * x) * 0.4 + (R() - 0.5) * breath, w = F(u); return (f[0](s, w[0], 7).bp + 0.7 * f[1](s, w[1], 9).bp + 0.35 * f[2](s, w[2] || 2700, 9).bp) * env(u); }); };
const wet = (d, lo, hi, n) => { const b = new Float32Array(Math.round(d * SR)); for (let k = 0; k < n; k++) { const o = Math.floor(R() * b.length * 0.9), f = rr(lo, hi), L = Math.floor(rr(0.012, 0.05) * SR), a = rr(0.3, 1); let p = 0; for (let i = 0; i < L && o + i < b.length; i++) { const u = i / L; p += (f * (1 + 1.6 * u * u)) / SR; b[o + i] += Math.sin(TAU * p) * Math.exp(-4 * u) * Math.min(1, u * 8) * a; } } return b; };
const noise = (d, f, q, env, type = 'bp') => { const s = svf(); return mk(d, (t) => s(R() * 2 - 1, f(t / d), q)[type] * env(t / d)); };
const dec = (k) => (u) => Math.exp(-k * u), bellf = (f, d, P, k = 3) => mk(d, (t) => P.reduce((a, m, i) => a + Math.sin(TAU * f * m * t) * Math.exp(-t * (k + i * k * 0.8)) / (i + 1), 0) * 0.5), hump = (u) => Math.sin(Math.PI * u);
const motor = (d, f, env, br = 0.5) => { const p = ph(), q = ph(), s = svf(), h = svf(); return mk(d, (t) => { const u = t / d, F = f(u, t), x = p(F), y = q(F * 2.98); return (s((1 - 2 * x) * 0.5 + (1 - 2 * y) * 0.28 + Math.sin(TAU * x) * 0.4, 900 + F * 4, 0.9).lp + h(R() * 2 - 1, 1800 + F * 6, 1.1).bp * br) * env(u); }); };
const E = {
  whoosh: (e) => [[noise(e.d || 0.35, (u) => 400 + 2200 * hump(u), 1.4, (u) => hump(u) ** 1.5), 0.9]],
  zap: () => [[mk(0.32, (() => { const p = ph(), s = svf(); return (t) => s((p(95 + 60 * (R() < 0.01 ? 4 : R())) < 0.3 ? 1 : -0.4) * (R() < 0.75 ? 1 : 0.1), 3200, 1).bp * Math.exp(-t * 6); })()), 1.1], [noise(0.25, () => 6000, 1, dec(6), 'hp'), 0.35]],
  pop: () => { const k = rr(0.85, 1.25); return [[mk(0.1, (t) => Math.sin(TAU * (420 * k * t + 2600 * t * t)) * Math.exp(-t * 40)), 1.1], [noise(0.04, () => 1700, 1.5, dec(6)), 0.5]]; },
  clunk: () => [[mk(0.18, (t) => Math.sin(TAU * (170 * t - 120 * t * t)) * Math.exp(-t * 24)), 1.1], [noise(0.08, () => 1400, 2, dec(7)), 0.7]],
  snap: () => [[noise(0.05, () => 3200, 1, dec(5)), 1.7], [mk(0.09, (t) => Math.sin(TAU * (900 * t - 2600 * t * t)) * Math.exp(-t * 45)), 1.0], [noise(0.22, () => 1100, 3, (u) => Math.exp(-7 * u) * (R() < 0.3 ? 1 : 0.2)), 0.9]],
  creak: (e) => [[voice(e.d || 0.4, (u, t) => 90 + 130 * u + 30 * Math.sin(t * 50), () => [700, 1900], (u) => 0.3 + 0.7 * u, 0.6), 0.6]],
  gulp: () => [[mk(0.26, (t) => Math.sin(TAU * (220 * t + 30 * Math.sin(t * 24) - 280 * t * t)) * hump(t / 0.26)), 1.1], [voice(0.24, (u) => 120 - 40 * u, (u) => [lerp(500, 260, u), lerp(1100, 600, u)], hump, 0.3), 0.9], [wet(0.3, 200, 700, 14), 0.5]],
  slurp: (e) => [[noise(e.d || 0.6, (u) => 420 + 1700 * u * u + 260 * Math.sin(u * 60), 5, (u) => hump(u) ** 0.6), 1.1], [wet(e.d || 0.7, 180, 700, 36), 0.8]],
  squish: () => [[noise(0.22, (u) => 1500 * Math.exp(-3 * u) + 220, 1.3, (u) => Math.min(1, u * 30) * Math.exp(-5 * u)), 0.9], [wet(0.35, 240, 950, 18), 0.7]],
  splat: () => [[noise(0.45, (u) => 2100 * Math.exp(-5 * u) + 200, 1, (u) => Math.exp(-6 * u)), 1.3], [mk(0.25, (t) => Math.sin(TAU * (110 * t - 100 * t * t)) * Math.exp(-t * 16)), 1.1], [wet(0.7, 180, 900, 44), 0.8]],
  ding: (e) => [[bellf(e.f || 1568, 1.3, [1, 2.76, 5.4], 3.2), 0.75]],
  tada: () => [0, 4, 7, 12].map((n, i) => [bellf(523.25 * 2 ** (n / 12), 0.9, [1, 2, 3], 4), 0.38, i * 0.055]),
  bip: (e) => [[mk(0.07, (t) => Math.sign(Math.sin(TAU * (e.f || 880) * t)) * 0.35 * Math.exp(-t * 18)), 0.8]],
  buzz: () => [[mk(0.35, (() => { const s = svf(); return (t) => s(Math.sign(Math.sin(TAU * 110 * t)) + Math.sign(Math.sin(TAU * 116 * t)), 1200, 0.8).lp * 0.35; })()), 0.9]],
  beep: (e) => { const d = e.d || 0.2; return [[mk(d, (t) => (Math.sign(Math.sin(TAU * (e.f || 1046) * t)) * 0.3 + Math.sin(TAU * (e.f || 1046) * t) * 0.5) * Math.min(1, t * 200) * Math.min(1, (d - t) * 90)), 0.75]]; },
  boing: (e) => [[mk(0.6, (t) => Math.sin(TAU * ((e.f || 170) * t + 1.9 * Math.sin(t * 38) * Math.exp(-t * 4))) * Math.exp(-t * 5)), 0.9]],
  slide: (e) => [[mk(e.d || 0.5, (() => { const p = ph(); return (t) => Math.sin(TAU * p(lerp(e.a, e.b, (t / (e.d || 0.5)) ** 0.9) * (1 + 0.02 * Math.sin(t * 40)))) * hump(Math.min(1, t / (e.d || 0.5))) ** 0.4; })()), 0.5]],
  tape: () => [[noise(0.3, (u) => 2600 + 2600 * u, 1.2, (u) => (Math.sin(u * 420) > -0.2 ? 1 : 0.25) * Math.min(1, u * 9) * (1 - u) ** 0.3), 0.8]],
  prop: (e) => [[motor(e.d, (u, t) => 88 + 9 * Math.sin(t * 7), (u) => Math.min(1, u * 10) * Math.min(1, (1 - u) * 6), 0.9), 0.42]],
  tick: () => [[noise(0.018, () => 3600, 5, dec(4)), 1.4], [mk(0.03, (t) => Math.sin(TAU * 1900 * t) * Math.exp(-t * 180)), 0.5]],
  static: (e) => [[mk(e.d, (() => { const s = svf(); return (t) => s((R() * 2 - 1) * (0.5 + 0.5 * Math.sin(t * 47) * Math.sin(t * 131)), 2600 + 1500 * Math.sin(t * 9), 0.9).bp * hump(t / e.d) ** 0.4; })()), 0.5]],
  hum: (e) => [[motor(e.d, () => 58, (u) => Math.min(1, u * 8) * Math.min(1, (1 - u) * 5), 0.06), 0.35]],
  crickets: (e) => [[mk(e.d, (t) => Math.sin(TAU * 4300 * t) * Math.max(0, Math.sin(TAU * 17 * t)) * (Math.sin(TAU * 1.3 * t) > 0.1 ? 1 : 0) * Math.min(1, t * 3) * Math.min(1, (e.d - t) * 3)), 0.07]],
  riser: (e) => [[noise(e.d, (u) => 300 + 3800 * u * u, 2.5, (u) => u ** 1.6), 0.8], [mk(e.d, (() => { const p = ph(); return (t) => (1 - 2 * p(90 + 260 * (t / e.d) ** 2)) * (t / e.d) ** 2 * 0.18; })()), 1]],
  thud: () => [[mk(0.5, (t) => Math.sin(TAU * (48 * t + 4 * (1 - Math.exp(-t * 20)))) * Math.exp(-t * 9)), 1.4], [noise(0.2, () => 400, 0.8, dec(7), 'lp'), 0.8]],
  boom: () => [[mk(1.1, (t) => Math.sin(TAU * (38 * t + 8 * (1 - Math.exp(-t * 14)))) * Math.exp(-t * 5)), 1.4], [noise(0.7, (u) => 2200 * Math.exp(-5 * u) + 140, 0.8, (u) => Math.exp(-6 * u), 'lp'), 1.3]],
  chomp: () => [[noise(0.09, () => 1500, 1.6, dec(5)), 1.5], [mk(0.14, (t) => Math.sin(TAU * (210 * t - 300 * t * t)) * Math.exp(-t * 26)), 1.1], [voice(0.13, (u) => 170 - 60 * u, () => [600, 1200], dec(4), 0.8), 0.7]],
  growl: (e) => [[voice(e.d || 0.9, (u, t) => (e.f || 52) * (1 + 0.25 * Math.sin(t * 120)) * (1 + 0.2 * u), (u) => [360 + 180 * Math.sin(u * 3), 980], (u) => hump(u) ** 0.5, 0.6), 1.8], [wet(e.d || 0.9, 120, 420, 30), 0.5]],
  vac: (e) => [[motor(e.d, (u, t) => (e.f || 140) * (Math.min(1, u * (e.d * 3)) ** 0.5) * (1 + 0.012 * Math.sin(t * 31)) * (e.up ? 1 + e.up * u : 1), (u) => Math.min(1, u * e.d * 6) * Math.min(1, (1 - u) * e.d * 5), 1.0), e.g || 0.4]],
  choke: (e) => [[motor(e.d || 0.7, (u, t) => 190 * (1 - 0.6 * u) * (1 + 0.25 * Math.sin(t * 43)), (u) => (1 - u) ** 0.4, 0.8), 0.6], [wet(0.7, 200, 800, 26), 0.6]],
  grow: () => [[noise(0.9, (u) => 220 + 1300 * u * u, 3, (u) => hump(u) ** 0.7), 0.9], [wet(0.95, 160, 700, 46), 0.9], [voice(0.8, (u) => 60 + 120 * u, (u) => [350 + 250 * u, 900 + 700 * u], hump), 0.8]],
  shrink: () => [[voice(0.9, (u) => 300 * Math.exp(-1.6 * u), (u) => [500 - 220 * u, 1400 - 700 * u], (u) => (1 - u) ** 0.6, 0.3), 0.8], [noise(0.9, (u) => 2400 - 1900 * u, 2, (u) => (1 - u) ** 0.7), 0.6]],
  click: () => [[noise(0.02, () => 2600, 3, dec(4)), 1.6], [mk(0.05, (t) => Math.sin(TAU * 620 * t) * Math.exp(-t * 90)), 0.7]],
  scrub: (e) => { const s = svf(); return [[mk(e.d, (t) => s(R() * 2 - 1, 2200 + 1200 * Math.sin(TAU * 5.5 * t), 1.6).bp * Math.abs(Math.sin(TAU * 5.5 * t)) ** 0.7 * Math.min(1, t * 8) * Math.min(1, (e.d - t) * 8)), 0.7], [wet(e.d, 500, 1900, e.d * 26), 0.4]]; },
  sparkle: () => Array.from({ length: 7 }, (_, i) => [bellf(rr(2200, 4300), 0.5, [1, 2.4], 8), 0.16, i * 0.07]),
  wave: () => [[voice(0.5, (u) => 210 + 60 * Math.sin(u * 9), () => [520, 980], hump, 0.2), 0.5]],
  squeak: (e) => [[mk(0.16, (() => { const p = ph(); return (t) => Math.sin(TAU * p((e.f || 1300) + 900 * Math.sin(t * 20))) * hump(t / 0.16); })()), 0.45]],
  heart: () => [[mk(0.16, (t) => Math.sin(TAU * (62 * t - 60 * t * t)) * Math.exp(-t * 20)), 1.3], [mk(0.16, (t) => Math.sin(TAU * (54 * t - 60 * t * t)) * Math.exp(-t * 22)), 1.0, 0.2]],
  drip: () => [[mk(0.09, (t) => Math.sin(TAU * (900 * t + 5200 * t * t)) * Math.exp(-t * 36)), 0.6]],
  burp: () => [[voice(0.9, (u, t) => 74 * (1 + 0.3 * Math.sin(t * 90)) * (1 - 0.2 * u), (u) => [480 + 120 * Math.sin(u * 5), 1050], (u) => hump(u) ** 0.4, 0.5), 1.8]],
};
Object.assign(E, {
  crack: () => [[noise(0.05, () => 2600, 1.4, dec(5)), 1.5], [noise(0.16, () => 1500, 3, (u) => Math.exp(-6 * u) * (R() < 0.35 ? 1 : 0.15)), 1.1], [wet(0.3, 260, 900, 12), 0.7]],
  poof: () => [[noise(0.7, (u) => 1700 * Math.exp(-2.4 * u) + 260, 0.8, (u) => Math.min(1, u * 40) * Math.exp(-4.2 * u), 'lp'), 1.5]],
  terompet: (e) => [[mk(e.d || 0.3, (() => { const p = ph(), s = svf(); return (t) => s(1 - 2 * p((e.f || 392) * (1 + 0.006 * Math.sin(t * 34))), 700 + 2600 * Math.min(1, t * 14), 1.1).lp * 0.5 * Math.min(1, t * 40) * Math.min(1, ((e.d || 0.3) - t) * 22); })()), 0.7]],
  sizzle: (e) => [[noise(e.d || 1, () => 5200, 0.9, (u) => (0.5 + 0.5 * R()) * hump(u) ** 0.4, 'hp'), 0.22]],
  snip: () => [[noise(0.06, (u) => 3200 + 3600 * u, 3.5, (u) => Math.min(1, u * 9) * (1 - u) ** 0.6), 1.5], [mk(0.05, (t) => Math.sin(TAU * 3100 * t) * Math.exp(-t * 90)), 0.5, 0.055], [noise(0.03, () => 5200, 4, dec(4)), 1.3, 0.06]],
  melar: (e) => [[mk(e.d || 0.8, (() => { const p = ph(), s = svf(); return (t) => { const u = t / (e.d || 0.8); return s((1 - 2 * p((e.a || 120) * (1 + (e.k ?? 2.2) * u) * (1 + 0.05 * Math.sin(t * 70)))) * (R() < 0.8 ? 1 : 0.2), 700 + 1500 * u, 3).bp * hump(u) ** 0.35; }; })()), 0.9]],
  kempes: (e) => { const d = e.d || 1.6; return [[voice(d, (u, t) => (150 + 110 * Math.sin(t * 9) * (1 - u)) * (1 - 0.55 * u) * (1 + 0.2 * Math.sin(t * 160)), (u) => [520 + 300 * Math.sin(u * 20), 1300], (u) => (1 - u) ** 0.5 * Math.min(1, u * 30), 0.9), 1.7], [noise(d, (u) => 3400 - 1900 * u, 1.2, (u) => (1 - u) ** 0.8), 0.5]]; },
  roket: (e) => { const d = e.d || 2; return [[noise(d, (u) => 240 + 500 * u, 0.7, (u) => Math.min(1, u * 12) * Math.min(1, (1 - u) * 6), 'lp'), 1.7], [noise(d, () => 1500, 0.8, (u) => Math.min(1, u * 12) * Math.min(1, (1 - u) * 6)), 0.35], [voice(d, (u, t) => 62 * (1 + 0.3 * Math.sin(t * 77)) * (1 + 0.5 * u), () => [420, 900], (u) => Math.min(1, u * 10) * Math.min(1, (1 - u) * 6), 0.8), 1.2]]; },
  kentut: (e) => { const d = e.d || 0.6; return [[voice(d, (u, t) => (e.f || 92) * (1 + 0.35 * Math.sin(t * 113)) * (1 - 0.3 * u), () => [330, 780], (u) => hump(u) ** 0.4, 0.5), 1.6]]; },
  kibar: () => [0, 1, 2, 3].map((i) => [noise(0.09, (u) => 900 + 500 * u, 1.1, hump), 0.5, i * 0.11]),
  printer: (e) => [[mk(e.d || 0.9, (() => { const s = svf(); return (t) => s(Math.sign(Math.sin(TAU * 95 * t)) * (Math.sin(TAU * 17 * t) > -0.3 ? 1 : 0.1), 2400, 1.6).bp * 0.6; })()), 0.55]],
  gonggong: () => [0, 0.27].map((d) => [voice(0.15, (u) => 330 - 130 * u, () => [700, 1400], dec(3.5), 0.5), 1.1, d]),
  tampar: () => [[noise(0.07, () => 2000, 1, dec(5)), 1.5], [mk(0.07, (t) => Math.sin(TAU * 240 * t) * Math.exp(-t * 60)), 0.8]],
  gema: (e) => [[mk(e.d || 2, (t) => (Math.sin(TAU * 220 * t) + 0.6 * Math.sin(TAU * 331 * t)) * 0.12 * hump(t / (e.d || 2))), 0.9]],
});
Object.assign(E, {
  // 13 Januari: stadion, kantor, laut.
  penonton: (e) => [[mk(e.d, (() => { const a = svf(), b = svf(), c = svf(); return (t) => { const x = R() * 2 - 1; return (a(x, 480 + 60 * Math.sin(t * 0.9), 1.6).bp + 0.7 * b(x, 950 + 120 * Math.sin(t * 1.7 + 1), 2).bp + 0.25 * c(x, 2300, 1.5).bp) * (0.7 + 0.2 * Math.sin(t * 2.3) + 0.1 * Math.sin(t * 5.1)) * Math.min(1, t * 3) * Math.min(1, (e.d - t) * 4); }; })()), 0.28]],
  sorak: (e) => [[mk(e.d, (() => { const a = svf(), b = svf(); return (t) => { const x = R() * 2 - 1, u = t / e.d; return (a(x, 700 + 300 * Math.sin(u * 3), 2).bp + 0.8 * b(x, 1500 + 200 * Math.sin(t * 6), 2.4).bp) * Math.min(1, t * 9) * Math.min(1, (e.d - t) * 3); }; })()), 0.85], ...[0, 1, 2, 3, 4].map((i) => [voice(Math.min(0.7, e.d * 0.7), (u) => 260 + i * 47 + 90 * Math.sin(u * 3), () => [760, 1250], (u) => hump(u) ** 0.5, 0.3), 0.2, i * 0.05])],
  huu: () => [0, 1, 2, 3].map((i) => [voice(0.75, (u) => 200 + i * 31 - 50 * u, () => [380, 820], (u) => hump(u) ** 0.6, 0.25), 0.26, i * 0.03]),
  peluit: () => [[mk(0.5, (() => { const p = ph(); return (t) => Math.sin(TAU * p(2750 + 140 * Math.sign(Math.sin(TAU * 34 * t)))) * Math.min(1, t * 90) * Math.min(1, (0.5 - t) * 16); })()), 0.35], [noise(0.5, () => 3000, 3, (u) => Math.min(1, u * 30) * (1 - u) ** 0.3), 0.18]],
  bola: () => [[mk(0.16, (t) => Math.sin(TAU * (125 * t + 3.5 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 26)), 1.3], [noise(0.05, () => 1900, 1.1, dec(6)), 0.8], [bellf(410, 0.16, [1, 1.51], 22), 0.25]],
  tepuk: (e) => Array.from({ length: Math.round((e.d || 1) * 15) }, (_, i) => [noise(0.05, () => 1100 + 900 * R(), 1.3, dec(5.5)), 0.5 + 0.3 * R(), (i + 0.6 * R()) / 15]),
  coret: (e) => { const s = svf(), d = e.d || 0.3; return [[mk(d, (t) => s(R() * 2 - 1, 2600 + 900 * Math.sin(TAU * 9 * t), 2.2).bp * (0.45 + 0.55 * Math.abs(Math.sin(TAU * 9 * t))) * Math.min(1, t * 40) * Math.min(1, (d - t) * 30)), 0.9]]; },
  kertas: (e) => { const d = e.d || 0.4; return [[noise(d, (u) => 3000 + 2400 * u, 0.8, (u) => hump(u) ** 0.5 * (R() < 0.7 ? 1 : 0.2)), 0.6]]; },
  ombak: (e) => [[mk(e.d, (() => { const a = svf(), b = svf(); return (t) => { const x = R() * 2 - 1, w = 0.45 + 0.55 * Math.sin(t * 1.15 - 0.8) ** 2; return (a(x, 380 + 500 * w, 0.8).lp * 0.9 + 0.35 * b(x, 2600, 0.7).bp * w) * w * Math.min(1, t * 4) * Math.min(1, (e.d - t) * 3); }; })()), 0.6]],
  camar: () => [0, 0.28, 0.52].map((d, i) => [voice(0.24, (u) => 1150 - 420 * u + 120 * Math.sin(u * 9), () => [1700, 2900], (u) => hump(u) ** 0.7, 0.25), 0.42 - i * 0.07, d]),
  angin: (e) => [[mk(e.d, (() => { const a = svf(), b = svf(); return (t) => { const x = R() * 2 - 1, u = t / e.d; return (a(x, 500 + 700 * hump(u) + 160 * Math.sin(t * 7), 5).bp + 0.5 * b(x, 1300 + 600 * Math.sin(t * 3.3), 3).bp) * hump(u) ** 0.6; }; })()), 1.1]],
  tulang: () => Array.from({ length: 7 }, (_, i) => [bellf(620 + 260 * R(), 0.12, [1, 2.7], 34), 0.55, i * 0.055 + R() * 0.02]),
  sedot: (e) => [[noise(e.d, (u) => 300 + 1500 * u * u + 240 * Math.sin(u * 70), 3.5, (u) => Math.min(1, u * 9) * Math.min(1, (1 - u) * 8)), 1.1], [wet(e.d, 140, 900, Math.round(e.d * 70)), 0.9], [voice(e.d, (u, t) => 70 + 130 * u + 20 * Math.sin(t * 40), (u) => [380 + 300 * u, 900], (u) => Math.min(1, u * 8) * Math.min(1, (1 - u) * 8), 0.4), 0.7]],
  plok: () => [[noise(0.09, () => 900, 1.2, dec(6)), 1.0], [wet(0.14, 300, 1100, 7), 0.6]],
  koin: () => [0, 1, 2, 3, 4].map((i) => [bellf(1900 + 420 * (i % 3) + 130 * i, 0.45, [1, 2.3, 3.9], 9), 0.3, i * 0.06]),
  tiang: () => [[bellf(392, 1.1, [1, 2.71, 5.15, 8.4], 3.4), 1.0], [noise(0.04, () => 2600, 1.2, dec(6)), 1.1], [mk(0.2, (t) => Math.sin(TAU * 98 * t) * Math.exp(-t * 18)), 0.8]],
});
const WET = { boom: 0.35, thud: 0.2, ding: 0.3, tada: 0.3, splat: 0.15, whoosh: 0.12, growl: 0.2, beep: 0.14, heart: 0.1 };
for (const [t, type, o = {}] of sfx) { if (!E[type]) throw new Error(type); for (const [b, g, dt = 0] of E[type](o)) put(FX, t + dt, b, g * (o.v ?? 1), o.p || 0, WET[type] ?? 0.08); }
// ---------- Musik: bas petik, marimba, gitar teredam, perkusi kecil ----------
const nf = (m) => 440 * 2 ** ((m - 69) / 12);
const pluck = (f, d, br = 0.5) => { const L = Math.ceil(SR / f) + 60, dl = new Float32Array(L); let w = 0, last = 0, y1 = 0; for (let i = 0; i < L; i++) { last = lerp(last, R() * 2 - 1, br); dl[i] = last; } return mk(d, (t) => { const D = SR / f - 0.5; let r = w - D; while (r < 0) r += L; const i = Math.floor(r), x = lerp(dl[i % L], dl[(i + 1) % L], r - i), y = (x + y1) * 0.5 * 0.9962; y1 = x; dl[w] = y; w = (w + 1) % L; return x * Math.exp(-t * 1.6); }); };
const mar = (f, d = 0.5) => mk(d, (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 9) + 0.35 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 26)) * 0.7), tuba = (f, d = 0.3) => { const p = ph(), s = svf(); return mk(d, (t) => s((1 - 2 * p(f)) * 0.7, 300 + 500 * Math.exp(-t * 12), 1.1).lp * Math.min(1, t * 60) * Math.exp(-t * 3.2)); };
const organ = (f, d) => mk(d, (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2 * t) + 0.25 * Math.sin(TAU * f * 3 * t)) * 0.28 * Math.min(1, t * 30) * Math.min(1, (d - t) * 12) * (1 + 0.15 * Math.sin(TAU * 6 * t)));
const kick = () => mk(0.25, (t) => Math.sin(TAU * (50 * t + 4 * (1 - Math.exp(-t * 32)))) * Math.exp(-t * 14)), hat = () => noise(0.04, () => 8000, 1, dec(5), 'hp'), clap = () => noise(0.12, () => 1600, 1.3, (u) => Math.exp(-7 * u)), rim = () => mk(0.05, (t) => Math.sin(TAU * 1650 * t) * Math.exp(-t * 90));
const M = (t, b, g, p = 0) => put(MU, t, b, g, p, 0.1);
const GAYA = {
  // Jalan santai sok pinter.
  santai: (a, b, q) => { const bs = [40, 47, 43, 47, 45, 40, 42, 47], ml = [64, null, 67, 71, null, 70, 67, null, 66, null, 64, 62, null, 59, null, null]; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { if (i % 2 === 0) M(t, tuba(nf(bs[(i / 2) % 8]), q * 0.8), 0.95, -0.15); else M(t, pluck(nf(59 + [0, 4, 2][i % 3]), 0.14, 0.5), 0.28, 0.25); const m = ml[i % 16]; if (m) M(t, mar(nf(m + 12)), 0.36, 0.2); if (i % 4 === 2) M(t, rim(), 0.3, 0.3); if (i % 4 === 0) M(t, kick(), 0.5); M(t, hat(), 0.07, 0.4); } },
  // Naik terus: nada makin tinggi.
  naik: (a, b, q) => { for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { const k = (t - a) / (b - a); M(t, pluck(nf(40 + Math.floor(k * 8)), 0.3, 0.4), 0.9, -0.1); M(t + q / 4, mar(nf(64 + Math.floor(k * 12) + (i % 2) * 3)), 0.3 + 0.2 * k, 0.25); if (i % 2 === 0) M(t, kick(), 0.6); M(t, hat(), 0.1 + 0.1 * k, 0.4); if (k > 0.5) M(t + q / 4, clap(), 0.18 * k); } },
  // Mencekam.
  seram: (a, b, q) => { for (let i = 0, t = a; t < b - 0.02; i++, t += q) { M(t, tuba(nf([28, 28, 29, 28, 31, 29, 28, 27][i % 8]), q * 1.2), 1.25); if (i % 2 === 0) M(t, kick(), 0.7); M(t + q / 2, pluck(nf([64, 65, 64, 70][i % 4]), 0.7, 0.7), 0.3, 0.3); if (i % 4 === 3) M(t + q / 2, mar(nf(76)), 0.25, -0.3); } },
  // Dikejar.
  kejar: (a, b, q) => { const bs = [40, 40, 52, 40, 41, 41, 53, 41]; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { M(t, pluck(nf(bs[i % 8]), 0.22, 0.45), 0.95, -0.1); M(t, i % 2 ? clap() : kick(), i % 2 ? 0.32 : 0.8); M(t, hat(), 0.16, 0.4); M(t + q / 4, hat(), 0.1, 0.4); if (i % 2 === 0) M(t, mar(nf([76, 77, 76, 72][(i / 2) % 4])), 0.35, 0.25); } },
  // Musik lift.
  lift: (a, b, q) => { const ch = [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65]]; for (let i = 0, t = a; t < b - 0.02; i++, t += q) { const c = ch[Math.floor(i / 2) % 4], d = Math.min(q * 0.9, b - t); if (i % 2 === 0) { M(t, pluck(nf(c[0] - 24), 0.7, 0.3), 0.8, -0.1); } c.forEach((m, k) => M(t + (i % 2 ? 0 : q / 2), organ(nf(m), q * 0.42), 0.16, k * 0.2 - 0.3)); M(t + q / 2, rim(), 0.2, 0.3); M(t, organ(nf(c[(i * 3) % 4] + 12), d * 0.8), 0.2, 0.2); M(t, hat(), 0.08, 0.4); } },
  // Malam sepi.
  malam: (a, b, q) => { for (let i = 0, t = a; t < b - 0.02; i++, t += q * 1.5) { M(t, mar(nf([76, 71, 74, 67, 72, 64][i % 6]), 0.9), 0.3, 0.2 - (i % 3) * 0.2); if (i % 2 === 0) M(t, pluck(nf([40, 38, 36][(i / 2) % 3]), 1.4, 0.25), 0.55); } },
  // Acara masak: bas jalan, marimba riang, kocokan telur.
  masak: (a, b, q) => { const bs = [43, 50, 47, 50, 48, 52, 50, 42], ml = [71, null, 74, 76, null, 74, 71, 67, 72, null, 76, 79, null, 76, 74, null]; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { if (i % 2 === 0) { M(t, pluck(nf(bs[(i / 2) % 8] - 12), q, 0.35), 1.0, -0.1); M(t, kick(), i % 4 ? 0.25 : 0.55); } else [62, 67, 71].forEach((m, k) => M(t, pluck(nf(m + ((i >> 3) % 2 ? 1 : 0) * (k === 2 ? 1 : 0)), 0.13, 0.6), 0.2, 0.15 * k)); const m = ml[i % 16]; if (m) M(t, mar(nf(m + 12)), 0.38, 0.2); M(t, hat(), i % 2 ? 0.16 : 0.07, 0.4); if (i % 4 === 2) M(t, clap(), 0.14); } },
  // Salon: bossa pelan.
  salon: (a, b, q) => { const ch = [[60, 64, 67, 71], [62, 65, 69, 72], [59, 62, 65, 69], [60, 64, 67, 74]], rt = [36, 38, 43, 36], hit = [0, 3, 6, 10, 13]; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { const c = ch[Math.floor(i / 16) % 4], n = i % 16; if (n % 4 === 0) M(t, pluck(nf(rt[Math.floor(i / 16) % 4] + (n % 8 ? 7 : 0)), 0.6, 0.3), 0.9, -0.1); if (hit.includes(n)) c.forEach((m, k) => M(t, pluck(nf(m), 0.35, 0.45), 0.2, k * 0.15 - 0.2)); if (n % 2 === 0) M(t, hat(), 0.1, 0.4); if (hit.includes(n)) M(t, rim(), 0.2, 0.3); if ([2, 5, 8, 11, 14].includes(n)) M(t, organ(nf(c[(i * 5) % 4] + 12), q * 0.9), 0.16, 0.25); } },
  // Siap terbang: genderang baris.
  baris: (a, b, q) => { const bs = [38, 38, 45, 38, 41, 41, 43, 45]; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { M(t, noise(0.07, () => 2600, 0.9, dec(5)), [0.5, 0.2, 0.32, 0.2][i % 4], 0.15); if (i % 4 === 3) M(t + q / 4, noise(0.05, () => 2600, 0.9, dec(5)), 0.2, 0.15); if (i % 2 === 0) { M(t, tuba(nf(bs[(i / 2) % 8]), q * 0.8), 1.0, -0.1); M(t, kick(), 0.5); } const m = [62, null, 65, 69, null, 74, 69, null][i % 8]; if (m) M(t, mar(nf(m + 12)), 0.3, 0.25); } },
  // Bulan: dengung kosong, nada theremin.
  bulan: (a, b, q) => { const D = b - a, pad = (f, g) => M(a, mk(D, (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.503 * t + Math.sin(t * 0.7)) + 0.3 * Math.sin(TAU * f * 2.01 * t)) * 0.3 * Math.min(1, t * 1.2) * Math.min(1, (D - t) * 2.5)), g); pad(73.4, 0.5); pad(110, 0.22); const L = [74, 81, 79, 77, 74, 72, 76, 74], p = ph(); let f = nf(74); M(a, mk(D, (t) => { const m = L[Math.floor(t / (q * 3)) % 8]; f = lerp(f, nf(m), 0.00012); return Math.sin(TAU * p(f * (1 + 0.011 * Math.sin(t * 34)))) * 0.24 * Math.min(1, t * 2) * Math.min(1, (D - t) * 4) * (0.6 + 0.4 * Math.sin(t / (q * 3) * TAU - 1.2)); }), 0.55, 0.15); for (let i = 0, t = a + q; t < b - 0.3; i++, t += q * 3) M(t, mar(nf([86, 93, 89, 91][i % 4]), 0.9), 0.14, i % 2 ? 0.5 : -0.5); },
  // Nyanyian tribun: dua hentak satu tepuk, terompet, organ.
  tribun: (a, b, q) => { const L = [67, 67, 71, 74, null, 71, 74, null, 76, 74, 71, 67, null, 69, 67, null], bs = [43, 43, 48, 50]; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 2) { const n = i % 4; if (n < 2) { M(t, kick(), 0.95); M(t, noise(0.09, () => 300, 0.8, dec(6), 'lp'), 0.5); } if (n === 2) { M(t, clap(), 0.6, 0.2); M(t + 0.012, clap(), 0.4, -0.3); } if (i % 2 === 0) M(t, tuba(nf(bs[(i >> 3) % 4]), q * 0.8), 0.9, -0.1); const m = L[i % 16]; if (m) { M(t, organ(nf(m), Math.min(q * 0.46, b - t)), 0.3, 0.2); M(t, E.terompet({ f: nf(m), d: Math.min(q * 0.42, Math.max(0.06, b - t)) })[0][0], 0.2, 0.3); } } },
  // Lagu pelaut: 6/8, akordeon, bas, hentak kaki.
  pelaut: (a, b, q) => { const L = [62, null, 65, 69, null, 69, 67, null, 65, 67, 69, 67, 65, null, 62, 60, null, 60, 62, null, null, 62, null, null], ch = [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [50, 57, 62, 65]], reed = (f, d) => { const p = ph(), r = ph(), s = svf(); return mk(d, (t) => s(((p(f) < 0.5 ? 1 : -1) + (r(f * 1.006) < 0.5 ? 1 : -1)) * 0.28, 1500 + 400 * Math.sin(t * 6), 0.8).lp * Math.min(1, t * 26) * Math.min(1, (d - t) * 16)); }; for (let i = 0, t = a; t < b - 0.02; i++, t += q / 3) { const n = i % 6, c = ch[Math.floor(i / 6) % 4], d = Math.min(q / 3 * 0.9, b - t); if (n === 0 || n === 3) { M(t, tuba(nf(c[0] - 12 + (n ? 7 : 0)), q * 0.8), 1.0, -0.1); M(t, kick(), n ? 0.35 : 0.75); } else if (n !== 1 && n !== 4) c.slice(1).forEach((m, k) => M(t, reed(nf(m), d), 0.15, 0.3 - k * 0.2)); if (n === 3) M(t, clap(), 0.3, 0.2); const m = L[i % 24]; if (m) M(t, reed(nf(m + 12), Math.min(d * 1.6, b - t)), 0.34, -0.15); } },
  menang: (a, b, q) => { const L = [67, 71, 74, 79, 76, 79]; L.forEach((m, i) => { if (a + i * q / 2 < b) { M(a + i * q / 2, mar(nf(m)), 0.5, 0.1); M(a + i * q / 2, pluck(nf(m - 12), 0.4, 0.7), 0.35, -0.2); } }); M(a, kick(), 0.8); for (let t = a + q, i = 0; t < b - 0.02; t += q, i++) { M(t, tuba(nf([43, 50, 47, 50][i % 4]), 0.3), 0.9); M(t + q / 2, clap(), 0.25); } },
};
for (const [a, b, g, q = 0.5] of musik) if (GAYA[g]) GAYA[g](a, b, q);
// ---------- Gema dan campuran ----------
const comb = (x, D, g) => { const y = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { const d = i >= D ? y[i - D] : 0; lp = lerp(d, lp, 0.35); y[i] = x[i] + lp * g; } return y; };
for (let c = 0; c < 2; c++) for (const D of [1687, 1931, 2203, 2539]) { const y = comb(RV[c], D + c * 37, 0.76); for (let i = 0; i < N; i++) FX[c][i] += (y[i] - RV[c][i]) * 0.22; }
const save = (f, B) => { let bad = 0; const b = Buffer.alloc(44 + N * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40); for (let i = 0; i < N; i++) for (let c = 0; c < 2; c++) { const v = B[c][i]; if (!Number.isFinite(v)) bad++; b.writeInt16LE(Math.round(cl(v || 0, -1, 1) * 32767), 44 + i * 4 + c * 2); } fs.writeFileSync(`${OUT}/${f}.wav`, b); return bad; };
const vo = new Float32Array(N); if (V) { const r = fs.readFileSync(`../vo/out/${ID}/vo.wav`), s = new Int16Array(r.buffer, r.byteOffset + 44, (r.length - 44) >> 1); for (let i = 0; i < Math.min(N, s.length); i++) vo[i] = s[i] / 32768; }
// Musik dan efek mengalah ke narasi.
let e1 = 0; const du = new Float32Array(N); for (let i = 0; i < N; i++) { const a = Math.abs(vo[i]); e1 = a > e1 ? lerp(e1, a, 0.004) : e1 * 0.99993; du[i] = Math.min(1, e1 * 5); }
const MX = bus(), F2 = bus(), M2 = bus(); let pk = 0; for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) { F2[c][i] = Math.tanh(FX[c][i] * 0.62 * (1 - 0.38 * du[i])); M2[c][i] = Math.tanh(MU[c][i] * 0.42 * (1 - 0.5 * du[i])); MX[c][i] = Math.tanh((vo[i] * 1.18 + F2[c][i] + M2[c][i]) * 0.92); pk = Math.max(pk, Math.abs(MX[c][i])); }
console.log(ID, DUR.toFixed(2), 'rusak', save('efek', F2) + save('musik', M2) + save('campur', MX), 'puncak', pk.toFixed(2));
