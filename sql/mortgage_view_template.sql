/* =====================================================================================================
   Mortgage: the view the dashboard reads  (TEMPLATE, adjust the FROM part to the real tables)

   The dashboard needs exactly these 24 column names. One row per account, closed accounts included
   (they count as bookings). The script converts text/decimal types itself.

   After creating the view: put its name in scripts/db_settings.py (MORTGAGE_VIEW), then
     python scripts/test_db_connection.py      -> checks the connection and every column name
     python scripts/build_kpr_data.py
     python scripts/build_rm_data.py
   The account needs only SELECT permission on this view (the scripts never write to the database).
   ===================================================================================================== */

CREATE OR ALTER VIEW dbo.vw_Mortgage_Audit      -- TODO: your schema and view name
AS
SELECT
    src.[Balance_Equivalent_IDR],                   -- numeric
    src.[Original_Balance_Equivalent_IDR/ Plafon],  -- numeric
    src.[Days_Past_Due],                            -- numeric
    src.[Area],                                     -- e.g. 'Area Jakarta'; must be in AREA_TO_REGION in build_kpr_data.py
    src.[Branch (Syariah/Konvensional)],            -- 'Syariah' or 'Konvensional'
    src.[Branch_Name],                              -- text
    src.[Customer_CIF],                             -- text
    src.[Facility_Tenure],                          -- years
    src.[Interest Rate],                            -- percent, e.g. 8.03
    src.[Interest Rate Flag],                       -- 'Fixed', 'Fixed then Floating' or 'Floating'
    src.[Interest Rate from Pricing],               -- percent, from the pricing grid
    src.[Kolektibilitas],                           -- 1 to 5
    src.[Maturity_Date],                            -- date
    src.[NPL Flag],                                 -- 'Y' or 'N'
    src.[Open_Date],                                -- date
    src.[Paid_Off_Date],                            -- date, NULL if not paid off
    src.[Periode Audit/As of],                      -- position date
    src.[Primary/Secondary],                        -- 'Primary' or 'Secondary'
    src.[Product_Description],                      -- text
    src.[Referal],                                  -- text
    src.[Sales Name_With Branch],                   -- text
    src.[Status],                                   -- 'Active', 'Restructured' or 'Closed'
    src.[LTV],                                      -- percent, e.g. 71.7
    src.[Sales RCS]                                 -- text
FROM dbo.<TODO_source_table> AS src;            -- TODO: the real table(s) / joins
GO
