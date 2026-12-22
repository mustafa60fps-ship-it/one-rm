# Changes since the 17 Dec 2026 push

**Previous version:** commit `f0e9230` "Snapshot before FastAPI + Vite/TypeScript migration" (17 Dec 2026), the last push of this React (Create React App) dashboard.
**This version:** the local app as of 22 Dec 2026 (commit "One RM Analytics: Auditee Profile, ER section, ..."), merged into `development`.

**Why `development` and not `migrate/fastapi-vite-ts`:** this app is still Create React App (JavaScript) with a Django API, the same setup as `development`.
The migration branch is a different project layout (`frontend/` with Vite + TypeScript, FastAPI backend). Pushing this app there would undo that migration.
Kevin's Django backend (17 Dec, `861e14b`) was already on `development`, so this push is a **merge** that keeps his work (see "Merge with Kevin's backend" at the end).

Size of the change (code only, generated sample data left out): 35 files, +949 / -411 lines.

---

## Added

| What | Where | Details |
|---|---|---|
| **Summary tab** (One RM region page) | `src/rmSummary.js` (new) | Replaces the old "Dashboard" tab. One band per tab: Auditee Profile (accounts, Kolektibilitas bars, outstanding by branch type) and One RM Analytics Testing (potential issues by ER, branches with most flagged accounts). Same data and rules as those tabs; reads Actual Issue entries the ER tab saved in the browser. |
| Region comparison charts | `src/App.js` | "Outstanding by region" and "Potential issues by region" bars on the Summary tab; the selected area is highlighted. |
| **Sharia vs Conventional** section | `src/rmAuditeeProfile.js` | New first section of Auditee Profile, based on the new `Branch Type` column. Includes a pie chart. |
| Branch Type slicer | `src/rmAuditeeProfile.js`, `src/rmAccounts.js` | Each Auditee Profile section can filter by Sharia / Conventional (was "Not in data" before). |
| Accounts line on bar charts | `src/rmAuditeeProfile.js` | Grouped bar charts show the number of accounts as a line in its own band above the bars, with a tag per point. |
| ER Testing: **Excel export** | `src/rmErSection.js` | One workbook: Read_Me sheet, Summary sheet, then one sheet per ER with its flagged accounts. |
| ER Testing: **PDF export** | `src/rmErSection.js`, `src/bulletin.js` (`ErReport`) | Card flow (Total ER > No Potential / Potential > Actual Issue, verification progress), ER breakdown table and every flagged account. |
| ER Testing: status per ER | `src/rmErSection.js` | Not done / In progress / Done dropdown per ER, plus summary cards (Total ER, No Potential Issue, Potential Issue, Actual Issue, Verification progress). |
| Bulletin key findings | `src/bulletin.js` (`RM_FINDINGS`) | Fixed sentences filled with the Summary figures; red marker on NPL, Kol 2, flagged accounts and unverified ERs. |
| Sample tab: **Generate Sample** button | `src/rmSampleTab.js` | The table is built only when you click Generate; it keeps the filters of that click and warns when the filters changed since. |
| ER flags per account | `scripts/build_onerm_data.py`, `src/rmAccounts.js` | Each account carries which ERs flag it (`ers` bit mask), used by the exports. |
| Bar tooltips | `src/components.js` | Hovering a horizontal bar shows its label and value. |
| Tests | `src/rmSummary.test.js`, `src/rmAuditeeProfile.test.js` (new) | Summary figures match the tabs and the region list; bulletin findings; Sharia vs Conventional figures and section order. |
| Run guide | `HOW_TO_RUN.md` (new) | How to run the dashboard, rebuild data, use Anaconda without Node.js, and connect SQL Server. |
| New dataset | `data/OneRMAnalyticsDummy7.xlsx` | The One RM source is now Dummy7. |

## Removed

