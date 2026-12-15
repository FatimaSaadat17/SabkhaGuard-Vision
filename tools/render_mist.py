"""Render a seamless, additive mist loop using NumPy, SciPy and ffmpeg."""

from pathlib import Path
import subprocess

import numpy as np
from scipy.ndimage import map_coordinates

root = Path(__file__).resolve().parents[1]
out = root / "dashboard/assets/descent/mist.webm"
out.parent.mkdir(exist_ok=True, parents=True)
width, height, count = 640, 360, 168
rng = np.random.default_rng(40)
lattices = rng.normal(size=(6, 128, 128)).astype("f")
y, x = np.mgrid[0:height, 0:width].astype("f") / height
# Leave the centre clear so only strands pass over the palms.
edges = np.clip((np.hypot(x - 0.9, (y - 0.47) * 1.8) - 0.13) * 1.2, 0.08, 1)
command = [
    "ffmpeg",
    "-v",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "gray",
    "-s",
    f"{width}x{height}",
    "-r",
    "24",
    "-i",
    "-",
    "-an",
    "-pix_fmt",
    "yuv420p",
    "-c:v",
    "libvpx-vp9",
    "-threads",
    "4",
    "-row-mt",
    "1",
    "-speed",
    "4",
    "-crf",
    "32",
    "-b:v",
    "0",
    str(out),
]
with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
    for frame in range(count):
        angle = frame / count * 2 * np.pi
        density = np.zeros_like(x)
        for layer, noise in enumerate(lattices):
            scale = 2**layer
            a = angle + layer * 1.3
            flow = density * 0.065
            coordinates = [
                (y * 2.6 + flow + 0.055 * np.sin(a)) * scale,
                (x * 1.7 + flow + 0.14 * np.cos(a)) * scale,
            ]
            density += map_coordinates(noise, coordinates, order=3, mode="wrap") * scale**-0.7
        mist = np.clip((density + 0.78) * 0.54, 0, 1) ** 1.6 * edges
        encoder.stdin.write((mist * 255).astype("uint8").tobytes())
if encoder.returncode:
    raise SystemExit(encoder.returncode)
