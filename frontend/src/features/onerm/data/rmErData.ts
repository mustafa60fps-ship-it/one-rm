// EMPTY: no data yet. backend/scripts/build_onerm_data.py overwrites this file from SQL Server (docs/SQL_CONNECTION.md).
import type { ErBranches, ErDef, ErPotential, ErSource } from '../types';

export const ER_SOURCE: ErSource = { source: '', sheet: '', rows: 0 };
export const ER_AUDIT_PERIOD: string = '';
export const ER_LIST: ErDef[] = [];
export const ER_PRODUCTS: string[] = ['Mortgage'];
export const ER_BRANCHES: ErBranches = {};
export const ER_REGIONS = Object.keys(ER_BRANCHES);
export const ER_POTENTIAL: ErPotential = {};
