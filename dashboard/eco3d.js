// Small 3D dioramas that show how farm harm happens: salt building up in soil, erosion,
// eutrophication, and water made from air. They are drawings to explain an idea, not models of
// a real farm. Each scene only renders while it is on screen. With reduced motion, each shows
// one still frame.
import * as THREE from "./vendor/three.module.js";

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const C = {
  sand: 0xdcbc86, sandDeep: 0xb88b57, soil: 0x855037, trunk: 0x7a5536, root: 0x6b4a2e,
  leaf: 0x3f8f4a, leafDry: 0xc4a447, water: 0x5fb7c9, salt: 0xf6f7f3, grass: 0x4f9a45,
  bush: 0x2f6b3a, nutrient: 0xc47921, algae: 0x4d862b, pond: 0x2f8796, murky: 0x6b8a3a,
  machine: 0xe9ece8, dark: 0x22312a, air: 0xbfe6ff, lime: 0xc6f58e,
};
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true, ...extra });
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => v * v * (3 - 2 * v);
// Fixed pseudo-random numbers, so every visitor sees the same scene.
function random(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function palm(scale = 1) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.2, 7), mat(C.trunk));
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  group.add(trunk);
  const frondMaterial = mat(C.leaf, { side: THREE.DoubleSide });
  const frondGeometry = new THREE.ConeGeometry(0.17, 1.5, 4);
  frondGeometry.translate(0, 0.75, 0);
  frondGeometry.scale(1, 1, 0.25);
  const fronds = [];
  for (let i = 0; i < 9; i += 1) {
    const pivot = new THREE.Group();
    pivot.position.y = 2.2;
    pivot.rotation.y = (i / 9) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeometry, frondMaterial);
    frond.castShadow = true;
    pivot.add(frond);
    group.add(pivot);
    fronds.push(frond);
  }
  group.scale.setScalar(scale);
  const green = new THREE.Color(C.leaf);
  const dry = new THREE.Color(C.leafDry);
  // stress 0 is healthy; 1 is yellow and drooping.
  group.userData.setStress = (stress) => {
    frondMaterial.color.copy(green).lerp(dry, stress);
    fronds.forEach((frond, i) => { frond.rotation.z = -(1.15 + 0.6 * stress + (i % 2) * 0.15); });
  };
  group.userData.setStress(0);
  return group;
}

function setInstance(mesh, index, x, y, z, s, rx = 0, ry = 0) {
  const m = setInstance.m ?? (setInstance.m = new THREE.Object3D());
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0);
  m.scale.setScalar(Math.max(s, 0.0001));
  m.updateMatrix();
  mesh.setMatrixAt(index, m.matrix);
}

