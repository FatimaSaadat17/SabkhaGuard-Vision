"""Export the public screening scores and mock water inputs for the allocation demo."""

import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def read_by_plot(relative_path):
    with (ROOT / relative_path).open(newline="", encoding="utf-8-sig") as source:
        rows = list(csv.DictReader(source))
    records = {row["plot_id"]: row for row in rows}
    if len(records) != len(rows) or "" in records:
        raise ValueError(f"Missing or duplicate plot ID in {relative_path}")
    return records


def main():
    predictions = read_by_plot("dashboard/data/candidate-plots.csv")
    wells = read_by_plot("data/mock/plot_verification_mock.csv")
    demand = read_by_plot("data/mock/blending_inputs_mock.csv")
    if not predictions or predictions.keys() != wells.keys() or predictions.keys() != demand.keys():
        raise ValueError("Every shortlisted plot must have one mock well and demand record")

    farms = []
    for plot_id, prediction in predictions.items():
        well = wells[plot_id]
        water = demand[plot_id]
        if well["well_test_reference"] != "MOCK-PROTOTYPE-ONLY" or any(
            water[field] != "MOCK-PROTOTYPE-ONLY" for field in ("demand_reference", "awg_test_reference")
        ):
            raise ValueError(f"Unexpected water input provenance for plot {plot_id}")
        farms.append({
            "id": plot_id,
            "name": prediction["plot_number"],
            "community": prediction["community"].replace("`", "'").title(),
            "screeningRank": int(prediction["rank"]),
            "highRiskPixels": int(prediction["high_soil_pixels"]),
            "overlapPct": float(prediction["overlap_pct_of_modeled_plot"]),
            "demand": float(water["irrigation_l_per_day"]),
            "wellEcw": float(well["well_ecw_ds_m"]),
            "targetEcw": float(water["target_ecw_ds_m"]),
            "freshEcw": float(water["awg_ecw_ds_m"]),
        })
    target = ROOT / "dashboard/data/allocation-farms.json"
    target.write_text(json.dumps({"dataStatus": "mock", "farms": farms}, indent=2, allow_nan=False) + "\n")
    print(f"Exported {len(farms)} plots to {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
