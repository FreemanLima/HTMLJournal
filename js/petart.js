// The pets' pixel art. Each pose is built from little ellipses and blocks on a
// 28 × 24 grid and then outlined, so every coat and animal comes out alike.
// All pets face right; the page mirrors them to walk left.

export const PET_W = 28, PET_H = 24;

export const SPECIES = {
  cat: { label: 'cat', names: ['Mochi', 'Biscuit', 'Miso', 'Pudding'], sound: 'purr' },
  bunny: { label: 'bunny', names: ['Clover', 'Marshmallow', 'Peach', 'Daisy'], sound: 'squeak' },
  puppy: { label: 'puppy', names: ['Waffle', 'Cocoa', 'Peanut', 'Button'], sound: 'yip' },
};

// fur, second colour (belly, muzzle), patches
export const COATS = {
  cream: ['cream', '#ffe9c4', '#fffaf0', '#ffe9c4'],
  ginger: ['ginger', '#f5a04c', '#ffe3bd', '#d97a25'],
  cocoa: ['cocoa', '#9c6b4a', '#e8cdb2', '#7a4e33'],
  grey: ['grey', '#a9adbd', '#e6e8f0', '#868a9c'],
  black: ['black', '#4a4252', '#7b7186', '#35303d'],
  white: ['white', '#ffffff', '#f1ecf6', '#ffffff'],
  pink: ['pink', '#ffb3d3', '#fff0f6', '#ff8fbd'],
  lilac: ['lilac', '#cbb2ff', '#f1eaff', '#a98cf0'],
  calico: ['calico', '#fff6ea', '#ffffff', '#e8913f'],
  spotty: ['spotty', '#ffffff', '#f6f1ee', '#55443c'],
};

export const WEAR = { none: 'nothing', bow: 'a bow', flower: 'a flower', party: 'a party hat', santa: 'a santa hat', crown: 'a little crown' };

const LINE = '#4a2338';

