/* =====================================================================================================
   One RM Analytics: the view the dashboard reads  (TEMPLATE, adjust the FROM part to the real tables)

   The dashboard needs exactly these 35 column names (same as the "Data" sheet of
   data/OneRMAnalyticsDummy7.xlsx). One row per account, all statuses (1 = Active, 2 = Paid Off).
   Types are the ones in the dummy file's Data Dictionary; the script converts text/decimal types itself.

   After creating the views:
     1. put the names in scripts/db_settings.py (ONERM_VIEW, and the optional views below)
     2. python scripts/test_db_connection.py      -> checks the connection and every column name
     3. set DATA_SOURCE = 'database' in db_settings.py, then  python scripts/build_onerm_data.py

   The account needs only SELECT permission on these views (the scripts never write to the database).
   ===================================================================================================== */

CREATE OR ALTER VIEW dbo.vw_OneRM_Mortgage      -- TODO: your schema and view name
AS
SELECT
    src.[Account_No],                         -- varchar(19)
    src.[Customer_CIF],                       -- numeric
    src.[Customer_Name],                      -- char(20)
    src.[Branch_Code],                        -- varchar(5)
    src.[Branch_Name],                        -- varchar(50)
    src.[Sales RCS],                          -- nvarchar(500)
    src.[Parking Branch RCS],                 -- nvarchar(500)
    src.[Referal],                            -- nvarchar(543)
    src.[Developer Name],                     -- nvarchar(543)
    src.[Property Agent Name],                -- nvarchar(543)
    src.[Developer Category],                 -- nvarchar(543)
    src.[Product_Description],                -- varchar(100)
    src.[Facility Purpose],                   -- nvarchar(543)
    src.[Kolektibilitas],                     -- char(2)
    src.[Days_Past_Due],                      -- numeric
    src.[Original_Balance_Equivalent_IDR],    -- numeric
    src.[Balance_Equivalent_IDR],             -- numeric
    src.[Open_Date],                          -- date
    src.[Status],                             -- numeric
    src.[System_Date],                        -- date
    src.[Primary_Secondary],                  -- varchar(32)
    src.[Property Type],                      -- nvarchar(523)
    src.[LTV],                                -- numeric
    src.[CBP Flag],                           -- varchar(1)
    src.[NPL FLAG],                           -- int
    src.[Interest Rate],                      -- numeric
    src.[Sales Branch RCS],                   -- nvarchar(500)
    src.[Updated DPD],                        -- varchar(9)
    src.[Pricing Analytics],                  -- text
    src.[Product vs Collateral Matrix],       -- text
    src.[Minimum Booking Age],                -- text
    src.[Takeover Below 100 Mio],             -- text
    src.[Land > 8 Tahun],                     -- text
    src.[NPWP Used for > 1 CIF],              -- text
    src.[Age at Maturity],                    -- text
    src.[PENDING_DOCUMENT]                    -- text
FROM dbo.<TODO_source_table> AS src;            -- TODO: the real table(s) / joins
GO


/* Optional: branch -> City and Region. Without it the scripts keep using data/OneRM_Branch_Region_Mapping.xlsx.
   Region must be one of: Jakarta, Indonesia Timur & Kalimantan, Sumatera, Jawa Timur & Bali Nusra, Jabar & Jateng, Syariah, Not mapped. */
CREATE OR ALTER VIEW dbo.vw_Branch_Region       -- TODO
AS
SELECT
    Branch_Code,                                 -- varchar(5), same codes as in the One RM view
    Branch_Name,
    City,
    Region
FROM dbo.<TODO_branch_master>;
GO


/* Optional: the rule text shown in "One RM Analytics Testing" (like the "Alert Rules" sheet). */
CREATE OR ALTER VIEW dbo.vw_OneRM_Alert_Rules   -- TODO
AS
SELECT
    [Result column],                             -- e.g. 'Pricing Analytics' (must match a column name above)
    [Rule used (assumptions marked)],
    [Rows tested],
    [ALERT count]
FROM dbo.<TODO_alert_rules_table>;
GO
