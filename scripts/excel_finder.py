"""
Finds the right Excel file in the data folder by its CONTENT, not its file name.

Every build script states which columns it needs. find_excel() opens each .xlsx in my-app/data,
reads only the header row of every sheet, and returns the file + sheet that has all those columns.
So the Excel can be called anything (Mortgage.xlsx, WCL Des 2026.xlsx, ...) and its sheet can have any name.

Rules:
  - Excel's temporary lock files (~$...xlsx, made while a file is open in Excel) are skipped.
  - No match           -> stops and shows, per file, which needed columns are missing.
  - More than one match -> stops and lists them; keep one file in data/ or pass the path yourself:
                           py scripts/build_xxx_data.py "data/My file.xlsx"
"""
import sys
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / 'data'


def _sheets_with(path, required):
    """[(sheet, missing_columns)] for every sheet of one workbook, reading headers only."""
    out = []
    with pd.ExcelFile(path) as book:
        for sheet in book.sheet_names:
            cols = set(str(c).strip() for c in pd.read_excel(book, sheet_name=sheet, nrows=0).columns)
            out.append((sheet, [c for c in required if c not in cols]))
    return out


def find_excel(required, what, arg=None):
    """Returns (path, sheet_name) of the workbook/sheet holding all `required` columns.

    arg: an explicit path from the command line (optional). Its sheet is still found by content.
    """
    if arg:
        files = [Path(arg)]
        if not files[0].exists():
            raise SystemExit(f'{what}: file not found: {arg}')
    else:
        files = sorted(p for p in DATA_DIR.glob('*.xlsx') if not p.name.startswith('~$'))
        if not files:
            raise SystemExit(f'{what}: no .xlsx files in {DATA_DIR}')

    matches, near = [], []
    for f in files:
        try:
            sheets = _sheets_with(f, required)
        except Exception as e:  # unreadable / not a real workbook
            near.append((f.name, '-', [f'cannot open: {e}']))
            continue
        for sheet, missing in sheets:
            (matches if not missing else near).append((f, sheet) if not missing else (f.name, sheet, missing))

    if len(matches) == 1:
        f, sheet = matches[0]
        print(f'{what}: reading "{f.name}", sheet "{sheet}"')
        return f, sheet
    if not matches:
        lines = '\n'.join(f'  - {n} / sheet "{s}": missing {m[:6]}{" ..." if len(m) > 6 else ""} ({len(m)} columns)'
                          for n, s, m in sorted(near, key=lambda x: len(x[2]))[:6])
        raise SystemExit(f'{what}: no Excel in {DATA_DIR if not arg else arg} has all the columns this dashboard needs.\n'
                         f'Closest:\n{lines}')
    lines = '\n'.join(f'  - {f.name} / sheet "{s}"' for f, s in matches)
    raise SystemExit(f'{what}: more than one Excel matches. Keep one in data/, or pass the file:\n{lines}\n'
                     f'  e.g. py {Path(sys.argv[0]).as_posix()} "data/{matches[0][0].name}"')