// ---------- Salt building up in the soil ----------
function salt(scene, camera, host) {
  camera.position.set(0, 3.4, 12);
  camera.lookAt(0, 0.75, 0);
  const rnd = random(7);
  const top = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 3.6), mat(C.sand));
  top.position.y = -0.25;
  top.receiveShadow = true;
  const deep = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 3.6), mat(C.sandDeep));
  deep.position.y = -1.3;
  scene.add(top, deep);

  const rootMaterial = mat(C.root);
  for (let i = 0; i < 6; i += 1) {
    const side = i % 2 ? 1 : -1;
    const spread = 0.3 + (i >> 1) * 0.45;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 1.82), new THREE.Vector3(side * spread * 0.5, -0.4, 1.82),
      new THREE.Vector3(side * spread, -0.75 - (i >> 1) * 0.18, 1.82),
    ]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.028, 5), rootMaterial));
  }

  const tree = palm();
  scene.add(tree);

  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 6.4, 6), mat(C.dark));
  line.rotation.z = Math.PI / 2;
  line.position.set(0, 0.45, 0.9);
  scene.add(line);
  const emitters = [-2.4, -1.2, 1.2, 2.4];

  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffd76a }));
  sun.position.set(3.1, 2.9, -1.2);
  scene.add(sun);

  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), mat(C.water), emitters.length * 3);
  const patchMaterial = new THREE.MeshBasicMaterial({ color: C.water, transparent: true, opacity: 0, depthWrite: false });
  const patches = emitters.map((x) => {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.55, 28), patchMaterial);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, 0.006, 0.9);
    scene.add(patch);
    return patch;
  });
  const vapourMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  const vapour = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), vapourMaterial, 40);
  const vapourSeeds = Array.from({ length: 40 }, () => [emitters[Math.floor(rnd() * 4)] + (rnd() - 0.5) * 0.8, 0.9 + (rnd() - 0.5) * 0.6, rnd()]);

  const crystals = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(C.salt, { roughness: 0.4 }), 110);
  const crystalSeeds = Array.from({ length: 110 }, (_, i) => {
    if (i % 5 < 3) {
      const x = emitters[i % 4] + (rnd() - 0.5) * 1.1;
      return [x, 0.02, 0.9 + (rnd() - 0.5) * 0.9, 0.05 + rnd() * 0.06, rnd() * 3];
    }
    return [(rnd() - 0.5) * 2.4, -0.06 - rnd() * 0.75, 1.83, 0.04 + rnd() * 0.04, rnd() * 3];
  });
  crystals.castShadow = true;
  scene.add(drops, vapour, crystals);

  let lastPhase = -1;
  return {
    still: 10.6,
    update(time) {
      const t = time % 12;
      const phase = Math.min(3, Math.floor(t / 3));
      const p = (t % 3) / 3;
      if (phase !== lastPhase) {
        lastPhase = phase;
        host.dispatchEvent(new CustomEvent("eco:phase", { detail: phase, bubbles: true }));
      }
      // 1. Drip water soaks in.
      emitters.forEach((x, e) => {
        for (let k = 0; k < 3; k += 1) {
          const fall = (p * 3 + k / 3) % 1;
          setInstance(drops, e * 3 + k, x, 0.42 - fall * 0.42, 0.9, phase === 0 ? 1 : 0);
        }
      });
      drops.instanceMatrix.needsUpdate = true;
      const wet = phase === 0 ? ease(p) : phase === 1 ? 1 - ease(p) : 0;
      patchMaterial.opacity = 0.55 * wet;
      patches.forEach((patch) => patch.scale.setScalar(0.4 + 0.6 * (phase === 0 ? ease(p) : 1)));
      // 2. The heat dries it.
      vapourMaterial.opacity = phase === 1 ? 0.7 * Math.sin(p * Math.PI) : 0;
      vapourSeeds.forEach(([x, z, o], i) => {
        const rise = (p + o) % 1;
        setInstance(vapour, i, x + Math.sin(rise * 6 + o * 9) * 0.08, 0.05 + rise * 1.6, z, phase === 1 ? 1 - rise * 0.6 : 0);
      });
      vapour.instanceMatrix.needsUpdate = true;
      sun.scale.setScalar(1 + (phase === 1 ? 0.25 * Math.sin(p * Math.PI) : 0));
      // 3. Salt is left behind.
      const shown = phase < 2 ? 0 : phase === 2 ? p : 1;
      const fade = t > 11.4 ? 1 - (t - 11.4) / 0.6 : 1;
      crystalSeeds.forEach(([x, y, z, s, r], i) => {
        const grow = clamp01((shown * crystalSeeds.length - i) / 4);
        setInstance(crystals, i, x, y + s / 2, z, s * ease(grow) * fade, r, r * 2);
      });
      crystals.instanceMatrix.needsUpdate = true;
      // 4. The palm struggles.
      const stress = phase === 3 ? ease(clamp01(p * 1.4)) * fade : phase === 0 ? 0 : 0;
      tree.userData.setStress(stress);
    },
  };
}

