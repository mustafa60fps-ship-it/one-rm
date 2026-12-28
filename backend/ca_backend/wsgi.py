"""WSGI entry point, for when the TADA team deploys the API on a server (e.g. IIS + wfastcgi, or waitress)."""
import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ca_backend.settings')
application = get_wsgi_application()
