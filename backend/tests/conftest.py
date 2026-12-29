import sys
from pathlib import Path

TESTS = Path(__file__).resolve().parent
sys.path[:0] = [str(TESTS.parent), str(TESTS)]   # backend/ (for "import app"), tests/ (test_mortgage_api reuses test_sql_source)
