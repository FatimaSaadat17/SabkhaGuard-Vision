// "Follow the water": a camera tour from the air-to-water unit to the palm roots, zone by zone.
import * as THREE from "./vendor/three.module.js";
import { allocationStory } from "./allocation-story.mjs";
import { createAllocationUI } from "./allocation-ui.js?v=20261214-judge-fixes";

const $ = (id) => document.getElementById(id);
const host = $("journey-scene");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const { plan, ASSUMED } = window.sabkhaAllocation;
const zones = window.sabkhaZones;
const n0 = (x) => Math.round(x).toLocaleString("en-US");
const n1 = (x) => x.toFixed(1);
const n2 = (x) => x.toFixed(2);

let inputs = window.sabkhaInputs ?? { well: 17.15, target: 3, awg: 0.1, demand: 12500 };
let result = plan(zones, inputs);
let stage = 0;
let zone = 0;
let mode = "farm"; // "farm" = follow one farm, "alloc" = share the water across the 25 shortlisted plots
let playing = false;
let clock = 0; // seconds spent in the current stage
const STAGE_SECONDS = 9;
const TRAVEL_SECONDS = 2.6;

// ---------- captions: plain words first, engineering numbers second ----------
const STAGES = [
  { short: "Air", title: "Water is pulled from the air", text: () => ({
    points: ["Fans draw desert air into the machine.", "The air is cooled until its moisture turns into droplets.", "The clean water is stored for the farm."],
    data: [["Fresh water needed", `${n0(result.fresh)} L/day`], ["GEN-L units", `${Math.ceil(result.fresh / 6000)} at max rating`], ["Energy", `${n0(result.fresh * 0.35)} kWh/day`], ["Water salinity", `${n2(inputs.awg)} dS/m`]] }) },
  { short: "Well", title: "Salty water comes up from the ground", text: () => ({
    points: ["A pump brings water up from the well.", "In this example, we can mix in fresh water to lower the well water’s salt reading.", "Use the sliders above to change the mix."],
    data: [["Well salinity", `${n2(inputs.well)} dS/m`], ["Drawn today", `${n0(result.ground)} L`], ["Share of all water", `${n0(100 * result.ground / inputs.demand)}%`], ["Value type", "Mock reading"]] }) },
  { short: "Blend", title: "The two waters are mixed for one zone", text: (r) => ({
    points: [`This batch is for farm area ${r.id}.`, "The demo gives brighter-looking ground a less salty mix.", "A sensor could check the water’s salt level before it leaves the tank."],
    data: [["Fresh : well", `${n0(r.share * 100)} : ${n0(100 - r.share * 100)}`], ["Mix salinity", `${n2(r.mixEc)} dS/m`], ["Salt index (SI1)", r.si1.toFixed(3)], ["Batch size", `${n0(r.litres)} L`]] }) },
  { short: "Pump", title: "A pump pushes it through a filter", text: () => ({
    points: ["The pump gives the water pressure to travel.", "A filter catches grit that would block the drippers.", "A little pressure is lost passing through it."],
    data: [["Pump outlet", `${n2(ASSUMED.pumpBar)} bar`], ["After filter", `${n2(ASSUMED.pumpBar - ASSUMED.filterLossBar)} bar`], ["Flow", `${n0(result.flowLph)} L/h`], ["Pump power", `${n2(result.pumpKw)} kW`]] }) },
  { short: "Main", title: "It travels down the main pipe", text: (r) => ({
    points: [`The water heads to Zone ${r.id}.`, "Rubbing against the pipe wall costs some pressure.", "Zones farther away lose a bit more."],
    data: [["Pipe run", `${n0(r.mainLengthM)} m`], ["Inside diameter", `${ASSUMED.mainDiameterM * 1000} mm`], ["Friction loss", `${n2(r.mainLossBar)} bar`], ["At zone valve", `${n2(r.valveBar)} bar`]] }) },
  { short: "Valve", title: "Greener zones stay open longer", text: (r) => ({
    points: [`Only area ${r.id}'s valve is open now.`, "In this demo, areas that look greener get a bigger share of the water.", "The farm’s total litres per day stay the same."],
    data: [["Greenness (NDVI)", r.ndvi.toFixed(3)], ["Zone's water", `${n0(r.litres)} L/day`], ["Valve open", `${n0(r.minutes)} min`], ["All six zones", `${n1(result.minutes / 60)} h/day`]] }) },
  { short: "Roots", title: "Drippers water each palm at the roots", text: (r) => ({
    points: ["Small drippers release water slowly next to each palm.", "They give the same flow even if pressure varies a little.", "Slow watering means less is lost to the sun and wind."],
    data: [["Per palm", `${n0(r.perPalm)} L/day`], ["Drippers", `${ASSUMED.drippersPerPalm} x ${ASSUMED.dripperLph} L/h`], ["Dripper pressure", `${n2(r.dripperBar)} bar`], ["Working range", "1.0 to 4.0 bar"]] }) },
  { short: "Farm", title: "Every zone gets its own share", text: () => ({
    points: ["Each area takes a turn, one valve at a time.", "The demo uses plant greenness to choose the amount and soil brightness to choose the mix.", "A farm would use current soil and well tests to set both."],
    data: [["Total water", `${n0(inputs.demand)} L/day`], ["From the air", `${n0(result.fresh)} L`], ["From the well", `${n0(result.ground)} L`], ["Area mapped", "2.16 ha"]] }) },
];

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
host.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a2a22);
scene.fog = new THREE.Fog(0x0a2a22, 48, 95);
const camera = new THREE.PerspectiveCamera(40, 1.5, 0.1, 160);
const hemi = new THREE.HemisphereLight(0xdcefff, 0x6b4a2e, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd7a0, 2.6);
sun.position.set(-10, 22, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 24, bottom: -24, far: 70 });
sun.shadow.bias = -0.0005;
scene.add(sun);

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const steel = mat(0xaabab6, { metalness: 0.7, roughness: 0.3 });
const dark = mat(0x1d3a33, { metalness: 0.35 });
const add = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};
const box = (w, h, d, m, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
const cyl = (rt, rb, h, m, x, y, z, parent, sides = 28) => add(new THREE.CylinderGeometry(rt, rb, h, sides), m, x, y, z, parent);

const groundMaterial = mat(0xc99460, { roughness: 1 });
box(50, 1, 30, groundMaterial, 1, -0.52, 0);

// Air-to-water unit, fresh buffer tank, well, proportioning manifold, blend tank, pump, filter.
box(3.4, 2.6, 2.4, mat(0xeef2ee, { metalness: 0.2, roughness: 0.35 }), -20, 1.35, -7);
for (let i = 0; i < 10; i += 1) box(2.1, 0.07, 0.12, dark, -20.4, 0.55 + i * 0.18, -5.76);
const fans = [-0.8, 0.8].map((dx) => {
  const fan = new THREE.Group();
  fan.position.set(-20 + dx, 2.72, -7);
  for (let i = 0; i < 4; i += 1) box(1.15, 0.05, 0.18, dark, 0, 0, 0, fan).rotation.y = (i * Math.PI) / 4;
  scene.add(fan);
  add(new THREE.TorusGeometry(0.66, 0.07, 10, 40).rotateX(Math.PI / 2), steel, -20 + dx, 2.72, -7);
  return fan;
});
function tank(x, z, radius, color, parent = scene) {
  const liquid = mat(color, { transparent: true, opacity: 0.85, roughness: 0.1 });
  const body = cyl(radius * 0.92, radius * 0.92, 1.9, liquid, x, 1.05, z, parent);
  add(new THREE.CylinderGeometry(radius, radius, 2.7, 48, 1, true), mat(0xffffff, { transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }), x, 1.4, z, parent).castShadow = false;
  [0.08, 1.4, 2.75].forEach((y) => add(new THREE.TorusGeometry(radius, 0.06, 10, 56).rotateX(Math.PI / 2), y > 2 ? mat(0xd8ff6d) : steel, x, y, z, parent));
  liquid.body = body;
  return liquid;
}
tank(-15.5, -7, 1.35, 0x4fdcff);
for (let i = 0; i < 18; i += 1) {
  const a = (i / 18) * Math.PI * 2;
  box(0.42, 0.7, 0.28, mat(i % 2 ? 0xa48d76 : 0x8f7864), -19 + Math.cos(a) * 1.15, 0.35, 4 + Math.sin(a) * 1.15).rotation.y = -a + Math.PI / 2;
}
add(new THREE.CircleGeometry(1.05, 36).rotateX(-Math.PI / 2), mat(0x9a7a35, { roughness: 0.1 }), -19, 0.45, 4);
[[-1.4, -0.7], [1.4, -0.7], [0, 1.5]].forEach(([dx, dz]) => {
  const from = v(-19 + dx, 0, 4 + dz);
  const to = v(-19, 3.2, 4);
  const leg = cyl(0.07, 0.07, from.distanceTo(to), dark, 0, 0, 0);
  leg.position.copy(from).add(to).multiplyScalar(0.5);
  leg.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize());
});
const blendLiquid = tank(-11, -1, 1.55, 0x4fdcff);
box(1.2, 0.8, 0.9, mat(0xc9622f, { metalness: 0.4 }), -7.8, 0.42, -1);
const impeller = cyl(0.42, 0.42, 0.3, steel, -7.8, 1.05, -1);
box(0.5, 0.08, 0.1, dark, 0, 0.18, 0, impeller);
cyl(0.55, 0.55, 1.7, mat(0x2f6f8f, { metalness: 0.5, roughness: 0.35 }), -5.8, 0.95, -1);
cyl(0.62, 0.62, 0.18, dark, -5.8, 1.85, -1);
const gauges = [[-7.1, 1.25], [-4.9, 1.25]].map(([x, y]) => {
  cyl(0.06, 0.06, 0.55, steel, x, y - 0.35, -1);
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 28).rotateX(Math.PI / 2), mat(0xf4f6f2), x, y, -1);
  const needle = new THREE.Group();
  needle.position.set(x, y, -0.92);
  box(0.035, 0.22, 0.02, mat(0xd23b2a), 0, 0.1, 0, needle);
  scene.add(needle);
  return needle;
});