// ---------- Erosion: bare slope against ground cover with a buffer ----------
function erosion(scene, camera) {
  camera.position.set(0, 4.6, 8.4);
  camera.lookAt(0, -0.2, 0.4);
  const rnd = random(11);
  const slopes = [-1.8, 1.8].map((x, side) => {
    const group = new THREE.Group();
    group.position.set(x, 0, 0);
    group.rotation.x = 0.3;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 4), mat(side ? 0x9b7048 : C.sand));
    slab.receiveShadow = true;
    group.add(slab);
    scene.add(group);
    return group;
  });
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.11, 0.2, 5), mat(C.grass), 90);
  for (let i = 0; i < 90; i += 1) setInstance(tufts, i, (rnd() - 0.5) * 2.9, 0.33, -1.9 + rnd() * 3.3, 0.8 + rnd() * 0.5);
  slopes[1].add(tufts);
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 0), mat(C.bush), 14);
  for (let i = 0; i < 14; i += 1) setInstance(bushes, i, -1.4 + i * 0.215, 0.38, 1.72 + (i % 2) * 0.1, 0.9 + (i % 3) * 0.2);
  slopes[1].add(bushes);

  const ground = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 2), mat(0xc9a875));
  ground.position.set(0, -1.3, 2.7);
  ground.receiveShadow = true;
  scene.add(ground);
  const mudMaterial = mat(C.soil);
  const puddles = [-1.8, 1.8].map((x) => {
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 28), mudMaterial);
    puddle.position.set(x, -1.13, 2.5);
    puddle.scale.set(1.4, 1, 0.6);
    scene.add(puddle);
    return puddle;
  });

  const grains = [0, 1].map((side) => {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 5), mudMaterial, 70);
    slopes[side].add(mesh);
    const seeds = Array.from({ length: 70 }, (_, i) => ({
      x: (rnd() - 0.5) * 2.9, z: -1.9 + rnd() * 3.2, v: 0.35 + rnd() * 0.45, delay: 1 + rnd() * 3,
      escapes: side === 0 || i % 7 === 0,
    }));
    return { mesh, seeds };
  });

  const rainCount = 220;
  const rainGeometry = new THREE.BufferGeometry();
  const rainPositions = new Float32Array(rainCount * 6);
  rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0x8fc6e6, transparent: true, opacity: 0.7 }));
  scene.add(rain);
  const rainSeeds = Array.from({ length: rainCount }, () => [(rnd() - 0.5) * 7.5, (rnd() - 0.5) * 4, rnd()]);

  return {
    still: 7.5,
    update(time) {
      const t = time % 10;
      const storm = t < 8 ? 1 : 1 - (t - 8) / 2;
      rainSeeds.forEach(([x, z, o], i) => {
        const y = 4 - (((time * 1.6) + o) % 1) * 4.4;
        const visible = storm > o ? 1 : 0;
        rainPositions.set([x, y, z, x - 0.04, y + 0.28 * visible, z], i * 6);
      });
      rainGeometry.attributes.position.needsUpdate = true;
      rain.material.opacity = 0.7 * storm;
      const fade = t > 9.3 ? 1 - (t - 9.3) / 0.7 : 1;
      grains.forEach(({ mesh, seeds }, side) => {
        let lost = 0;
        seeds.forEach((g, i) => {
          let z = g.z + g.v * Math.max(0, t - g.delay);
          if (!g.escapes) z = Math.min(z, 1.45);
          let y = 0.29;
          if (z > 2) { lost += 1; y = 0.29 - (z - 2) * 1.8; z = 2 + Math.min(z - 2, 0.5); }
          setInstance(mesh, i, g.x, Math.max(y, -3.6), z, fade);
        });
        mesh.instanceMatrix.needsUpdate = true;
        const grow = 0.15 + 0.85 * clamp01(lost / 40);
        puddles[side].scale.set(1.4 * grow, 1, 0.6 * grow);
        puddles[side].visible = lost > 0 && fade > 0.05;
      });
    },
  };
}

