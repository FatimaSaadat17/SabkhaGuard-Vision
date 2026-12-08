"""Warp the dashboard map layers to Web Mercator so the 3D map can drape them on terrain.

Run from the repository root: python tools/build_geo_assets.py
Needs numpy, pillow and rasterio. The grid mirrors sabkhaguard.datasets.grid(60).
"""
import csv
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from rasterio.features import shapes
from rasterio.transform import array_bounds, from_origin, rowcol
from rasterio.warp import (Resampling, calculate_default_transform, reproject, transform, transform_bounds,
                           transform_geom)

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "dashboard" / "assets" / "model"
OUT = ROOT / "dashboard" / "assets" / "geo"
LIWA = (53.3, 22.95, 54.6, 23.5)
UTM, MERCATOR, RES = "EPSG:32639", "EPSG:3857", 60


def main():
    west, south, east, north = transform_bounds("EPSG:4326", UTM, *LIWA)
    left, top = math.floor(west / RES) * RES, math.ceil(north / RES) * RES
    width, height = math.ceil((east - left) / RES), math.ceil((top - south) / RES)
    src_transform = from_origin(left, top, RES, RES)

    unet = np.array(Image.open(SOURCE / "unet.png").convert("RGBA"))
    if unet.shape[:2] != (height, width):
        raise SystemExit(f"Grid mismatch: layers are {unet.shape[:2]}, grid is {(height, width)}")

    bounds = array_bounds(height, width, src_transform)
    dst_transform, dst_width, dst_height = calculate_default_transform(
        UTM, MERCATOR, width, height, *bounds, resolution=RES * 1.09)
    OUT.mkdir(parents=True, exist_ok=True)

    for name in ("satellite.jpg", "unet.png", "coverage.png", "ndvi.png"):
        image = Image.open(SOURCE / name).convert("RGBA").resize((width, height))
        source = np.array(image).transpose(2, 0, 1)
        warped = np.zeros((4, dst_height, dst_width), dtype=np.uint8)
        for band in range(4):
            reproject(source[band], warped[band], src_transform=src_transform, src_crs=UTM,
                      dst_transform=dst_transform, dst_crs=MERCATOR, resampling=Resampling.nearest)
        result = Image.fromarray(warped.transpose(1, 2, 0))
        if name == "satellite.jpg":
            # Make the no-data border (flat dark green in the source JPEG) transparent.
            pixels = np.array(result)
            nodata = np.abs(pixels[..., :3].astype(int) - (45, 57, 54)).sum(axis=-1) < 18
            pixels[nodata, 3] = 0
            Image.fromarray(pixels).save(OUT / "satellite.webp", quality=88)
        else:
            result.save(OUT / name, optimize=True)

    x0, y0, x1, y1 = array_bounds(dst_height, dst_width, dst_transform)
    lon, lat = transform(MERCATOR, "EPSG:4326", [x0, x1, x1, x0], [y1, y1, y0, y0])
    corners = [[round(a, 6), round(b, 6)] for a, b in zip(lon, lat)]

    # High-risk cells: the U-Net layer paints class 3 red (high R, low G).
    red = (unet[..., 3] > 0) & (unet[..., 0] > 200) & (unet[..., 1] < 130)
    rows, cols = np.nonzero(red)
    xs, ys = left + (cols + 0.5) * RES, top - (rows + 0.5) * RES
    hlon, hlat = transform(UTM, "EPSG:4326", xs.tolist(), ys.tolist())
    cells = [[round(a, 6), round(b, 6)] for a, b in zip(hlon, hlat)]

    # Exact outlines of touching high-risk cells, so zoomed-in zones have crisp edges.
    zones = [transform_geom(UTM, "EPSG:4326", geometry, precision=6)["coordinates"]
             for geometry, _ in shapes(red.astype(np.uint8), mask=red, transform=src_transform)]

    # Alignment check: every shortlisted plot coordinate should land on a high-risk cell.
    with (ROOT / "dashboard" / "data" / "candidate-plots.csv").open(encoding="utf-8-sig") as handle:
        plots = list(csv.DictReader(handle))
    px, py = transform("EPSG:4326", UTM, [float(p["longitude"]) for p in plots],
                       [float(p["latitude"]) for p in plots])
    hits = sum(bool(red[rowcol(src_transform, x, y)]) for x, y in zip(px, py))

    payload = {"corners": corners, "highRiskCells": cells, "highRiskZones": zones}
    (ROOT / "dashboard" / "data" / "geo.js").write_text(
        f"window.liwaGeo = {json.dumps(payload, separators=(',', ':'))};\n", encoding="utf-8")
    print(f"{len(cells)} high-risk cells; {hits}/{len(plots)} plot points land on one; corners {corners}")


if __name__ == "__main__":
    main()
