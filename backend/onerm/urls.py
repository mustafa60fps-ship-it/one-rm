from django.urls import path

from . import views

urlpatterns = [
    path('health', views.health),
    path('onerm/regions', views.regions),
    path('onerm/er', views.er),
    path('onerm/accounts', views.accounts),
    path('onerm/refresh', views.refresh),
    path('mortgage', views.mortgage),
    path('mortgage/refresh', views.mortgage_refresh),
]
