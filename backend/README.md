# One RM Analytics & Consumer Lending — Backend (FastAPI)

Backend REST API berbasis **FastAPI** untuk dashboard **One RM Analytics**, **Consumer Lending (KPR Audit & Collection, WCL, Personal Loan)**, dan **CA Platform (ER Dashboard)**.

One RM dan Mortgage membaca **SQL Server** (lihat `docs/SQL_CONNECTION.md`) dan tidak berisi data sampai view-nya terhubung. Mortgage juga bisa membaca Excel atau **PostgreSQL** lewat `DATA_SOURCE` di `.env`.

## Struktur Direktori

```
backend/
├── app/
│   ├── main.py              # aplikasi FastAPI: /, /api/health, router
│   ├── core/                # config.py (env / .env), db.py (SQLAlchemy engine & session)
│   ├── mortgage/            # /api/v1/...
│   │   ├── models.py        # tabel mortgage_customers (SQLAlchemy)
│   │   ├── loader.py        # baca & normalisasi SQL Server / Excel / database
│   │   ├── analytics.py     # agregasi KPI, grafik, tabel per halaman frontend
│   │   ├── router.py        # endpoint /api/v1/...
│   │   └── import_excel.py  # import Excel -> database
│   └── onerm/               # /api/onerm/... (One RM Analytics, SQL Server atau Excel)
├── scripts/                 # build_*_data.py: membuat file data dashboard di frontend/src/features/*/data/
├── data/                    # file Excel sumber
├── sql/                     # schema.sql (DDL mortgage_customers), onerm_view_template.sql, mortgage_view_template.sql
├── tests/                   # pytest
└── docker-compose.yml       # PostgreSQL + pgAdmin
```

## Setup & Menjalankan Server

```bash
cd backend
py -m pip install --user -r requirements.txt
copy .env.example .env        # opsional
py -m uvicorn app.main:app --port 8000 --reload
```

Atau dari folder `frontend`: `npm run api`.
Dokumentasi interaktif (Swagger): http://localhost:8000/docs

## Endpoint API Utama
- `GET /api/health/` — status server, sumber data, DB engine, status file Excel
- `GET /api/v1/consumer-lending/overview/?region=Jakarta` — Main Menu, Region Selection, Regional Dashboard, Product Selection, Mortgage Slide View
- `GET /api/v1/kpr/dashboard/?region=All%20regions` — KPR Portfolio Audit & KPR Collection Monitoring
- `GET /api/v1/rm/analytics/?area=All%20areas` — One RM region list & opportunity cockpit
- `GET /api/v1/rm/performance/?area=All%20areas` — One RM Performance (scatter & peer benchmark)
- `GET /api/v1/wcl/dashboard/` — Wealth Credit Line Audit
- `GET /api/v1/er/dashboard/` — CA Platform ER Dashboard
- `GET /api/v1/mortgage/filters/` — opsi filter (region, branch, product, sales RCS, referal)
- `GET /api/v1/mortgage/customers/?region=Jakarta&npl=true&search=...&page=1` — daftar nasabah/fasilitas (paginated)
- `GET /api/v1/mortgage/customers/<account_no>/` — detail satu rekening
- `GET /api/onerm/regions`, `/api/onerm/er`, `/api/onerm/accounts?region=...`, `POST /api/onerm/refresh` — One RM Analytics (lihat `docs/SQL_CONNECTION.md`)

## Migrasi ke PostgreSQL
1. Jalankan PostgreSQL, misalnya `docker compose up -d` (pakai default di `docker-compose.yml`).
2. Ubah `backend/.env`:
   ```env
   DB_ENGINE=postgresql
   DB_NAME=onerm
   DB_USER=onerm_user
   DB_PASSWORD=onerm_password
   DB_HOST=localhost
   DB_PORT=5432
   DATA_SOURCE=db
   ```
3. Buat tabel & import Excel (file tidak disertakan):
   ```bash
   py -m app.mortgage.import_excel --truncate --path data/file.xlsx
   ```
   (tabel dibuat otomatis bila belum ada; `sql/schema.sql` berisi DDL yang sama untuk DBA)
4. Semua endpoint `/api/v1/...` otomatis membaca dari PostgreSQL tanpa mengubah frontend.

## Test

```bash
cd backend
py -m pytest tests -q
```
