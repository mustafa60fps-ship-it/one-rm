/* =====================================================================================================
   One RM Analytics: the view the dashboard reads  (TEMPLATE, adjust the FROM part to the real tables)

   The dashboard needs exactly these 40 column names. One row per account, all statuses (1 = Active, 2 = Paid Off).
   The types are a guide; the script converts text/decimal types itself.

   After creating the views:
     1. put the names in scripts/db_settings.py (ONERM_VIEW, and the optional views below)
     2. python scripts/test_db_connection.py      -> checks the connection and every column name
     3. python scripts/build_onerm_data.py          -> prints the totals to compare with the database
     4. python -m uvicorn app.main:app --port 8000     -> the API the One RM pages read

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
    src.[Property Agent Name],                -- nvarchar(543)
    src.[Developer Name],                     -- nvarchar(543)
    src.[Developer Category],                 -- nvarchar(543)
    src.[Product_Description],                -- varchar(100)
    src.[Facility_Purpose],                   -- nvarchar(543)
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
    src.[Branch Type],                        -- 'Conventional' or 'Sharia'
    src.[City],                               -- branch city
    src.[Area],                               -- area inside the region, e.g. 'Jakarta Area I'; one per branch
    src.[Region],                             -- one of the 6 regions, e.g. 'Region 1 - Jakarta' (see REGIONS in build_onerm_data.py)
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


/* Optional: the rule text shown in "One RM Analytics Testing". */
CREATE OR ALTER VIEW dbo.vw_OneRM_Alert_Rules   -- TODO
AS
SELECT
    [Result column],                             -- e.g. 'Pricing Analytics' (must match a column name above)
    [Rule used (assumptions marked)],
    [Rows tested],
    [ALERT count]
FROM dbo.<TODO_alert_rules_table>;
GO
