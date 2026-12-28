"""
Django settings for the CA Platform API (skeleton).

The API only READS data: it reuses scripts/build_onerm_data.py and build_kpr_data.py, which read SQL Server or Excel
depending on DATA_SOURCE in scripts/db_settings.py. Django itself needs no database, so DATABASES is empty
(no migrations, no admin, no db.sqlite3 file).

Before this runs anywhere but your own laptop (TADA team / server):
  - set the environment variable CA_BACKEND_SECRET_KEY to a long random value
  - set CA_BACKEND_DEBUG=0 and list the server name in CA_BACKEND_ALLOWED_HOSTS
  - add sign-in (e.g. the bank's Windows / SSO login): the account endpoint returns customer-level rows
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent          # backend/
PROJECT_DIR = BASE_DIR.parent                               # my-app/
SCRIPTS_DIR = PROJECT_DIR / 'scripts'

DEBUG = os.environ.get('CA_BACKEND_DEBUG', '1') == '1'
SECRET_KEY = os.environ.get('CA_BACKEND_SECRET_KEY') or ('local-dev-only-not-secret' if DEBUG else None)
if not SECRET_KEY:
    raise RuntimeError('Set the CA_BACKEND_SECRET_KEY environment variable (required when CA_BACKEND_DEBUG=0).')

ALLOWED_HOSTS = [h for h in os.environ.get('CA_BACKEND_ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',') if h]

INSTALLED_APPS = ['onerm']
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.common.CommonMiddleware',
]
ROOT_URLCONF = 'ca_backend.urls'
WSGI_APPLICATION = 'ca_backend.wsgi.application'
DATABASES = {}
TEMPLATES = []
USE_TZ = True
TIME_ZONE = 'Asia/Jakarta'

# How long the API keeps the data in memory before reading SQL Server again (seconds)
ONERM_CACHE_SECONDS = int(os.environ.get('ONERM_CACHE_SECONDS', '600'))