// ---------- six zones laid out like the six satellite cells ----------
const CELL = 7;
const zonePosition = (z) => v(-1 + z.col * CELL + 1.5, 0, (z.row - 1) * CELL);
const leaf = new THREE.ConeGeometry(0.13, 1.05, 4).rotateZ(-Math.PI / 2).translate(0.5, 0, 0).scale(1, 0.3, 0.6);
const ndviRange = [Math.min(...zones.map((z) => z.ndvi)), Math.max(...zones.map((z) => z.ndvi))];

function sprite(x, y, z, width = 3.4) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const object = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, toneMapped: false }));
  object.position.set(x, y, z);
  object.scale.set(width, width * 0.3125, 1);
  scene.add(object);
  // Long labels shrink to stay inside the badge.
  const fitText = (text, weight, size, y) => {
    text = window.sabkhaLocale.text(text);
    let px = size;
    context.font = `${weight} ${px}px Helvetica, Arial, sans-serif`;
    while (px > 24 && context.measureText(text).width > 468) {
      px -= 2;
      context.font = `${weight} ${px}px Helvetica, Arial, sans-serif`;
    }
    context.fillText(text, 256, y);
  };
  let last;
  const update = (title, detail, hot = false) => {
    last = [title, detail, hot];
    context.direction = document.documentElement.dir;
    context.clearRect(0, 0, 512, 160);
    context.fillStyle = hot ? "#d8ff6d" : "rgba(6,30,24,0.88)";
    context.beginPath();
    context.roundRect(4, 4, 504, 152, 34);
    context.fill();
    context.textAlign = "center";
    context.fillStyle = hot ? "#082b22" : "#ffffff";
    fitText(title, 800, 52, 68);
    context.fillStyle = hot ? "#082b22" : "#d8ff6d";
    fitText(detail, 700, 42, 128);
    texture.needsUpdate = true;
  };
  window.addEventListener("sabkha:language", () => { if (last) update(...last); });
  update.object = object;
  return update;
}
const staticTags = {
  air: sprite(-20, 4.4, -7), well: sprite(-19, 4.5, 4), tank: sprite(-11, 4.4, -1), pump: sprite(-6.4, 3.3, -1, 3),
};
const farmTagText = () => {
  staticTags.air("Air-to-water", "freshwater");
  staticTags.well("Well", "salty groundwater");
  staticTags.tank("Blend tank", "mixed per zone");
  staticTags.pump("Pump + filter", "pressure");
};
farmTagText();

const zoneStart = scene.children.length;
const patches = [];
const fields = zones.map((z) => {
  const centre = zonePosition(z);
  // Ground tint shows greenness: pale tan (low NDVI) to deep green (high NDVI).
  const t = (z.ndvi - ndviRange[0]) / (ndviRange[1] - ndviRange[0]);
  box(CELL - 0.35, 0.1, CELL - 0.35, mat(new THREE.Color(0xb98d55).lerp(new THREE.Color(0x4f7d3a), t)), centre.x, 0.05, centre.z);
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL - 0.3, 0.14, CELL - 0.3)), new THREE.LineBasicMaterial({ color: 0x6f8f84 }));
  outline.position.set(centre.x, 0.08, centre.z);
  scene.add(outline);
  const drippers = [];
  for (let r = 0; r < 3; r += 1) {
    const lineZ = centre.z - 2 + r * 2;
    box(CELL - 1, 0.07, 0.07, dark, centre.x, 0.16, lineZ);
    for (let c = 0; c < 3; c += 1) {
      const x = centre.x - 2 + c * 2;
      const palmZ = lineZ - 0.45;
      cyl(0.09, 0.15, 1.4, mat(0x765033), x, 0.8, palmZ, scene, 8);
      for (let k = 0; k < 8; k += 1) {
        const frond = add(leaf, mat(k % 2 ? 0x2f8a45 : 0x3f9c4d), x, 1.5, palmZ);
        frond.rotation.set(0, (k / 8) * Math.PI * 2, -0.18, "YXZ");
      }
      const patch = add(new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2), mat(0x4a2f1c, { transparent: true, opacity: 0.85 }), x, 0.115, lineZ - 0.15);
      patch.castShadow = false;
      patches.push({ patch, zone: z.id - 1 });
      drippers.push(v(x, 0.45, lineZ));
    }
  }
  const label = sprite(centre.x, 3, centre.z - 0.4, 3.6);
  return { centre, outline, drippers, label, tag: scene.children[scene.children.length - 1] };
});

