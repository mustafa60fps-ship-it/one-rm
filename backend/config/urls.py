"""Root URL configuration."""
from django.contrib import admin
from django.urls import include, path

from mortgage.views import api_root, health_check

urlpatterns = [
    path('', api_root, name='api-root'),
    path('admin/', admin.site.urls),
    path('api/health/', health_check, name='health-check'),
    path('api/v1/', include('mortgage.urls')),
    path('api/', include('onerm.urls')),  # One RM: /api/health, /api/onerm/...
]
