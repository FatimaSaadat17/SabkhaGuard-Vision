// "Ten years of satellite imagery": a 3D Earth that turns slowly, then, as you scroll, flies the
// camera down onto Liwa, through the clouds, into the project's own satellite image of the Liwa
// Crescent. The section's photo (.flyover) then fades in over it (eco.js sets --map).
// Earth and cloud maps: three.js example textures. Liwa patch: assets/geo/satellite.webp.
import * as THREE from "./vendor/three.module.js";

const globe = document.querySelector(".earth");
const orbit = document.querySelector(".orbit");
const canvas = globe?.querySelector("canvas");
const marker = globe?.querySelector("i");
const still = matchMedia("(prefers-reduced-motion: reduce), (max-height:500px)");
const clamp = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => value * value * (3 - 2 * value);
const radians = Math.PI / 180;

const LIWA = { lat: 23.13, lon: 53.76 };
const REST = { lat: 13, lon: 39 };
// Bounds of assets/geo/satellite.webp (the same corners the map uses).
const PATCH = { west: 53.290067, east: 54.615463, south: 22.925179, north: 23.524992 };
const CLOSEST = 1.012; // camera distance from the centre when fully zoomed (radius 1)

// The point on a unit sphere for a latitude and longitude, matching three.js's sphere texture layout.
function point(lat, lon, radius = 1) {
  const a = lat * radians;
  const b = lon * radians;
  return new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)).multiplyScalar(radius);
}

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 50);
  scene.add(camera);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
  sun.position.set(-3, 2.5, 4);
  camera.add(sun);

  let ready = false;
  const loader = new THREE.TextureLoader();
  const load = (path) => {
    const texture = loader.load(path, () => { ready = true; });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  };

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 96),
    new THREE.MeshPhongMaterial({ map: load("assets/earth_atmos_2048.jpg"), specular: 0x222222, shininess: 12 }),
  );
  scene.add(earth);

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(1.012, 96, 64),
    new THREE.MeshLambertMaterial({ color: 0xffffff, alphaMap: loader.load("assets/earth_clouds_alpha.png"), transparent: true, depthWrite: false }),
  );
  scene.add(clouds);

  // The project's satellite image of the Liwa Crescent, laid on the globe where it belongs.
  const patch = new THREE.Mesh(
    new THREE.SphereGeometry(1.0004, 48, 24,
      PATCH.west * radians + Math.PI, (PATCH.east - PATCH.west) * radians,
      Math.PI / 2 - PATCH.north * radians, (PATCH.north - PATCH.south) * radians),
    new THREE.MeshPhongMaterial({ transparent: true, opacity: 0, shininess: 4 }),
  );
  scene.add(patch);
  // Soften the patch's edges so it blends into the globe instead of showing as a rectangle.
  const photo = new Image();
  photo.onload = () => {
    const sheet = document.createElement("canvas");
    sheet.width = photo.width;
    sheet.height = photo.height;
    const pen = sheet.getContext("2d");
    pen.drawImage(photo, 0, 0);
    pen.globalCompositeOperation = "destination-out";
    const edge = (x0, y0, x1, y1, x, y, w, h) => {
      const fade = pen.createLinearGradient(x0, y0, x1, y1);
      fade.addColorStop(0, "rgba(0,0,0,1)");
      fade.addColorStop(1, "rgba(0,0,0,0)");
      pen.fillStyle = fade;
      pen.fillRect(x, y, w, h);
    };
    const fx = sheet.width * 0.16;
    const fy = sheet.height * 0.2;
    edge(0, 0, fx, 0, 0, 0, fx, sheet.height);
    edge(sheet.width, 0, sheet.width - fx, 0, sheet.width - fx, 0, fx, sheet.height);
    edge(0, 0, 0, fy, 0, 0, sheet.width, fy);
    edge(0, sheet.height, 0, sheet.height - fy, 0, sheet.height - fy, sheet.width, fy);
    const texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    patch.material.map = texture;
    patch.material.needsUpdate = true;
  };
  photo.src = "assets/geo/satellite.webp";

  // A thin blue glow at the edge of the planet.
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.07, 96, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { fade: { value: 1 } },
      vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
      fragmentShader: "uniform float fade; varying vec3 n; varying vec3 v; void main(){ float rim = pow(1.0 - max(dot(n, v), 0.0), 2.6); gl_FragColor = vec4(0.36, 0.71, 1.0, rim * 0.85 * fade); }",
    }),
  );
  scene.add(glow);

  let width = 1;
  let height = 1;
  let restDistance = 3.4;
  let narrow = false;
  function resize() {
    const box = globe.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    narrow = width < 700;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // At rest the globe is the same size as before: min(62vw, 95vh), or min(86vw, 54svh) on phones.
    const diameter = narrow ? Math.min(0.86 * width, 0.54 * height) : Math.min(0.62 * width, 0.95 * height);
    const half = (diameter / height) * Math.tan((camera.fov * radians) / 2);
    restDistance = 1 / Math.sin(Math.atan(half));
  }
  new ResizeObserver(resize).observe(globe);
  resize();

  // Scroll position through the section: the dive is complete at 70% of the way through.
  function scrollTarget() {
    if (still.matches || !orbit) return 0;
    const box = orbit.getBoundingClientRect();
    const zoom = clamp((innerHeight * 0.28 - box.top) / Math.max(1, box.height - innerHeight));
    return smooth(clamp(zoom / 0.7));
  }

  let progress = scrollTarget();
  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(globe);
  let clock = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!visible || document.hidden) return;
    if (!still.matches) clock += step;
    // Follow the scroll with a little lag, which reads as a camera with weight.
    progress += (scrollTarget() - progress) * (still.matches ? 1 : 1 - Math.exp(-step * 6));
    const t = progress;

    // Where the camera looks: a slow sway over Africa and Arabia at rest, Liwa when zoomed.
    const turn = smooth(clamp(t / 0.55));
    const lat = REST.lat + 3 * Math.sin(clock * 0.07) * (1 - turn) + (LIWA.lat - REST.lat) * turn;
    const lon = REST.lon + 9 * Math.sin(clock * 0.05) * (1 - turn) + (LIWA.lon - REST.lon) * turn;
    // Distance falls at a steady rate on a log scale, which is how a real zoom feels.
    const distance = 1 + (restDistance - 1) * ((CLOSEST - 1) / (restDistance - 1)) ** t;
    camera.position.copy(point(lat, lon, distance));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);

    // At rest the globe sits right of centre (upper centre on phones); it slides to the middle.
    const away = 1 - turn;
    if (narrow) camera.setViewOffset(width, height, 0, height * 0.19 * away, width, height);
    else camera.setViewOffset(width, height, -width * 0.25 * away, 0, width, height);
    camera.updateProjectionMatrix();

    clouds.rotation.y = clock * 0.006;
    clouds.material.opacity = 0.9 * clamp((distance - 1.06) / 0.35);
    patch.material.opacity = clamp((1.5 - distance) / 0.3);
    glow.material.uniforms.fade.value = clamp((distance - 1.1) / 0.6);
    // A light atmospheric haze while passing through the air, strongest halfway down.
    const haze = clamp((distance - 1.03) / 0.12) * clamp((1.9 - distance) / 0.5);
    globe.style.setProperty("--haze", haze.toFixed(3));

    // Keep the "Liwa" marker on the spot while it faces the camera, and let it go as we arrive.
    const spot = point(LIWA.lat, LIWA.lon, 1.002);
    const facing = spot.clone().normalize().dot(camera.position.clone().normalize());
    spot.project(camera);
    globe.style.setProperty("--liwa-x", `${((spot.x + 1) / 2) * width}px`);
    globe.style.setProperty("--liwa-y", `${((1 - spot.y) / 2) * height}px`);
    globe.style.setProperty("--liwa-o", String(facing > 0.15 ? clamp((0.62 - t) / 0.2) : 0));

    renderer.render(scene, camera);
    if (ready) globe.classList.add("ready");
  }
  requestAnimationFrame(frame);
}

function canDraw() {
  try {
    const test = document.createElement("canvas");
    return Boolean(test.getContext("webgl2") || test.getContext("webgl"));
  } catch {
    return false;
  }
}

if (globe && canvas && marker) {
  if (canDraw()) {
    try { start(); } catch (error) { console.warn("Globe unavailable:", error); globe.classList.add("unavailable"); }
  } else {
    globe.classList.add("unavailable");
  }
}
