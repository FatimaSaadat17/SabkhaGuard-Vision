# Real-data acquisition plan for the 25 Liwa plots

- **The data is obtainable, but not as one verified open download.** The public sources provide useful map layers. The current plot-to-well relationship and recent measurements still need records from EAD, ADAFSA or the farms.
- **Do not replace the prototype mock rows with historical map categories.** A category over a plot is not a current lab result and does not prove which well irrigates the plot.

## Catalogue export status — checked 2 December 2026

- **Four EAD Excel exports were received and inspected.** Each workbook contains only a `MetadataDetails` sheet with a header and one descriptive row.
- **No feature records were included.** The files contain no `FarmID`, `SiteUID`, `SrcDate`, coordinates, soil EC values, ECe values, SAR values or map geometry rows.
- **The sampling-location metadata confirms a useful underlying survey exists.** It describes 3,606 surveyed farms, GPS-assisted observations, `FarmID`, `SiteUID`, `SrcDate` and soil EC measured at four depth intervals.
- **The three farm-area salinity products are mapped estimates, not independent samples.** They use 1,000 × 1,000 m fishnet cells populated from interpolated EC and SAR surfaces.
- **Next action:** wait for EAD's response and use [ead-follow-up-request.md](ead-follow-up-request.md) if the response supplies only the same metadata or mapped classes.

## Data already available publicly

- **EAD historical groundwater salinity map** — supplies the 2017 TDS band used to shortlist the plots. It is not a current well test. [Open layer](https://edp.ead.ae/server/rest/services/Enviroportal/Groundwater/MapServer/2)
- **EAD groundwater monitoring-well locations** — supplies public well names and positions. Its public fields do not contain TDS, ECw or a farm-supply relationship. [Open layer](https://edp.ead.ae/server/rest/services/Enviroportal/Groundwater/MapServer/0)
- **EAD historical soil salinity polygons** — supplies mapped categories used as U-Net labels. Its public fields do not contain sample IDs, dates, depths or point-level ECe. [Open layer](https://arcgis.sdi.abudhabi.ae/agspublish/rest/services/OpenData/ADSDI_OpenData/MapServer/181)
- **AD-SDI agricultural plot polygons** — supplies the plot IDs and boundaries used in the 25-plot shortlist. It does not identify the supplying well. [Open layer](https://arcgis.sdi.abudhabi.ae/agspublish/rest/services/Pub/Generic_Search/MapServer/10)
- **EAD soil catalogue** — publicly lists `Soil Sampling Locations` and farm-area soil salinity and sodium-hazard layers at 0–25 cm, 25–50 cm and 50–150 cm. These are the strongest leads for existing soil records. [Catalogue](https://edp.ead.ae/map/Catalogue/SOIL)
- **Evidence that newer records exist** — EAD's 2025 annual report describes an active groundwater monitoring network, a 2018 groundwater-quality baseline and a Smart Soil Quality Monitoring Programme. The report confirms monitoring activity, but it does not publish the plot-level measurement table. [EAD Annual Report 2025](https://www.ead.gov.ae/-/media/Project/EAD/EAD/English-EAD-Annual-Report-2025.pdf)
- **EAD soil sample bank** — EAD reports about 7,000 archived soil samples. Access is by application from eligible institutions rather than an individual open download. [Soil reference collection](https://ead.gov.ae/Research-Hub/Reference-Collection/Soils)
- **ADAFSA farm records** — ADAFSA's guidance says farm records should include soil and water laboratory tests. This makes ADAFSA and the farm operators plausible sources for current records. [Agricultural sustainability guidance](https://adafsa.gov.ae/en/work/agricultural-sustainability/pages/default.aspx)

## Records to request

- **Irrigation source** — plot ID, source type, supplying well ID or IDs, blend status and date confirmed.
- **Well salinity** — well ID, sample coordinates, sample date, TDS in mg/L, ECw in dS/m, method and report reference.
- **Soil salinity** — plot ID, soil sample ID, GPS coordinates, sample date, depth, saturated-paste ECe in dS/m, method and lab report reference.
- **Join keys** — stable plot, farm, well and sample identifiers. Personal information is not required.
- **Format** — CSV plus GeoPackage or GeoJSON in WGS84.

## Acquisition route

- **Submit the prepared EAD request** with `outputs/step2-groundwater/candidate_plots.csv` and `candidate_plots.geojson`. Use [ead-verification-request.md](ead-verification-request.md).
- **Ask EAD specifically for the measurement tables behind the catalogue layers**, not only rendered farm-area categories. Use the [EAD Research Inquiry](https://www.ead.gov.ae/en/Research-Hub/Research-Inquiry).
- **Frame the request as an EAD research collaboration.** EAD's research register explicitly lists AI and remote sensing for soil-quality monitoring as research question `21-2B.2-01`. [Research needs register](https://www.ead.gov.ae/en/Research-Hub/Research-Needs)
- **Use a university or eligible research organisation where possible.** That gives the project a route to EAD reference samples and other research data that are not offered to individual applicants.
- **Ask ADAFSA for the current irrigation-source and supplying-well crosswalk** for the 25 plot IDs and any farm water or soil laboratory records it can release.
- **Ask farm operators only for missing records** after the agency response. Confirm the exact well physically connected to each plot.
- **Collect new samples only where no current record exists.** Record the GPS position, date, depth, method and laboratory report for every sample. EAD says physical sampling or environmental measurement for research requires a No-Objection Certificate. [Research NOC](https://www.ead.gov.ae/en/Research-Hub/No-Objection-Certificate)

## Acceptance checks before replacing mock data

- **Current enough** — confirm the record date is suitable for the decision and satellite comparison.
- **Geographically linked** — the soil point is inside the plot, and the well is documented as supplying that plot.
- **Correct measurement** — use groundwater TDS or ECw and soil saturated-paste ECe. Do not mix them.
- **Traceable** — retain the source agency, sample ID, method and report reference.
- **Complete** — freshwater blending remains provisional until the supplying-well measurement, freshwater ECw, crop target and daily irrigation demand are all present.
