// Lingkungan render tanpa browser: WebGL2 (headless-gl) + canvas 2D untuk tekstur.
import createGL from 'gl';
import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
globalThis.document = { createElement: () => createCanvas(4, 4), createElementNS: () => createCanvas(4, 4) };
globalThis.self = globalThis;
const THREE = await import('three');
export function makeRenderer(W, H) {
  const gl = createGL(W, H, { antialias: false, alpha: false, preserveDrawingBuffer: true }, { contextType: 'webgl2' });
  const canvas = { width: W, height: H, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  return { renderer, gl };
}
// CanvasTexture -> DataTexture, supaya nggak bergantung ke elemen canvas browser.
export function canvasTex(cv, o = {}) {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, w = cv.width * 4, f = new Uint8Array(d.length);
  for (let y = 0; y < cv.height; y++) f.set(d.subarray(y * w, y * w + w), (cv.height - 1 - y) * w);
  const t = new THREE.DataTexture(f, cv.width, cv.height);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.repeat) t.repeat.set(...o.repeat);
  t.needsUpdate = true;
  return t;
}
export function savePNG(buf, W, H, file) {
  const c = createCanvas(W, H), x = c.getContext('2d'), im = x.createImageData(W, H);
  for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
  x.putImageData(im, 0, 0);
  fs.writeFileSync(file, file.endsWith('.jpg') ? c.toBuffer('image/jpeg', 90) : c.toBuffer('image/png'));
}
