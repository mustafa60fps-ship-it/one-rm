/* =====================================================================================================
   Mortgage: the view the API reads for the Mortgage pages  (TEMPLATE, adjust the FROM part to the real tables)

   The first 35 column names are required, exactly as written. One row per account, closed accounts included
   (they count as bookings). Put the view name in scripts/db_settings.py (MORTGAGE_VIEW), then run
     python scripts/test_db_connection.py      -> checks the connection and every column name
   The account needs only SELECT permission on this view (the API never writes to it).
   ===================================================================================================== */

CREATE OR ALTER VIEW dbo.vw_Mortgage_Audit      -- TODO: your schema and view name
AS
SELECT
    src.[Account_No],                         -- varchar, unique
    src.[Customer_CIF],                       -- numeric
    src.[Customer_Name],                      -- text
    src.[Facility_ID],                        -- numeric
    src.[Branch_Code],                        -- text
    src.[Branch_Name],                        -- text
    src.[Region],                             -- region name shown on the pages, e.g. 'Jakarta'
    src.[Primary_Secondary],                  -- 'Primary' or 'Secondary'
    src.[Sales RCS],                          -- text
    src.[Sales Branch RCS],                   -- text
    src.[Parking Branch RCS],                 -- text
    src.[Referal],                            -- text
    src.[Developer/Property Agent Name],      -- text
    src.[Developer Category],                 -- text
    src.[Periode Audit/ As of],               -- text, e.g. '2026-11'
    src.[Updated DPD],                        -- numeric
    src.[Product_ID],                         -- text
    src.[Product_Description],                -- text
    src.[SBU_Code],                           -- numeric
    src.[SBU_Name],                           -- text
    src.[Kolektibilitas],                     -- 1 to 5
    src.[Days_Past_Due],                      -- numeric
    src.[Original_Balance_Equivalent_IDR],    -- numeric (plafond)
    src.[Balance_Equivalent_IDR],             -- numeric (outstanding)
    src.[RELEASE_AMOUNT],                     -- numeric
    src.[Open_Date],                          -- date
    src.[Maturity_Date],                      -- date
    src.[Paid_Off_Date],                      -- date, NULL if not paid off
    src.[System_Date],                        -- date (position date)
    src.[Status],                             -- 1 = Active, 2 = Closed, 3 = Restructured
    src.[NPL FLAG],                           -- 1 or 0
    src.[CBP Flag],                           -- 'Y' or 'N'
    src.[Interest Rate],                      -- percent, e.g. 8.03
    src.[Facility_Purpose],                   -- text
    src.[Current_Application_Status],         -- text
    -- Optional: leave a line out if the source does not have it (the pages then say N/A)
    src.[LTV],                                -- percent, e.g. 71.7
    src.[Interest Rate from Pricing],         -- percent, from the pricing grid
    src.[Interest Rate Flag]                  -- 'Fixed', 'Fixed then Floating' or 'Floating'
FROM dbo.<TODO_source_table> AS src;            -- TODO: the real table(s) / joins
GO
