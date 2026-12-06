# Irrigation salinity and freshwater blending method

## Existing irrigation-water salinity

- **Required real measurement:** a recent water sample from the outlet of the well that actually supplies the plot.
- **Preferred fields:** plot ID, well ID, sample date, sampling point, TDS in mg/L, ECw in dS/m, laboratory method and report reference.
- **Current prototype:** all 25 values are mock. TDS is placed within each plot's historical EAD groundwater band, then converted with `ECw = TDS / 640`.
- **Interpretation used by the prototype:** ECw below 0.75 dS/m is `none`, 0.75–1.5 is `slight`, above 1.5–3 is `moderate`, and above 3 is `severe` salinity hazard.
- **Source:** [FAO plant hazard of salinity in irrigation water](https://www.fao.org/fileadmin/templates/nr/kagera/Documents/LADA_manuals/part2_d.pdf#page=31).
- **Conversion caution:** `TDS / 640` is an approximation. A measured ECw should replace it because the TDS-to-EC relationship varies with water composition.

## Prototype target

- **Target used:** `3.0 dS/m ECw` for all 25 mock plots.
- **Reason:** it is the published upper boundary of the moderate irrigation-water salinity-hazard category. Values above it are classified as severe.
- **Meaning:** this is a screening target for demonstrating the calculator. It is not a universal safe target and does not guarantee crop yield or control root-zone salinity.
- **Real replacement:** determine the crop on each plot, acceptable yield level, soil texture, drainage, irrigation method, leaching fraction, climate and relevant ion hazards. Then record an agronomist-approved target per plot.
- **Crop-specific method:** FAO tables relate crop tolerance to root-zone saturated-paste ECe and irrigation-water ECw. The often-used relationship `ECe = 1.5 × ECw` assumes a 15–20% leaching fraction and specific root-zone water use. It should not be applied blindly where soil or groundwater contributes additional salt. [FAO Water Quality for Agriculture](https://www.fao.org/4/t0234e/T0234E03.htm).

## Mixing calculation

- **Project-plan equation:** `ECmix = (Vg × ECg + Va × ECa) / (Vg + Va)`.
- **Freshwater share:** `(ECg − ECtarget) / (ECg − ECa)`.
- **Ma Hawa volume:** `daily irrigation demand × freshwater share`.
- **Groundwater volume:** `daily irrigation demand × (1 − freshwater share)`.
- **Groundwater replaced:** equal to Ma Hawa volume when total irrigation demand is fixed.
- **Verification:** the output recalculates the achieved mixture ECw from the two source volumes and conductivities.

## Decision rules

- **Well ECw at or below target:** no Ma Hawa water is required by the salinity-only equation.
- **Ma Hawa ECw above target:** the requested target is unreachable using those two sources.
- **Missing current field evidence:** retain a pending status rather than generating a real recommendation.
- **AWG constraint:** required freshwater must later be compared with measured Ma Hawa daily production and energy use. The current calculator does not claim that the required volume is available.
- **Other hazards:** EC mixing alone does not evaluate SAR, chloride, boron, bicarbonate, pH, infiltration, drainage or leaching requirements.
