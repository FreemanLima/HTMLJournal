// Photo effects: paper frames around a picture and film looks on top of it.
// image item extras: frame (a FRAMES key), effect (an EFFECTS key). Both optional.
// With a frame, the item's w × h is the whole framed piece.

// side, top and bottom margins as fractions of the piece's width
export const FRAMES = {
  polaroid: { label: 'polaroid',    s: .06,  t: .06,  b: .22 },
  border:   { label: 'white edge',  s: .04,  t: .04,  b: .04 },
  torn:     { label: 'torn paper',  s: .035, t: .035, b: .035 },
  stamp:    { label: 'postage stamp', s: .08, t: .08, b: .08 },
};

export const EFFECTS = {
  sepia: { label: 'sepia',          css: 'sepia(.85) contrast(.95) brightness(1.03)' },
  faded: { label: 'faded',          css: 'saturate(.6) contrast(.78) brightness(1.14) sepia(.18)' },
  noir:  { label: 'black & white',  css: 'grayscale(1) contrast(1.15)' },
  rosy:  { label: 'rosy',           css: 'sepia(.45) hue-rotate(-40deg) saturate(1.5) brightness(1.05)' },
  film:  { label: 'grainy film',    css: 'sepia(.28) contrast(1.12) saturate(.85)', grain: true },
};

/** The picture's own size inside the piece (the piece's size if it has no frame). */
export function bareSize(item) {
  const f = FRAMES[item.frame];
  if (!f) return { w: item.w, h: item.h };
  return { w: item.w * (1 - 2 * f.s), h: item.h - item.w * (f.t + f.b) };
}

/** Add, swap or remove a frame, keeping the picture the same size. */
export function setFrame(item, key) {
  const bare = bareSize(item);
  const f = FRAMES[key];
  if (f) {
    item.frame = key;
    item.w = Math.round(bare.w / (1 - 2 * f.s));
    item.h = Math.round(bare.h + item.w * (f.t + f.b));
  } else {
    delete item.frame;
    item.w = Math.round(bare.w);
    item.h = Math.round(bare.h);
  }
}

// ---------- cut paper edges ----------
const seedOf = (text) => [...text].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Walk the four sides, pushing each point inwards by depth(distance, sideLength). */
function edge(w, h, step, depth) {
  const sides = [[w, (d, i) => [d, i]], [h, (d, i) => [w - i, d]], [w, (d, i) => [w - d, h - i]], [h, (d, i) => [i, h - d]]];
  const pts = [];
  for (const [len, point] of sides) {
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const d = (k / n) * len;
      pts.push(point(d, depth(d, len)));
    }
  }
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`;
}

function frameClip(item) {
  if (item.frame === 'torn') {
    let a = seedOf(item.id ?? '');
    const r = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
    const rough = Math.max(2, item.w * .022);
    return edge(item.w, item.h, 7, (d) => (d === 0 ? rough / 2 : r() * rough));
  }
  if (item.frame === 'stamp') {
    const bite = item.w * .028;
    // a whole number of perforations per side, so the corners stay square
    return edge(item.w, item.h, bite / 4, (d, len) => {
      const pitch = len / Math.max(3, Math.round(len / (bite * 3)));
      const off = ((d % pitch) - pitch / 2) / bite;
      return Math.abs(off) < 1 ? bite * Math.sqrt(1 - off * off) : 0;
    });
  }
  return '';
}

/** Apply a picture item's frame, effect and see-through to its .photo wrapper. */
export function styleImage(el, item) {
  const box = el.firstElementChild;
  const f = FRAMES[item.frame];
  const fx = EFFECTS[item.effect];
  const [t, s, b] = f ? [f.t, f.s, f.b].map(v => `${(v * item.w).toFixed(1)}px`) : ['0', '0', '0'];
  el.classList.toggle('framed', !!f);
  box.style.opacity = item.opacity ?? 1;
  box.style.padding = `${t} ${s} ${b}`;
  box.style.clipPath = f ? frameClip(item) : '';
  box.style.setProperty('--fx', fx?.css ?? '');
  if (!fx) box.style.removeProperty('--fx');
  const grain = box.lastElementChild;
  grain.hidden = !fx?.grain;
  Object.assign(grain.style, { top: t, left: s, right: s, bottom: b });
}
