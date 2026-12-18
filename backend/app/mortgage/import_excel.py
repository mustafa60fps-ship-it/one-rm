"""Import the Mortgage Excel into the mortgage_customers table (PostgreSQL / SQLite).

    cd backend
    py -m app.mortgage.import_excel [--path file.xlsx] [--truncate] [--batch-size 1000]

Creates the table first if it does not exist (replaces Django's migrate + import_mortgage_excel).
"""
import argparse
from decimal import Decimal
from pathlib import Path

import pandas as pd
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from app.core import config
from app.core.db import SessionLocal, create_tables, engine
from app.mortgage.loader import load_mortgage_df_from_excel
from app.mortgage.models import MortgageCustomer


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--path', default=str(config.MORTGAGE_EXCEL_PATH),
                        help='Path to the Mortgage Excel file (defaults to MORTGAGE_EXCEL_PATH).')
    parser.add_argument('--truncate', action='store_true', help='Delete existing rows before importing.')
    parser.add_argument('--batch-size', type=int, default=1000, help='Insert batch size (default: 1000).')
    options = parser.parse_args(argv)

    excel_path = Path(options.path).expanduser()
    if not excel_path.exists():
        raise SystemExit(f'Excel file not found: {excel_path}')

    create_tables()
    print(f'Reading Excel file: {excel_path} ...')
    df = load_mortgage_df_from_excel(excel_path)
    records = []
    for row in df.to_dict(orient='records'):
        paid_off = row['paid_off_date']
        ltv = row.get('ltv')
        pricing_rate = row.get('interest_rate_pricing')
        records.append(
            dict(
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

    insert = pg_insert if engine.dialect.name == 'postgresql' else sqlite_insert
    with SessionLocal.begin() as session:
        if options.truncate:
            deleted = session.execute(delete(MortgageCustomer)).rowcount
            print(f'Deleted {deleted} existing records.')
        for i in range(0, len(records), options.batch_size):
            # existing account / CIF / facility ids are skipped (like Django's ignore_conflicts=True)
            session.execute(insert(MortgageCustomer).on_conflict_do_nothing(), records[i:i + options.batch_size])

    with SessionLocal() as session:
        total = session.scalar(select(func.count()).select_from(MortgageCustomer))
    print(f'Import complete. MortgageCustomer count: {total}')


if __name__ == '__main__':
    main()