// ---------- Eutrophication: nutrients feed an algal bloom ----------
function eutrophication(scene, camera) {
  camera.position.set(0, 4.4, 8.6);
  camera.lookAt(0, -0.6, 0.6);
  const rnd = random(23);
  const pond = { z: 1.2, rx: 2.4, rz: 1.35 };
  const shape = new THREE.Shape();
  shape.moveTo(-3.8, -2.6); shape.lineTo(3.8, -2.6); shape.lineTo(3.8, 3.4); shape.lineTo(-3.8, 3.4); shape.lineTo(-3.8, -2.6);
  const hole = new THREE.Path();
  hole.absellipse(0, -pond.z, pond.rx, pond.rz, 0, Math.PI * 2, false);
  shape.holes.push(hole);
  const ground = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false, curveSegments: 40 }), mat(C.sand));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.2;
  ground.receiveShadow = true;
  scene.add(ground);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(pond.rx, pond.rx * 0.8, 0.7, 40), mat(0x24505a));
  basin.scale.z = pond.rz / pond.rx;
  basin.position.set(0, -1.05, pond.z);
  scene.add(basin);
  const waterMaterial = new THREE.MeshStandardMaterial({ color: C.pond, transparent: true, opacity: 0.72, roughness: 0.25 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.scale.set(pond.rx, pond.rz, 1);
  water.position.set(0, -0.68, pond.z);
  scene.add(water);

  const field = new THREE.Group();
  field.position.set(0, -0.35, -1.5);
  field.rotation.x = 0.22;
  const bed = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 2.2), mat(0x8c6a45));
  bed.receiveShadow = true;
  field.add(bed);
  const rowMaterial = mat(C.grass);
  for (let i = 0; i < 6; i += 1) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(6, 0.18, 0.16), rowMaterial);
    row.position.set(0, 0.28, -0.85 + i * 0.34);
    field.add(row);
  }
  scene.add(field);

  const nutrients = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 5), mat(C.nutrient), 90);
  const nutrientSeeds = Array.from({ length: 90 }, () => [(rnd() - 0.5) * 4, rnd(), rnd() * 0.6]);
  const algae = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.025, 9), mat(C.algae), 70);
  const algaeSeeds = Array.from({ length: 70 }, () => {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 0.88;
    return [Math.cos(a) * r * pond.rx, pond.z + Math.sin(a) * r * pond.rz, 0.12 + rnd() * 0.22, rnd()];
  });
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 36);
  const bubbleSeeds = Array.from({ length: 36 }, () => {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 0.8;
    return [Math.cos(a) * r * pond.rx, pond.z + Math.sin(a) * r * pond.rz, rnd()];
  });
  scene.add(nutrients, algae, bubbles);

  const fishMaterial = mat(0xf2a65a);
  const healthy = new THREE.Color(0xf2a65a);
  const weak = new THREE.Color(0x8d8f86);
  const fish = [0, 1, 2].map((i) => {
    const body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), fishMaterial);
    torso.scale.set(1.6, 0.7, 0.6);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 4), fishMaterial);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -0.3;
    body.add(torso, tail);
    body.userData.offset = i * 2.1;
    scene.add(body);
    return body;
  });

  return {
    still: 9.5,
    update(time) {
      const t = time % 12;
      const bloom = ease(clamp01((t - 2) / 6));
      const fade = t > 11.3 ? 1 - (t - 11.3) / 0.7 : 1;
      const flow = clamp01(1 - (t - 8) / 1.5);
      nutrientSeeds.forEach(([x, o, d], i) => {
        const k = (time * 0.22 + o) % 1;
        const z = -2.3 + k * (pond.z + 2.4);
        const onField = z < -0.4;
        const y = onField ? -0.05 - (z + 2.3) * 0.2 : -0.45 - (z + 0.4) * 0.15;
        const inPond = z > pond.z - pond.rz * 0.6;
        setInstance(nutrients, i, x * (1 - k * 0.55), Math.max(y, -0.66), z + d * 0.2, inPond ? 0 : flow);
      });
      nutrients.instanceMatrix.needsUpdate = true;
      algaeSeeds.forEach(([x, z, s, order], i) => {
        const grow = clamp01(bloom * 1.25 - order * 0.6);
        setInstance(algae, i, x, -0.665, z, s * ease(grow) * fade);
      });
      algae.instanceMatrix.needsUpdate = true;
      waterMaterial.color.set(C.pond).lerp(new THREE.Color(C.murky), bloom * fade);
      bubbleSeeds.forEach(([x, z, o], i) => {
        const rise = (time * 0.5 + o) % 1;
        const alive = o > bloom * 0.95 * fade ? 1 : 0;
        setInstance(bubbles, i, x, -0.95 + rise * 0.32, z, alive * (1 - rise * 0.5));
      });
      bubbles.instanceMatrix.needsUpdate = true;
      const struggle = bloom * fade;
      fishMaterial.color.copy(healthy).lerp(weak, struggle);
      fish.forEach((body) => {
        const a = time * (0.7 - 0.5 * struggle) + body.userData.offset;
        body.position.set(Math.cos(a) * pond.rx * 0.55, -0.82 - struggle * 0.18, pond.z + Math.sin(a) * pond.rz * 0.5);
        body.rotation.set(0, -a - Math.PI / 2, struggle * 0.9);
      });
    },
  };
}

