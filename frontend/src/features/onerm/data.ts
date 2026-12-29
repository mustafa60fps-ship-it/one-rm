// One RM Analytics data. It comes from the API only (backend/app/onerm, which reads SQL Server): nothing is stored in the
// project, so a page can never show an old or made-up file. Filled by loadOneRm() before any One RM page is shown.
// Importing modules see the new values (live bindings), so don't copy these into module-level constants.
import { fetchApiJson } from '../../lib/api';
import type { ErBranches, ErDef, ErPotential, ErSource, OneRmData, SampleMeta, SampleRow } from './types';

export interface Account {
  account: string; cif: string; name: string; region: string; area: string; city: string; branch: string; branchCode: string;
  sales: string; product: string; purpose: string; kol: number; status: string; osJt: number; plafondJt: number;
  openDate: string; dpd: number; parking: string; agent: string; developer: string; devCategory: string; referal: string;
  mismatch: boolean; samples: number; cbp: string; npl: boolean; primSec: string; propType: string;
  ltv: number | null; rate: number | null; salesBranch: string; dpdBucket: string;
  branchType: string; // "Sharia" | "Conventional"
  ers: number; // ER flags: bit i = ER_LIST[i]
}

export let ONERM: OneRmData; // region list + dashboard figures
export let ER_SOURCE: ErSource;
export let ER_AUDIT_PERIOD: string;
export let ER_LIST: ErDef[];
export let ER_PRODUCTS: string[];
export let ER_BRANCHES: ErBranches;
export let ER_POTENTIAL: ErPotential; // null = the source has no result for that ER
export let SAMPLE_META: SampleMeta;
export let ACCOUNTS: Account[]; // decoded once, shared by the tabs; '' / null = empty in the source
export let PRODUCTS: string[];
export let BRANCH_TYPES: string[];

interface ErPayload {
  ER_SOURCE: ErSource; ER_AUDIT_PERIOD: string; ER_LIST: ErDef[]; ER_PRODUCTS: string[]; ER_BRANCHES: ErBranches; ER_POTENTIAL: ErPotential;
}
interface AccountsPayload { SAMPLE_META: SampleMeta; SAMPLE_ROWS: SampleRow[] }

const pick = (list: string[], i: number) => (i >= 0 ? list[i] : ''); // -1 = empty in the source

function decode(M: SampleMeta, sampleRows: SampleRow[]): Account[] {
  const L = M.lists;
  const F: Record<string, number> = Object.fromEntries(M.fields.map((f, i) => [f, i]));
  // Rows are positional arrays of mixed cells (see SAMPLE_META.fields), so they are read untyped here once.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (sampleRows as any[][]).map((r) => {
    const b = M.branches[r[F.branch]];
    return {
      account: r[F.account],
      cif: r[F.cif],
      name: pick(L.name, r[F.name]),
      region: b.region,
      area: b.area,
      city: b.city,
      branch: b.name,
      branchCode: b.code,
      sales: pick(L.sales, r[F.sales]),
      product: pick(L.product, r[F.product]),
      purpose: pick(L.purpose, r[F.purpose]),
      kol: r[F.kol],
      status: r[F.status],
      osJt: r[F.osJt],
      plafondJt: r[F.plafondJt],
      openDate: r[F.openDate],
      dpd: r[F.dpd],
      parking: pick(L.parking, r[F.parking]),
      agent: pick(L.agent, r[F.agent]),             // Property Agent Name
      developer: pick(L.developer, r[F.developer]),
      devCategory: pick(L.devCategory, r[F.devCategory]),
      referal: pick(L.referal, r[F.referal]),
      mismatch: false,
      samples: r[F.samples],
      cbp: r[F.cbp],
      npl: r[F.npl] === 1,
      primSec: pick(L.primSec, r[F.primSec]),
      propType: pick(L.propType, r[F.propType]),
      ltv: r[F.ltv],
      rate: r[F.rate],                              // Interest Rate (%)
      salesBranch: pick(L.salesBranch, r[F.salesBranch]), // Sales Branch RCS
      dpdBucket: pick(L.dpdBucket, r[F.dpdBucket]),       // Updated DPD
      branchType: pick(L.branchType, r[F.branchType]),    // Branch Type: "Sharia" | "Conventional"
      ers: r[F.ers],                                 // ER flags: bit i = ER_LIST[i] is a potential issue (ER Testing exports)
    };
  });
}

export function setOneRm(d: { ONERM: OneRmData } & ErPayload & AccountsPayload) {
  ({ ONERM, ER_SOURCE, ER_AUDIT_PERIOD, ER_LIST, ER_PRODUCTS, ER_BRANCHES, ER_POTENTIAL, SAMPLE_META } = d);
  ACCOUNTS = decode(d.SAMPLE_META, d.SAMPLE_ROWS);
  PRODUCTS = SAMPLE_META.lists.product;
  BRANCH_TYPES = SAMPLE_META.lists.branchType;
}

export async function loadOneRm() {
  const [regions, er, accounts] = await Promise.all([
    fetchApiJson<OneRmData>('/api/onerm/regions'),
    fetchApiJson<ErPayload>('/api/onerm/er'),
    fetchApiJson<AccountsPayload>('/api/onerm/accounts'),
  ]);
  setOneRm({ ONERM: regions, ...er, ...accounts });
}
