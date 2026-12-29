# One RM Analytics & Consumer Lending — Backend (FastAPI)

Backend REST API berbasis **FastAPI** untuk dashboard **One RM Analytics**, **Consumer Lending (KPR Audit & Collection, WCL, Personal Loan)**, dan **CA Platform (ER Dashboard)**. Personal Loan, WCL, dan ER belum punya sumber data, jadi belum punya endpoint.

One RM dan Mortgage membaca **SQL Server** (lihat `docs/SQL_CONNECTION.md`) dan tidak berisi data sampai view-nya terhubung. Tidak ada sumber data lain.

## Struktur Direktori

```
backend/
├── app/
│   ├── main.py              # aplikasi FastAPI: /, /api/health, router
│   ├── core/                # config.py (env / .env)
│   ├── mortgage/            # /api/v1/...
│   │   ├── loader.py        # baca & normalisasi SQL Server
│   │   ├── analytics.py     # agregasi KPI, grafik, tabel per halaman frontend
│   │   └── router.py        # endpoint /api/v1/...
│   └── onerm/               # /api/onerm/... (One RM Analytics)
├── scripts/                 # db_settings.py (diisi), db_connection.py, test_db_connection.py, build_onerm_data.py (perhitungan One RM)
├── sql/                     # onerm_view_template.sql, mortgage_view_template.sql
└── tests/                   # pytest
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
- `GET /api/health/` — status server, kapan One RM terakhir dibaca
- `GET /api/v1/consumer-lending/overview/?region=Jakarta` — Main Menu, Region Selection, Regional Dashboard, Product Selection, Mortgage Slide View
- `GET /api/v1/kpr/dashboard/?region=All%20regions` — KPR Portfolio Audit & KPR Collection Monitoring
- `GET /api/v1/rm/performance/?area=All%20areas` — One RM Performance (scatter & peer benchmark)
- `GET /api/v1/mortgage/filters/` — opsi filter (region, branch, product, sales RCS, referal)
- `GET /api/v1/mortgage/customers/?region=Jakarta&npl=true&search=...&page=1` — daftar nasabah/fasilitas (paginated)
- `GET /api/v1/mortgage/customers/<account_no>/` — detail satu rekening
- `GET /api/onerm/regions`, `/api/onerm/er`, `/api/onerm/accounts?region=...`, `POST /api/onerm/refresh` — One RM Analytics (lihat `docs/SQL_CONNECTION.md`)

## Test

```bash
cd backend
py -m pytest tests -q
```
