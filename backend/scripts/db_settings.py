"""
SQL Server settings for the One RM Analytics and Mortgage data.  <<< FILL IN THE PLACES MARKED "TODO" >>>

Sign-in uses your Windows login (Trusted Connection): no username or password goes in this file,
so it is safe to share. Whoever runs the scripts needs read access to the views below.

How to use
  1. Fill in SERVER, DATABASE, ONERM_VIEW and MORTGAGE_VIEW (ask the database owner for the names).
  2. Test:     python scripts/test_db_connection.py
  3. One RM:   python scripts/build_onerm_data.py   -> rebuilds the data files in frontend/src/features/onerm/data/
     Mortgage: nothing to build, the API reads the view directly (DATA_SOURCE=sqlserver in backend/.env, the default)

The views must return exactly the column names listed in sql/onerm_view_template.sql and
sql/mortgage_view_template.sql.
"""

# 'database' = read the SQL Server views below
# 'excel'    = read a workbook from data/ (none is included; a failed database read never falls back to Excel)
# One RM only; Mortgage has its own switch in backend/.env.
DATA_SOURCE = 'database'

# ---------- where the data is ----------
SERVER = '<TODO server name>'            # e.g. 'SQLPRD01' or 'SQLPRD01\\INSTANCE' or 'sqlprd01.bank.local,1433'
DATABASE = '<TODO database name>'        # e.g. 'AuditAnalytics'

# One row per account, columns as in sql/onerm_view_template.sql
ONERM_VIEW = '<TODO schema>.<TODO one_rm_view>'           # e.g. 'dbo.vw_OneRM_Mortgage'

# One row per mortgage account, columns as in sql/mortgage_view_template.sql
MORTGAGE_VIEW = '<TODO schema>.<TODO mortgage_view>'     # e.g. 'dbo.vw_Mortgage_Audit'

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
