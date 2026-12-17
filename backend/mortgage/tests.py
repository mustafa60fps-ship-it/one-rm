"""Tests for Excel normalization, DB persistence, and all analytics API endpoints."""
import datetime as dt
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from mortgage.models import MortgageCustomer
from mortgage.services.analytics import (
    build_consumer_lending_overview,
    build_kpr_dashboard,
    build_rm_analytics,
    build_rm_performance,
)
from mortgage.services.excel_loader import _parse_npl_flag, _parse_status_value


class ExcelParsingHelpersTest(TestCase):
    def test_parse_status_handles_excel_date_bug_and_numeric(self):
        self.assertEqual(_parse_status_value(dt.datetime(1900, 1, 1, 0, 0)), 1)
        self.assertEqual(_parse_status_value(dt.datetime(1900, 1, 2, 0, 0)), 2)
        self.assertEqual(_parse_status_value(1), 1)
        self.assertEqual(_parse_status_value(2), 2)
        self.assertEqual(_parse_status_value('Closed'), 2)
        self.assertEqual(_parse_status_value('Restructured'), 3)

    def test_parse_npl_flag_handles_excel_time_date_bug_and_values(self):
        self.assertFalse(_parse_npl_flag(dt.time(0, 0)))
        self.assertTrue(_parse_npl_flag(dt.datetime(1900, 1, 1, 0, 0)))
        self.assertFalse(_parse_npl_flag(0))
        self.assertTrue(_parse_npl_flag(1))
        self.assertTrue(_parse_npl_flag('Y'))
        self.assertFalse(_parse_npl_flag('N'))


@override_settings(DATA_SOURCE='db')
class DatabaseAnalyticsApiTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        base_date = dt.date(2026, 11, 10)
        for i in range(6):
            is_npl = i == 5
            is_closed = i == 4
            dpd = 120 if is_npl else (15 if i == 3 else 0)
            kol = 4 if is_npl else (2 if i == 3 else 1)
            MortgageCustomer.objects.create(
                account_no=f'120000000000000000{i}',
                customer_cif=700000000001 + i,
                customer_name=f'Customer {i}',
                facility_id=900000000001 + i,
                branch_code='JKT001' if i < 4 else 'SBY001',
                branch_name='Jakarta Pusat' if i < 4 else 'Surabaya',
                region='Jakarta' if i < 4 else 'Jawa Timur & Bali Nusra',
                primary_secondary='Primary' if i % 2 == 0 else 'Secondary',
                sales_rcs='Andi Pratama',
                sales_branch_rcs='Rizky Maulana',
                parking_branch_rcs='Jakarta Pusat',
                referal='Developer Referral' if i < 3 else 'Walk-in',
                developer_agent_name='Nusantara Realty',
                developer_category='Developer Nasional',
                periode_audit='2026-11',
                updated_dpd=dpd,
                product_id='PRD001',
                product_description='KPR Pembelian Rumah',
                sbu_code=1,
                sbu_name='Consumer Banking',
                kolektibilitas=kol,
                days_past_due=dpd,
                original_balance_idr=2_000_000_000,
                balance_idr=0 if is_closed else 1_500_000_000,
                release_amount=1_950_000_000,
                open_date=dt.date(2026, (i % 10) + 1, 5),
                maturity_date=dt.date(2036, 1, 5),
                paid_off_date=base_date if is_closed else None,
                system_date=dt.date(2026, 12, 11),
                status=2 if is_closed else 1,
                npl_flag=is_npl,
                cbp_flag='Y' if i % 2 == 0 else 'N',
                interest_rate=Decimal('8.50'),
                facility_purpose='Pembelian Rumah Tinggal',
                current_application_status='Pencairan Selesai',
            )

    def setUp(self):
        self.client = APIClient()

    def test_root_and_health_endpoints(self):
        root_res = self.client.get('/')
        self.assertEqual(root_res.status_code, 200)
        self.assertIn('endpoints', root_res.json())

        res = self.client.get('/api/health/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['status'], 'ok')
        self.assertEqual(res.json()['dbCustomerCount'], 6)

    def test_kpr_dashboard_endpoint(self):
        res = self.client.get('/api/v1/kpr/dashboard/?region=All%20regions')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        summary = data['views']['All regions']['audit']['summary']
        self.assertEqual(summary['accounts'], 5)
        self.assertEqual(summary['osB'], 7.5)
        self.assertEqual(summary['npl'], 20.0)

    def test_rm_analytics_and_performance_endpoints(self):
        res_rm = self.client.get('/api/v1/rm/analytics/')
        self.assertEqual(res_rm.status_code, 200)
        self.assertIn('rmRegionList', res_rm.json())

        res_perf = self.client.get('/api/v1/rm/performance/?area=All%20areas')
        self.assertEqual(res_perf.status_code, 200)
        rms = res_perf.json()['areas']['All areas']
        self.assertEqual(len(rms), 1)
        self.assertEqual(rms[0]['code'], 'Andi Pratama')
        self.assertEqual(rms[0]['accounts'], 6)

    def test_consumer_lending_overview_and_customer_list(self):
        res_ov = self.client.get('/api/v1/consumer-lending/overview/?region=Jakarta')
        self.assertEqual(res_ov.status_code, 200)
        self.assertEqual(res_ov.json()['regional']['region'], 'Jakarta')

        res_list = self.client.get('/api/v1/mortgage/customers/?region=Jakarta&npl=false')
        self.assertEqual(res_list.status_code, 200)
        self.assertEqual(res_list.json()['count'], 4)

        res_detail = self.client.get('/api/v1/mortgage/customers/1200000000000000005/')
        self.assertEqual(res_detail.status_code, 200)
        self.assertTrue(res_detail.json()['npl_flag'])

    def test_excel_real_file_smoke_if_present(self):
        excel_path = Path(settings.MORTGAGE_EXCEL_PATH)
        if not excel_path.exists():
            self.skipTest(f'Excel file not found at {excel_path}')
        with override_settings(DATA_SOURCE='excel'):
            kpr = build_kpr_dashboard('All regions')
            self.assertEqual(kpr['views']['All regions']['audit']['summary']['accounts'], 9086)
            rm = build_rm_analytics('All areas')
            self.assertEqual(len(rm['rmRegionList']), 5)
            perf = build_rm_performance('All areas')
            self.assertEqual(len(perf['areas']['All areas']), 18)
            cl = build_consumer_lending_overview()
            self.assertEqual(len(cl['regions']), 5)
