import os
import sys
from pathlib import Path

# A throw-away SQLite file for the tests, set before the app reads its settings
_DB = Path(__file__).resolve().parent / '_test.sqlite3'
os.environ['DATABASE_URL'] = f'sqlite:///{_DB}'
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # backend/ (for "import app")


def pytest_sessionfinish(session, exitstatus):
    from app.core.db import engine
    engine.dispose()
    _DB.unlink(missing_ok=True)
