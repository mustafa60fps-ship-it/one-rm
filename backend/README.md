# One RM Analytics & Consumer Lending — Django Backend

Backend REST API berbasis Python Django + Django REST Framework untuk dashboard **One RM Analytics**, **Consumer Lending (KPR Audit & Collection, WCL, Personal Loan)**, dan **CA Platform (ER Dashboard)**.

Saat ini berjalan langsung membaca dummy dataset Excel (`OCTOBank_Mortgage_Dummy_Customers_10000.xlsx`) dan sudah siap bermigrasi ke **PostgreSQL** kapan saja melalui konfigurasi `.env` + Django ORM + management command import.

## Struktur Direktori
- `config/`: konfigurasi Django (`settings.py`, `urls.py`, switch SQLite/PostgreSQL).
- `mortgage/`:
  - `models.py`: model `MortgageCustomer` (skema PostgreSQL-ready untuk seluruh 35 kolom Excel).
  - `services/excel_loader.py`: reader & normalizer Excel (menangani format tanggal serial Excel `Open_Date`, format tanggal pada `Status` & `NPL FLAG`) + loader ORM DB.
  - `services/analytics.py`: agregasi KPI, grafik, tabel, dan drill-down sesuai layout halaman frontend.
  - `management/commands/import_mortgage_excel.py`: importer batch dari Excel ke SQLite/PostgreSQL.
  - `views.py` & `urls.py`: REST API endpoints (`/api/v1/...`).

## Setup & Menjalankan Server (Mode Excel - Saat Ini)

```bash
cd backend
cp .env.example .env
source .venv/bin/activate
python manage.py migrate
python manage.py runserver 8000
```

## Endpoint API Utama
- `GET /api/health/` — status server, DB engine, dan status file Excel
- `GET /api/v1/consumer-lending/overview/?region=Jakarta` — Main Menu, Region Selection, Regional Dashboard, Product Selection, Mortgage Slide View
- `GET /api/v1/kpr/dashboard/?region=All%20regions` — KPR Portfolio Audit & KPR Collection Monitoring
- `GET /api/v1/rm/analytics/?area=All%20areas` — One RM Analytics (Region list & Opportunity cockpit)
- `GET /api/v1/rm/performance/?area=All%20areas` — One RM Performance (Quantity vs Quality scatter & peer benchmark)
- `GET /api/v1/wcl/dashboard/` — Wealth Credit Line Audit
- `GET /api/v1/er/dashboard/` — CA Platform ER Dashboard
- `GET /api/v1/mortgage/filters/` — Daftar opsi filter (region, branch, product, sales RCS, referal)
- `GET /api/v1/mortgage/customers/?region=Jakarta&npl=true&search=...&page=1` — Daftar detail nasabah/fasilitas (paginated)
- `GET /api/v1/mortgage/customers/<account_no>/` — Detail satu rekening

## Migrasi ke PostgreSQL (Kedepannya)
1. Siapkan database PostgreSQL (misal `createdb one_rm`).
2. Ubah `backend/.env`:
   ```env
   DB_ENGINE=postgresql
   DB_NAME=one_rm
   DB_USER=postgres
   DB_PASSWORD=your_password
   DB_HOST=localhost
   DB_PORT=5432
   DATA_SOURCE=db
   ```
3. Jalankan migrasi skema & import data Excel ke PostgreSQL:
   ```bash
   python manage.py migrate
   python manage.py import_mortgage_excel --truncate
   ```
4. Semua endpoint API otomatis membaca dari PostgreSQL tanpa mengubah kode frontend.
