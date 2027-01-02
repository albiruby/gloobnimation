// node src/render.mjs <episode.mjs> W H sheet t1,t2,.. out.jpg [kolom] | video f0 f1 out.mp4   (gambar saja, tanpa teks)
import { makeRenderer } from './gl.mjs';
import * as THREE from 'three';
import { createCanvas } from '@napi-rs/canvas';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [ep, W, H, mode, a, b, c] = [process.argv[2], +process.argv[3], +process.argv[4], ...process.argv.slice(5)];
const { renderer, gl } = makeRenderer(W, H), show = (await import(new URL(ep, import.meta.url))).default(renderer), FPS = show.FPS;
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const post = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, depthTest: false, vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D t; varying vec2 v;
  void main(){ vec3 c=texture2D(t,v).rgb; c=c/(1.+max(vec3(0.),c-0.8)*0.55); vec2 q=(v-.5)*vec2(1.,.85); c*=1.-smoothstep(.3,.78,length(q))*.42; c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.08); c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c,1.);}` });
const ps = new THREE.Scene(), qd = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); qd.frustumCulled = false; ps.add(qd); const pc = new THREE.Camera(), buf = new Uint8Array(W * H * 4);
const shot = () => { show.finish(); show.cam.aspect = W / H; if (process.env.ZOOM) { const [zx, zy, zf] = process.env.ZOOM.split(',').map(Number); show.cam.setViewOffset(W, H, (zx + 1) / 2 * W - W / zf / 2, (1 - zy) / 2 * H - H / zf / 2, W / zf, H / zf); } show.cam.updateProjectionMatrix(); renderer.setRenderTarget(rt); renderer.render(show.scene, show.cam); renderer.setRenderTarget(null); renderer.render(ps, pc); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); return buf; };
const h = 1 / FPS / 2; let f = -1;
const goto = (n) => { const s = Math.ceil(show.startOf(n / FPS) * FPS - 1e-6); if (f < s || f > n) { f = s; show.jump(s / FPS - 1e-9); show.step(1e-9 * 2); } while (f < n) { show.step(h); show.step(h); f++; } };
if (mode === 'sheet') {
  const T = a.split(',').map(Number), C = Math.min(T.length, +(c || 6)), cv = createCanvas(C * W, Math.ceil(T.length / C) * H), x = cv.getContext('2d');
  T.forEach((t, i) => { goto(Math.round(t * FPS)); shot(); const im = x.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let k = 3; k < im.data.length; k += 4) im.data[k] = 255; x.putImageData(im, (i % C) * W, Math.floor(i / C) * H); x.fillStyle = '#fff'; x.font = '16px Big'; if (!process.env.BERSIH) x.fillText(t.toFixed(2), (i % C) * W + 6, Math.floor(i / C) * H + 18); });
  fs.writeFileSync(b, b.endsWith('.png') ? cv.toBuffer('image/png') : cv.toBuffer('image/jpeg', 90)); const e = gl.getError(); if (e) console.log('gl error', e);
} else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', `${FPS}`, '-i', '-', '-vf', 'vflip', '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-pix_fmt', 'yuv420p', c], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now(); for (let i = +a; i < +b; i++) { goto(i); if (!ff.stdin.write(Buffer.from(shot()))) await new Promise((r) => ff.stdin.once('drain', r)); if (i % 30 === 0) console.log(i, ((Date.now() - t0) / 1000).toFixed(0) + 's'); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log('selesai', a, b);
}
process.exit(0);