// ---------- Water from air ----------
function air(scene, camera) {
  camera.position.set(0, 3.1, 8.6);
  camera.lookAt(0, 0.85, 0);
  const rnd = random(31);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.3, 56), mat(C.sand));
  base.position.y = -0.15;
  base.receiveShadow = true;
  scene.add(base);

  const machine = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.6, 1.2), mat(C.machine));
  machine.position.set(-1.6, 0.8, 0);
  machine.castShadow = true;
  scene.add(machine);
  const grilleMaterial = mat(C.dark);
  for (let i = 0; i < 6; i += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.02), grilleMaterial);
    bar.position.set(-1.6, 0.35 + i * 0.16, 0.61);
    scene.add(bar);
  }
  const fans = [-2.0, -1.2].map((x) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.05, 24), grilleMaterial);
    ring.position.set(x, 1.62, 0);
    const blades = new THREE.Group();
    for (let b = 0; b < 4; b += 1) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.1), mat(0xb7c2bc));
      blade.rotation.y = (b / 4) * Math.PI;
      blades.add(blade);
    }
    blades.position.set(x, 1.66, 0);
    scene.add(ring, blades);
    return blades;
  });

  const pipeMaterial = mat(0x9aa7a0);
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), pipeMaterial);
  riser.position.set(-0.8, 1.45, 0);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 8), pipeMaterial);
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(0.25, 1.65, 0);
  scene.add(riser, pipe);

  const tankHeight = 1.5;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, tankHeight, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xdff3f0, transparent: true, opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.set(1.3, tankHeight / 2, 0);
  const waterGeometry = new THREE.CylinderGeometry(0.66, 0.66, 1, 32);
  waterGeometry.translate(0, 0.5, 0);
  const water = new THREE.Mesh(waterGeometry, new THREE.MeshStandardMaterial({ color: C.water, transparent: true, opacity: 0.8, roughness: 0.2 }));
  water.position.set(1.3, 0.02, 0);
  scene.add(water, glass);

  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), mat(C.water), 4);
  scene.add(drops);

  const sapling = palm(0.42);
  sapling.position.set(2.75, 0, 1.1);
  scene.add(sapling);
  // Drip line along the ground from the tank to the young palm.
  const dripGeometry = new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6);
  dripGeometry.rotateX(Math.PI / 2);
  const drip = new THREE.Mesh(dripGeometry, mat(C.dark));
  drip.position.set(2.15, 0.04, 0.6);
  drip.lookAt(2.75, 0.04, 1.1);
  scene.add(drip);

  const airMaterial = new THREE.MeshBasicMaterial({ color: C.air, transparent: true, opacity: 0.75, depthWrite: false });
  const air = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 5), airMaterial, 80);
  const airSeeds = Array.from({ length: 80 }, () => {
    const a = rnd() * Math.PI * 2;
    return [Math.cos(a) * 3.1 - 1.6, 0.3 + rnd() * 2.1, Math.sin(a) * 2, rnd()];
  });
  scene.add(air);

  return {
    still: 5.5,
    update(time) {
      const t = time % 8;
      fans.forEach((blades, i) => { blades.rotation.y = time * (6 + i); });
      airSeeds.forEach(([x, y, z, o], i) => {
        const k = (time * 0.32 + o) % 1;
        const tx = -1.6 + Math.sign(x + 1.6) * 0.85;
        setInstance(air, i, x + (tx - x) * k, y + (1.62 - y) * k * k, z * (1 - k), 1 - k * 0.7);
      });
      air.instanceMatrix.needsUpdate = true;
      const level = 0.12 + 0.82 * ease(clamp01(t / 7.2));
      const fade = t > 7.4 ? 1 - (t - 7.4) / 0.6 : 1;
      water.scale.y = tankHeight * level * fade + 0.001;
      for (let i = 0; i < 4; i += 1) {
        const fall = (time * 1.3 + i / 4) % 1;
        const top = 1.6;
        const bottom = water.scale.y + 0.02;
        setInstance(drops, i, 1.3, top - fall * (top - bottom), 0, 1);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}


// ---------- Hero: a floating piece of the Liwa Crescent ----------
// The top is the project's own satellite image, cropped to where the 25 farms are. Each farm is a
// dot; the top five get scanning rings. The rock underneath and the small salt stones are drawings.
const CROP = { west: 53.64, east: 54.08, south: 23.02, north: 23.2 };
function blob(rx, rz, seed) {
  const rnd = random(seed);
  const waves = [1, 2, 3, 5].map((k) => [k, (rnd() - 0.5) * 0.16 / k * 2, rnd() * Math.PI * 2]);
  return (a, scale = 1) => {
    const r = 1 + waves.reduce((sum, [k, amp, phase]) => sum + amp * Math.sin(k * a + phase), 0);
    return [Math.cos(a) * rx * r * scale, -Math.sin(a) * rz * r * scale];
  };
}

function rock(radius, seed, saltTop = true) {
  const rnd = random(seed);
  const geometry = new THREE.IcosahedronGeometry(radius, 1);
  const position = geometry.attributes.position;
  const colors = [];
  const sand = new THREE.Color(C.sandDeep);
  const crust = new THREE.Color(C.salt);
  const v = new THREE.Vector3();
  const offsets = new Map();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!offsets.has(key)) offsets.set(key, 0.75 + rnd() * 0.45);
    v.multiplyScalar(offsets.get(key));
    v.y *= 0.8;
    position.setXYZ(i, v.x, v.y, v.z);
    const c = saltTop && v.y > radius * 0.35 ? crust : sand.clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.08);
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  mesh.castShadow = true;
  return mesh;
}

