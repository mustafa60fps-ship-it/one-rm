// EMPTY: no data yet. backend/scripts/build_onerm_data.py overwrites this file from SQL Server (docs/SQL_CONNECTION.md).
import type { SampleMeta, SampleRow } from '../types';

export const SAMPLE_META: SampleMeta = {
  source: '', period: '', auditFrom: '2025-09-01', auditTo: '2026-08-31',
  types: [{"id": "docAccuracy", "label": "Sample Akurasi Dokumen", "detailLabel": "Facility purpose", "description": "Accounts to check that the loan documents match the data in the system.", "rule": "All accounts (no extra condition)."}, {"id": "highRisk", "label": "Sample High Risk", "detailLabel": "Risk signal", "description": "Accounts with a payment problem.", "rule": "Kolektibilitas 2 or higher (Days_Past_Due above 0)."}, {"id": "prewash", "label": "Sample Prewash", "detailLabel": "RCS parking branch", "description": "Accounts parked at another RCS branch.", "rule": "Parking Branch RCS is a different branch from Branch_Name."}, {"id": "commission", "label": "Sample Komisi", "detailLabel": "Developer / agent", "description": "Accounts brought in by a third party that may receive a commission.", "rule": "Referal is \"7 - DEVELOPER\" or \"99 - Property Agent or Realtor\"."}],
  branches: [],
  lists: {
    name: [], sales: [], product: [], purpose: [], parking: [], developer: [], devCategory: [], referal: [],
    primSec: [], propType: [], salesBranch: [], dpdBucket: [], branchType: [],
  },
  fields: ["account", "cif", "name", "branch", "sales", "product", "purpose", "kol", "status", "osJt", "plafondJt", "openDate", "dpd", "parking", "developer", "devCategory", "referal", "samples", "cbp", "npl", "primSec", "propType", "ltv", "rate", "salesBranch", "dpdBucket", "branchType", "ers"],
  statuses: [], mismatchAvailable: false, salesPerAccount: false,
};

export const SAMPLE_ROWS: SampleRow[] = [];
