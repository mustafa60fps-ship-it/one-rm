from django.contrib import admin

from .models import MortgageCustomer


@admin.register(MortgageCustomer)
class MortgageCustomerAdmin(admin.ModelAdmin):
    list_display = (
        'account_no',
        'customer_cif',
        'customer_name',
        'region',
        'branch_name',
        'product_description',
        'status',
        'kolektibilitas',
        'days_past_due',
        'npl_flag',
        'balance_idr',
    )
    list_filter = ('region', 'status', 'kolektibilitas', 'npl_flag', 'primary_secondary', 'product_description')
    search_fields = ('account_no', 'customer_cif', 'customer_name', 'sales_rcs', 'branch_name')
    readonly_fields = ('created_at', 'updated_at')
