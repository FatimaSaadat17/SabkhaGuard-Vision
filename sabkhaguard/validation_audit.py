"""Recheck the published Liwa results from the split arrays and saved prediction rasters."""

import json
from pathlib import Path

import numpy as np
import rasterio
from scipy.spatial import cKDTree

ROOT = Path("outputs/2026-ten-year")
OUTPUT = Path("dashboard/data/model-review.json")


def audit():
    report = json.loads((ROOT / "multiyear_comparison.json").read_text())
    with np.load(ROOT / "training_features.npz", allow_pickle=False) as archive:
        truth = archive["holdout_labels"]
        test = archive["holdout_pixels"]
        train = archive["training_pixels"]
        train_units = set(archive["training_polygon_indices"])
        test_units = archive["holdout_polygon_indices"]
        if train_units.intersection(test_units):
            raise ValueError("The two sets contain shared EAD polygons")
    if not np.isin(truth, [1, 3]).all():
        raise ValueError("Only low and high labels belong in the binary audit")
    cases = {"baseline": np.ones_like(truth)}
    with rasterio.open(report["evaluation_imagery"]["path"]) as grid:
        train_xy = np.column_stack(grid.xy(train[:, 0], train[:, 1]))
        test_xy = np.column_stack(grid.xy(test[:, 0], test[:, 1]))
        nearest = cKDTree(train_xy).query(test_xy)[0].min()
        if nearest < report["buffer_metres"]:
            raise ValueError("The spatial buffer was violated")
        for regime, seasons in report["training_windows"].items():
            run = report[regime]["unet"]
            with rasterio.open(ROOT / run["map"]) as model:
                if (model.crs, model.shape, model.transform) != (
                    grid.crs,
                    grid.shape,
                    grid.transform,
                ):
                    raise ValueError("The prediction raster uses a different grid")
                prediction = model.read(1)[tuple(test.T)]
            matrix = [
                [int(((truth == i) & (prediction == j)).sum()) for j in (1, 3)]
                for i in (1, 3)
            ]
            if (
                matrix != run["metrics"]["confusion_matrix"]
                or not np.isin(prediction, [1, 3]).all()
            ):
                raise ValueError(f"Results mismatch for {regime}")
            cases[str(len(seasons))] = prediction
    # Preserve per-cell pairing across training windows. The graphic groups cells
    # by reference class and deliberately does not imply geographical adjacency.
    order = np.argsort(truth, kind="stable")
    result = {
        "labelSource": "EAD historical soil map (0–50 cm), low and high classes only",
        "evaluation": report["evaluation_imagery"]["start"][:4],
        "minimumDistanceMetres": round(float(nearest), 2),
        "holdoutPolygons": len(set(test_units)),
        "highPolygons": len(set(test_units[truth == 3])),
        "truth": (truth[order] == 3).astype(int).tolist(),
        "predictions": {
            k: (v[order] == 3).astype(int).tolist() for k, v in cases.items()
        },
    }
    OUTPUT.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(f"Verified {len(test)} cells. Nearest training centre: {nearest:.1f} m.")


if __name__ == "__main__":
    audit()
