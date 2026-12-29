# No Excel or dummy data anywhere (29 Dec 2026)

Branch `development-2`, made from `development` plus the agent / developer columns. Same folders, FastAPI and Vite.

## Changed

- **One RM Analytics** reads SQL Server live through `/api/onerm/...` (`frontend/src/features/onerm/data.ts`) instead of
  generated files, so there is nothing to rebuild and no customer data inside the website files.
- **Mortgage** reads SQL Server only.
- **ER Dashboard, Personal Loan, Wealth Credit Line** say "Not Connected Yet".
- **Auditee Profile:** a Region dropdown and, under it, an Area dropdown. `ONERM_VIEW` needs one more column, `Area`.
- Actual Issue and Status entries are kept per data source, so entries typed against the old dummy data are not shown.

## Removed

- The last Excel file, `erData.ts`, `wclData.ts`, `sampleData.ts` and the scripts that made them.
- The Excel option (`DATA_SOURCE`, `MORTGAGE_EXCEL_PATH`) and the PostgreSQL / SQLite table `mortgage_customers`, which only
  the Excel import could fill (`import_excel.py`, `models.py`, `db.py`, `schema.sql`, `docker-compose.yml`).
- `/api/v1/rm/analytics/`: no page used it, and part of its figures were fixed percentages, not data.

The Excel files are still in the git history. To clone without it: `git clone --depth 1 --branch development-2 <repo>`.

## Before using real data

- Not yet tested against a real SQL Server.
- The API has no sign-in yet, and its customer endpoints return customer-level rows.
