"""SQLAlchemy engine and session (SQLite locally, PostgreSQL via DB_ENGINE=postgresql)."""
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from . import config

engine = create_engine(config.DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_session() -> Iterator[Session]:
    """FastAPI dependency: one session per request."""
    with SessionLocal() as session:
        yield session


def create_tables() -> None:
    """Create missing tables (replaces Django's migrate; sql/schema.sql has the same DDL for the DBA)."""
    from app.mortgage import models  # noqa: F401  registers the tables on Base
    Base.metadata.create_all(engine)
