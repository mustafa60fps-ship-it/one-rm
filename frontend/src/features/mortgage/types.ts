// Shape of GET /api/v1/kpr/dashboard/ (backend/app/mortgage/analytics.py), the parts the Mortgage bulletin reads.
interface Share { name: string; share: number; npl: number }

export interface KprView {
  unitLabel: string;
  worstLabel: string;
  audit: {
    summary: { osB: number; debtors: number; accounts: number; npl: number; plafonB: number };
    kol: { label: string; value: number }[];
    products: (Share & { osB: number; rate: number })[];
    units: {
      name: string; osB: number; accounts: number; npl: number; dpd30: number; kol2: number; worstName: string; worstValue: number;
    }[];
    /** ltv: null = not in the source */
    property: (Share & { ltv: number | null })[];
    channels: Share[];
    sales: {
      ytdB: number; ytdYoy: number | null; earlyArrears: number;
      /** null = no pricing grid in the source */
      exception: number | null;
      monthly: { label: string; valueB: number }[];
    };
  };
  collection: {
    summary: { arrearsB: number; arrearsShare: number; arrearsAccounts: number; dpd30: number };
    restructuring: { osB: number; accounts: number; redefault: number };
  };
}

export interface KprData {
  asOf: string;
  source: string;
  sourceMode: string;
  regions: string[];
  views: Record<string, KprView>;
}
