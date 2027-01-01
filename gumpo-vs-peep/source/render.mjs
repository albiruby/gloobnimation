// node src/render.mjs W H mode ...   mode: frames t1,t2,.. outdir | video f0 f1 out.mp4 | sfx out.json
import { makeRenderer, savePNG } from './gl.mjs';
import * as THREE from 'three';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const { createShow, FPS, DUR } = await import('./show.mjs');
const [W, H, mode, a, b, c] = [+process.argv[2], +process.argv[3], ...process.argv.slice(4)];
const { renderer, gl } = makeRenderer(W, H), show = createShow(renderer);
const rt = new THREE.WebGLRenderTarget(W, H, { samples: +(process.env.AA ?? 4), type: THREE.HalfFloatType });
const post = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, asp: { value: W / H } }, depthTest: false, vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D t; varying vec2 v;
  void main(){ vec3 c=texture2D(t,v).rgb; c=c/(1.+max(vec3(0.),c-0.8)*0.55); vec2 q=(v-.5)*vec2(1.,.85); c*=1.-smoothstep(.3,.78,length(q))*.5; c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.08); c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c,1.);} ` });
const ps = new THREE.Scene(); const qd = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); qd.frustumCulled = false; ps.add(qd); const pc = new THREE.Camera(), buf = new Uint8Array(W * H * 4);
const shot = () => { show.finish(); show.cam.aspect = W / H; show.cam.updateProjectionMatrix(); renderer.setRenderTarget(rt); renderer.render(show.scene, show.cam); renderer.setRenderTarget(null); renderer.render(ps, pc); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); return buf; };
const SUB = 2, h = 1 / FPS / SUB; let f = 0; show.step(1e-9);
const adv = (n) => { while (f < n) { for (let i = 0; i < SUB; i++) show.step(h); f++; } };
if (mode === 'frames') { fs.mkdirSync(b, { recursive: true }); for (const t of a.split(',').map(Number).sort((x, y) => x - y)) { adv(Math.round(t * FPS)); savePNG(shot(), W, H, `${b}/f${t.toFixed(2).padStart(5, '0')}.${c || 'jpg'}`); } const e = gl.getError(); if (e) console.log('gl error', e); }
else if (mode === 'sfx') { adv(DUR * FPS); fs.writeFileSync(a, JSON.stringify(show.sfx)); console.log(show.sfx.length); }
else if (mode === 'video') {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', `${FPS}`, '-i', '-', '-vf', 'vflip', '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-pix_fmt', 'yuv420p', c], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now(); for (let i = +a; i < +b; i++) { adv(i); const ok = ff.stdin.write(Buffer.from(shot())); if (!ok) await new Promise((r) => ff.stdin.once('drain', r)); if (i % 30 === 0) console.log(i, ((Date.now() - t0) / 1000).toFixed(0) + 's'); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log('selesai', a, b);
}
process.exit(0);
