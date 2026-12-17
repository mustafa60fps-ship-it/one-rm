// Brand colours. Data files refer to them by name ('red', 'slate', ...).
const PALETTE = {
  red: '#9b2a24',
  navy: '#1f2d3a',
  slate: '#2f4656',
  green: '#2f5a45',
  orange: '#c7802f',
  track: '#ece8e4',
};

export type ColorName = keyof typeof PALETTE;

/** Named lookups (COLORS.red) are typed; lookups by a name read from data (COLORS[item.color]) return a string. */
export const COLORS: typeof PALETTE & Record<string, string> = PALETTE;
