"""API v1 URL routing."""
from django.urls import path

from mortgage import views

urlpatterns = [
    path('consumer-lending/overview/', views.consumer_lending_overview_view, name='consumer-lending-overview'),
    path('kpr/dashboard/', views.kpr_dashboard_view, name='kpr-dashboard'),
    path('rm/analytics/', views.rm_analytics_view, name='rm-analytics'),
    path('rm/performance/', views.rm_performance_view, name='rm-performance'),
    path('wcl/dashboard/', views.wcl_dashboard_view, name='wcl-dashboard'),
    path('er/dashboard/', views.er_dashboard_view, name='er-dashboard'),
    path('mortgage/filters/', views.mortgage_filters_view, name='mortgage-filters'),
    path('mortgage/customers/', views.mortgage_customer_list_view, name='mortgage-customer-list'),
    path('mortgage/customers/<str:account_no>/', views.mortgage_customer_detail_view, name='mortgage-customer-detail'),
]