// ---------- pipes and the travelling water ----------
const pipeMaterial = mat(0xe6f1ee, { transparent: true, opacity: 0.3, metalness: 0.4, roughness: 0.15, depthWrite: false });
function pathThrough(points) {
  const path = new THREE.CurvePath();
  for (let i = 1; i < points.length; i += 1) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
  return path;
}
function tube(points, radius = 0.17, parent = scene) {
  const path = pathThrough(points);
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const part = add(new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), 14, 1, true), pipeMaterial, 0, 0, 0, parent);
    part.position.copy(from).add(to).multiplyScalar(0.5);
    part.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize());
    part.castShadow = false;
    add(new THREE.SphereGeometry(radius * 1.12, 14, 10), steel, to.x, to.y, to.z, parent);
  }
  return path;
}
const farmOnly = scene.children.slice(zoneStart);
const legs = {
  air: tube([v(-18.3, 0.8, -7), v(-16.8, 0.8, -7)]),
  fresh: tube([v(-14.1, 0.8, -7), v(-11, 0.8, -7), v(-11, 3.1, -7), v(-11, 3.1, -1.6), v(-11, 2.3, -1.6)]),
  well: tube([v(-19, 0.6, 4), v(-19, 3.6, 4), v(-12.4, 3.6, 4), v(-12.4, 3.6, -0.4), v(-11.4, 2.3, -0.4)]),
  pump: tube([v(-9.5, 0.55, -1), v(-5.8, 0.55, -1), v(-4.2, 0.55, -1)]),
};
const pipesStart = scene.children.length;
const HEADER_X = -2.6;
tube([v(-4.2, 0.55, -1), v(HEADER_X, 0.55, -1)]);
tube([v(HEADER_X, 0.55, -10.2), v(HEADER_X, 0.55, 10.2)]);
const branches = zones.map((z, i) => {
  const { centre } = fields[i];
  const laneZ = centre.z + CELL / 2 - 0.25 - z.col * 0.2;
  const points = [v(HEADER_X, 0.55, -1), v(HEADER_X, 0.55, laneZ), v(centre.x - 3, 0.55, laneZ), v(centre.x - 3, 0.3, centre.z + 2), v(centre.x + 2.6, 0.3, centre.z + 2)];
  tube(points.slice(1), 0.11);
  const valve = new THREE.Group();
  valve.position.set(centre.x - 3, 0.95, laneZ);
  const handle = add(new THREE.TorusGeometry(0.28, 0.055, 8, 28).rotateX(Math.PI / 2), mat(0xc9622f), 0, 0, 0, valve);
  box(0.56, 0.04, 0.05, handle.material, 0, 0, 0, valve);
  cyl(0.05, 0.05, 0.4, steel, 0, -0.2, 0, valve);
  scene.add(valve);
  return { path: pathThrough(points), valve, position: valve.position };
});

farmOnly.push(...scene.children.slice(pipesStart));
const fresh = new THREE.Color(0x4fdcff);
const brine = new THREE.Color(0xe0ac3a);
const bead = new THREE.SphereGeometry(0.13, 10, 8);
function stream(count) {
  const mesh = new THREE.InstancedMesh(bead, new THREE.MeshBasicMaterial({ color: fresh, toneMapped: false }), count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
const streams = { air: stream(8), fresh: stream(40), well: stream(40), pump: stream(24), branch: stream(80), drip: stream(27) };
const head = add(new THREE.SphereGeometry(0.34, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
const halo = add(new THREE.SphereGeometry(0.62, 20, 16), new THREE.MeshBasicMaterial({ color: fresh, transparent: true, opacity: 0.35, depthWrite: false }));
head.castShadow = halo.castShadow = false;
const vapourSeeds = Array.from({ length: 160 }, (_, i) => [(i * 0.618) % 1, ((i * 0.377) % 1) - 0.5, ((i * 0.791) % 1) - 0.5]);
const vapour = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(480), 3)),
  new THREE.PointsMaterial({ color: 0xbdf3ff, size: 0.14, transparent: true, opacity: 0.8, depthWrite: false }));
vapour.frustumCulled = false;
scene.add(vapour);


// ---------- allocation mode: 25 shortlisted plots, moving arrows, labels that follow the calculation ----------
const alloc = { ui: null, story: null, tiles: [], index: new Map(), shown: 0 };
const allocGroup = new THREE.Group();
allocGroup.visible = false;
scene.add(allocGroup);
const allocTags = {
  supply: sprite(-15.5, 4.5, -7), fresh: sprite(-11, 3.7, -5.2, 3), plot: sprite(0, 4, 0, 3.8), field: sprite(10.5, 3.6, -10.6, 4.2),
};
Object.values(allocTags).forEach((tag) => { tag.object.visible = false; });
const wxTags = {
  roof: sprite(-8, 4.3, 7.5, 3.6), rainTank: sprite(-3.6, 4.2, 7.5, 3.2), pool: sprite(0, 3, 0, 3.8), overflow: sprite(-1.4, 2, 7.5, 2.8),
  intake: sprite(-18.4, 0.6, -1.6, 3.2), rainIn: sprite(-9.5, 2.6, 4.2, 3),
};
Object.values(wxTags).forEach((tag) => { tag.object.visible = false; });
const allTags = [...Object.values(staticTags), ...Object.values(allocTags), ...Object.values(wxTags)];
allTags.forEach((tag) => { tag.object.userData.w = tag.object.scale.x; });
const sizeTags = (k) => allTags.forEach(({ object }) => object.scale.set(object.userData.w * k, object.userData.w * k * 0.3125, 1));
const arrowGeometry = new THREE.ConeGeometry(0.24, 0.66, 10);
function arrowSet(count, color) {
  const mesh = new THREE.InstancedMesh(arrowGeometry, new THREE.MeshBasicMaterial({ color, toneMapped: false }), count);
  mesh.frustumCulled = false;
  mesh.count = 0;
  allocGroup.add(mesh);
  return mesh;
}
const arrowsGen = arrowSet(10, 0x4fdcff);
const arrowsShare = arrowSet(25 * 4, 0x4fdcff);
const arrowsPick = arrowSet(12, 0xd8ff6d);
const arrowsFresh = arrowSet(16, 0x4fdcff);
const arrowsWell = arrowSet(16, 0xe0ac3a);
const arrowsMix = arrowSet(22, 0xffffff);
const arrowsRoof = arrowSet(12, 0x4aa8ff);
const arrowsRain = arrowSet(18, 0x4aa8ff);
const arrowsRunoff = arrowSet(7, 0xe6ad72);
const genPath = pathThrough([v(-18.7, 2.3, -7), v(-16.9, 2.3, -7)]);
const upAxis = v(0, 1, 0);
const heading = v(0, 0, 0);

// ---------- weather scene: shed roof, gutter, rain tank, a separate pooling area, droplets ----------
const wxGroup = new THREE.Group();
wxGroup.visible = false;
scene.add(wxGroup);
const rainBlue = mat(0x5aa8ff, { transparent: true, opacity: 0.85, roughness: 0.1 });
const roofGroup = new THREE.Group();
wxGroup.add(roofGroup);
for (const [x, z] of [[-10.8, 6.3], [-10.8, 8.7], [-5.2, 6.3], [-5.2, 8.7]]) cyl(0.09, 0.09, x < -8 ? 2.8 : 1.9, steel, x, x < -8 ? 1.4 : 0.95, z, roofGroup, 8);
const roofSlope = Math.atan2(2.6 - 1.9, 5.6);
const roofPanel = box(5.9, 0.12, 3.1, mat(0xc7d3cf, { metalness: 0.5, roughness: 0.35 }), -8, 2.3, 7.5, roofGroup);
roofPanel.rotation.z = -roofSlope;
box(0.2, 0.2, 3.2, steel, -5.0, 1.88, 7.5, roofGroup);
const rainTankLiquid = tank(-3.6, 7.5, 1.1, 0x5aa8ff, wxGroup);
const rainPaths = {
  roof: pathThrough([v(-10.2, 2.55, 7.5), v(-5.2, 1.98, 7.5), v(-4.4, 1.9, 7.5), v(-3.6, 1.9, 7.5)]),
  out: tube([v(-3.6, 0.6, 6.4), v(-3.6, 0.6, 4.2), v(-9.5, 0.6, 4.2), v(-9.5, 0.6, -1)], 0.15, wxGroup),
};
const dropGeometry = new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.6, 1);
const rainSeeds = Array.from({ length: 260 }, (_, i) => [((i * 0.618) % 1), ((i * 0.377) % 1), ((i * 0.791) % 1)]);
const rainDrops = new THREE.InstancedMesh(dropGeometry, new THREE.MeshBasicMaterial({ color: 0x9ad2ff, transparent: true, opacity: 0.55, toneMapped: false }), rainSeeds.length);
rainDrops.frustumCulled = false;
rainDrops.visible = false;
scene.add(rainDrops);
const intakeSeeds = Array.from({ length: 28 }, (_, i) => [((i * 0.618) % 1), ((i * 0.377) % 1) - 0.5, ((i * 0.791) % 1) - 0.5]);
const intakeDrops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe6fbff, toneMapped: false }), intakeSeeds.length);
intakeDrops.frustumCulled = false;
intakeDrops.visible = false;
scene.add(intakeDrops);
const overflowDrops = new THREE.InstancedMesh(dropGeometry, new THREE.MeshBasicMaterial({ color: 0x9ad2ff, toneMapped: false }), 10);
overflowDrops.frustumCulled = false;
overflowDrops.visible = false;
scene.add(overflowDrops);
// The pooled area is separate from the tank: field runoff never goes in the clean-water route.
const pool = new THREE.Group();
const poolDisc = add(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a8be0, transparent: true, opacity: 0.8, roughness: 0.05, metalness: 0.2 }), 0, 0.17, 0, pool);
poolDisc.castShadow = false;
const ripples = [0, 1].map(() => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
  ring.position.y = 0.19;
  pool.add(ring);
  return ring;
});
const holdMark = new THREE.Group();
for (const turn of [Math.PI / 4, -Math.PI / 4]) box(0.14, 1.1, 0.14, new THREE.MeshBasicMaterial({ color: 0xff6a4d, toneMapped: false }), 0, 0.9, 0, holdMark).rotation.z = turn;
pool.add(holdMark);
const runoff = new THREE.Group();
const buffer = new THREE.Group();
runoff.add(arrowsRunoff, buffer);
for (let i = 0; i < 9; i += 1) {
  box(0.19, 0.28 + (i % 3) * 0.08, 0.26, mat(0x456b33), 2.1, 0.22, -0.9 + i * 0.33, buffer);
}
const runoffPath = new THREE.LineCurve3(v(0.45, 0.3, 0.15), v(3.5, 0.29, 1.35));
const bufferPath = new THREE.LineCurve3(v(0.45, 0.3, 0.15), v(2.04, 0.29, 0.85));
runoff.visible = false;
pool.add(runoff);
pool.visible = false;
wxGroup.add(pool);

