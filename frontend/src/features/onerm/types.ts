// Shapes of the generated One RM data files in ./data (written by backend/scripts/build_onerm_data.py)
// and of the matching API responses (/api/onerm/regions, /er, /accounts).

export interface OneRmRegion {
  name: string;
  branches: number;
  accounts: number;
  plafondB: number;
  outstandingB: number;
  /** accounts flagged by an ER; null = no ER results for this region */
  issues: number | null;
}

export interface OneRmData {
  source: string;
  sheet: string;
  mapping: string;
  systemDate: string;
  rows: number;
  activeRows: number;
  erWithResults: string[];
  regions: OneRmRegion[];
  notInSource: { label: string; needs: string }[];
}

export interface ErSource { source: string; sheet: string; mapping: string; rows: number }

export interface ErDef {
  id: string;
  product: string;
  description: string;
  /** result column in the source; null = not in the data */
  column: string | null;
  status: string;
  /** count per result value, e.g. { PASS: 9610, 'ALERT - ...': 390 } */
  values: Record<string, number>;
  rule: string | null;
  rowsTested: string | null;
  file: string;
}

/** region -> branch names */
export type ErBranches = Record<string, string[]>;
/** branch -> ER id -> flagged accounts (null = no result for that ER) */
export type ErPotential = Record<string, Record<string, number | null>>;

export interface SampleType { id: string; label: string; detailLabel: string; description: string; rule: string }
export interface SampleBranch { name: string; code: string; region: string; city: string }

export interface SampleMeta {
  source: string;
  mapping: string;
  period: string;
  auditFrom: string;
  auditTo: string;
  types: SampleType[];
  statuses: string[];
  branches: SampleBranch[];
  /** column names of SAMPLE_ROWS, in order */
  fields: string[];
  /** value lists that the rows point into by position */
  lists: Record<string, string[]>;
  mismatchAvailable: boolean;
  salesPerAccount: boolean;
}

/** One account as positions / values in the order of SampleMeta.fields */
export type SampleRow = (string | number | null)[];
