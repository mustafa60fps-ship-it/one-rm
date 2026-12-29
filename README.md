# one-rm

# CA Platform — One RM Analytics & Consumer Lending

Dashboard audit: **CA Platform (ER Dashboard)**, **One RM Analytics**, dan **Consumer Lending** (KPR, Personal Loan, Wealth Credit Line).

```
my-app/
├── backend/    FastAPI (Python): API yang membaca SQL Server  → backend/README.md
├── frontend/   React + TypeScript (Vite)
└── docs/       SQL_CONNECTION.md: menghubungkan One RM dan Mortgage ke SQL Server
```

> **One RM Analytics dan Mortgage tidak berisi data** sampai SQL Server terhubung: lihat `docs/SQL_CONNECTION.md`.
> ER Dashboard, Personal Loan, dan Wealth Credit Line menampilkan "Not Connected Yet". Tidak ada data Excel atau dummy di repo ini.

## Menjalankan (lokal)

Dua terminal:

```bash
# 1. Backend  → http://localhost:8000  (Swagger: /docs)
cd backend
py -m pip install --user -r requirements.txt     # sekali saja
py -m uvicorn app.main:app --port 8000 --reload

# 2. Frontend → http://localhost:3000
cd frontend
npm install                                       # sekali saja
npm run dev
```

Vite meneruskan semua request `/api/...` dari port 3000 ke backend di port 8000 (`frontend/vite.config.ts`).

## Frontend: struktur folder

```
frontend/src/
├── main.tsx            entry point
├── app/                App.tsx (navigasi antar layar), App.css, index.css, test
├── components/         komponen UI bersama: ui.tsx (Page, KpiRow, Panel, ...), charts.tsx (grafik & tabel)
├── config/             env.ts (alamat API), theme.ts (warna)
├── features/           satu folder per modul
│   ├── home/           menu utama, tipe data overview
│   ├── er/             CA Platform ER dashboard
│   ├── mortgage/       KPR audit & collection, Personal Loan
│   ├── wcl/            Wealth Credit Line
│   ├── onerm/          One RM Analytics (Summary, Auditee Profile, ER breakdown, Sample, RM performance)
│   └── bulletin/       bulletin PDF (Mortgage, One RM, laporan ER Testing)
├── lib/                api.ts (fetch + useApiData), format.ts, xlsxWriter.ts
└── types/              tipe bersama (navigation.ts)
```

Semua angka dibaca dari SQL Server lewat API; tidak ada file data di frontend (`test/*.json` hanya baris buatan untuk test).

## Perintah frontend (di folder `frontend`)

| Perintah | Fungsi |
|---|---|
| `npm run dev` | dev server di http://localhost:3000 |
| `npm run build` | cek tipe + build production ke `frontend/build/` |
| `npm test` | Vitest |
| `npm run lint` | oxlint |
| `npm run api` | menjalankan backend FastAPI (sama dengan perintah di atas) |
| `npm run check:onerm` | membaca One RM dari SQL Server dan mencetak totalnya untuk dicocokkan (tidak mengubah apa pun) |
| `npm run db:test` | cek koneksi SQL Server (One RM dan Mortgage) |

Alamat API untuk build server: set `VITE_API_BASE_URL` di `frontend/.env.local` (kosong = alamat yang sama dengan dashboard).
