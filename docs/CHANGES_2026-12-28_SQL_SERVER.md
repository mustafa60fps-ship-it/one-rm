# One RM Analytics and Mortgage: from Excel to SQL Server (28 Dec 2026)

**Goal:** the repo can be cloned to a secure server where SQL Server is the data source. These two modules now contain
no data and say so until SQL Server is connected. Steps: `docs/SQL_CONNECTION.md`.

The work was done in the local `CA-Platform-Dashboard` folder (branch `sql-source`, Create React App + Django) and
ported here to FastAPI + Vite/TypeScript.

## Removed

- `backend/data/`: `OneRMAnalyticsDummy8.xlsx`, `Mortgage.xlsx`, `OCTOBank_Mortgage_Dummy_Customers_10000.xlsx`.
- The numbers generated from them: the One RM data files are empty; `kprData.ts`, `rmPerfData.ts` and
  `frontend/public/er-sheets/` are gone, with their scripts `build_kpr_data.py` and `build_rm_data.py` and the npm
  commands `data:kpr` and `data:rm`.
- Hand-typed sample figures on the Mortgage pages (roll rates, cure and PTP rates, DPD trend, recovery): "Not in data".
- "Dummy data" labels on the One RM and Mortgage bulletins and exports.

The Excel files are still in the git history. To clone without it: `git clone --depth 1 --branch development <repo>`.

## Added

- Mortgage reads the SQL Server view `MORTGAGE_VIEW` live through the API: `DATA_SOURCE=sqlserver`, now the default in
  `backend/.env.example` and `config.py`. `excel`, `db` and `auto` still work. Kept in memory for `ONERM_CACHE_SECONDS`.
- `backend/sql/mortgage_view_template.sql`, and a Mortgage check in `test_db_connection.py`.
- `backend/tests/test_sql_source.py`: the SQL path of both modules without a server. It also writes the made-up rows
  the frontend tests use (`frontend/src/test/*.json`).

## Changed

- One RM: `DATA_SOURCE = 'database'` is the default in `db_settings.py`; a failed read never falls back to Excel.
- The Mortgage bulletin uses the same API data as the Mortgage pages. Before, it came from a different Excel file, so
  its figures could differ from the page.
- Product selection still opens the other products when there is no Mortgage data.
- ER sheets are not written from SQL data: files in `public/` can be downloaded by anyone who can open the site.

## Action needed

- An existing `backend/.env` with `DATA_SOURCE=excel` must be changed to `sqlserver`. `DATA_SOURCE=db` is not affected.

## Before using real data

- Not yet tested against a real SQL Server.
- After `build_onerm_data.py`, customer names and account numbers are inside the website files: restrict access to the
  site and never commit the filled files.
- The API has no sign-in yet, and its customer endpoints return customer-level rows.

## Checked

- Backend: pytest 14/14. Frontend: `tsc -b`, Vitest 8/8 and the production build OK.
- The Mortgage API gives identical results before and after the change when run on the old Excel file.
