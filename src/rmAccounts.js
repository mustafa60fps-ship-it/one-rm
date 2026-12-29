// One RM accounts from the One RM dataset (rmSampleData.js, built by scripts/build_onerm_data.py),
// decoded once and shared by the Sample and Auditee Profile tabs. '' / null = empty in the source.
import { SAMPLE_META, SAMPLE_ROWS } from './rmSampleData';

const M = SAMPLE_META;
const L = M.lists;
const F = Object.fromEntries(M.fields.map((f, i) => [f, i]));
const pick = (list, i) => (i >= 0 ? list[i] : ''); // -1 = empty in the source

export const ACCOUNTS = SAMPLE_ROWS.map((r) => {
  const b = M.branches[r[F.branch]];
  return {
    account: r[F.account],
    cif: r[F.cif],
    name: pick(L.name, r[F.name]),
    region: b.region,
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

export const PRODUCTS = L.product;
export const BRANCH_TYPES = L.branchType;
