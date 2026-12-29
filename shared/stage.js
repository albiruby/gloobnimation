import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

export function stage(actor, EXPRESSIONS, POSES, cam) {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dfe7ea');
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;

  scene.add(new THREE.HemisphereLight('#eefaff', '#3f5590', 0.75));
  const key = new THREE.DirectionalLight('#fff6e8', 2.0);
  key.position.set(-3, 5.5, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.8, bottom: -1.6, near: 1, far: 14 });
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  scene.add(key);
  const rimLight = new THREE.DirectionalLight('#a9c8ff', 1.1);
  rimLight.position.set(4, 2.5, -4);
  scene.add(rimLight);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: '#29415c', opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  scene.add(actor.root);
  window.actor = actor;

  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 60);

  if (params.has('sheet')) sheet();
  else viewer();

  // ---------- Viewer ----------

  function viewer() {
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.minDistance = 4;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.enablePan = false;

    const group = (id, items, pick) => {
      const box = document.getElementById(id);
      for (const [name, def] of Object.entries(items)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = def.label;
        b.dataset.name = name;
        b.onclick = () => { pick(name); sync(); };
        box.append(b);
      }
    };
    const sync = () => {
      for (const [id, cur] of [['expr', actor.expr], ['pose', actor.pose]]) {
        for (const b of document.getElementById(id).querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.name === cur);
      }
    };
    group('expr', EXPRESSIONS, (n) => actor.setExpression(n));
    group('pose', POSES, (n) => actor.setPose(n));
    actor.setPose(POSES[params.get('pose')] ? params.get('pose') : 'idle');
    if (EXPRESSIONS[params.get('expr')]) actor.setExpression(params.get('expr'));
    sync();

    const fit = () => {
      const w = innerWidth, h = innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const dist = Math.max(9.2, 8.6 / Math.min(camera.aspect, 1.1));
      const dir = camera.position.clone().sub(controls.target);
      if (dir.lengthSq() < 0.01) dir.set(0.25, 0.14, 1);
      camera.position.copy(controls.target).addScaledVector(dir.normalize(), Math.min(dist, 18));
    };
    controls.target.set(0, cam.look, 0);
    camera.position.copy(controls.target);
    fit();
    addEventListener('resize', fit);

    let last = performance.now();
    renderer.setAnimationLoop((now) => {
      actor.update((now - last) / 1000);
      last = now;
      controls.update();
      renderer.render(scene, camera);
    });
  }

  // ---------- Sheet: semua sudut, ekspresi, dan pose dalam satu gambar ----------

  function sheet() {
    document.body.classList.add('sheet');
    const W = innerWidth, H = innerHeight;
    renderer.setSize(W, H, false);
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    const labels = document.getElementById('labels');

    const cell = (x, y, w, h, label, look, dist, yaw) => {
      renderer.setViewport(x, H - y - h, w, h);
      renderer.setScissor(x, H - y - h, w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.position.set(Math.sin(yaw) * dist, look + dist * 0.045, Math.cos(yaw) * dist);
      camera.lookAt(0, look, 0);
      renderer.clear();
      renderer.render(scene, camera);
      const s = document.createElement('span');
      s.textContent = label;
      s.style.cssText = `left:${x}px;top:${y + 6}px;width:${w}px`;
      labels.append(s);
    };

    // ?sheet=strip&pose=nama: satu putaran animasi jadi 10 gambar.
    if (params.get('sheet') === 'strip') {
      const n = params.get('pose'), len = +params.get('len') || 2;
      for (let i = 0; i < 10; i++) {
        actor.settle(null, n, (len * i) / 10);
        cell((W / 5) * (i % 5), (H / 2) * Math.floor(i / 5), W / 5, H / 2, `${((len * i) / 10).toFixed(2)} dtk`, cam.poses[0], cam.poses[1], 0);
      }
      return;
    }

    const h1 = Math.round(H * 0.38), h2 = Math.round(H * 0.27), h3 = H - h1 - h2;
    const nf = Object.keys(EXPRESSIONS).length;
    const views = [['Depan', 0], ['Samping', -Math.PI / 2], ['Belakang', Math.PI], ['3/4', -0.6]];
    actor.settle(cam.expr || 'neutral', 'idle', 0.4);
    views.forEach(([l, yaw], i) => cell((W / 4) * i, 0, W / 4, h1, l, cam.views[0], cam.views[1], yaw));
    Object.entries(EXPRESSIONS).forEach(([n, e], i) => {
      actor.settle(n, 'idle', 0.4);
      cell((W / nf) * i, h1, W / nf, h2, e.label, cam.faces[0], cam.faces[1], 0);
    });
    Object.entries(POSES).filter(([n]) => n !== 'idle').forEach(([n, p], i) => {
      actor.settle(null, n, p.at);
      cell((W / 4) * i, h1 + h2, W / 4, h3, p.label, cam.poses[0], cam.poses[1], 0);
    });
  }
}
