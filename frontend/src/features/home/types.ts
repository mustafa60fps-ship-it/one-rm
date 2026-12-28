// Shape of GET /api/v1/consumer-lending/overview/ (backend/app/mortgage/analytics.py, build_consumer_lending_overview)
import type { ActionItem, Kpi, ValueItem } from '../../components/ui';
import type { ScreenId } from '../../types/navigation';

export interface OverviewRegion { name: string; value: string; share: string; color: string }
export interface OverviewProduct {
  name: string; value: string; share: string; growth: string; color: string; icon: string; target: ScreenId | null;
}

export interface Overview {
  source: string;
  sourceMode: string;
  asOf: string;
  /** why there is no Mortgage data (then regions is empty and regional / mortgage are null) */
  detail?: string;
  regions: OverviewRegion[];
  products: OverviewProduct[];
  regional: {
    region: string; filters: string[]; kpis: Kpi[]; products: ValueItem[]; branches: ValueItem[]; branchTarget: number;
  } | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mortgage: any;
}
export type { ActionItem };
