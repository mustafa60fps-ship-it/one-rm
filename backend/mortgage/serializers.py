from rest_framework import serializers

from mortgage.models import MortgageCustomer


class MortgageCustomerSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    tenure_years = serializers.SerializerMethodField()

    class Meta:
        model = MortgageCustomer
        fields = [
            'account_no',
            'customer_cif',
            'customer_name',
            'facility_id',
            'branch_code',
            'branch_name',
            'region',
            'primary_secondary',
            'sales_rcs',
            'sales_branch_rcs',
            'parking_branch_rcs',
            'referal',
            'developer_agent_name',
            'developer_category',
            'periode_audit',
            'updated_dpd',
            'product_id',
            'product_description',
            'sbu_code',
            'sbu_name',
            'kolektibilitas',
            'days_past_due',
            'original_balance_idr',
            'balance_idr',
            'release_amount',
            'open_date',
            'maturity_date',
            'paid_off_date',
            'system_date',
            'status',
            'status_label',
            'npl_flag',
            'cbp_flag',
            'interest_rate',
            'facility_purpose',
            'current_application_status',
            'ltv',
            'interest_rate_pricing',
            'interest_rate_flag',
            'tenure_years',
        ]

    def get_tenure_years(self, obj: MortgageCustomer) -> float:
        if obj.open_date and obj.maturity_date:
            return round((obj.maturity_date - obj.open_date).days / 365.25, 1)
        return 0.0
