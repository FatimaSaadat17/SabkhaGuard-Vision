# Findings from the EAD soil catalogue Excel exports

## Outcome

- **The downloads are metadata-only.** Each workbook contains one sheet named `MetadataDetails`, one header row and one dataset-description row.
- **They cannot yet be overlaid with the 25 plots.** There are no point coordinates, geometries or feature rows.
- **They cannot yet train or independently validate U-Net.** There are no per-sample measured values or observation dates.
- **They should not replace the mock verification data.** The required plot-level records remain pending.

## Soil Sampling Locations.xlsx

- **Underlying survey:** Groundwater Well Inventory and Soil Salinity Mapping Project.
- **Coverage described:** 3,606 farms. Three farms reportedly contain two samples.
- **Identifiers described:** `FarmID` and `SiteUID`.
- **Date field described:** `SrcDate`, identified as the farm survey date.
- **Location method described:** GPS Aided Data Collection System.
- **Sampling described:** representative augering to 150 cm on each visited farm, excluding forests.
- **Field measurements described:** soil-to-water EC and pH using a 1:1 weight-to-volume extraction at 0–25, 25–50, 50–100 and 100–150 cm.
- **Laboratory samples described:** approximately 1 kg from the same four depths at every tenth farm.
- **Important limitation:** the workbook contains descriptions of these fields and procedures but none of the actual 3,606 farm records or measurements.

## Farm-area salinity and sodium-hazard workbooks

- **Depth products:** 0–25 cm, 25–50 cm and 50–150 cm.
- **Displayed attributes described:** Richards soil salinity class and sodium-hazard class, represented by `C1`–`C4` and `S1`–`S4`.
- **Spatial processing described:** a 1,000 × 1,000 m fishnet over agricultural areas.
- **Inputs described:** soil salinity and SAR values from the EAD Well Inventory and Soil Salinity Mapping Project and Monitoring Campaign.
- **Interpolation described:** Natural Neighbor interpolation, with a 10 m EC raster and 100 m SAR raster used to populate the fishnet.
- **Important limitation:** these are interpolated mapped classes. They are not dated point samples and are not independent field validation for the model.
- **Important limitation:** the Excel workbooks contain no fishnet rows, geometries, raw EC, derived ECe or SAR values.

## What EAD needs to provide next

- **Full `Soil Sampling Locations` feature export** with point geometry, `FarmID`, `SiteUID` and `SrcDate`.
- **Related soil-measurement table** with depth, units, extraction method, measured EC and any supplied ECe conversion.
- **Laboratory-sample table** for the every-tenth-farm samples, including sample IDs, dates, depths and laboratory results.
- **Full farm-area fishnet feature exports** if EAD permits them, including `C` and `S` class fields and geometry.
- **Raw or sampled inputs behind the interpolations** if they can be shared for research.
- **Farm-to-plot crosswalk** connecting EAD `FarmID` or `SiteUID` to AD-SDI `plot_id` or `plot_number`.
- **Farm-to-well crosswalk and water-quality table** with supplying-well ID, sample date, TDS and ECw.

## Measurement caution

- **Soil EC measured with a 1:1 soil-to-water extraction is not automatically the same as saturated-paste ECe.** The method and any EAD conversion must remain attached to every value.
- **The workbook creation/update timestamp is catalogue metadata.** It should not be treated as the soil sampling date; the requested `SrcDate` field is needed.
