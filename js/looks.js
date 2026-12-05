// Whole-site looks she can flip between. Each one is a starting set of colors,
// background, menu fonts and sparkles; the shapes live in css/app.css under
// :root[data-look="…"]. Changes she makes in "customize" are kept per look.

export const LOOKS = {
  webcore: { label: '♡ pink old web' },     // the DEFAULTS in settings.js
  aero: {
    label: '🫧 frutiger aero',
    colors: { bg: '#7fd0f5', tileInk: '#ffffff', titleA: '#1584d6', titleB: '#6fd66a', titleText: '#ffffff', window: '#eef9ff', ink: '#0e3a56', accent: '#0a84d0', desk: '#8fc9a8' },
    background: { tile: 'bubbles', tileSize: 190 },
    fonts: { ui: 'segoe', title: 'segoe', uiSize: 13 },
    cursor: { glyphs: '○◦°✧', colors: ['#ffffff', '#bdeeff', '#8ee6a1', '#5cc8ff'] },
  },
  metro: {
    label: '▦ frutiger metro',
    colors: { bg: '#ff5a1f', tileInk: '#ffffff', titleA: '#e5007d', titleB: '#e5007d', titleText: '#ffffff', window: '#ffffff', ink: '#171321', accent: '#e5007d', desk: '#00a7b5' },
    background: { tile: 'metro', tileSize: 240 },
    fonts: { ui: 'segoe', title: 'segoe', uiSize: 13 },
    cursor: { glyphs: '★●◆♫', colors: ['#e5007d', '#ffd400', '#00c2d1', '#8ccf00'] },
  },
  kawaii: {
    label: '🎀 dreamy kawaii',
    colors: { bg: '#ffd3ee', tileInk: '#ffffff', titleA: '#ff8fd0', titleB: '#a9c8ff', titleText: '#ffffff', window: '#fff7fd', ink: '#6a2a6e', accent: '#f253b8', desk: '#c9b6f0' },
    background: { tile: 'dreamy', tileSize: 200 },
    fonts: { ui: 'gaegu', title: 'gaegu', uiSize: 15 },
    cursor: { glyphs: '♡✧❀☆˚', colors: ['#ff8fd0', '#ffffff', '#a9c8ff', '#fff2a8'], image: 'preset:ribbon' },
  },
  neon: {
    label: '🖤 dark y2k',
    colors: { bg: '#12061a', tileInk: '#ff4fc3', titleA: '#ff1fa2', titleB: '#7a2cff', titleText: '#ffffff', window: '#220d2e', ink: '#ffd9f2', accent: '#ff52c0', desk: '#3a1850' },
    background: { tile: 'cybernight', tileSize: 220 },
    fonts: { ui: 'trebuchet', title: 'pixel', uiSize: 12 },
    cursor: { glyphs: '★✦♡✧☠', colors: ['#ff52c0', '#b06cff', '#ffffff', '#6ff6ff'], image: 'preset:neonstar' },
  },
  arcade: {
    label: '🎮 pixel arcade',
    colors: { bg: '#0b1026', tileInk: '#4dff88', titleA: '#2340c8', titleB: '#2340c8', titleText: '#ffe14d', window: '#131a3a', ink: '#e4ecff', accent: '#4dff88', desk: '#1d2752' },
    background: { tile: 'invaders', tileSize: 200 },
    fonts: { ui: 'verdana', title: 'pixel', uiSize: 12 },
    cursor: { glyphs: '■□▪+★', colors: ['#4dff88', '#ffe14d', '#4dd8ff', '#ff5c5c'], image: null },
  },
  chrome: {
    label: '💿 y2k chrome',
    colors: { bg: '#8ea6c4', tileInk: '#ffffff', titleA: '#2b4a7a', titleB: '#8fd8ff', titleText: '#ffffff', window: '#e6ecf4', ink: '#14233c', accent: '#1668d8', desk: '#6f819c' },
    background: { tile: 'orbits', tileSize: 220 },
    fonts: { ui: 'trebuchet', title: 'pixel', uiSize: 12 },
    cursor: { glyphs: '✦✧◇○+', colors: ['#ffffff', '#8fd8ff', '#c7d3e3', '#4f8dff'], image: null },
  },
  skate: {
    label: '🛹 skate zine',
    colors: { bg: '#2b2b2b', tileInk: '#5a5a5a', titleA: '#111111', titleB: '#111111', titleText: '#ffffff', window: '#efe8d8', ink: '#161616', accent: '#d9381e', desk: '#8a7458' },
    background: { tile: 'checker', tileSize: 56 },
    fonts: { ui: 'verdana', title: 'special', uiSize: 12 },
    cursor: { glyphs: '✕★⚡▲', colors: ['#d9381e', '#ffd21f', '#ffffff', '#111111'], image: null },
  },
};

/** The parts of the settings that belong to a look. */
export const lookParts = (s) => ({
  colors: { ...s.colors },
  background: { ...s.background },
  fonts: { ui: s.fonts.ui, title: s.fonts.title, uiSize: s.fonts.uiSize },
  cursor: { glyphs: s.cursor.glyphs, colors: [...s.cursor.colors], image: s.cursor.image },
});
