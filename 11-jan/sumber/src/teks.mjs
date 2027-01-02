// Lapisan teks terpisah (alpha). node src/teks.mjs <id> out.mov   id: wifi | vacuum | outro
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
GlobalFonts.registerFromPath(new URL('../../node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2', import.meta.url).pathname, 'Big');
const [id, out, still] = process.argv.slice(2), W = 1080, H = 1920, INK = '#1d1420', cv = createCanvas(W, H), g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
const D = id === 'outro' ? null : JSON.parse(fs.readFileSync(new URL(`../../vo/out/${id}/data.json`, import.meta.url))), DUR = D ? D.dur + { wifi: 0.75, vacuum: 1.0 }[id] : 7, N = Math.round(DUR * 30);
const ease = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); }, pop = (a) => (a <= 0 ? 0 : 1 - Math.exp(-a * 17) * Math.cos(a * 24));
const YP = { wifi: [[12.0, 13.55, 0.61], [13.55, 14.5, 0.56]], vacuum: [[6.1, 7.55, 0.86], [7.6, 9.65, 0.83], [21.2, 24.4, 0.85], [27.0, 28.5, 0.86], [28.5, 31.4, 0.88], [32.7, 34.4, 0.84], [53.9, 56.1, 0.84], [58.2, 64, 0.87]] }[id] || [];
function caption(t) {
  const L = D.lines, i = L.findIndex((l, k) => t >= l[0][1] - 0.05 && t < Math.min(l[l.length - 1][2] + 0.28, k + 1 < L.length ? L[k + 1][0][1] - 0.05 : 1e9)); if (i < 0) return; const l = L[i]; let n = 124; g.font = `${n}px Big`; const sp = () => g.measureText(' ').width * 0.9, wd = (a) => a.reduce((s, w) => s + g.measureText(w[0]).width, 0) + sp() * (a.length - 1);
  let rows = [l]; if (wd(l) > 960 && l.length > 1) { let best = 1, bw = 1e9; for (let k = 1; k < l.length; k++) { const w = Math.max(wd(l.slice(0, k)), wd(l.slice(k))); if (w < bw) { bw = w; best = k; } } rows = [l.slice(0, best), l.slice(best)]; }
  while (Math.max(...rows.map(wd)) > 960) { n -= 4; g.font = `${n}px Big`; }
  const k = 0.82 + 0.18 * pop(t - l[0][1] + 0.05), y0 = H * (YP.find((y) => t >= y[0] && t < y[1])?.[2] ?? 0.7); g.save(); g.translate(W / 2, y0); g.scale(k, k);
  for (const pass of [0, 1, 2]) rows.forEach((r, ri) => { let x = -wd(r) / 2; const y = (ri - (rows.length - 1) / 2) * n * 1.08; r.forEach((w, wi) => { const ww = g.measureText(w[0]).width, next = r[wi + 1] || rows[ri + 1]?.[0], on = t >= w[1] - 0.04 && t < (next ? next[1] - 0.04 : 1e9), s = on ? 1 + 0.07 * (1 - ease(0, 0.16, t - w[1])) + 0.03 : 1; g.save(); g.translate(x + ww / 2, y); g.scale(s, s); if (pass < 2) { g.strokeStyle = g.fillStyle = INK; g.lineWidth = n * 0.24; g.strokeText(w[0], 0, pass ? 0 : n * 0.085); } else { g.fillStyle = on ? '#ffe14a' : '#ffffff'; g.fillText(w[0], 0, 0); } g.restore(); x += ww + sp(); }); }); g.restore();
}
function logo(t) {
  const R = [['GLOOB', 560, 232], ['NIMATION', 765, 160]]; let c = 0; g.save(); const br = 1 + 0.012 * Math.sin(t * 3); g.translate(W / 2, 660); g.scale(br, br); g.translate(-W / 2, -660);
  const items = []; for (const [s, y, n] of R) { g.font = `${n}px Big`; const w = [...s].map((ch) => g.measureText(ch).width * 0.99), tot = w.reduce((a, b) => a + b, 0); let x = W / 2 - tot / 2; [...s].forEach((ch, i) => { items.push({ ch, x: x + w[i] / 2, y, n, w: w[i], t0: 0.75 + c * 0.075, r: Math.sin(c * 2.3) * 0.07, c }); x += w[i]; c++; }); }
  for (const pass of [0, 1, 2]) for (const o of items) { const k = pop(t - o.t0); if (k <= 0.01) continue; g.save(); g.translate(o.x, o.y + 8 * Math.sin(t * 2.4 + o.c)); g.rotate(o.r); g.scale(k, k); g.font = `${o.n}px Big`;
    const dr = [[-0.24, 0.34], [0.2, 0.55], [0.0, 0.22]].slice(0, 2 + (o.c % 2)).map(([dx, L], j) => [dx * o.w * (o.c % 3 ? 1 : -1), o.n * (0.3 + L * (0.35 + 0.5 * ease(o.t0 + 0.3, o.t0 + 3.5, t)) * (0.6 + 0.4 * Math.sin(o.c * 1.7 + j))), o.n * 0.055]);
    const shape = (pad) => { for (const [dx, L, r] of dr) { g.beginPath(); g.roundRect(dx - r - pad, 0, (r + pad) * 2, L + r + pad, r + pad); g.fill(); g.beginPath(); g.arc(dx, L, r * 1.35 + pad, 0, 7); g.fill(); } };
    if (pass < 2) { g.fillStyle = g.strokeStyle = INK; g.lineWidth = o.n * 0.19; if (!pass) g.translate(0, o.n * 0.06); g.strokeText(o.ch, 0, 0); shape(o.n * 0.085); }
    else { const gr = g.createLinearGradient(0, -o.n * 0.45, 0, o.n * 0.8); gr.addColorStop(0, '#d8ff5a'); gr.addColorStop(0.45, '#8fd12c'); gr.addColorStop(1, '#5aa31c'); g.fillStyle = gr; shape(0); g.fillText(o.ch, 0, 0); g.save(); g.globalCompositeOperation = 'source-atop'; g.restore(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-o.w * 0.22, -o.n * 0.22, o.n * 0.035, o.n * 0.085, 0.5, 0, 7); g.fill(); }
    g.restore(); }
  g.restore(); const q = pop(t - 2.2); if (q > 0) { g.save(); g.translate(W / 2, 925); g.scale(q, q); g.font = '50px Big'; g.strokeStyle = INK; g.lineWidth = 16; const s = 'Weird Things. Weirder Animations.'; g.strokeText(s, 0, 0); g.fillStyle = '#ffffff'; g.fillText(s, 0, 0); g.restore(); }
}
const draw = (t) => { g.clearRect(0, 0, W, H); D ? caption(t) : logo(t); };
if (still) { draw(+still); fs.writeFileSync(out, cv.toBuffer('image/png')); process.exit(0); }
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '30', '-i', '-', '-c:v', 'qtrle', out], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let i = 0; i < N; i++) { draw(i / 30); if (!ff.stdin.write(Buffer.from(g.getImageData(0, 0, W, H).data.buffer))) await new Promise((r) => ff.stdin.once('drain', r)); } ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log(id, N, 'frame teks');
