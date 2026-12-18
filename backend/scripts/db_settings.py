"""
SQL Server settings for the One RM Analytics data.  <<< FILL IN THE PLACES MARKED "TODO" >>>

Sign-in uses your Windows login (Trusted Connection): no username or password goes in this file,
so it is safe to share. Whoever runs the scripts needs read access to the views below.

How to use
  1. Fill in SERVER, DATABASE and ONERM_VIEW (ask the database owner for the names).
  2. Test:     python scripts/test_db_connection.py
  3. Switch:   set DATA_SOURCE = 'database' below (or run once with:  python scripts/build_onerm_data.py --source database)
  4. Rebuild:  python scripts/build_onerm_data.py   -> the dashboard data files in frontend/src/features/onerm/data/ are rebuilt from SQL Server

The view must return the SAME column names as the "Data" sheet of data/OneRMAnalyticsDummy3.xlsx.
The full list is in sql/onerm_view_template.sql (and in ONERM_COLUMNS in build_onerm_data.py).
"""

# 'excel'    = read data/OneRMAnalyticsDummy3.xlsx (prototype, dummy data)
# 'database' = read the SQL Server views below
DATA_SOURCE = 'excel'

# ---------- where the data is ----------
SERVER = '<TODO server name>'            # e.g. 'SQLPRD01' or 'SQLPRD01\\INSTANCE' or 'sqlprd01.bank.local,1433'
DATABASE = '<TODO database name>'        # e.g. 'AuditAnalytics'

# One row per account, same columns as the Excel "Data" sheet
ONERM_VIEW = '<TODO schema>.<TODO one_rm_view>'           # e.g. 'dbo.vw_OneRM_Mortgage'

# Branch -> City and Region (columns Branch_Code, Branch_Name, City, Region).
# None = keep using data/OneRM_Branch_Region_Mapping.xlsx (the 6 dashboard regions are our own grouping).
BRANCH_MAPPING_VIEW = None                                  # e.g. 'dbo.vw_Branch_Region'

# Rule text per ER result column (columns: Result column, Rule used (assumptions marked), Rows tested, ALERT count).
# None = the dashboard shows the ER results without the rule text.
ALERT_RULES_VIEW = None                                     # e.g. 'dbo.vw_OneRM_Alert_Rules'

# ---------- connection options ----------
# ODBC driver: None = use the newest "ODBC Driver xx for SQL Server" installed on this laptop.
# test_db_connection.py lists the drivers that are installed.
ODBC_DRIVER = None

# Driver 18 encrypts by default. Inside the bank network the server certificate may not be trusted by the laptop;
# if the test shows a certificate error, ask the DBA. Only set TRUST_SERVER_CERTIFICATE = True if they agree.
ENCRYPT = True
TRUST_SERVER_CERTIFICATE = False

CONNECT_TIMEOUT_SECONDS = 15