// Each scenario recolours the sky, ground and light so the mode is clear before reading a word.
const THEMES = {
  farm: { sky: 0x0a2a22, ground: 0xc99460, sun: 0xffd7a0, sunI: 2.6, hemi: 0xdcefff, hemiI: 1.5, vapour: [0.8, 0.14, 0xbdf3ff] },
  dry: { sky: 0x2b2113, ground: 0xd29a55, sun: 0xffb866, sunI: 3.2, hemi: 0xffe2b8, hemiI: 1.3, vapour: [0.3, 0.12, 0xf3d9ae] },
  humid: { sky: 0x0d3b40, ground: 0xb4a07c, sun: 0xfff0cf, sunI: 2.1, hemi: 0xdff8ff, hemiI: 1.8, vapour: [0.95, 0.2, 0xe6fbff] },
  rain: { sky: 0x14355a, ground: 0x7d6f5c, sun: 0xb9d6ff, sunI: 1.3, hemi: 0xbcd8f5, hemiI: 1.5, vapour: [0.5, 0.14, 0xcfe8ff] },
};
let themeName = "";
function applyTheme(name) {
  if (name === themeName) return;
  themeName = name;
  const t = THEMES[name];
  scene.background.set(t.sky);
  scene.fog.color.set(t.sky);
  groundMaterial.color.set(t.ground);
  sun.color.set(t.sun);
  sun.intensity = t.sunI;
  hemi.color.set(t.hemi);
  hemi.intensity = t.hemiI;
  vapour.material.opacity = t.vapour[0];
  vapour.material.size = t.vapour[1];
  vapour.material.color.set(t.vapour[2]);
}

const TILE = 3.2;
const PITCH = 3.7;
const tilePosition = (i) => v(2.4 + (i % 5) * PITCH, 0, -7.4 + Math.floor(i / 5) * PITCH);
const statusColour = { "Target reached": 0x5aa860, "Already at target": 0x6f9d8a, "Partial supply": 0xd2a63c, "No supply": 0xb8553a, "Unreachable target": 0x8a4a6a };
const selectRing = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE + 0.3, 0.3, TILE + 0.3)), new THREE.LineBasicMaterial({ color: 0xd8ff6d }));
const pickedPalms = new THREE.Group();
const gaugeMix = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1, 0.6), new THREE.MeshBasicMaterial({ color: 0xe0613a, toneMapped: false }));
const gaugeTarget = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false }));
const gauge = new THREE.Group();
const mixLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
const supplyLines = new THREE.Group();
const supplyPaths = [];
const mixPaths = [];
const tileMeshes = [];

function buildField(rows) {
  rows.forEach((row, i) => {
    const p = tilePosition(i);
    const base = add(new THREE.BoxGeometry(TILE, 0.14, TILE), mat(0xb98d55), p.x, 0.07, p.z, allocGroup);
    base.userData.plot = row.id;
    tileMeshes.push(base);
    const fill = add(new THREE.BoxGeometry(0.5, 1, 0.5), mat(0x4fdcff, { emissive: 0x1a6f86 }), p.x - 1.2, 0.2, p.z + 1.2, allocGroup);
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.56, 2.4, 0.56)), new THREE.LineBasicMaterial({ color: 0xe9f4ef, transparent: true, opacity: 0.7 }));
    ghost.position.set(p.x - 1.2, 1.4, p.z + 1.2);
    allocGroup.add(ghost);
    alloc.tiles.push({ base, fill, id: row.id });
    alloc.index.set(row.id, i);
    // Supply arrows run from the shared supply tank to the plot; mix arrows run from the blend tank.
    const supply = pathThrough([v(-14.1, 0.9, -7), v(-12.8, 0.9, -8.8), v(-1.2, 0.9, -8.8), v(-1.2, 0.9, p.z), v(p.x - 1.9, 0.9, p.z)]);
    supplyPaths.push(supply);
    mixPaths.push(pathThrough([v(-9.5, 0.55, -1), v(-5.8, 0.55, -1), v(-4.2, 0.55, -1), v(-0.4, 0.55, -1), v(-0.4, 0.55, p.z), v(p.x - 1.7, 0.55, p.z)]));
    supplyLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(supply.getPoints(64)), new THREE.LineBasicMaterial({ color: 0x78a89a, transparent: true, opacity: 0.45 })));
  });
  allocGroup.add(supplyLines, selectRing, pickedPalms, gauge, mixLine);
  for (const dz of [-0.8, 0.8]) {
    const palm = new THREE.Group();
    cyl(0.1, 0.16, 1.5, mat(0x765033), 0, 0.75, 0, palm, 8);
    for (let k = 0; k < 8; k += 1) {
      const frond = add(leaf, mat(k % 2 ? 0x2f8a45 : 0x3f9c4d), 0, 1.55, 0, palm);
      frond.rotation.set(0, (k / 8) * Math.PI * 2, -0.18, "YXZ");
    }
    palm.position.set(1.0, 0.14, dz);
    pickedPalms.add(palm);
  }
  gaugeMix.position.x = -0.35;
  gaugeTarget.position.x = 0.35;
  gauge.add(gaugeMix, gaugeTarget);
}