function islandScene(scene, camera, host) {
  camera.position.set(0, 4.4, 10.4);
  camera.lookAt(0, -0.4, 0);
  const rx = 3.4;
  const rz = 1.5;
  const outline = blob(rx, rz, 5);
  const steps = 72;
  const world = new THREE.Group();
  scene.add(world);

  // Top: the satellite image inside an organic outline.
  const shape = new THREE.Shape();
  for (let i = 0; i <= steps; i += 1) {
    const [x, y] = outline((i / steps) * Math.PI * 2);
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  const topGeometry = new THREE.ShapeGeometry(shape, 1);
  topGeometry.rotateX(-Math.PI / 2);
  const uv = topGeometry.attributes.uv;
  const pos = topGeometry.attributes.position;
  const [c0, c1, , c3] = window.liwaGeo?.corners ?? [[53.290067, 23.524992], [54.615463, 23.524992], [0, 0], [53.290067, 22.925179]];
  const imageWest = c0[0];
  const imageEast = c1[0];
  const imageNorth = c0[1];
  const imageSouth = c3[1];
  const toLon = (x) => CROP.west + ((x + rx * 1.12) / (rx * 2.24)) * (CROP.east - CROP.west);
  const toLat = (z) => CROP.north - ((z + rz * 1.12) / (rz * 2.24)) * (CROP.north - CROP.south);
  for (let i = 0; i < pos.count; i += 1) {
    const lon = toLon(pos.getX(i));
    const lat = toLat(pos.getZ(i));
    uv.setXY(i, (lon - imageWest) / (imageEast - imageWest), (lat - imageSouth) / (imageNorth - imageSouth));
  }
  const topMaterial = new THREE.MeshStandardMaterial({ color: 0xd9b07c, roughness: 0.95 });
  new THREE.TextureLoader().load("assets/geo/satellite.webp", (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    topMaterial.map = texture;
    topMaterial.color.set(0xffffff);
    topMaterial.needsUpdate = true;
  });
  const top = new THREE.Mesh(topGeometry, topMaterial);
  top.receiveShadow = true;
  world.add(top);

  // Underside: rings that narrow to a rough point, sand strata near the top and rock below.
  const rings = [[0, 1], [-0.05, 1.0], [-0.22, 0.98], [-0.42, 0.9], [-0.8, 0.74], [-1.3, 0.52], [-1.9, 0.3], [-2.5, 0.1]];
  const rnd = random(13);
  const vertices = [];
  const colors = [];
  const strata = [0xf6f4ec, 0xe3c48f, 0xcfa56b, 0xb88a55, 0x9a6f45, 0x7d5a3c, 0x6a4b33, 0x5a3f2c].map((c) => new THREE.Color(c));
  const ringPoints = rings.map(([y, scale], k) => Array.from({ length: steps }, (_, i) => {
    const [x, z] = outline((i / steps) * Math.PI * 2, scale * (k > 1 ? 0.92 + rnd() * 0.12 : 1));
    return new THREE.Vector3(x, y + (k > 2 ? (rnd() - 0.5) * 0.12 : 0), z);
  }));
  for (let k = 0; k < rings.length - 1; k += 1) {
    for (let i = 0; i < steps; i += 1) {
      const a = ringPoints[k][i];
      const b = ringPoints[k][(i + 1) % steps];
      const c = ringPoints[k + 1][i];
      const d = ringPoints[k + 1][(i + 1) % steps];
      vertices.push(...a.toArray(), ...c.toArray(), ...b.toArray(), ...b.toArray(), ...c.toArray(), ...d.toArray());
      for (let n = 0; n < 6; n += 1) colors.push(strata[k].r, strata[k].g, strata[k].b);
    }
  }
  const tipY = -3;
  for (let i = 0; i < steps; i += 1) {
    const a = ringPoints[rings.length - 1][i];
    const b = ringPoints[rings.length - 1][(i + 1) % steps];
    vertices.push(...a.toArray(), 0, tipY, 0, ...b.toArray());
    for (let n = 0; n < 3; n += 1) colors.push(strata[7].r, strata[7].g, strata[7].b);
  }
  const under = new THREE.BufferGeometry();
  under.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  under.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  under.computeVertexNormals();
  const underside = new THREE.Mesh(under, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }));
  underside.castShadow = true;
  world.add(underside);

  // Farms: a dot each; scanning rings over the top five.
  const toX = (lon) => ((lon - CROP.west) / (CROP.east - CROP.west)) * rx * 2.24 - rx * 1.12;
  const toZ = (lat) => ((CROP.north - lat) / (CROP.north - CROP.south)) * rz * 2.24 - rz * 1.12;
  const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12), new THREE.MeshBasicMaterial({ color: C.lime }), 25);
  dots.count = 0;
  world.add(dots);
  const ringMaterial = (opacity) => new THREE.MeshBasicMaterial({ color: C.lime, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const scans = [];
  fetch("data/candidate-plots.csv").then((response) => (response.ok ? response.text() : "")).then((text) => {
    const [head, ...rows] = text.trim().split(/\r?\n/);
    const columns = head.replace(/^\uFEFF/, "").split(",");
    const lonAt = columns.indexOf("longitude");
    const latAt = columns.indexOf("latitude");
    const rankAt = columns.indexOf("rank");
    if (lonAt < 0 || latAt < 0) return;
    rows.forEach((row, i) => {
      const cells = row.split(",");
      const x = toX(Number(cells[lonAt]));
      const z = toZ(Number(cells[latAt]));
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      setInstance(dots, dots.count, x, 0.03, z, 1);
      dots.count += 1;
      if (Number(cells[rankAt]) <= 5) {
        for (let r = 0; r < 2; r += 1) {
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.19, 40), ringMaterial(0.9));
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(x, 0.04, z);
          ring.userData.offset = i * 0.37 + r * 0.5;
          world.add(ring);
          scans.push(ring);
        }
      }
    });
    dots.instanceMatrix.needsUpdate = true;
  }).catch(() => {});

  // Small salt-crusted stones drifting around it.
  const stones = [[-4.4, -1.4, 1.2, 0.55], [4.6, -1.9, 0.8, 0.75], [3.9, 1.9, -1.6, 0.35], [-3.4, 1.6, -2.4, 0.28]].map(([x, y, z, r], i) => {
    const stone = rock(r, 41 + i);
    stone.position.set(x, y, z);
    stone.userData = { y, spin: 0.15 + i * 0.07 };
    scene.add(stone);
    return stone;
  });

  return {
    still: 1.2,
    update(time) {
      // Tilt the map as the farm shortlist passes through the viewport.
      const away = calm ? 0 : clamp01(1 - host.getBoundingClientRect().top / innerHeight);
      world.rotation.y = Math.sin(time * 0.12) * 0.35 + away * 0.6;
      world.rotation.x = away * 0.34;
      world.position.y = Math.sin(time * 0.6) * 0.08 - away * 0.18;
      world.scale.setScalar(1 - away * 0.22);
      scans.forEach((ring) => {
        const k = (time * 0.45 + ring.userData.offset) % 1;
        ring.scale.setScalar(1 + k * 3.2);
        ring.material.opacity = 0.9 * (1 - k);
      });
      stones.forEach((stone, i) => {
        stone.rotation.set(time * stone.userData.spin, time * stone.userData.spin * 0.7, 0);
        stone.position.y = stone.userData.y + Math.sin(time * 0.5 + i) * 0.15;
      });
    },
  };
}