function painter() {
  const grid = Array.from({ length: PET_H }, () => Array(PET_W).fill(null));
  const dot = (x, y, c) => { if (x >= 0 && y >= 0 && x < PET_W && y < PET_H) grid[y][x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(Math.round(x) + i, Math.round(y) + j, c); };
  const oval = (cx, cy, rx, ry, c, only) => {
    for (let y = 0; y < PET_H; y++) {
      for (let x = 0; x < PET_W; x++) {
        if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1 && (!only || grid[y][x] === only)) grid[y][x] = c;
      }
    }
  };
  const outline = () => {
    const edge = [];
    for (let y = 0; y < PET_H; y++) {
      for (let x = 0; x < PET_W; x++) {
        if (!grid[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => grid[y + b]?.[x + a] && grid[y + b][x + a] !== LINE)) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) grid[y][x] = LINE;
  };
  return { grid, dot, rect, oval, outline };
}

/** pose: sit, walk0, walk1, sleep, held, happy */
function build(species, coat, wear, pose, blink) {
  const [, fur, soft, patch] = COATS[coat] ?? COATS.cream;
  const p = painter();
  const asleep = pose === 'sleep', held = pose === 'held', walking = pose.startsWith('walk'), step = pose === 'walk1' ? 1 : 0;
  const head = asleep ? [18, 16] : held ? [15, 8] : walking ? [19, 10 + step] : [17, 9];
  const [hx, hy] = head;

  // tail
  if (species === 'cat') {
    const path = asleep ? [[5, 20], [7, 21], [10, 21.5], [13, 21.5]] : held ? [[11, 20], [9, 21], [8, 22]] : [[6, 17], [4.5, 15], [4, 12.5], [4.5 + step, 10], [6 + step, 9]];
    for (const [x, y] of path) p.oval(x, y, 1.5, 1.5, patch);
  } else if (species === 'bunny') {
    p.oval(asleep ? 5 : held ? 10 : 6, asleep ? 18 : held ? 19 : 17, 2.4, 2.4, soft);
  } else {
    const path = asleep ? [[5, 20], [7, 21]] : [[6, 16], [4.5, 14.5], [pose === 'happy' || step ? 3 : 4, 12.5]];
    for (const [x, y] of path) p.oval(x, y, 1.4, 1.4, fur);
  }

  // body and legs
  if (asleep) {
    p.oval(12, 18, 8.5, 4.6, fur);
  } else if (held) {
    p.oval(14, 15, 4.6, 6, fur);
    p.rect(11, 20, 2, 3, fur); p.rect(16, 20, 2, 3, fur);
    p.oval(14.5, 16, 2.8, 4, soft, fur);
  } else if (walking) {
    p.oval(12.5, 16 + step * .5, 7.5, 4.4, fur);
    for (const [x, lift] of [[7, step], [10, 1 - step], [15, step], [18, 1 - step]]) p.rect(x + (lift ? 1 : 0), 19, 2, 4 - lift, fur);
    p.oval(14, 18.5, 5, 2, soft, fur);
  } else {
    p.oval(12, 16.5, 6, 5.8, fur);
    p.oval(9, 20, 4, 2.8, fur);
    p.rect(14, 19, 2, 4, fur); p.rect(18, 18, 2, 5, fur);
    p.oval(16, 17, 2.8, 4.4, soft, fur);
  }
  if (coat === 'calico' || coat === 'spotty') { p.oval(9, asleep ? 16 : 14, 3.2, 2.4, patch, fur); p.oval(14, asleep ? 20 : 19, 1.6, 1.4, patch, fur); }

  // ears behind the head
  if (species === 'cat') {
    for (const [x, dir] of [[hx - 4.5, -1], [hx + 3.5, 1]]) {
      for (let i = 0; i < 4; i++) p.rect(x - i / 2 + (dir > 0 ? 0 : (3 - i) / 3), hy - 8 + i, i + 1, 1, fur);
      p.rect(x, hy - 5, 1, 2, '#ff9dbb');
    }
  } else if (species === 'bunny') {
    for (const [x, y] of asleep ? [[hx - 5, hy - 4], [hx - 2, hy - 5]] : [[hx - 3, hy - 7], [hx + 2, hy - 7]]) {
      p.oval(x, y, asleep ? 4 : 1.8, asleep ? 1.7 : 4.6, fur);
      p.oval(x, y + (asleep ? 0 : .5), asleep ? 2.4 : .8, asleep ? .8 : 3, '#ff9dbb', fur);
    }
  }
  p.oval(hx, hy, 6, 5.2, fur);
  if (coat === 'calico' || coat === 'spotty') p.oval(hx - 3.5, hy - 2.5, 3, 2.8, patch, fur);
  if (species === 'puppy') {
    p.oval(hx + 3.5, hy + 2.2, 3.4, 2.4, soft);
    p.oval(hx - 5, hy + (held ? 2 : .5), 2, 4, patch === fur ? '#b9907a' : patch);
  } else p.oval(hx + 1.5, hy + 2.4, 3.2, 2, soft, fur);

  p.outline();

  // face
  const ex = [hx - 1, hx + 3];
  if (asleep || blink) for (const x of ex) p.rect(x - 1, hy, 2, 1, LINE);
  else if (pose === 'happy') for (const x of ex) { p.dot(x - 1, hy, LINE); p.dot(x, hy - 1, LINE); p.dot(x + 1, hy, LINE); }
  else for (const x of ex) { p.rect(x, hy - 1, 1, 2, LINE); if (coat === 'black') p.dot(x, hy - 1, '#fff27a'); }
  if (species === 'puppy') { p.rect(hx + 5, hy + 1, 2, 2, LINE); if (!asleep) p.rect(hx + 3, hy + 4, 2, pose === 'happy' || step ? 2 : 1, '#ff7fa8'); }
  else { p.dot(hx + 1, hy + 2, '#ff6f9f'); p.dot(hx + 2, hy + 2, '#ff6f9f'); p.dot(hx + 1, hy + 3, LINE); }
  p.dot(hx - 3, hy + 2, '#ffa6c4'); p.dot(hx + 4, hy + 1, species === 'puppy' ? soft : '#ffa6c4');

  // what she dressed it in
  const top = hy - 5;
  if (wear === 'bow') { const x = hx - 4; for (const [a, b, w, h] of [[-2, -1, 2, 3], [1, -1, 2, 3], [0, 0, 1, 1]]) p.rect(x + a, top + b, w, h, '#ff3d8f'); }
  if (wear === 'flower') { for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.rect(hx - 4 + a, top + b, 1, 1, '#b98cff'); p.dot(hx - 4, top, '#ffe066'); }
  if (wear === 'party') { for (let i = 0; i < 5; i++) p.rect(hx - i / 2, top - 4 + i, i + 1, 1, i % 2 ? '#ffe066' : '#5ec8ff'); p.dot(hx, top - 5, '#ff3d8f'); }
  if (wear === 'santa') { for (let i = 0; i < 4; i++) p.rect(hx - 2 - i, top - 3 + i, 3 + i * 2, 1, '#e3263f'); p.rect(hx - 6, top + 1, 11, 1, '#fff'); p.rect(hx - 6, top - 3, 2, 2, '#fff'); }
  if (wear === 'crown') { p.rect(hx - 2, top - 1, 5, 2, '#ffcc33'); for (const a of [-2, 0, 2]) p.dot(hx + a, top - 2, '#ffcc33'); p.dot(hx, top - 1, '#ff3d8f'); }
  return p.grid;
}

const cache = new Map();
/** A ready-drawn little canvas for one pose. */
export function sprite(pet, pose, blink = false) {
  const species = Object.hasOwn(SPECIES, pet.species) ? pet.species : 'cat';
  const key = [species, pet.coat, pet.wear, pose, blink].join();
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = PET_W; c.height = PET_H;
    const g = c.getContext('2d');
    build(species, pet.coat, pet.wear, pose, blink).forEach((row, y) => row.forEach((colour, x) => { if (colour) { g.fillStyle = colour; g.fillRect(x, y, 1, 1); } }));
    cache.set(key, c);
  }
  return c;
}
