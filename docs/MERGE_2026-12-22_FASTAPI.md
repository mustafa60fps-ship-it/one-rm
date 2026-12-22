# Merge of `development` into `main`: one codebase on FastAPI (22 Dec 2026)

**Goal:** `main` and `development` run the same app: **FastAPI** backend + **Vite / React / TypeScript** frontend. Django is gone.
**Tag:** `v2.0.0`

## Starting point

| Branch | Stack before the merge | What only it had |
|---|---|---|
| `main` (`33a123e`) | FastAPI + Vite/TS (`backend/`, `frontend/`) | The migration itself, including Kevin's Django mortgage API already ported to FastAPI (`backend/app/mortgage`) |
| `development` (`d4bb051`) | Create React App (JavaScript) + Django (`backend/config`, `backend/mortgage`, `backend/onerm`) | One RM work from 17-22 Dec (listed below) |

Both branches grew from the same 17 Dec snapshot (`f0e9230`). The merge brings `development`'s work into `main`'s layout, then records `development` as merged.
`development`'s Django and Create React App files are **not** carried over: `main` already has their FastAPI and TypeScript versions.

## Brought over from `development` (ported to TypeScript / FastAPI)

| What | Now in |
|---|---|
| Summary tab (replaces "Dashboard"; Kol 2 and above card; region charts) | `frontend/src/features/onerm/Summary.tsx` (new), `frontend/src/app/App.tsx` |
| Sharia vs Conventional section, Branch Type slicer, accounts line on bar charts, pie chart | `frontend/src/features/onerm/AuditeeProfile.tsx` |
| ER Testing: Excel export, PDF export, status per ER; ER pop-up sheet, CSV export and verification progress bar removed | `frontend/src/features/onerm/ErBreakdown.tsx`, `frontend/src/features/bulletin/Bulletin.tsx` (`ErReport`) |
| Bulletin key findings as fixed sentences filled with the Summary figures | `frontend/src/features/bulletin/Bulletin.tsx` (`RM_FINDINGS`) |
| Sample tab: Generate Sample button; check-status column removed | `frontend/src/features/onerm/SampleTab.tsx` |
| Branch Type and ER flags per account | `frontend/src/features/onerm/accounts.ts`, `backend/scripts/build_onerm_data.py` |
| Bar tooltips | `frontend/src/components/ui.tsx` (`HBars`) |
| Styles | `frontend/src/app/App.css` |
| Dataset Dummy3 -> **Dummy7** (split developer / agent name columns, `Facility Purpose`, `Branch Type`) | `backend/data/OneRMAnalyticsDummy7.xlsx`, `backend/scripts/build_onerm_data.py`, `backend/scripts/db_settings.py`, `backend/sql/onerm_view_template.sql` |
| Generated data rebuilt from Dummy7 (identical to `development`'s) | `frontend/src/features/onerm/data/rm*Data.ts`, `frontend/public/er-sheets/ER-01..10.xlsx` |
| Tests | `frontend/src/features/onerm/Summary.test.tsx`, `AuditeeProfile.test.tsx` (Vitest) |

## Removed

- Django: `backend/config`, `backend/mortgage`, `backend/onerm` (Django app), `backend/manage.py` from `development`. Their FastAPI versions are `backend/app/main.py`, `backend/app/mortgage`, `backend/app/onerm`.
- Create React App: `src/`, `public/`, `package.json` at the repo root of `development`; replaced by `frontend/`.
- `backend/data/OneRMAnalyticsDummy2.xlsx`, `OneRMAnalyticsDummy3.xlsx`, the Excel lock file `~$Dummy_Data_Wealth_Credit_Line.xlsx`, `backend/scripts/__pycache__/`.
- `frontend/public/samples/*.xlsx` (24 files): the Sample tab builds its Excel in the browser.

## Kept on purpose

- `backend/data/OCTOBank_Mortgage_Dummy_Customers_10000.xlsx`: the FastAPI mortgage API reads it by default (`MORTGAGE_EXCEL_PATH` in `backend/app/core/config.py`). `development` had removed it from `data/`.

## Also fixed

- `backend/scripts/onerm_branch_mapping.py` defaulted to the deleted Dummy2 file; it now defaults to Dummy7.

## Checked

- Frontend: `tsc -b` no errors, Vitest 6/6, `npm run build` OK, `oxlint` warnings only (the same kinds `main` already had).
- Backend: pytest 9/9; `/api/health`, `/api/onerm/regions`, `/api/onerm/er`, `/api/onerm/accounts` answer from Dummy7.

## How to run

See `README.md` ("Menjalankan (lokal)"): `uvicorn app.main:app` in `backend/` (port 8000), `npm run dev` in `frontend/` (port 3000).
