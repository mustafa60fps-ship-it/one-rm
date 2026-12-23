# One RM data source: Dummy7 -> Dummy8 (23 Dec 2026)

**Goal:** One RM Analytics reads everything from `OneRMAnalyticsDummy8.xlsx`, including region, city and branch type. The separate branch mapping file is gone.

The work was done in the local `CA-Platform-Dashboard` folder (Create React App + Django) and ported here to the FastAPI + Vite/TypeScript layout from `v2.0.0`. The generated data is identical in both.

## What changed

| Area | Change | Files |
|---|---|---|
| Source file | `OneRMAnalyticsDummy8.xlsx` added; `OneRMAnalyticsDummy7.xlsx` and `OneRM_Branch_Region_Mapping.xlsx` removed | `backend/data/` |
| Build script | City, Region and Branch Type come from the Data sheet's own columns, with no merge on `Branch_Code`. The build stops if a row has a missing or unknown region. Reads `Facility_Purpose` (Dummy7: `Facility Purpose`) | `backend/scripts/build_onerm_data.py` |
| Regions | Six new regions (below). "Syariah" and "Not mapped" are no longer One RM regions | build script, generated data |
| SQL Server path | `BRANCH_MAPPING_VIEW` removed; the One RM view must now supply the region, city and branch type columns | `backend/scripts/db_settings.py`, `db_connection.py`, `test_db_connection.py`, `backend/sql/onerm_view_template.sql` |
| API | `mapping` removed from the One RM responses and source info | `backend/app/onerm/service.py` |
| Screens and exports | Source notes, bulletin PDF and Excel Read_Me text no longer mention the mapping file; "Not mapped" note and style removed | `frontend/src/app/`, `features/bulletin/Bulletin.tsx`, `features/onerm/` |
| Generated files | Rebuilt with `npm run data:onerm` | `features/onerm/data/rm{Region,Er,Sample}Data.ts`, `frontend/public/er-sheets/ER-01..10.xlsx` |

## Figures (all 10,000 rows)

| Region | Accounts |
|---|---|
| Region 1 - Jakarta | 2,781 |
| Region 2 - Jawa Barat & Banten | 2,022 |
| Region 3 - Jawa Tengah & DIY | 902 |
| Region 4 - Jawa Timur, Bali & Nusa Tenggara | 1,720 |
| Region 5 - Sumatera | 1,551 |
| Region 6 - Kalimantan, Sulawesi & Indonesia Timur | 1,024 |

Branch Type: Conventional 9,875, Sharia 125. ER-02 to ER-09 counts match the workbook's Alert Rules sheet; ER-01 and ER-10 have no results in the source.

## Not changed

- Mortgage, Wealth Credit Line and ER dashboards use other datasets and keep their own region names, including "Syariah".
- `backend/scripts/onerm_branch_mapping.py`, the retired tool that created the mapping file, is still there. Nothing uses it, and its default input (Dummy7) no longer exists.

## Earlier work from the same session (21 Dec), already in `v2.0.0`

- One RM Summary tab redesigned to summarise the other tabs; its key findings and Sample blocks removed.
- Bulletin key findings are fixed sentences filled with the Summary's numbers.
