// Screens of the single-page app and the props every screen receives from app/App.tsx.

export type ScreenId =
  | 'menu' | 'ca' | 'rm' | 'rmRegions' | 'regions' | 'regional' | 'products' | 'mortgage'
  | 'kprAudit' | 'kprCollection' | 'plAudit' | 'wclAudit';

/** Open a screen; the optional region is remembered for the consumer-lending screens. */
export type Go = (next: ScreenId, region?: string) => void;

export interface ScreenProps {
  go: Go;
  region: string;
  rmArea: string;
  setRmArea: (area: string) => void;
  kprRegion: string;
  setKprRegion: (region: string) => void;
}
