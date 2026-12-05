// Paper presets for page backgrounds. Each maps to a CSS class `paper-<key>`.
// A page can also use one of her textures: paper value 'asset:<id>'.

export const PAPERS = [
  { key: 'cream',   label: 'Cream' },
  { key: 'lined',   label: 'Lined' },
  { key: 'grid',    label: 'Grid' },
  { key: 'dotted',  label: 'Dotted' },
  { key: 'kraft',   label: 'Kraft' },
  { key: 'gingham', label: 'Pink gingham' },
  { key: 'ledger',  label: 'Old ledger' },
  { key: 'night',   label: 'Night' },
  { key: 'blush',   label: 'Blush dots' },
  { key: 'hearts',  label: 'Little hearts' },
  { key: 'floral',  label: 'Floral' },
  { key: 'stripes', label: 'Candy stripes' },
  { key: 'checker', label: 'Lilac checker' },
  { key: 'music',   label: 'Sheet music' },
  { key: 'graph',   label: 'Blueprint' },
  { key: 'coffee',  label: 'Coffee stained' },
  { key: 'starry',  label: 'Starry sky' },
  { key: 'jelly',   label: 'Jelly check ✧' },
  { key: 'dream',   label: 'Dream clouds ✧' },
  { key: 'zebra',   label: 'Pink zebra ✧' },
  { key: 'cyber',   label: 'Neon grid ✧' },
  { key: 'snow',    label: 'Snowfall ❄' },
  { key: 'holly',   label: 'Holly ❄' },
];

export const COVER_COLORS = ['#ff6fae', '#f7a1c4', '#e0517f', '#c9a7ff', '#b97fd6', '#ffb59e', '#ffd1e3', '#9fd8cb', '#8c3b5e', '#fff1a8'];

export function isAssetPaper(paper) {
  return typeof paper === 'string' && paper.startsWith('asset:');
}
