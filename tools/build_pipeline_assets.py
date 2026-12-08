"""Export the ten-year U-Net weights and three sample inputs for the in-browser walkthrough.

Needs the data release (python -m sabkhaguard.download_data), numpy and rasterio, not PyTorch.
Usage: python tools/build_pipeline_assets.py [data_root]
"""
import base64
import collections
import csv
import io
import json
import pickle
import sys
import zipfile
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import transform

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
DASH = ROOT / "dashboard"
BLOCK = 5000


def load_checkpoint(path):
    """Read a torch.save zip with an unpickler that only allows plain tensors."""
    archive = zipfile.ZipFile(path)
    prefix = archive.namelist()[0].split("/")[0]

    def rebuild(storage, offset, size, stride, *_):
        return storage[offset:offset + int(np.prod(size))].reshape(size)

    class Reader(pickle.Unpickler):
        def find_class(self, module, name):
            if (module, name) == ("collections", "OrderedDict"):
                return collections.OrderedDict
            if (module, name) == ("torch._utils", "_rebuild_tensor_v2"):
                return rebuild
            if (module, name) == ("torch", "FloatStorage"):
                return "float32"
            raise pickle.UnpicklingError(f"Blocked {module}.{name}")

        def persistent_load(self, record):
            return np.frombuffer(archive.read(f"{prefix}/data/{record[2]}"), dtype="<f4")

    return Reader(io.BytesIO(archive.read(f"{prefix}/data.pkl"))).load()


def block_edges(length, origin, step):
    blocks = np.floor((origin + (np.arange(length) + 0.5) * step) / BLOCK)
    return [0, *(np.flatnonzero(np.diff(blocks)) + 1).tolist(), length]


def demo_points(codes, src, r0, c0, count=6):
    """Spread points over low-risk farmland cells that have no high-risk cell within 4 cells."""
    rng = np.random.default_rng(7)
    chosen = []
    cells = np.argwhere(codes == 1)
    rng.shuffle(cells)
    for r, c in cells:
        if (codes[max(r - 4, 0):r + 5, max(c - 4, 0):c + 5] == 3).any():
            continue
        if any(abs(r - a) + abs(c - b) < 30 for a, b in chosen):
            continue
        chosen.append((r, c))
        if len(chosen) == count:
            break
    for r, c in chosen:
        x, y = src.xy(r0 + int(r), c0 + int(c))
        lon, lat = transform(src.crs, "EPSG:4326", [x], [y])
        yield round(lon[0], 6), round(lat[0], 6), round(float(rng.uniform(8, 22)), 2)


def main():
    run = DATA / "outputs" / "2026-ten-year"
    checkpoint = load_checkpoint(run / "unet_pooled.pt")
    weights = {name: {"shape": list(value.shape), "data": base64.b64encode(value.astype("<f4").tobytes()).decode()}
               for name, value in checkpoint["state_dict"].items()}
    payload = {"mean": checkpoint["channel_mean"], "std": checkpoint["channel_std"], "weights": weights}
    (DASH / "data" / "model-weights.js").write_text(
        f"self.sabkhaWeights = {json.dumps(payload, separators=(',', ':'))};\n")

    samples_dir = DASH / "samples"
    samples_dir.mkdir(exist_ok=True)
    with (DASH / "data" / "candidate-plots.csv").open(encoding="utf-8-sig") as handle:
        plots = list(csv.DictReader(handle))
    with (DASH / "data" / "plot-verification-mock.csv").open(encoding="utf-8-sig") as handle:
        mock = {row["plot_id"]: row for row in csv.DictReader(handle)}

    areas = [("latir", "Mahdar Latir", 53.690, 23.135), ("mzeerah", "Mzeer'ah", 53.765, 23.132),
             ("east", "East of Mzeer'ah", 53.900, 23.105)]
    index = []
    with rasterio.open(DATA / "data" / "raw" / "liwa-stac-2026.tif") as src, \
            rasterio.open(run / "unet_pooled.tif") as reference:
        rows_edges = block_edges(src.height, src.transform.f, src.transform.e)
        cols_edges = block_edges(src.width, src.transform.c, src.transform.a)
        for key, title, lon, lat in areas:
            x, y = transform("EPSG:4326", src.crs, [lon], [lat])
            row, col = src.index(x[0], y[0])
            br = next(i for i in range(len(rows_edges) - 1) if rows_edges[i] <= row < rows_edges[i + 1])
            bc = next(i for i in range(len(cols_edges) - 1) if cols_edges[i] <= col < cols_edges[i + 1])
            r0, r1 = rows_edges[br - 1], rows_edges[br + 2]
            c0, c1 = cols_edges[bc - 1], cols_edges[bc + 2]
            window = rasterio.windows.Window(c0, r0, c1 - c0, r1 - r0)
            profile = {"driver": "GTiff", "dtype": src.dtypes[0], "count": src.count, "crs": src.crs,
                       "width": c1 - c0, "height": r1 - r0, "transform": src.window_transform(window),
                       "nodata": src.nodata, "compress": "deflate"}
            with rasterio.open(samples_dir / f"{key}.tif", "w", **profile) as out:
                out.write(src.read(window=window))
                out.descriptions = src.descriptions

            inside = []
            for plot in plots:
                px, py = transform("EPSG:4326", src.crs, [float(plot["longitude"])], [float(plot["latitude"])])
                pr, pc = src.index(px[0], py[0])
                if r0 <= pr < r1 and c0 <= pc < c1:
                    inside.append(plot)
            with (samples_dir / f"{key}-farms.csv").open("w", newline="", encoding="utf-8") as handle:
                writer = csv.writer(handle)
                writer.writerow(["plot_id", "plot_number", "community", "longitude", "latitude", "groundwater_band_mg_l",
                                 "well_ecw_ds_m", "target_ecw_ds_m", "awg_ecw_ds_m", "irrigation_l_per_day", "data_status"])
                for plot in inside:
                    record = mock[plot["plot_id"]]
                    writer.writerow([plot["plot_id"], plot["plot_number"], plot["community"].replace("`", "'"),
                                     plot["longitude"], plot["latitude"], plot["overlap_groundwater_bands_mg_l"],
                                     record["well_ecw_ds_m"], 3.0, 0.1, 12500, "mock_water_values"])
                # Shortlisted plots were chosen from high-risk output, so add labelled controls on low-risk farmland.
                for number, (lon_, lat_, well) in enumerate(demo_points(reference.read(1, window=window), src, r0, c0), 1):
                    writer.writerow([f"DEMO-{number}", f"DEMO{number}", "Demo point, not a real farm", lon_, lat_,
                                     "not given", well, 3.0, 0.1, 12500, "mock_demo_point"])
            np.save(f"/tmp/ref-{key}.npy", reference.read(1, window=window))
            codes = reference.read(1, window=window)
            index.append((key, title, codes.shape, len(inside), int((codes == 3).sum()), int((codes == 1).sum())))
        print("full-map high cells:", int((reference.read(1) == 3).sum()))
    for item in index:
        print(item)


if __name__ == "__main__":
    main()
