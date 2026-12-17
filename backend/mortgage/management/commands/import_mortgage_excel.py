"""Management command to import Mortgage Excel data into PostgreSQL / SQLite."""
from decimal import Decimal
from pathlib import Path

import pandas as pd
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from mortgage.models import MortgageCustomer
from mortgage.services.excel_loader import load_mortgage_df_from_excel


class Command(BaseCommand):
    help = 'Import OCTOBank Mortgage Excel data into the MortgageCustomer database table.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--path',
            type=str,
            default=str(settings.MORTGAGE_EXCEL_PATH),
            help='Path to the Mortgage Excel file (defaults to MORTGAGE_EXCEL_PATH).',
        )
        parser.add_argument(
            '--truncate',
            action='store_true',
            help='Delete existing MortgageCustomer rows before importing.',
        )
        parser.add_argument(
            '--batch-size',
            type=int,
            default=1000,
            help='Bulk insert batch size (default: 1000).',
        )

    def handle(self, *args, **options):
        excel_path = Path(options['path']).expanduser()
        if not excel_path.exists():
            raise CommandError(f'Excel file not found: {excel_path}')

        self.stdout.write(f'Reading Excel file: {excel_path} ...')
        df = load_mortgage_df_from_excel(excel_path)
        records = []
        for row in df.to_dict(orient='records'):
            paid_off = row['paid_off_date']
            ltv = row.get('ltv')
            pricing_rate = row.get('interest_rate_pricing')
            records.append(
                MortgageCustomer(
                    account_no=row['account_no'],
                    customer_cif=int(row['customer_cif']),
                    customer_name=row['customer_name'],
                    facility_id=int(row['facility_id']),
                    branch_code=row['branch_code'],
                    branch_name=row['branch_name'],
                    region=row['region'],
                    primary_secondary=row['primary_secondary'],
                    sales_rcs=row['sales_rcs'],
                    sales_branch_rcs=row['sales_branch_rcs'],
                    parking_branch_rcs=row['parking_branch_rcs'],
                    referal=row['referal'],
                    developer_agent_name=row['developer_agent_name'],
                    developer_category=row['developer_category'],
                    periode_audit=row['periode_audit'],
                    updated_dpd=int(row['updated_dpd']),
                    product_id=row['product_id'],
                    product_description=row['product_description'],
                    sbu_code=int(row['sbu_code']),
                    sbu_name=row['sbu_name'],
                    kolektibilitas=int(row['kolektibilitas']),
                    days_past_due=int(row['dpd']),
                    original_balance_idr=int(row['plafon']),
                    balance_idr=int(row['os']),
                    release_amount=int(row['release_amount']),
                    open_date=row['open_date'].date(),
                    maturity_date=row['maturity_date'].date(),
                    paid_off_date=paid_off.date() if pd.notna(paid_off) else None,
                    system_date=row['system_date'].date(),
                    status=int(row['status']),
                    npl_flag=bool(row['npl']),
                    cbp_flag=row['cbp_flag'] or 'N',
                    interest_rate=Decimal(str(round(float(row['interest_rate']), 2))),
                    facility_purpose=row['facility_purpose'],
                    current_application_status=row['current_application_status'],
                    ltv=Decimal(str(round(float(ltv), 2))) if pd.notna(ltv) else None,
                    interest_rate_pricing=(
                        Decimal(str(round(float(pricing_rate), 2))) if pd.notna(pricing_rate) else None
                    ),
                    interest_rate_flag=row.get('interest_rate_flag') or '',
                )
            )

        batch_size = options['batch_size']
        with transaction.atomic():
            if options['truncate']:
                deleted, _ = MortgageCustomer.objects.all().delete()
                self.stdout.write(f'Deleted {deleted} existing records.')
            MortgageCustomer.objects.bulk_create(records, batch_size=batch_size, ignore_conflicts=True)

        total = MortgageCustomer.objects.count()
        self.stdout.write(self.style.SUCCESS(f'Import complete. MortgageCustomer count: {total}'))
