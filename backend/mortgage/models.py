"""Django ORM models for Mortgage Portfolio & CA Platform analytics.

Designed to store the OCTOBank Mortgage customer dataset in PostgreSQL (or SQLite
during local development) while preserving all fields from the Excel extract.
"""
from django.db import models


class MortgageCustomer(models.Model):
    """Represents one mortgage facility/account row from the Mortgage extract."""

    STATUS_ACTIVE = 1
    STATUS_CLOSED = 2
    STATUS_RESTRUCTURED = 3
    STATUS_CHOICES = [
        (STATUS_ACTIVE, 'Active'),
        (STATUS_CLOSED, 'Closed'),
        (STATUS_RESTRUCTURED, 'Restructured'),
    ]

    account_no = models.CharField(max_length=19, unique=True)
    customer_cif = models.BigIntegerField(unique=True, db_index=True)
    customer_name = models.CharField(max_length=100)
    facility_id = models.BigIntegerField(unique=True, db_index=True)

    branch_code = models.CharField(max_length=20, db_index=True)
    branch_name = models.CharField(max_length=100, db_index=True)
    region = models.CharField(max_length=80, db_index=True)
    primary_secondary = models.CharField(max_length=32, db_index=True)

    sales_rcs = models.CharField(max_length=100, db_index=True)
    sales_branch_rcs = models.CharField(max_length=100)
    parking_branch_rcs = models.CharField(max_length=100)

    referal = models.CharField(max_length=80, db_index=True)
    developer_agent_name = models.CharField(max_length=150)
    developer_category = models.CharField(max_length=80)

    periode_audit = models.CharField(max_length=12, db_index=True)
    updated_dpd = models.IntegerField(default=0)

    product_id = models.CharField(max_length=20, db_index=True)
    product_description = models.CharField(max_length=120, db_index=True)
    sbu_code = models.IntegerField()
    sbu_name = models.CharField(max_length=80)

    kolektibilitas = models.SmallIntegerField(db_index=True)
    days_past_due = models.IntegerField(default=0, db_index=True)

    original_balance_idr = models.BigIntegerField(default=0)
    balance_idr = models.BigIntegerField(default=0)
    release_amount = models.BigIntegerField(default=0)

    open_date = models.DateField(db_index=True)
    maturity_date = models.DateField()
    paid_off_date = models.DateField(null=True, blank=True)
    system_date = models.DateField()

    status = models.SmallIntegerField(choices=STATUS_CHOICES, default=STATUS_ACTIVE, db_index=True)
    npl_flag = models.BooleanField(default=False, db_index=True)
    cbp_flag = models.CharField(max_length=1, default='N')

    interest_rate = models.DecimalField(max_digits=6, decimal_places=2)
    facility_purpose = models.CharField(max_length=100)
    current_application_status = models.CharField(max_length=100)

    # Optional columns for future PostgreSQL enrichment (not present in the 10k dummy sheet)
    ltv = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    interest_rate_pricing = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    interest_rate_flag = models.CharField(max_length=40, blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'mortgage_customers'
        ordering = ['account_no']
        indexes = [
            models.Index(fields=['region', 'status']),
            models.Index(fields=['region', 'branch_name']),
            models.Index(fields=['open_date', 'region']),
            models.Index(fields=['sales_rcs', 'region']),
        ]

    def __str__(self) -> str:
        return f'{self.account_no} - {self.customer_name} ({self.region})'
