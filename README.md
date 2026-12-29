# CCF Import Checker

Finds errors in carbon footprint data before it is imported.

## How to use it

A carbon specialist receives a customer's corporate carbon footprint (CCF) file and needs to know quickly what is wrong with it before it goes into the accounting software. This tool reads a CSV file and lists the errors. It does not edit data or track decisions. It runs entirely in the browser: the file is never uploaded.

The page opens empty and waits for a file. "Load sample data" shows results for a fictional German machine builder, with illustrative emission factors and 12 planted errors.

## The 8 rules

| # | Rule | Group | Severity | What triggers it |
|---|---|---|---|---|
| 1 | Unit mismatch | Accuracy | High | Activity unit and factor unit cannot be converted into each other |
| 2 | Wrong calculation | Accuracy | High | Amount x factor differs from `tco2e` by more than 1% of the recalculated value |
| 3 | 1,000x error | Accuracy | High | Reported value is 900 to 1,100 times too high or too low (replaces rule 2) |
| 4 | Possible duplicate | Accuracy | Medium | Same site, scope, category, amount and unit; one finding per extra copy |
| 5 | Wrong region | Representativeness | Medium, Global: Low | `ef_region` does not match `activity_country`. "EU" is accepted for EU countries except in Scope 2 (electricity, heat, steam, cooling) |
| 6 | Missing category | Completeness | High | A Scope 3 category (3.1 to 3.15) has no data and no exclusion reason, for the company as a whole |
| 7 | No source | Reliability | Medium | `ef_source` is empty |
| 8 | Verified without proof | Reliability | Medium | `verified` is yes, but verifier, standard or date is empty |

A row with no `amount` and a reason in `note` is an exclusion. Excluded rows are skipped by every rule except rule 6.

**tCO2e affected:** for rules 2 and 3, the gap between recalculated and reported; otherwise the row's reported value; unknown for a missing category.

**Reported total:** the sum of `tco2e` as written, without excluded rows. Where a site has both Scope 2 methods, only market-based is counted. Errors are not corrected in the total.

Checks based on the GHG Protocol's accounting principles and data quality indicators. Thresholds are the author's own. This is not a verification and is not endorsed by the GHG Protocol.

## Input

A CSV file with these columns (any order, extra columns are ignored):

`row_id, site, activity_country, description, scope, category, amount, unit, ef_value, ef_unit, ef_source, ef_region, tco2e, verified, verifier, verification_standard, verification_date, note`

- `scope`: 1, 2 or 3. `category`: 3.1 to 3.15 for Scope 3, `market-based` or `location-based` for Scope 2.
- `ef_unit`: mass of CO2e per unit, for example `kg CO2e/kWh` or `t CO2e/t`.
- `activity_country`: where the activity happens (for purchased goods, where the supplier produces).
- Separator: comma or semicolon. Numbers: German (`1.234,56`) or English (`1,234.56`), one format per file. If the file does not settle which, the page asks.

## Limits

- Passing all 8 rules does not mean the data is correct. The rules do not judge whether a factor is plausible, current or suitable for the material, or whether an amount is realistic.
- A missing Scope 1 or Scope 2 source, or a missing site, is not detected.
- Categories are checked for the company as a whole, so a gap at one site is not reported.
- Duplicates are only "possible": two equal monthly invoices will be flagged, and the same activity entered with a different amount or unit will not.
- Units are converted only within mass, energy, volume, distance, tonne-km, passenger-km and currency. Densities and heating values are not applied. Other units must be written identically on both sides.
- Regions are compared by country name or two-letter code for EU countries and a short list of others. Sub-national regions (grid zones, US states) are reported as a mismatch.
- A verification date is only checked for presence, not for its format or age.
- Spreadsheet programs may turn category `3.10` into `3.1`. The tool cannot tell, so category 3.10 then shows as missing.
- Files up to 5 MB. Excel files (`.xlsx`) must be saved as CSV first.

## Run it

Double-click `index.html`. No installation or server is needed.

Tests need Node.js 18 or newer and no packages:

```
node --test
```

| File | Content |
|---|---|
| `parse.js` | CSV reading, number formats, column checks |
| `rules.js` | The 8 rules and the total |
| `app.js` | Interface |
| `sample-data.js` | Fictional sample |
| `tests/` | Automated tests, a clean version of the sample and three industry data sets |

## Test data sets

Besides the sample, `tests/` holds three fictional industry files you can also load through the upload box. Companies, numbers and emission factors are invented and illustrative. Each file has errors planted on purpose, and `tests/datasets.test.js` checks that exactly these are found.

| File | Company type | Planted errors |
|---|---|---|
| `aluminium-austria.csv` | Aluminium remelting and extrusion, Austria | 1,000x too low (primary ingot), EU factor for Scope 2 electricity, China-made input with an Austrian factor, missing source, duplicate row, missing category 3.10 |
| `steel-italy.csv` | Electric arc furnace steel, Italy | Unit mismatch (kg with a per-m3 factor), wrong calculation (market-based electricity), verified without standard, global factor (low), missing category 3.2 |
| `copper-rod-norway.csv` | Copper rod, Norway | Wrong calculation (propane), 1,000x too high (copper cathode), EU factor for Norway (an EEA country, not an EU member), missing source, duplicate row, missing category 3.6 |