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
];

export const COVER_COLORS = ['#c0392b', '#e58fb0', '#7a9e7e', '#3d5a80', '#b08850', '#6b4e71', '#2b2b2b', '#e8c872'];

export function isAssetPaper(paper) {
  return typeof paper === 'string' && paper.startsWith('asset:');
}
