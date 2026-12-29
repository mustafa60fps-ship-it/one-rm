"""
Settings for the CA Platform API, read from environment variables or backend/.env (see .env.example).

The data source is always SQL Server: its server, database and view names are in scripts/db_settings.py.

Before this runs anywhere but your own laptop (TADA team / server):
  - set CORS_ALLOWED_ORIGINS to the dashboard's address, if the dashboard is served from another host
  - add sign-in (e.g. the bank's Windows / SSO login): the customer endpoints return customer-level rows
"""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]          # my-app/backend
SCRIPTS_DIR = BACKEND_DIR / 'scripts'                      # db_settings, db_connection, build_onerm_data

load_dotenv(BACKEND_DIR / '.env')

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

# ---------- SQL Server cache ----------
# How long the API keeps the One RM and Mortgage data in memory before reading SQL Server again (seconds)
ONERM_CACHE_SECONDS = int(os.getenv('ONERM_CACHE_SECONDS', '600'))

# ---------- CORS ----------
# Browser origins allowed to call the API directly. Locally Vite proxies /api, so this is only for other setups.
CORS_ALLOWED_ORIGINS = [o.strip() for o in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if o.strip()]
