"""
Settings for the CA Platform API, read from environment variables or backend/.env (see .env.example).

Two separate data switches:
  - DATA_SOURCE (this file / .env) : Mortgage, KPR, RM performance, consumer-lending endpoints (/api/v1/...)
        'sqlserver' = read the view MORTGAGE_VIEW in scripts/db_settings.py (default),  'excel' = read MORTGAGE_EXCEL_PATH,
         'db' = read the mortgage_customers table,  'auto' = table if it has rows
  - DATA_SOURCE in scripts/db_settings.py : One RM Analytics endpoints (/api/onerm/...), Excel or SQL Server

Before this runs anywhere but your own laptop (TADA team / server):
  - set CORS_ALLOWED_ORIGINS to the dashboard's address, if the dashboard is served from another host
  - add sign-in (e.g. the bank's Windows / SSO login): the customer endpoints return customer-level rows
"""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]          # my-app/backend
SCRIPTS_DIR = BACKEND_DIR / 'scripts'                      # data build scripts (shared with npm run data)
DATA_DIR = BACKEND_DIR / 'data'
FRONTEND_FEATURES = BACKEND_DIR.parent / 'frontend' / 'src' / 'features'

load_dotenv(BACKEND_DIR / '.env')

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))


def _path(env_key: str, default: Path) -> Path:
    raw = os.getenv(env_key, '').strip()
    if not raw:
        return default
    p = Path(raw).expanduser()
    return p if p.is_absolute() else (BACKEND_DIR / p).resolve()


# ---------- Mortgage data (/api/v1/...) ----------
DATA_SOURCE = os.getenv('DATA_SOURCE', 'sqlserver').strip().lower()        # sqlserver | excel | db | auto
MORTGAGE_EXCEL_PATH = _path('MORTGAGE_EXCEL_PATH', DATA_DIR / 'mortgage_customers.xlsx')   # not included

# Generated dashboard files that the WCL and ER endpoints serve (built by scripts/build_*_data.py)
WCL_DATA_FILE = FRONTEND_FEATURES / 'wcl' / 'data' / 'wclData.ts'
ER_DATA_FILE = FRONTEND_FEATURES / 'er' / 'data' / 'erData.ts'

# ---------- Database: sqlite (default, backend/db.sqlite3) or postgresql ----------
DB_ENGINE = os.getenv('DB_ENGINE', 'sqlite').strip().lower()
if DB_ENGINE in {'postgresql', 'postgres'}:
    DB_ENGINE = 'postgresql'
    DATABASE_URL = 'postgresql+psycopg://{u}:{p}@{h}:{port}/{n}'.format(
        u=os.getenv('DB_USER', 'postgres'), p=os.getenv('DB_PASSWORD', ''), h=os.getenv('DB_HOST', 'localhost'),
        port=os.getenv('DB_PORT', '5432'), n=os.getenv('DB_NAME', 'one_rm'),
    )
else:
    DB_ENGINE = 'sqlite'
    DATABASE_URL = f"sqlite:///{BACKEND_DIR / 'db.sqlite3'}"
DATABASE_URL = os.getenv('DATABASE_URL', DATABASE_URL)       # full override, e.g. for tests

# ---------- SQL Server cache ----------
# How long the API keeps the One RM data, and the Mortgage view (DATA_SOURCE=sqlserver), in memory before reading Excel / SQL Server again (seconds)
ONERM_CACHE_SECONDS = int(os.getenv('ONERM_CACHE_SECONDS', '600'))

# ---------- CORS ----------
# Browser origins allowed to call the API directly. Locally Vite proxies /api, so this is only for other setups.
CORS_ALLOWED_ORIGINS = [o.strip() for o in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if o.strip()]
