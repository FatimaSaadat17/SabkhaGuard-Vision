// Project the Three.js example planet maps onto an orthographic globe.
// Render once so scrolling only composites the finished image.
const globe = document.querySelector('.earth');
const canvas = globe.querySelector('canvas');
const radians = Math.PI / 180;
const latitude = 13 * radians;
const longitude = 39 * radians;

async function texture(name) {
  const image = new Image();
  image.src = 'assets/' + name;
  await image.decode();
  const atlas = document.createElement('canvas');
  atlas.width = image.width;
  atlas.height = image.height;
  const ctx = atlas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, atlas.width, atlas.height);
  return { data, width, height };
}

function sample(map, u, v) {
  const x = Math.floor((u + 1) % 1 * map.width);
  const y = Math.min(map.height - 1, Math.floor(v * map.height));
  return 4 * (y * map.width + x);
}

async function paintEarth() {
  const [land, clouds] = await Promise.all([
    texture('earth_atmos_2048.jpg'), texture('earth_clouds_1024.png'),
  ]);
  const size = canvas.width = canvas.height = innerWidth < 600 ? 900 : 1536;
  const context = canvas.getContext('2d');
  const frame = context.createImageData(size, size);
  const sin = Math.sin(latitude);
  const cos = Math.cos(latitude);
  const rimColor = [91, 181, 255];
  for (let row = 0; row < size; row++) {
    const y = 1 - 2 * (row + .5) / size;
    for (let column = 0; column < size; column++) {
      const x = 2 * (column + .5) / size - 1;
      const depth = 1 - x*x - y*y;
      if (depth <= 0) continue;
      const z = Math.sqrt(depth);
      const u = .5 + (longitude + Math.atan2(x, cos*z - sin*y)) / (2*Math.PI);
      const v = .5 - Math.asin(sin*z + cos*y) / Math.PI;
      const pixel = sample(land, u, v);
      const cloud = sample(clouds, u, v);
      const mist = clouds.data[cloud] * clouds.data[cloud+3] / 65025;
      const light = Math.max(0, -.45*x + .73*y + .53*z);
      const haze = Math.pow(1-z, 3) * (.24 + light);
      const index = 4 * (row*size + column);
      for (let c = 0; c < 3; c++) {
        const surface = land.data[pixel+c] * (1-mist) + 255*mist;
        frame.data[index+c] = surface * (.065 + light*1.25) + rimColor[c]*haze;
      }
      frame.data[index+3] = 255;
    }
  }
  context.putImageData(frame, 0, 0);
  const liwaLat = 23.13 * radians;
  const delta = 53.76 * radians - longitude;
  const horizontal = Math.cos(liwaLat) * Math.sin(delta);
  const vertical = Math.sin(liwaLat)*cos - Math.cos(liwaLat)*sin*Math.cos(delta);
  globe.style.setProperty('--liwa-x', (1 + horizontal)*50 + '%');
  globe.style.setProperty('--liwa-y', (1 - vertical)*50 + '%');
  globe.classList.add('ready');
}
paintEarth().catch(() => globe.classList.add('unavailable'));
