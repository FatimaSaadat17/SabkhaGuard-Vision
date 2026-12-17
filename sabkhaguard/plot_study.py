"""Build the island's plot explorer from the local Liwa data. Run from the repository root."""

import csv
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import transform_geom
from rasterio.windows import Window

from .baseline import normalized_difference

STUDY = Path("outputs/step2-groundwater")
TRAINING = Path("outputs/2026-ten-year")
PUBLIC = Path("dashboard/data")
SIDE = 15


def footprint(feature, src, overlay):
    """Keep a fixed set of modeled cell centres, including those without a high flag."""
    row = feature["properties"]
    geom = transform_geom("EPSG:4326", src.crs, feature["geometry"])
    inside = geometry_mask([geom], src.shape, src.transform, invert=True)
    rr, cc = np.where(inside & (overlay > 0))
    if not len(rr) or len(rr) != row["valid_soil_pixels"]:
        raise ValueError(f"Grid support changed for plot {row['plot_id']}")
    top = int(round((int(rr.min()) + int(rr.max())) / 2)) - SIDE // 2
    left = int(round((int(cc.min()) + int(cc.max())) / 2)) - SIDE // 2
    window = Window(left, top, SIDE, SIDE)
    project = ~src.window_transform(window)
    polygons = (
        geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    )
    rings = [
        [[round(v, 3) for v in project * tuple(point[:2])] for point in ring]
        for polygon in polygons
        for ring in polygon
    ]
    indices = ((rr - top) * SIDE + cc - left).tolist()
    flagged = [i for i, value in zip(indices, overlay[rr, cc]) if value == 4]
    if len(flagged) != row["overlap_pixels"]:
        raise ValueError(f"Shortlist mismatch for plot {row['plot_id']}")
    return window, dict(
        cells=indices,
        flagged=flagged,
        boundary=rings,
        seasons=[],
        id=row["plot_id"],
        rank=row["rank"],
        name=row["plot_number"],
        community=row["community"].replace("`", "'").title(),
        groundwaterBand=row["overlap_groundwater_bands_mg_l"],
    )


def sample(src, window, cells):
    red, nir = src.read([3, 4], window=window, masked=True, out_dtype="float32").filled(
        np.nan
    )
    if red.shape != (SIDE, SIDE):
        raise ValueError("Incomplete plot window")
    ndvi = normalized_difference(nir, red).ravel()
    values = ndvi[cells]
    finite = values[np.isfinite(values)]
    # The contextual map is quantized to thousandths. Compute the mean before rounding.
    return {
        "ndvi": round(float(finite.mean()), 4) if len(finite) else None,
        "valid": len(finite),
        "tile": [round(float(x) * 1000) if np.isfinite(x) else None for x in ndvi],
    }


def build():
    summary = json.loads((STUDY / "screening_summary.json").read_text())
    report = json.loads((TRAINING / "multiyear_comparison.json").read_text())
    features = json.loads((STUDY / "candidate_plots.geojson").read_text())["features"]
    plots, windows = {}, {}
    with rasterio.open(STUDY / "soil_groundwater_overlap.tif") as grid:
        overlay = grid.read(1, masked=True).filled(0)
        if (
            grid.res != (60, 60)
            or (overlay == 4).sum()
            != summary["overlay_pixel_counts"]["Soil high, water at least 4000 mg/L"]
        ):
            raise ValueError("Unexpected screening grid")
        for feature in features:
            key = feature["properties"]["plot_id"]
            windows[key], plots[key] = footprint(feature, grid, overlay)
        with (PUBLIC / "candidate-plots.csv").open(encoding="utf-8-sig") as handle:
            public = {
                r["plot_id"]: int(r["overlap_pixels"]) for r in csv.DictReader(handle)
            }
        if public != {key: len(plot["flagged"]) for key, plot in plots.items()}:
            raise ValueError("Rebuild the public shortlist first")
        reference = []
        for season in report["imagery"]:
            with rasterio.open(season["path"]) as src:
                if (src.shape, src.transform, src.crs) != (
                    grid.shape,
                    grid.transform,
                    grid.crs,
                ):
                    raise ValueError("Season does not match screening grid")
                if src.descriptions[2:4] != ("B4", "B8"):
                    raise ValueError("Expected red and near-infrared bands")
                red, nir = src.read([3, 4], masked=True, out_dtype="float32").filled(
                    np.nan
                )
                reference.append(
                    normalized_difference(nir[overlay > 0], red[overlay > 0])
                )
                for key, window in windows.items():
                    plots[key]["seasons"].append(
                        sample(src, window, plots[key]["cells"])
                    )
    # Each year's comparison uses the same locations, so missing cloud-covered
    # pixels cannot silently change the study population between years.
    series = np.stack(reference)
    common = np.isfinite(series).all(axis=0)
    payload = {
        "region": {
            "cells": int(common.sum()),
            "median": np.median(series[:, common], axis=1)
            .astype(float)
            .round(4)
            .tolist(),
        },
        "side": SIDE,
        "years": [int(s["start"][:4]) for s in report["imagery"]],
        "plots": plots,
    }
    (PUBLIC / "plot-seasons.json").write_text(
        json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n"
    )
    print(f"Exported {len(plots)} plots over {len(report['imagery'])} seasons.")


if __name__ == "__main__":
    build()
