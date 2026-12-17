"""
Settings for the CA Platform API (FastAPI), read from environment variables.

The API only READS data: it reuses scripts/build_onerm_data.py, which reads Excel or SQL Server depending on
DATA_SOURCE in scripts/db_settings.py. The API itself has no database.

Before this runs anywhere but your own laptop (TADA team / server):
  - set CA_BACKEND_ALLOWED_ORIGINS to the dashboard's address (CORS), if the dashboard is served from another host
  - add sign-in (e.g. the bank's Windows / SSO login): the accounts endpoint returns customer-level rows
"""
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent      # my-app/backend
SCRIPTS_DIR = BACKEND_DIR / 'scripts'                      # data build scripts (shared with npm run data)

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

# How long the API keeps the data in memory before reading Excel / SQL Server again (seconds)
ONERM_CACHE_SECONDS = int(os.environ.get('ONERM_CACHE_SECONDS', '600'))

# Browser origins allowed to call the API directly. Locally Vite proxies /api, so none are needed.
ALLOWED_ORIGINS = [o for o in os.environ.get('CA_BACKEND_ALLOWED_ORIGINS', '').split(',') if o]
