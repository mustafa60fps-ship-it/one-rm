"""SQLAlchemy model for the Mortgage customer table.

Stores the OCTOBank Mortgage customer dataset in PostgreSQL (or SQLite during local development)
while preserving all fields from the Excel extract. Same table and columns as sql/schema.sql.
"""
import datetime as dt
from decimal import Decimal

from sqlalchemy import BigInteger, Boolean, Date, DateTime, Index, Integer, Numeric, SmallInteger, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

STATUS_ACTIVE = 1
STATUS_CLOSED = 2
STATUS_RESTRUCTURED = 3
STATUS_LABELS = {STATUS_ACTIVE: 'Active', STATUS_CLOSED: 'Closed', STATUS_RESTRUCTURED: 'Restructured'}


class MortgageCustomer(Base):
    """One mortgage facility/account row from the Mortgage extract."""

    __tablename__ = 'mortgage_customers'
    __table_args__ = (
        Index('ix_mc_region_status', 'region', 'status'),
        Index('ix_mc_region_branch', 'region', 'branch_name'),
        Index('ix_mc_open_date_region', 'open_date', 'region'),
        Index('ix_mc_sales_rcs_region', 'sales_rcs', 'region'),
    )

    id: Mapped[int] = mapped_column(BigInteger().with_variant(Integer, 'sqlite'), primary_key=True, autoincrement=True)
    account_no: Mapped[str] = mapped_column(String(19), unique=True)
    customer_cif: Mapped[int] = mapped_column(BigInteger, unique=True, index=True)
    customer_name: Mapped[str] = mapped_column(String(100))
    facility_id: Mapped[int] = mapped_column(BigInteger, unique=True, index=True)

    branch_code: Mapped[str] = mapped_column(String(20), index=True)
    branch_name: Mapped[str] = mapped_column(String(100), index=True)
    region: Mapped[str] = mapped_column(String(80), index=True)
    primary_secondary: Mapped[str] = mapped_column(String(32), index=True)

    sales_rcs: Mapped[str] = mapped_column(String(100), index=True)
    sales_branch_rcs: Mapped[str] = mapped_column(String(100))
    parking_branch_rcs: Mapped[str] = mapped_column(String(100))

    referal: Mapped[str] = mapped_column(String(80), index=True)
    developer_agent_name: Mapped[str] = mapped_column(String(150))
    developer_category: Mapped[str] = mapped_column(String(80))

    periode_audit: Mapped[str] = mapped_column(String(12), index=True)
    updated_dpd: Mapped[int] = mapped_column(Integer, default=0)

    product_id: Mapped[str] = mapped_column(String(20), index=True)
    product_description: Mapped[str] = mapped_column(String(120), index=True)
    sbu_code: Mapped[int] = mapped_column(Integer)
    sbu_name: Mapped[str] = mapped_column(String(80))

    kolektibilitas: Mapped[int] = mapped_column(SmallInteger, index=True)
    days_past_due: Mapped[int] = mapped_column(Integer, default=0, index=True)

    original_balance_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    balance_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    release_amount: Mapped[int] = mapped_column(BigInteger, default=0)

    open_date: Mapped[dt.date] = mapped_column(Date, index=True)
    maturity_date: Mapped[dt.date] = mapped_column(Date)
    paid_off_date: Mapped[dt.date | None] = mapped_column(Date, nullable=True)
    system_date: Mapped[dt.date] = mapped_column(Date)

    status: Mapped[int] = mapped_column(SmallInteger, default=STATUS_ACTIVE, index=True)
    npl_flag: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    cbp_flag: Mapped[str] = mapped_column(String(1), default='N')

    interest_rate: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    facility_purpose: Mapped[str] = mapped_column(String(100))
    current_application_status: Mapped[str] = mapped_column(String(100))

    # Optional columns for future PostgreSQL enrichment (not present in the 10k dummy sheet)
    ltv: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    interest_rate_pricing: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    interest_rate_flag: Mapped[str] = mapped_column(String(40), default='')

    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    def __repr__(self) -> str:
        return f'{self.account_no} - {self.customer_name} ({self.region})'


# Columns the analytics read, in the names the dataframe uses (Excel and DB give the same frame)
DF_COLUMNS = {
    'days_past_due': 'dpd', 'original_balance_idr': 'plafon', 'balance_idr': 'os', 'npl_flag': 'npl',
}