function arrowFlow(mesh, path, count, time, speed, scale = 1) {
  for (let i = 0; i < count; i += 1) {
    const t = (i / count + time * speed) % 1;
    path.getPointAt(t, dummy.position);
    path.getTangentAt(t, heading);
    dummy.quaternion.setFromUnitVectors(upAxis, heading);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  dummy.quaternion.identity();
  dummy.scale.setScalar(1);
}
const arrowsOff = (...meshes) => meshes.forEach((mesh) => { mesh.count = 0; mesh.visible = false; });
const plotAt = () => tilePosition(alloc.index.get(alloc.story.row.id) ?? 0);
const ALLOC_VIEWS = {
  gen: () => [v(-17.6, 8, 4), v(-17.4, 1.6, -7)],
  share: () => [v(0.5, 30, 17), v(0.5, 0, -2.4)],
  mix: () => [v(-10.5, 17, 15), v(-10.5, 0.5, -2.5)],
  check: () => { const p = plotAt(); return [p.clone().add(v(-3.6, 7.5, 9)), p.clone().add(v(0, 1.2, 0))]; },
  roof: () => [v(-1, 11, 21), v(-7, 1.2, 6.5)],
  store: () => [v(-2, 16, 21), v(-7.2, 0.6, 3.4)],
  pool: () => { const p = plotAt(); return [p.clone().add(v(-3.4, 8, 10)), p.clone().add(v(-0.3, 0.2, -0.6))]; },
};

// Camera position and look-at for each stage; zone-dependent ones are functions.
const VIEWS = [
  () => [v(-20, 6.5, 4), v(-18.6, 1.4, -6.6)],
  () => [v(-19.5, 8, 15), v(-16.5, 1.6, 2.5)],
  () => [v(-10, 8, 10), v(-11, 1.5, -1.6)],
  () => [v(-6, 5, 8), v(-6.4, 1, -1)],
  (f) => [v(f.centre.x * 0.4 - 4, 15, 17), v((HEADER_X + f.centre.x) / 2 - 1, 0, f.centre.z / 2)],
  (f, b) => [b.position.clone().add(v(-1, 6, 7.5)), b.position.clone().add(v(1.6, -0.4, -1.2))],
  (f) => [f.centre.clone().add(v(1.5, 5.5, 8)), f.centre.clone().add(v(0, 0.4, 0))],
  () => [v(6, 31, 24), v(2.5, 0, 0)],
];
const ROUTE = ["air", "well", "fresh", "pump", "branch", "branch", null, null];

// ---------- panel ----------
const panel = { step: $("journey-step"), title: $("journey-title"), points: $("journey-points"), data: $("journey-data"), table: $("journey-rows"), play: $("journey-play") };
let navKey = "";
const shorts = () => (mode === "alloc" ? (alloc.story?.steps ?? []).map((item) => item.short) : STAGES.map((item) => item.short));
const stepCount = () => (mode === "alloc" ? (alloc.story?.keys.length ?? 4) : STAGES.length);
function buildNav() {
  $("journey-stages").replaceChildren(...shorts().map((name, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${i + 1} ${name}`;
    button.addEventListener("click", () => go(i, zone));
    return button;
  }));
}
buildNav();
const live = $("alloc-live");

function render() {
  if (mode === "alloc") return renderAlloc();
  const row = result.rows[zone];
  const content = STAGES[stage].text(row);
  panel.step.textContent = `Step ${stage + 1} of ${STAGES.length} · Zone ${row.id}`;
  panel.title.textContent = STAGES[stage].title;
  panel.points.replaceChildren(...content.points.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
  panel.data.replaceChildren(...content.data.map(([name, value]) => {
    const wrap = document.createElement("div");
    wrap.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
    return wrap;
  }));
  [...$("journey-stages").children].forEach((button, i) => button.setAttribute("aria-current", String(i === stage)));
  panel.table.replaceChildren(...result.rows.map((r, i) => {
    const tr = document.createElement("tr");
    tr.setAttribute("aria-selected", String(i === zone));
    const cells = [`Zone ${r.id}`, r.ndvi.toFixed(3), r.si1.toFixed(3), n0(r.litres), `${n0(r.share * 100)}%`, n2(r.mixEc), n0(r.minutes), n2(r.dripperBar)];
    tr.append(...cells.map((text) => Object.assign(document.createElement("td"), { textContent: text })));
    tr.tabIndex = 0;
    const pick = () => go(stage < 2 || stage === 7 ? 2 : stage, i);
    tr.addEventListener("click", pick);
    tr.addEventListener("keydown", (event) => { if (event.key === "Enter") pick(); });
    return tr;
  }));
  fields.forEach((field, i) => {
    const r = result.rows[i];
    const active = i === zone && stage >= 2 && stage < 7;
    field.label(`Zone ${r.id} · ${n0(r.litres)} L`, `${n0(r.share * 100)}% fresh · ${n0(r.minutes)} min`, active);
    // Close-up steps show only the zone being watered.
    field.tag.visible = i === zone || (stage !== 5 && stage !== 6);
    field.outline.material.color.set(active ? 0xd8ff6d : 0x6f8f84);
  });
  blendLiquid.color.copy(brine).lerp(fresh, row.share);
}

function fillPanel(title, points, data) {
  panel.title.textContent = title;
  panel.points.replaceChildren(...points.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
  panel.data.replaceChildren(...data.map(([name, value]) => {
    const wrap = document.createElement("div");
    wrap.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
    return wrap;
  }));
}

// Everything the visitor reads in allocation mode comes from weatherStory(), which reads the optimizer's plan
// and the rain-tank ledger. The step keys differ per scenario: rain has five steps, the others four.
function renderAlloc() {
  const state = alloc.ui.state();
  alloc.story = state.story;
  const { row, steps, labels, outcome, keys } = alloc.story;
  if (navKey !== alloc.story.mode) {
    navKey = alloc.story.mode;
    stage = 0;
    clock = 0;
    buildNav();
  }
  const key = keys[stage];
  const weatherMode = alloc.story.mode;
  const showBlend = key === "mix" || (weatherMode === "rain" && key === "check");
  applyTheme(weatherMode);
  panel.step.textContent = `Step ${stage + 1} of ${keys.length} · Plot ${row.id}`;
  fillPanel(steps[stage].title, steps[stage].points, steps[stage].data);
  [...$("journey-stages").children].forEach((button, i) => button.setAttribute("aria-current", String(i === stage)));
  live.parentElement.hidden = key !== "gen";

  const at = tilePosition(alloc.index.get(row.id) ?? 0);
  allocTags.plot.object.position.set(at.x, 3.6, at.z);
  const early = key === "gen" || key === "share";
  staticTags.air(...(labels.standby && key === "gen" ? [labels.machines[0], "on standby"] : labels.machines), key === "gen");
  live.textContent = `${Math.round(alloc.shown).toLocaleString("en-US")} L/day`;
  allocTags.supply(labels.supply[0], live.textContent, early);
  allocTags.field("25 shortlisted plots", "ranked 1 to 25 by priority", key === "share");
  allocTags.plot(...(key === "check" ? labels.check : labels.plot), key === "share" || key === "check" || key === "pool");
  allocTags.fresh(...labels.fresh, showBlend);
  staticTags.well(...labels.well, showBlend);
  staticTags.tank(...labels.tank, showBlend);
  staticTags.pump(...labels.crops, false);
  wxTags.roof(...labels.roof, key === "roof");
  wxTags.rainTank(...labels.rainTank, key === "store");
  wxTags.overflow(...labels.overflow, false);
  wxTags.pool(...labels.pool, key === "pool");
  wxTags.intake(...labels.intake, false);
  wxTags.rainIn(...labels.rainIn, false);
  allocTags.field.object.visible = key === "share";
  allocTags.fresh.object.visible = showBlend;
  allocTags.plot.object.visible = key === "share" || key === "mix" || key === "check";
  allocTags.supply.object.visible = key === "gen" || key === "share" || key === "mix";
  staticTags.well.object.visible = showBlend;
  staticTags.tank.object.visible = showBlend;
  staticTags.pump.object.visible = key === "mix" || key === "check";
  staticTags.air.object.visible = early;
  wxTags.roof.object.visible = key === "roof";
  wxTags.rainTank.object.visible = key === "store";
  wxTags.pool.object.position.set(at.x - 0.5, 2.6, at.z - 0.8);
  wxTags.overflow.object.visible = (key === "roof" || key === "store") && alloc.story.labels.overflow[1] !== "0 L";
  wxTags.pool.object.visible = key === "pool" || (key === "check" && weatherMode === "rain");
  wxTags.intake.object.visible = weatherMode === "humid" && key === "gen";
  wxTags.rainIn.object.visible = (key === "store" || showBlend) && row.rain > 0;
  allocTags.plot.object.userData.w = key === "share" ? 6.2 : key === "check" ? 3.4 : 4.2;
  allocTags.field.object.userData.w = 5.4;

  alloc.tiles.forEach((tile, i) => {
    const r = state.plan.rows[i];
    tile.base.material.color.set(statusColour[r.status] ?? 0xb98d55);
    const covered = r.fullRequired > 0 ? Math.min(1, (r.given + r.rain) / r.fullRequired) : 1;
    tile.fill.scale.y = Math.max(0.04, 2.4 * covered);
    tile.fill.position.y = 0.14 + tile.fill.scale.y / 2;
  });
  selectRing.position.set(at.x, 0.18, at.z);
  pickedPalms.position.set(at.x, 0, at.z);
  gauge.position.set(at.x, 0.14, at.z);
  const scale = 4.5 / Math.max(row.wellEcw, row.mixedEcw, row.targetEcw);
  gaugeMix.scale.y = Math.max(0.05, row.mixedEcw * scale);
  gaugeMix.position.y = gaugeMix.scale.y / 2;
  gaugeTarget.scale.y = Math.max(0.05, row.targetEcw * scale);
  gaugeTarget.position.y = gaugeTarget.scale.y / 2;
  gaugeMix.material.color.set(outcome.ok ? 0x5ee08a : 0xe0613a);
  gauge.visible = key === "check";
  supplyLines.visible = key === "share";
  mixLine.visible = key === "mix" || key === "check" || key === "pool";
  mixLine.geometry.setFromPoints(mixPaths[alloc.index.get(row.id) ?? 0].getPoints(64));
  blendLiquid.color.copy(brine).lerp(fresh, (row.given + row.rain) / row.demand);

  // Weather objects: the shed, rain tank and pooling area belong to the rain scenario (dry shows leftover stored rain).
  const wx = state.result;
  const showShed = weatherMode === "rain" || (weatherMode === "dry" && wx.ledger.endL + wx.sources.rain > 0);
  wxGroup.visible = showShed;
  roofGroup.visible = weatherMode === "rain";
  const capacity = Math.max(1, wx.weather.tankFreeL, wx.ledger.endL);
  const level = Math.min(1, wx.ledger.endL / capacity);
  rainTankLiquid.body.scale.y = Math.max(0.02, level);
  rainTankLiquid.body.position.y = 0.1 + 0.95 * Math.max(0.02, level);
  pool.visible = weatherMode === "rain" && wx.weather.poolPct > 0;
  holdMark.visible = wx.areaStandby;
  runoff.visible = pool.visible && key === "pool" && wx.weather.rainMm > 0;
  buffer.visible = wx.weather.runoffProtection;
  const radius = 0.35 + 1.05 * Math.sqrt(wx.weather.poolPct / 90);
  poolDisc.scale.setScalar(radius);
  poolDisc.material.color.set(wx.weather.hold ? 0x6aa9d8 : 0x3a8be0);
  pool.position.set(at.x - 0.5, 0, at.z - 0.8);
  pool.userData.radius = radius;
  rainDrops.visible = weatherMode === "rain";
  intakeDrops.visible = weatherMode === "humid";
}

function go(nextStage, nextZone) {
  stage = nextStage;
  zone = nextZone;
  clock = 0;
  render();
}

// Autoplay follows one zone from start to finish (about 70 s). Pick another zone in the table.
function advance(direction) {
  let next = stage + direction;
  if (next >= stepCount()) next = 0;
  if (next < 0) next = 0;
  go(next, zone);
}

function setPlaying(value) {
  playing = value;
  panel.play.textContent = value ? "Pause" : "Play";
}
panel.play.addEventListener("click", () => setPlaying(!playing));
$("journey-next").addEventListener("click", () => advance(1));
$("journey-back").addEventListener("click", () => advance(-1));
window.addEventListener("sabkha:blend", (event) => {
  inputs = event.detail;
  result = plan(zones, inputs);
  render();
});

// ---------- animation ----------
const dummy = new THREE.Object3D();
function flow(mesh, path, count, time, speed, color) {
  mesh.material.color.copy(color);
  for (let i = 0; i < count; i += 1) {
    path.getPointAt((i / count + time * speed) % 1, dummy.position);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

const look = v(0, 0, 0);
const [firstPosition, firstLook] = VIEWS[0]();
camera.position.copy(firstPosition);
look.copy(firstLook);

function frameAlloc(time, delta) {
  const state = alloc.ui.state();
  const { row, keys, mode: weatherMode } = alloc.story;
  const key = keys[stage];
  const wx = state.result;
  const { summary } = state.plan;
  const [position, target] = ALLOC_VIEWS[key]();
  // Wide scenes need a little more room on a portrait screen so both ends stay in frame.
  const wide = key === "share" || key === "mix" || key === "store" || key === "roof";
  const pull = Math.max(1, 1.35 / camera.aspect) * (wide && camera.aspect < 1 ? 1.15 : 1);
  position.sub(target).multiplyScalar(pull).add(target);
  const ease = calm ? 1 : 1 - Math.exp(-delta * 2.4);
  camera.position.lerp(position, ease);
  look.lerp(target, ease);
  camera.lookAt(look);
  sizeTags(Math.min(pull, 1.25)); // keep labels readable when the camera pulls back on a phone

  // The supply number counts up or down to the new total whenever the fleet changes.
  const goal = summary.available;
  const next = calm || Math.abs(goal - alloc.shown) < 1 ? goal : alloc.shown + (goal - alloc.shown) * Math.min(1, delta * 5);
  if (Math.round(next) !== Math.round(alloc.shown)) {
    alloc.shown = next;
    const text = `${Math.round(next).toLocaleString("en-US")} L/day`;
    live.textContent = text;
    if (key === "gen" || key === "share") allocTags.supply(alloc.story.labels.supply[0], text, true);
  }
  alloc.shown = next;

  const index = alloc.index.get(row.id) ?? 0;
  const litresPerDay = row.given + row.rain;
  const mix = brine.clone().lerp(fresh, row.demand > 0 ? litresPerDay / row.demand : 0);
  arrowsMix.material.color.copy(mix);
  streams.air.count = streams.fresh.count = streams.well.count = streams.pump.count = streams.branch.count = streams.drip.count = 0;
  head.visible = halo.visible = false;
  // A calm visitor gets a steady picture: flows stay drawn but time does not run.
  const t = calm ? 2.5 : time;

  // Ma Hawa: machines into the shared supply. Zero output stops the arrows.
  const gen = summary.available > 0 ? Math.min(10, Math.ceil(Math.sqrt(summary.available) / 18)) : 0;
  if (key === "gen" || key === "share") arrowFlow(arrowsGen, genPath, gen, t, 0.45, key === "gen" ? 1.15 : 0.8); else arrowsOff(arrowsGen);

  // Share: arrows from the shared supply to each plot. More arrows mean more litres.
  if (key === "share") {
    const most = Math.max(1, ...state.plan.rows.map((r) => r.given));
    let used = 0;
    state.plan.rows.forEach((r, i) => {
      if (i === index) return;
      const count = r.given > 0 ? 1 + Math.round((3 * r.given) / most) : 0;
      for (let k = 0; k < count && used < 100; k += 1, used += 1) {
        const f = (k / count + t * 0.12 + i * 0.07) % 1;
        supplyPaths[i].getPointAt(f, dummy.position);
        supplyPaths[i].getTangentAt(f, heading);
        dummy.quaternion.setFromUnitVectors(upAxis, heading);
        dummy.scale.setScalar(0.7);
        dummy.updateMatrix();
        arrowsShare.setMatrixAt(used, dummy.matrix);
      }
    });
    dummy.quaternion.identity();
    dummy.scale.setScalar(1);
    arrowsShare.count = used;
    arrowsShare.visible = used > 0;
    arrowsShare.instanceMatrix.needsUpdate = true;
    arrowFlow(arrowsPick, supplyPaths[index], row.given > 0 ? 3 + Math.round((6 * row.given) / most) : 0, t, 0.12, 1.3);
  } else arrowsOff(arrowsShare, arrowsPick);

  // Mix: Ma Hawa, stored rain and well water meet in the blend tank; the blend then runs on to the crops.
  const fraction = (litres) => (litres > 0 && row.demand > 0 ? Math.max(3, Math.round((14 * litres) / row.demand)) : 0);
  const showBlend = key === "mix" || (weatherMode === "rain" && key === "check");
  if (showBlend) {
    arrowFlow(arrowsFresh, legs.fresh, fraction(row.given), t, 0.13, 1);
    arrowFlow(arrowsWell, legs.well, fraction(row.groundwater), t, 0.1, 1);
  } else arrowsOff(arrowsFresh, arrowsWell);
  if (key === "mix" || key === "check" || key === "pool") {
    arrowFlow(arrowsMix, mixPaths[index], litresPerDay > 0 || row.groundwater > 0 ? Math.min(22, Math.round(mixPaths[index].getLength() * 0.5)) : 0, t, 0.08, 0.9);
  } else arrowsOff(arrowsMix);

  // Rain: roof to storage on the storm, then storage to the blend tank. Zero litres show no arrows.
  const rainRoofCount = (key === "roof" || key === "store") && wx.weather.useRain && wx.event.storedL > 0 ? 10 : 0;
  arrowFlow(arrowsRoof, rainPaths.roof, weatherMode === "rain" ? rainRoofCount : 0, t, 0.2, 0.9);
  const rainOut = (key === "store" || showBlend) ? fraction(row.rain) : 0;
  arrowFlow(arrowsRain, rainPaths.out, rainOut, t, 0.1, 1);
  if (runoff.visible) {
    const protectedOutlet = wx.weather.runoffProtection;
    arrowFlow(arrowsRunoff, protectedOutlet ? bufferPath : runoffPath, 5, t, protectedOutlet ? 0.16 : 0.32, 0.6);
  }

  // Scenery by scenario.
  rainDrops.visible = weatherMode === "rain" && wx.weather.rainMm > 0;
  if (rainDrops.visible) {
    rainSeeds.forEach(([a, b, c], i) => {
      const fall = calm ? a : (a + t * (0.28 + c * 0.12)) % 1;
      dummy.position.set(-22 + a * 52 + b * 3, 15 * (1 - fall), -12 + b * 25);
      dummy.updateMatrix();
      rainDrops.setMatrixAt(i, dummy.matrix);
    });
    rainDrops.instanceMatrix.needsUpdate = true;
  }
  intakeDrops.visible = weatherMode === "humid";
  if (intakeDrops.visible) {
    // Small droplets are drawn INTO the machine; the arrows leaving it carry the collected water.
    intakeSeeds.forEach(([a, sx, sy], i) => {
      const f = calm ? a : (a + t * 0.22) % 1;
      const spread = 1 - f;
      dummy.position.set(-20.4 + sx * 5 * spread, 1.6 + sy * 3.4 * spread, -5.9 + 6 * spread);
      dummy.scale.setScalar(0.6 + 0.6 * spread);
      dummy.updateMatrix();
      intakeDrops.setMatrixAt(i, dummy.matrix);
    });
    dummy.scale.setScalar(1);
    intakeDrops.instanceMatrix.needsUpdate = true;
  }
  const spill = (key === "roof" || key === "store") && wx.event.overflowL > 0 && wx.weather.useRain && weatherMode === "rain";
  overflowDrops.visible = spill;
  if (spill) {
    for (let i = 0; i < 10; i += 1) {
      const f = calm ? i / 10 : (i / 10 + t * 0.9) % 1;
      dummy.position.set(-2.4 + (i % 3) * 0.12, 2.8 - 2.6 * f * f, 7.5 + ((i % 5) - 2) * 0.28);
      dummy.updateMatrix();
      overflowDrops.setMatrixAt(i, dummy.matrix);
    }
    overflowDrops.instanceMatrix.needsUpdate = true;
  }
  if (pool.visible) {
    ripples.forEach((ring, i) => {
      const f = calm ? 0.35 + i * 0.4 : (t * 0.45 + i * 0.5) % 1;
      ring.scale.setScalar(pool.userData.radius * (0.55 + 0.6 * f));
      ring.material.opacity = 0.65 * (1 - f);
    });
    holdMark.rotation.y = calm ? 0 : t * 0.6;
  }

  impeller.rotation.y = t * (key === "mix" || key === "check" ? 10 : 1.5);
  const fanSpeed = summary.available > 0 ? (key === "gen" ? 11 : 4) : 0.4;
  fans.forEach((fan, i) => { fan.rotation.y = (i ? -1 : 1) * t * fanSpeed; });
  gauges[0].rotation.z = -(ASSUMED.pumpBar - 2) * 1.2;
  gauges[1].rotation.z = -(ASSUMED.pumpBar - ASSUMED.filterLossBar - 2) * 1.2;
  const air = vapour.geometry.attributes.position;
  vapourSeeds.forEach(([offset, sx, sy], i) => {
    const f = (offset + t * 0.25) % 1;
    const spread = 1 - f * 0.7;
    air.setXYZ(i, -20.4 + sx * 4.5 * spread, 1.6 + sy * 3 * spread, -1.8 - f * 3.9);
  });
  air.needsUpdate = true;
}

function frame(time, delta) {
  if (mode === "alloc" && alloc.story) return frameAlloc(time, delta);
  const row = result.rows[zone];
  const field = fields[zone];
  const branch = branches[zone];
  const mix = brine.clone().lerp(fresh, row.share);

  const [position, target] = VIEWS[stage](field, branch);
  // Narrow screens need the camera farther back to fit the same subject.
  const pull = Math.max(1, 1.35 / camera.aspect);
  position.sub(target).multiplyScalar(pull).add(target);
  const ease = calm ? 1 : 1 - Math.exp(-delta * 2.4);
  camera.position.lerp(position, ease);
  look.lerp(target, ease);
  camera.lookAt(look);

  flow(streams.air, legs.air, 8, time, 0.5, fresh);
  flow(streams.fresh, legs.fresh, Math.round(8 + 32 * row.share), time, 0.12, fresh);
  flow(streams.well, legs.well, Math.round(40 * (1 - row.share)), time, 0.09, brine);
  flow(streams.pump, legs.pump, stage >= 3 && stage < 7 ? 24 : 0, time, 0.22, mix);
  flow(streams.branch, branch.path, stage >= 4 && stage < 7 ? Math.min(80, Math.round(branch.path.getLength() * 2.2)) : 0, time, 4 / branch.path.getLength(), mix);

  // The glowing marker is "your drop": it runs along the current leg, then waits.
  const route = ROUTE[stage];
  head.visible = halo.visible = Boolean(route);
  if (route) {
    const path = route === "branch" ? branch.path : legs[route];
    let t = Math.min(1, clock / TRAVEL_SECONDS);
    if (stage === 4) t *= 0.85;
    if (stage === 5) t = 0.85 + 0.15 * t;
    path.getPointAt(Math.min(t, 1), head.position);
    halo.position.copy(head.position);
    halo.scale.setScalar(1 + Math.sin(time * 7) * 0.18);
    halo.material.color.copy(stage === 1 ? brine : stage < 2 ? fresh : mix);
  }

  streams.drip.material.color.copy(mix);
  streams.drip.count = stage === 6 ? 27 : 0;
  for (let i = 0; i < streams.drip.count; i += 1) {
    const at = field.drippers[i % 9];
    const t = (time * 1.3 + (i % 3) / 3 + i * 0.07) % 1;
    dummy.position.set(at.x, at.y - 0.34 * t * t, at.z - 0.12);
    dummy.updateMatrix();
    streams.drip.setMatrixAt(i, dummy.matrix);
  }
  streams.drip.instanceMatrix.needsUpdate = true;
  patches.forEach(({ patch, zone: id }) => {
    const watered = stage === 7 || id < zone || (id === zone && stage === 6);
    const size = !watered ? 0.25 : id === zone && stage === 6 ? Math.min(1.15, 0.3 + clock / 5) : 1.05;
    patch.scale.setScalar(size);
  });

  branches.forEach((b, i) => { b.valve.rotation.y += ((i === zone && stage >= 5 && stage < 7 ? Math.PI / 2 : 0) - b.valve.rotation.y) * ease; });
  gauges[0].rotation.z = -(ASSUMED.pumpBar - 2) * 1.2 - 0.04 * Math.sin(time * 9);
  gauges[1].rotation.z = -(ASSUMED.pumpBar - ASSUMED.filterLossBar - 2) * 1.2 - 0.03 * Math.sin(time * 8);
  impeller.rotation.y = time * (stage >= 3 && stage < 7 ? 12 : 1.5);
  fans.forEach((fan, i) => { fan.rotation.y = (i ? -1 : 1) * time * (stage === 0 ? 11 : 4); });

  const air = vapour.geometry.attributes.position;
  vapourSeeds.forEach(([offset, sx, sy], i) => {
    const t = (offset + time * 0.25) % 1;
    const spread = 1 - t * 0.7;
    air.setXYZ(i, -20.4 + sx * 4.5 * spread, 1.6 + sy * 3 * spread, -1.8 - t * 3.9);
  });
  air.needsUpdate = true;
}

// ---------- mode switch, plot picking and start-up ----------
const journey = $("journey");
function setMode(next) {
  if (next === mode || (next === "alloc" && !alloc.ui)) return;
  mode = next;
  stage = 0;
  clock = 0;
  farmOnly.forEach((object) => { object.visible = mode === "farm"; });
  allocGroup.visible = mode === "alloc";
  Object.values(allocTags).forEach((tag) => { tag.object.visible = false; });
  Object.values(wxTags).forEach((tag) => { tag.object.visible = false; });
  if (mode === "farm") {
    wxGroup.visible = rainDrops.visible = intakeDrops.visible = overflowDrops.visible = false;
    arrowsOff(arrowsRoof, arrowsRain);
    applyTheme("farm");
  }
  streams.air.count = streams.fresh.count = streams.well.count = streams.pump.count = streams.branch.count = streams.drip.count = 0;
  if (mode === "farm") {
    sizeTags(1);
    farmTagText();
    staticTags.pump.object.visible = true;
    fields.forEach((field) => { field.tag.visible = true; });
  }
  // The allocation view stands farther back, so push the haze out with it.
  scene.fog.near = mode === "alloc" ? 110 : 48;
  scene.fog.far = mode === "alloc" ? 190 : 95;
  camera.far = 220;
  camera.updateProjectionMatrix();
  journey.dataset.mode = mode;
  host.setAttribute("aria-label", mode === "alloc"
    ? "Animated 3D scene of Ma Hawa water, stored rain and well water shared across 25 plots. The result line and step text above and beside it give the same numbers."
    : "Animated 3D walkthrough of water travelling through a farm's pipes to six areas");
  document.querySelectorAll("[data-journey-mode]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.journeyMode === mode)));
  alloc.ui?.setActive(mode === "alloc");
  if (mode === "alloc") alloc.shown = alloc.ui.state().plan.summary.available;
  buildNav();
  render();
}
document.querySelectorAll("[data-journey-mode]").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.journeyMode)));
const wantAllocation = () => window.location.hash === "#allocation" && setMode("alloc");
window.addEventListener("hashchange", wantAllocation);
document.querySelectorAll('a[href="#allocation"]').forEach((link) => link.addEventListener("click", () => setMode("alloc")));

const picker = new THREE.Raycaster();
host.addEventListener("click", (event) => {
  if (mode !== "alloc" || !alloc.ui) return;
  const box = host.getBoundingClientRect();
  picker.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1), camera);
  const hit = picker.intersectObjects(tileMeshes, false)[0];
  if (hit) alloc.ui.select(hit.object.userData.plot);
});

createAllocationUI({ onChange: () => { if (mode === "alloc") render(); } }).then((ui) => {
  alloc.ui = ui;
  const rows = ui.state().plan.rows;
  buildField(rows);
  document.querySelectorAll("[data-journey-mode='alloc']").forEach((button) => { button.disabled = false; });
  wantAllocation();
}).catch(() => {
  document.querySelectorAll("[data-journey-mode='alloc']").forEach((button) => { button.title = "The allocation inputs could not load. Reload to try again."; });
});

const resize = () => {
  const { clientWidth: width, clientHeight: height } = host;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
};
new ResizeObserver(resize).observe(host);
resize();
render();

let visible = false;
let started = false;
let previous = 0;
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible && !started && !calm) { started = true; clock = 0; setPlaying(true); }
}, { threshold: 0.4 }).observe(host);
renderer.setAnimationLoop((now) => {
  const delta = Math.min((now - previous) / 1000, 0.1);
  previous = now;
  if (!visible) return;
  clock += delta;
  if (playing && clock > STAGE_SECONDS) advance(1);
  frame(now / 1000, delta);
  renderer.render(scene, camera);
});
