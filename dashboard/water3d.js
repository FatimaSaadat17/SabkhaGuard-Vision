// Three.js diorama for the blend lab: air-to-water unit + brackish well -> blend tank -> drip-fed palms.
// Droplet counts, fan speed, tank colour and labels follow the sliders. A diagram, not an engineering model.
import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.js";

const host = document.getElementById("water-scene");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 2, 0.1, 120);
  camera.position.set(3.5, 9.5, 18);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.2, 0.7, 0);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.minAzimuthAngle = -0.7;
  controls.maxAzimuthAngle = 0.7;
  renderer.domElement.style.touchAction = "pan-y";

  scene.add(new THREE.HemisphereLight(0xdcefff, 0x6b4a2e, 1.35));
  const sun = new THREE.DirectionalLight(0xffd7a0, 2.8);
  sun.position.set(-7, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11 });
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7fd8ff, 0.9);
  rim.position.set(8, 5, -9);
  scene.add(rim);

  // ---------- helpers ----------
  const cache = new Map();
  const mat = (color, extra) => {
    if (extra) return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
    if (!cache.has(color)) cache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
    return cache.get(color);
  };
  const steel = mat(0x9fb0ad, { metalness: 0.75, roughness: 0.32 });
  const dark = mat(0x1d3a33, { metalness: 0.4, roughness: 0.5 });
  const lime = mat(0xd8ff6d, { emissive: 0x46591a, roughness: 0.4 });
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);
  const cyl = (rt, rb, h, material, x, y, z, parent, sides = 24) => add(new THREE.CylinderGeometry(rt, rb, h, sides), material, x, y, z, parent);
  const ring = (r, t, material, x, y, z, parent) => add(new THREE.TorusGeometry(r, t, 12, 56).rotateX(Math.PI / 2), material, x, y, z, parent);
  const strut = (from, to, r, material, parent = scene) => {
    const mesh = cyl(r, r, from.distanceTo(to), material, 0, 0, 0, parent, 8);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize());
    return mesh;
  };
  const rounded = (w, h, d, r) => {
    const shape = new THREE.Shape();
    const x = w / 2 - r;
    const y = h / 2 - r;
    shape.absarc(x, y, r, 0, Math.PI / 2);
    shape.absarc(-x, y, r, Math.PI / 2, Math.PI);
    shape.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
    shape.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: d - 0.1, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 4, curveSegments: 8 });
    geometry.translate(0, 0, -(d - 0.1) / 2);
    return geometry;
  };
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // ---------- ground slab with soil strata, pebbles and sand ripples ----------
  [[0.34, 0xd09a62, -0.17], [0.4, 0xa9703f, -0.54], [0.5, 0x7a4c2c, -0.99]].forEach(([h, color, y]) => box(18.4, h, 8.8, mat(color), 0, y, 0));
  const top = new THREE.PlaneGeometry(18.4, 8.8, 184, 88).rotateX(-Math.PI / 2);
  const position = top.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, 0.012 + 0.018 * Math.sin(x * 5 + Math.sin(z * 1.7) * 2.5));
  }
  top.computeVertexNormals();
  add(top, mat(0xd6a169, { roughness: 1 }));
  const pebble = new THREE.DodecahedronGeometry(0.07);
  for (let i = 0; i < 130; i += 1) {
    const front = i % 2 === 0;
    const stone = add(pebble, mat(i % 3 ? 0x8d6a4c : 0xc9ad8c), random() * 18 - 9, front ? -random() * 1.1 : 0.04, front ? 4.41 : random() * 8.4 - 4.2);
    stone.scale.setScalar(0.35 + random() * (front ? 0.9 : 0.6));
  }

  // ---------- air-to-water unit ----------
  const awg = new THREE.Group();
  awg.position.set(-6.2, 0, -1.9);
  scene.add(awg);
  box(3.3, 0.16, 2.4, mat(0xa9a59a), 0, 0.09, 0, awg);
  add(rounded(2.7, 2.2, 1.8, 0.18), mat(0xeef2ee, { metalness: 0.25, roughness: 0.32 }), 0, 1.35, 0, awg);
  box(1.55, 1.55, 0.06, dark, -0.4, 1.4, 0.93, awg);
  for (let i = 0; i < 11; i += 1) box(1.5, 0.045, 0.1, steel, -0.4, 0.72 + i * 0.136, 0.97, awg).rotation.x = 0.55;
  box(0.62, 0.42, 0.05, mat(0x0b1d19, { roughness: 0.2 }), 0.85, 1.9, 0.94, awg);
  for (let i = 0; i < 3; i += 1) box(0.44 - i * 0.1, 0.05, 0.02, mat(0x63e6ff, { emissive: 0x2a9fb8 }), 0.82 - i * 0.05, 2.01 - i * 0.11, 0.975, awg);
  [0xd8ff6d, 0x63e6ff, 0xff8a5c].forEach((color, i) => add(new THREE.SphereGeometry(0.045, 12, 12), mat(color, { emissive: color, emissiveIntensity: 0.7 }), 0.66 + i * 0.19, 1.5, 0.95, awg));
  box(2.5, 0.07, 1.82, lime, 0, 0.45, 0, awg);
  const fans = [-0.65, 0.65].map((x) => {
    ring(0.55, 0.07, dark, x, 2.54, 0, awg);
    const rotor = new THREE.Group();
    rotor.position.set(x, 2.51, 0);
    awg.add(rotor);
    cyl(0.12, 0.12, 0.1, steel, 0, 0, 0, rotor);
    for (let i = 0; i < 7; i += 1) {
      const arm = new THREE.Group();
      arm.rotation.y = (i / 7) * Math.PI * 2;
      box(0.38, 0.025, 0.17, steel, 0.29, 0, 0, arm).rotation.x = 0.45;
      rotor.add(arm);
    }
    for (let i = 0; i < 4; i += 1) strut(v(x - 0.55 * Math.cos(i * 0.785), 2.6, -0.55 * Math.sin(i * 0.785)), v(x + 0.55 * Math.cos(i * 0.785), 2.6, 0.55 * Math.sin(i * 0.785)), 0.012, dark, awg);
    return rotor;
  });

  // Solar panels behind the unit.
  [-7.3, -5.5, -3.7].forEach((x) => {
    const panel = new THREE.Group();
    panel.position.set(x, 0.85, -3.65);
    panel.rotation.x = 0.5;
    box(1.55, 0.06, 0.95, steel, 0, 0, 0, panel);
    for (let c = 0; c < 4; c += 1) for (let r = 0; r < 2; r += 1) box(0.34, 0.02, 0.42, mat(0x173a66, { metalness: 0.6, roughness: 0.25 }), -0.54 + c * 0.36, 0.04, -0.22 + r * 0.44, panel);
    scene.add(panel);
    strut(v(x, 0, -3.65), v(x, 0.85, -3.65), 0.045, steel);
  });

  // ---------- brackish well with stone wall, derrick and pump ----------
  const wx = -6.1;
  const wz = 2.2;
  for (let layer = 0; layer < 4; layer += 1) {
    for (let i = 0; i < 16; i += 1) {
      const a = ((i + (layer % 2) * 0.5) / 16) * Math.PI * 2;
      const brick = box(0.34, 0.17, 0.2, mat([0xa48d76, 0x8f7864, 0xb7a08a][(i + layer) % 3]), wx + Math.cos(a) * 0.86, 0.1 + layer * 0.185, wz + Math.sin(a) * 0.86);
      brick.rotation.y = -a + Math.PI / 2;
    }
  }
  ring(0.86, 0.075, mat(0xc3b09a), wx, 0.8, wz);
  const brineWater = add(new THREE.CircleGeometry(0.78, 40).rotateX(-Math.PI / 2), mat(0x9a7a35, { roughness: 0.1, metalness: 0.3 }), wx, 0.55, wz);
  const apex = v(wx, 2.75, wz);
  [[-1.15, -0.6], [1.15, -0.6], [0, 1.2]].forEach(([dx, dz]) => strut(v(wx + dx, 0, wz + dz), apex, 0.06, dark));
  const wheel = new THREE.Group();
  wheel.position.copy(apex);
  scene.add(wheel);
  add(new THREE.TorusGeometry(0.3, 0.04, 10, 32), steel, 0, 0, 0, wheel);
  for (let i = 0; i < 3; i += 1) box(0.6, 0.03, 0.03, steel, 0, 0, 0, wheel).rotation.z = (i * Math.PI) / 3;
  strut(v(wx - 0.3, 2.75, wz), v(wx - 0.3, 0.6, wz), 0.014, steel);
  box(0.55, 0.42, 0.45, mat(0xc9622f, { metalness: 0.4, roughness: 0.4 }), wx + 1.35, 0.22, wz - 0.1);
  cyl(0.17, 0.17, 0.36, steel, wx + 1.35, 0.58, wz - 0.1);

  // ---------- blend tank ----------
  const fresh = new THREE.Color(0x4fdcff);
  const brine = new THREE.Color(0xd0a038);
  const tx = -1.5;
  cyl(1.65, 1.75, 0.18, mat(0xa9a59a), tx, 0.1, 0, scene, 48);
  const liquid = mat(0x4fdcff, { transparent: true, opacity: 0.82, roughness: 0.08, metalness: 0.15 });
  cyl(1.22, 1.22, 1.55, liquid, tx, 0.98, 0, scene, 48).castShadow = false;
  const surfaceGeometry = new THREE.RingGeometry(0.001, 1.22, 48, 12).rotateX(-Math.PI / 2);
  add(surfaceGeometry, liquid, tx, 1.77, 0).castShadow = false;
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
  add(new THREE.CylinderGeometry(1.34, 1.34, 2.35, 64, 1, true), glass, tx, 1.36, 0).castShadow = false;
  [0.22, 0.98, 1.76, 2.53].forEach((y) => ring(1.35, y > 2 ? 0.075 : 0.035, y > 2 ? lime : steel, tx, y, 0));
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    strut(v(tx + Math.cos(a) * 1.37, 0.18, Math.sin(a) * 1.37), v(tx + Math.cos(a) * 1.37, 2.53, Math.sin(a) * 1.37), 0.03, steel);
  }
  [-0.17, 0.17].forEach((dx) => strut(v(tx + dx, 0.1, 1.55), v(tx + dx, 2.7, 1.4), 0.025, dark));
  for (let i = 0; i < 9; i += 1) strut(v(tx - 0.17, 0.35 + i * 0.27, 1.54 - i * 0.015), v(tx + 0.17, 0.35 + i * 0.27, 1.54 - i * 0.015), 0.018, dark);
  strut(v(tx - 1.34, 2.55, 0), v(tx + 1.34, 2.55, 0), 0.045, dark);
  cyl(0.18, 0.18, 0.3, lime, tx, 2.72, 0);
  const mixer = new THREE.Group();
  mixer.position.set(tx, 0, 0);
  scene.add(mixer);
  cyl(0.035, 0.035, 2, steel, 0, 1.55, 0, mixer);
  [0.65, 1.2].forEach((y, i) => box(1.3, 0.05, 0.16, steel, 0, y, 0, mixer).rotation.y = i * 1.57);

  // ---------- date palms: curved ringed trunks, feathered fronds, date bunches ----------
  const leaflet = new THREE.BufferGeometry().setFromPoints([v(0, 0, 0), v(0.12, 0, 0.035), v(0.34, -0.06, 0), v(0, 0, 0), v(0.34, -0.06, 0), v(0.12, 0, -0.035)]);
  leaflet.computeVertexNormals();
  const leafMaterials = [0x2f8a45, 0x246f3b, 0x4c9b43].map((color) => mat(color, { side: THREE.DoubleSide, roughness: 0.65 }));
  const crowns = [];
  const emitters = [];
  const rows = [-2.7, 0, 2.7];
  for (let column = 0; column < 4; column += 1) {
    rows.forEach((rz, row) => {
      const x = 2 + column * 1.95 + (row % 2) * 0.3;
      const z = rz - 0.42;
      const height = 1.7 + random() * 0.7;
      const lean = v((random() - 0.5) * 0.35, 0, (random() - 0.5) * 0.35);
      for (let s = 0; s < 11; s += 1) {
        const t = s / 11;
        const segment = cyl(0.15 - t * 0.05, 0.12 - t * 0.04, height / 11 + 0.025, mat(s % 2 ? 0x80593a : 0x6a472d), x + lean.x * t * t, (t + 0.045) * height, z + lean.z * t * t, scene, 9);
        segment.rotation.y = s * 0.7;
      }
      const crown = new THREE.Group();
      crown.position.set(x + lean.x, height + 0.04, z + lean.z);
      scene.add(crown);
      add(new THREE.SphereGeometry(0.17, 12, 10), mat(0x5f7a35), 0, 0, 0, crown);
      for (let k = 0; k < 11; k += 1) {
        const frond = new THREE.Group();
        frond.rotation.y = (k / 11) * Math.PI * 2 + random() * 0.3;
        const lift = k % 2 ? 0.55 : 0.25;
        const spine = new THREE.QuadraticBezierCurve3(v(0, 0, 0), v(0.55, lift, 0), v(1.15 + random() * 0.25, lift - 0.7, 0));
        add(new THREE.TubeGeometry(spine, 12, 0.018, 5), mat(0x7d9a45), 0, 0, 0, frond);
        const leaves = new THREE.InstancedMesh(leaflet, leafMaterials[(k + column) % 3], 26);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < 26; i += 1) {
          const t = 0.08 + Math.floor(i / 2) * 0.07;
          spine.getPoint(t, dummy.position);
          dummy.rotation.set(0, (i % 2 ? 1 : -1) * 0.95, -0.25 - t * 0.5);
          dummy.scale.setScalar(1.1 - t * 0.5);
          dummy.updateMatrix();
          leaves.setMatrixAt(i, dummy.matrix);
        }
        leaves.castShadow = true;
        frond.add(leaves);
        crown.add(frond);
      }
      for (let b = 0; b < 3; b += 1) {
        const a = b * 2.1 + column;
        for (let d = 0; d < 14; d += 1) add(new THREE.SphereGeometry(0.038, 6, 6), mat(0xd9801f), Math.cos(a) * 0.24 + (random() - 0.5) * 0.1, -0.12 - random() * 0.24, Math.sin(a) * 0.24 + (random() - 0.5) * 0.1, crown);
      }
      crowns.push(crown);
      // Irrigation basin and dripper.
      add(new THREE.CircleGeometry(0.55, 32).rotateX(-Math.PI / 2), mat(0x6b4529, { roughness: 0.45 }), x, 0.04, z + 0.05);
      ring(0.58, 0.05, mat(0xb98654), x, 0.04, z + 0.05);
      strut(v(x, 0.19, rz), v(x, 0.34, z + 0.2), 0.022, dark);
      emitters.push(v(x, 0.34, z + 0.2));
    });
  }

  // ---------- pipes, flanges, valves and flowing water ----------
  const flows = [];
  const pipeMaterial = mat(0xe6f1ee, { transparent: true, opacity: 0.26, roughness: 0.12, metalness: 0.5, depthWrite: false });
  function pipe(points, color, capacity, speed, radius = 0.12) {
    const curve = new THREE.CurvePath();
    // Straight runs joined by rounded elbows.
    let from = points[0];
    for (let i = 1; i < points.length - 1; i += 1) {
      const into = points[i].clone().sub(from);
      const out = points[i + 1].clone().sub(points[i]);
      const r = Math.min(0.3, into.length() / 2, out.length() / 2);
      const a = points[i].clone().addScaledVector(into.normalize(), -r);
      const b = points[i].clone().addScaledVector(out.normalize(), r);
      curve.add(new THREE.LineCurve3(from, a));
      curve.add(new THREE.QuadraticBezierCurve3(a, points[i], b));
      from = b;
    }
    curve.add(new THREE.LineCurve3(from, points[points.length - 1]));
    add(new THREE.TubeGeometry(curve, 220, radius, 14), pipeMaterial).castShadow = false;
    for (const t of [0.02, 0.5, 0.98]) {
      const flange = add(new THREE.TorusGeometry(radius + 0.015, 0.032, 8, 24), steel);
      curve.getPointAt(t, flange.position);
      flange.quaternion.setFromUnitVectors(v(0, 0, 1), curve.getTangentAt(t));
    }
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(radius * 0.62, 10, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false }), capacity);
    drops.frustumCulled = false;
    scene.add(drops);
    const flow = { curve, drops, capacity, speed, strength: 1 };
    flows.push(flow);
    return flow;
  }
  const freshFlow = pipe([v(-4.85, 0.75, -1.9), v(-3.7, 0.75, -1.9), v(-3.7, 3.15, -1.9), v(-1.9, 3.15, -0.35), v(-1.9, 2.4, -0.35)], fresh, 46, 0.13);
  const wellFlow = pipe([v(wx + 1.35, 0.7, wz - 0.1), v(wx + 1.35, 3.15, wz - 0.1), v(-1.9, 3.15, 0.45), v(-1.9, 2.4, 0.45)], brine, 46, 0.12);
  const outlets = [pipe([v(-0.25, 0.42, 0), v(0.55, 0.42, 0), v(0.9, 0.19, 0), v(1.25, 0.19, 0)], fresh, 8, 0.55, 0.13)];
  rows.forEach((rz) => outlets.push(pipe([v(1.25, 0.19, 0), v(1.25, 0.19, rz), v(8.6, 0.19, rz)], fresh, 48, 0.09, 0.07)));
  [[-3.7, 1.9, -1.9], [wx + 1.35, 1.9, wz - 0.1]].forEach(([x, y, z]) => {
    add(new THREE.TorusGeometry(0.2, 0.035, 8, 28), mat(0xc9622f), x, y, z + 0.24);
    box(0.38, 0.03, 0.03, mat(0xc9622f), x, y, z + 0.24);
    box(0.03, 0.38, 0.03, mat(0xc9622f), x, y, z + 0.24);
  });

  // Falling drips, splash rings, and air vapour drawn into the intake.
  const drips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: fresh, toneMapped: false }), emitters.length * 3);
  drips.frustumCulled = false;
  scene.add(drips);
  const splashes = emitters.map((e) => {
    const splash = add(new THREE.RingGeometry(0.08, 0.1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: fresh, transparent: true, depthWrite: false }), e.x, 0.055, e.z);
    splash.castShadow = false;
    return splash;
  });
  const seeds = Array.from({ length: 240 }, () => [random(), random() - 0.5, random() - 0.5]);
  const vapour = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(seeds.length * 3), 3)),
    new THREE.PointsMaterial({ color: 0xbdf3ff, size: 0.065, transparent: true, opacity: 0.7, depthWrite: false }));
  vapour.frustumCulled = false;
  scene.add(vapour);

  // ---------- floating labels ----------
  function label(x, y, z) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 150;
    const context = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, toneMapped: false }));
    sprite.position.set(x, y, z);
    sprite.scale.set(2.6, 0.76, 1);
    scene.add(sprite);
    let last;
    const update = (title, detail) => {
      last = [title, detail];
      context.direction = document.documentElement.dir;
      context.clearRect(0, 0, 512, 150);
      context.fillStyle = "rgba(6,30,24,0.86)";
      context.beginPath();
      context.roundRect(4, 4, 504, 142, 34);
      context.fill();
      context.textAlign = "center";
      context.fillStyle = "#ffffff";
      context.font = "800 46px Helvetica, Arial, sans-serif";
      context.fillText(window.sabkhaLocale.text(title), 256, 64, 480);
      context.fillStyle = "#d8ff6d";
      context.font = "700 40px Helvetica, Arial, sans-serif";
      context.fillText(window.sabkhaLocale.text(detail), 256, 118, 480);
      texture.needsUpdate = true;
    };
    window.addEventListener("sabkha:language", () => { if (last) update(...last); });
    return update;
  }
  const awgLabel = label(-6.2, 3.75, -1.9);
  const wellLabel = label(-6.3, 0.35, 4.55);
  const tankLabel = label(-1.3, 4.1, 0);
  label(5.2, 3.8, -1)("Date palms", "drip irrigation");
  const litres = new Intl.NumberFormat("en-AE", { maximumFractionDigits: 2 });

  function setMix(share, allocation) {
    const colour = brine.clone().lerp(fresh, share);
    liquid.color.copy(colour);
    drips.material.color.copy(colour);
    splashes.forEach((s) => s.material.color.copy(colour));
    outlets.forEach((flow) => flow.drops.material.color.copy(colour));
    freshFlow.strength = share;
    wellFlow.strength = 1 - share;
    const percent = Math.round(share * 100);
    awgLabel("Air-to-water", allocation ? `${litres.format(allocation.fresh)} L/day` : `${percent}% of blend`);
    wellLabel("Brackish well", allocation ? `${litres.format(allocation.well)} L/day` : `${100 - percent}% of blend`);
    tankLabel("Blend tank", allocation ? `${allocation.mixedEcw.toFixed(2)} dS/m` : `${percent} : ${100 - percent}`);
  }
  window.addEventListener("sabkha:blend", (event) => setMix(event.detail.share));
  const showAllocation = (allocation) => setMix(allocation.share, allocation);
  window.addEventListener("sabkha:allocation", (event) => showAllocation(event.detail));
  if (window.sabkhaAllocationView) showAllocation(window.sabkhaAllocationView);
  else setMix(window.sabkhaShare ?? 0.83);

  const dummy = new THREE.Object3D();
  function animate(seconds) {
    flows.forEach((flow) => {
      const count = Math.round(flow.capacity * flow.strength);
      for (let i = 0; i < count; i += 1) {
        flow.curve.getPointAt((i / count + seconds * flow.speed) % 1, dummy.position);
        dummy.updateMatrix();
        flow.drops.setMatrixAt(i, dummy.matrix);
      }
      flow.drops.count = count;
      flow.drops.instanceMatrix.needsUpdate = true;
    });
    emitters.forEach((e, i) => {
      for (let k = 0; k < 3; k += 1) {
        const t = (seconds * 1.1 + k / 3 + i * 0.17) % 1;
        dummy.position.set(e.x, e.y - 0.28 * t * t, e.z);
        dummy.updateMatrix();
        drips.setMatrixAt(i * 3 + k, dummy.matrix);
      }
      const t = (seconds * 1.1 + i * 0.17) % 1;
      splashes[i].scale.setScalar(0.5 + t * 3);
      splashes[i].material.opacity = 0.8 * (1 - t);
    });
    drips.instanceMatrix.needsUpdate = true;
    const air = vapour.geometry.attributes.position;
    seeds.forEach(([offset, sy, sz], i) => {
      const t = (offset + seconds * 0.22) % 1;
      const spread = 1 - t * 0.75;
      air.setXYZ(i, -6.6 + sy * 3.2 * spread, 1.4 + sz * 2.2 * spread + Math.sin(seconds * 2 + i) * 0.04, 1.6 - t * 2.55);
    });
    air.needsUpdate = true;
    vapour.visible = freshFlow.strength > 0;
    const wave = surfaceGeometry.attributes.position;
    for (let i = 0; i < wave.count; i += 1) {
      const r = Math.hypot(wave.getX(i), wave.getZ(i));
      wave.setY(i, Math.sin(r * 11 - seconds * 5) * 0.025 * Math.sin((r / 1.22) * Math.PI));
    }
    wave.needsUpdate = true;
    surfaceGeometry.computeVertexNormals();
    fans.forEach((fan, i) => { fan.rotation.y = (i ? -1 : 1) * seconds * (1.5 + freshFlow.strength * 9); });
    wheel.rotation.z = seconds * wellFlow.strength * 5;
    brineWater.position.y = 0.55 + Math.sin(seconds * 2) * 0.012;
    mixer.rotation.y = seconds * 1.6;
    crowns.forEach((crown, i) => { crown.rotation.z = Math.sin(seconds * 1.1 + i) * 0.025; });
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Widen the lens on narrow screens so the whole chain stays in frame.
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.max(Math.tan(THREE.MathUtils.degToRad(15)), 0.52 / camera.aspect)));
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  let visible = false;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(host);
  renderer.setAnimationLoop((time) => {
    if (!visible) return;
    animate(calm ? 0 : time / 1000);
    controls.update();
    renderer.render(scene, camera);
  });
}

try {
  start();
} catch (error) {
  console.warn("3D water scene unavailable:", error);
  host.textContent = "3D view needs WebGL. The numbers above still work.";
}
