// Main menu modules. The figures on the consumer-lending screens come from the API (/api/v1/consumer-lending/overview/).
import type { ScreenId } from '../../types/navigation';

export const modules: { id: string; title: string; icon: string; color: string; desc: string; target: ScreenId }[] = [
  {
    id: 'ca',
    title: 'CA Platform',
    icon: 'grid',
    color: 'red',
    desc: 'Enterprise portfolio overview with early-warning signals, risk concentration and productivity tracking.',
    target: 'ca',
  },
  {
    id: 'rm',
    title: 'One RM Analytics',
    icon: 'search',
    color: 'navy',
    desc: 'Customer and RM opportunity analytics designed to turn portfolio patterns into actionable conversations.',
    target: 'rmRegions',
  },
  {
    id: 'cl',
    title: 'Consumer Lending',
    icon: 'doc',
    color: 'green',
    desc: 'Product, region and branch performance with drill-downs for mortgage, personal loan, auto and wealth credit line.',
    target: 'products',
  },
];