const builders = { salt, erosion, eutrophication, air, island: islandScene };

function canDraw() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function start(host) {
  const build = builders[host.dataset.scene];
  if (!build) return;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xf4fff0, 0x8a6a45, 1.7));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(4, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  scene.add(sun);

  const story = build(scene, camera, host);
  const home = camera.position.clone();
  const target = new THREE.Vector3();
  camera.getWorldDirection(target);
  target.multiplyScalar(home.length()).add(home);

  // data-shift moves the drawing sideways on wide screens, so text can sit beside it.
  const shift = Number(host.dataset.shift || 0);
  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (shift && width > 900) camera.setViewOffset(width, height, -width * shift, 0, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  // data-drive="scroll": the story follows the reader's scroll through the section, not the clock.
  const story_section = host.dataset.drive === "scroll" ? host.closest("[data-scroll-story]") : null;
  const storyTime = (clockTime) => {
    if (!story_section || calm || innerWidth <= 1040 || innerHeight < 640) return clockTime;
    const box = story_section.getBoundingClientRect();
    const travel = box.height - innerHeight;
    const progress = travel > 0 ? clamp01(-box.top / travel) : 0;
    return progress * 11.3;
  };

  function draw(time) {
    // A slow sway so the scene reads as 3D without any input.
    camera.position.set(home.x + Math.sin(time * 0.25) * 0.9, home.y, home.z + Math.cos(time * 0.25) * 0.3);
    camera.lookAt(target);
    story.update(storyTime(time));
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => { resize(); if (calm) draw(story.still); }).observe(host);
  resize();
  if (calm) { draw(story.still); return; }

  let visible = false;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { rootMargin: "100px" }).observe(host);
  let clock = 0;
  let previous = performance.now();
  const frame = (now) => {
    const step = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    if (visible && !document.hidden) {
      clock += step;
      draw(clock);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const hosts = [...document.querySelectorAll(".eco-scene[data-scene]")];
if (canDraw()) {
  // Build each scene the first time it nears the screen, so the page loads quickly.
  const lazy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      lazy.unobserve(entry.target);
      try { start(entry.target); } catch (error) { console.warn("3D scene unavailable:", error); entry.target.classList.add("eco-off"); }
    });
  }, { rootMargin: "300px" });
  hosts.forEach((host) => lazy.observe(host));
} else {
  hosts.forEach((host) => host.classList.add("eco-off"));
}