| What | Where | Why |
|---|---|---|
| "Not in the One RM data source" panel | `src/App.js` | Replaced by the Summary tab. |
| ER sheet pop-up per ER (table per branch/region, hit rate, "Link to ER") | `src/rmErSection.js` | Replaced by the Excel and PDF exports. |
| CSV export of Actual Issues | `src/rmErSection.js` | Actual Issues now go into the PDF / Excel exports. |
| "Status Pengecekan" column, filter and progress bar in the Sample tab | `src/rmSampleTab.js` | Check status is now filled in the downloaded Excel, not stored in the app. |
| "Branch (Syariah/Konvensional): Not in data" note | `src/rmAuditeeProfile.js` | The data now has a Branch Type column. |
| Pre-built sample files (24 files) | `public/samples/*.xlsx` | No longer used: the Sample tab builds the Excel in the browser. |
| Old datasets | `data/OneRMAnalyticsDummy2.xlsx`, `data/OneRMAnalyticsDummy3.xlsx`, `data/OCTOBank_Mortgage_Dummy_Customers_10000.xlsx` | Replaced by Dummy7 / not used by the scripts. (Kevin's mortgage API reads the OCTOBank file from `~/Downloads` by default, not from `data/`.) |
| Excel lock file, Python cache files | `data/~$Dummy_Data_Wealth_Credit_Line.xlsx`, `scripts/__pycache__/` | Should not have been in git; `__pycache__/` and `*.pyc` are now in `.gitignore`. |

## Changed

| What | Where | Details |
|---|---|---|
| Tab name "Dashboard" -> "Summary" | `src/App.js` | One RM region page. |
| Data source Dummy3 -> Dummy7 | `scripts/build_onerm_data.py`, `scripts/db_settings.py`, `sql/onerm_view_template.sql`, generated `src/rm*Data.js` | Dummy7 splits "Developer/Property Agent Name" into `Developer Name` and `Property Agent Name`, renames `Facility_Purpose` to `Facility Purpose`, and adds `Branch Type`. The script combines the two name columns again and keeps the 6 dashboard regions from the mapping file (Dummy7's own City/Region columns are ignored). The SQL view template lists the new columns. |
| Auditee Profile section order | `src/rmAuditeeProfile.js` | Sharia vs Conventional, Property, CIF, Condition, Sales Performance, Booking Trend, Monthly Booking Trend. CIF Breakdown groups by **plafond** per CIF (was outstanding). |
| Bulletin layout | `src/bulletin.js` | Preview supports a card-flow page; tables can be dense. |
| Generated data | `src/rmSampleData.js`, `src/rmErData.js`, `src/rmRegionData.js`, `public/er-sheets/ER-01..10.xlsx` | Rebuilt from Dummy7 (do not edit by hand). |
| Styles | `src/App.css` | +63 lines for the Summary tab, pie chart, accounts line and export bars. |
| `package-lock.json` | | npm metadata only ("peer" flags); no dependency changes. |

---

## Merge with Kevin's backend (on `development`)

`development` already had Kevin's commit `861e14b` (Django + DRF backend, mortgage API, and pages loading data from the API). Both were kept:

- **Backend:** one Django project, Kevin's `backend/config`. The One RM app (`backend/onerm`) is added to its `INSTALLED_APPS` and URLs, so both APIs run from `python backend/manage.py runserver 8000`:
  Kevin's `/api/health/`, `/api/v1/...` and the One RM `/api/health`, `/api/onerm/regions`, `/api/onerm/er`, `/api/onerm/accounts`.
  The separate `backend/ca_backend` project was dropped (its two One RM settings moved to `config/settings.py`). Env vars are Kevin's (`DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, ... see `backend/.env.example`).
- **One RM pages** (region list, region page): use this version (generated data files), because they were redesigned; Kevin's API version showed the older funnel layout.
- **Consumer lending, KPR, ER Dashboard, WCL pages:** keep Kevin's API loading. KPR pages also keep this version's "Export bulletin (PDF)" button.
- `src/api.js`: Kevin's `useApiData` hook plus the One RM endpoint functions.
- `src/App.test.js`: the One RM region-list test now checks the generated data instead of a mocked API.

Checked after the merge: `npm test` 6/6 pass, `npm run build` compiles (one existing warning: unused `ER_RESULT_TEXT` in `src/bulletin.js`), `manage.py check` has no issues, Kevin's mortgage tests pass (7, 1 skipped), and the One RM endpoints answer.
