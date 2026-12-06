// The mind map board: bubbles joined by strings, written in right where they are.
// Without `change` it is read only (shared sites): look around, zoom, follow links.
//   node:  { id, x, y, text, color, size?, shape?, image?, link? }
//   links: [[id, id]]     map: backdrop?, line?

import { wheelFactor } from './glide.js';
import { importFiles, assetURL } from './assets.js';
import { webAddress } from './widgets.js';
import { h, uid, clone, clamp, status } from './util.js';
import { play } from './sounds.js';

const COLORS = ['#ffd1e6', '#e4d4ff', '#cdeaff', '#d2f5dc', '#fff1b8', '#ffd9c2', '#ff8cc0', '#ffffff'];
const SHAPES = { pill: 'bubble', box: 'box', note: 'sticky note', heart: 'heart', cloud: 'cloud', plain: 'just words' };
const SIZES = ['small', 'normal', 'BIG'];
const BACKDROPS = { dots: 'dotted desk', grid: 'grid paper', cork: 'cork board', night: 'night sky', blank: 'blank' };
const LINES = { curve: 'curvy strings', straight: 'straight strings', dashed: 'stitched strings' };
const NS = 'http://www.w3.org/2000/svg';
const MOST = 200;               // letters in one bubble
const FAR = 0.2;                // the furthest − and the wheel zoom out; "see all" may go further
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const num = (v) => (Number.isFinite(v) ? clamp(v, -1e6, 1e6) : 0);
const known = (set, key, fallback) => (Object.hasOwn(set, key) ? key : fallback);

const clean = (n) => ({
  id: String(n.id), x: num(n.x), y: num(n.y), text: String(n.text ?? ''), color: Math.abs(num(n.color) | 0) % COLORS.length,
  size: [0, 1, 2].includes(n.size) ? n.size : 1, shape: known(SHAPES, n.shape, 'pill'),
  image: /^[\w-]+$/.test(n.image ?? '') ? n.image : '', link: webAddress(n.link)?.href ?? '',
});

/** Lay the bubbles out as neat trees, growing left and right from the first one. */
export function tidyLayout(nodes, links) {
  const near = new Map(nodes.map(n => [n.id, []]));
  for (const [a, b] of links) if (near.has(a) && near.has(b)) { near.get(a).push(b); near.get(b).push(a); }
  const byId = new Map(nodes.map(n => [n.id, n]));
  const seen = new Set();
  let floor = 0;
  for (const root of nodes) {
    if (seen.has(root.id)) continue;
    seen.add(root.id);
    const kids = new Map();
    const line = [root.id];
    for (let i = 0; i < line.length; i++) {
      const mine = near.get(line[i]).filter(id => !seen.has(id));
      for (const id of mine) seen.add(id);
      kids.set(line[i], mine);
      line.push(...mine);
    }
    const tall = (n) => (n.image ? 210 : 95);
    function grow(id, depth, side, top) {          // returns the height this branch takes
      const node = byId.get(id);
      let used = 0;
      for (const kid of kids.get(id)) used += grow(kid, depth + 1, side, top + used);
      const height = Math.max(used, tall(node));
      node.x = side * depth * 250;
      node.y = Math.round(top + height / 2);
      return height;
    }
    const sides = [[], []];
    kids.get(root.id).forEach((id, i) => sides[i % 2].push(id));
    const heights = sides.map((ids, s) => {
      let used = 0;
      for (const id of ids) used += grow(id, 1, s ? -1 : 1, used);
      return used;
    });
    const height = Math.max(...heights, tall(root));
    sides.forEach((ids, s) => {                     // center the shorter side
      const queue = [...ids];
      for (let i = 0; i < queue.length; i++) { byId.get(queue[i]).y += floor + Math.round((height - heights[s]) / 2); queue.push(...kids.get(queue[i])); }
    });
    root.x = 0;
    root.y = floor + Math.round(height / 2);
    floor += height + 80;
  }
}

export function mapBoard({ change } = {}) {
  const strings = document.createElementNS(NS, 'svg');
  strings.setAttribute('class', 'mind-strings');
  const world = h('div', { class: 'mind-world' }, strings);
  const desk = h('div', { class: 'mind-desk window', tabindex: change ? 0 : -1 }, world);
  const tools = h('div', { class: 'mind-tools' });
  const el = h('div', { class: 'mind' }, tools, desk);

  const cam = { x: 0, y: 0, k: 1 };
  let nodes = [], links = [], look = { backdrop: 'dots', line: 'curve' };
  let picked = null, joining = false, editing = null, drag = null;
  const bubbles = new Map();
  const applyCam = () => { world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`; };
  const find = (id) => nodes.find(n => n.id === id);

  function drawStrings() {
    strings.setAttribute('class', `mind-strings line-${look.line}`);
    strings.replaceChildren(...links.map(([a, b]) => {
      const p = find(a), q = find(b);
      if (!p || !q) return null;
      const line = document.createElementNS(NS, 'path');
      const mid = (p.x + q.x) / 2;
      line.setAttribute('d', look.line === 'curve' ? `M${p.x} ${p.y}C${mid} ${p.y} ${mid} ${q.y} ${q.x} ${q.y}` : `M${p.x} ${p.y}L${q.x} ${q.y}`);
      return line;
    }).filter(Boolean));
  }

  const place = (n) => { const b = bubbles.get(n.id); if (b) { b.style.left = `${n.x}px`; b.style.top = `${n.y}px`; } };
  const save = (label) => change({ nodes: clone(nodes), links: clone(links), ...look }, label);

  /** Redraw at once from what is in hand, then save. */
  function apply(label) { paint(); return save(label); }

  function select(id) {
    picked = id;
    joining = false;
    for (const [key, b] of bubbles) b.classList.toggle('on', key === id);
    drawTools();
  }

  /** Pan just enough to bring a bubble onto the desk. */
  function reveal(node) {
    const room = (at, size) => (size > 160 ? clamp(at, 80, size - 80) - at : size / 2 - at);
    cam.x += room(cam.x + node.x * cam.k, desk.clientWidth);
    cam.y += room(cam.y + node.y * cam.k, desk.clientHeight);
    applyCam();
  }

  /** Keyboard picking: choose a bubble, bring it into view and say which it is. */
  function pick(node) {
    select(node.id);
    reveal(node);
    status(`Picked the bubble “${node.text || 'picture'}”`);
  }

  /** The closest bubble that way, favouring ones in line with this one. */
  function neighbor(from, [dx, dy]) {
    let best = null, score = Infinity;
    for (const n of nodes) {
      const along = (n.x - from.x) * dx + (n.y - from.y) * dy;
      if (along <= 0) continue;
      const s = along + 2 * Math.abs((n.x - from.x) * dy - (n.y - from.y) * dx);
      if (s < score) { best = n; score = s; }
    }
    return best;
  }

  // ---------- writing in a bubble ----------
  function write(id) {
    if (!change || editing?.id === id) return;
    finish();
    const node = find(id), words = bubbles.get(id)?.querySelector('.bubble-words');
    if (!node || !words) return;
    select(id);
    editing = { id, words, was: node.text };
    words.contentEditable = 'true';
    words.hidden = false;
    words.parentNode.classList.add('typing');
    words.focus();
    getSelection().selectAllChildren(words);
  }
  /** Keep what she typed (or put the old words back). */
  function finish(keep = true) {
    if (!editing) return;
    const { id, words, was } = editing;
    editing = null;
    const node = find(id);
    const text = words.innerText.replace(/\n{3,}/g, '\n\n').trim().slice(0, MOST);
    words.contentEditable = 'false';
    words.parentNode?.classList.remove('typing');
    if (node && keep && (text || node.image) && text !== was) { node.text = text; apply('Wrote in a bubble'); return; }
    paint();
    if (node && keep && !text && !node.image) status('A bubble needs some words ♡ kept the old ones (× remove takes it away)');
  }

  function addBubble(x, y, from) {
    finish();
    const node = clean({ id: uid(), x: Math.round(x), y: Math.round(y), text: 'new idea', color: from?.color ?? 0, shape: from?.shape, size: 1 });
    nodes.push(node);
    if (from) links.push([from.id, node.id]);
    picked = node.id;
    play('pop');
    apply('Added a bubble');
    write(node.id);
  }

  /** Put a new bubble beside its parent, stepping down until there is room. */
  function child(from) {
    const side = from.x < 0 ? -1 : 1;
    const x = from.x + side * 230;
    let y = from.y;
    for (let i = 1; nodes.some(n => Math.abs(n.x - x) < 160 && Math.abs(n.y - y) < 75); i++) y = from.y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 95;
    addBubble(x, y, from);
  }
  const parentOf = (node) => find(links.find(l => l[1] === node.id)?.[0]);
  const sibling = (node) => { const p = parentOf(node); if (p) child(p); else child(node); };

  function remove(id) {
    nodes = nodes.filter(n => n.id !== id);
    links = links.filter(l => !l.includes(id));
    picked = null;
    play('crumple');
    apply('Removed a bubble');
    desk.focus({ preventScroll: true });
  }

  function setLink(node) {
    const text = prompt('A web address for this bubble (leave empty for none):', node.link);
    if (text === null) return;
    const url = webAddress(text);
    if (text.trim() && !url) { status('That doesn’t look like a web address ♡', true); return; }
    node.link = url?.href ?? '';
    apply(url ? 'Gave a bubble a link' : 'Took a link off');
  }

  const follow = (node) => { if (node.link) window.open(node.link, '_blank', 'noopener,noreferrer'); };

  let pictureFor = null;
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const [asset] = await importFiles([...file.files], 'ui', 600);
    file.value = '';
    const node = find(pictureFor);
    if (!asset || !node) return;
    node.image = asset.id;
    apply('Put a picture in a bubble');
  } });
  el.append(file);

  // ---------- looking around ----------
  function zoom(f, cx = desk.clientWidth / 2, cy = desk.clientHeight / 2) {
    const k = clamp(cam.k * f, Math.min(FAR, cam.k), 2.5);
    cam.x = cx - (cx - cam.x) * (k / cam.k);
    cam.y = cy - (cy - cam.y) * (k / cam.k);
    cam.k = k;
    applyCam();
  }

  function fit() {
    if (!nodes.length || !desk.clientWidth) { Object.assign(cam, { x: desk.clientWidth / 2, y: desk.clientHeight / 2, k: 1 }); applyCam(); return; }
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    const x0 = Math.min(...xs) - 150, x1 = Math.max(...xs) + 150, y0 = Math.min(...ys) - 120, y1 = Math.max(...ys) + 120;
    cam.k = clamp(Math.min(desk.clientWidth / (x1 - x0), desk.clientHeight / (y1 - y0)), 0.01, 1.2);
    cam.x = desk.clientWidth / 2 - (x0 + x1) / 2 * cam.k;
    cam.y = desk.clientHeight / 2 - (y0 + y1) / 2 * cam.k;
    applyCam();
  }

  // ---------- the buttons ----------
  const button = (label, fn, extra = {}) => h('button', { type: 'button', class: 'btn small', onmousedown: (e) => e.preventDefault(), onclick: () => { finish(); fn(); }, ...extra }, label);
  const choose = (title, options, value, fn) => h('select', { title, 'aria-label': title, onchange: (e) => { finish(); fn(e.target.value); } },
    Object.entries(options).map(([key, text]) => h('option', { value: key, selected: key === String(value) }, text)));

  function drawTools() {
    const node = find(picked);
    const view = [button('+', () => zoom(1.2), { title: 'Zoom in' }), button('−', () => zoom(1 / 1.2), { title: 'Zoom out' }), button('◎ see all', fit)];
    if (!change) { tools.replaceChildren(h('div', { class: 'mind-row' }, view, h('span', { class: 'hint' }, 'drag to look around · scroll to zoom · click a ↗ bubble to follow it'))); return; }
    const set = (key, value, label) => { const n = find(picked); if (n) { n[key] = value; apply(label); } };
    const main = h('div', { class: 'mind-row' }, view,
      button('+ bubble', () => addBubble((desk.clientWidth / 2 - cam.x) / cam.k, (desk.clientHeight / 2 - cam.y) / cam.k)),
      button('✦ tidy', () => { tidyLayout(nodes, links); apply('Tidied the mind map').then(fit); }, { title: 'Line the bubbles up neatly (Ctrl+Z puts them back)' }),
      choose('Background', BACKDROPS, look.backdrop, (v) => { look.backdrop = v; apply('Changed the background'); }),
      choose('Strings', LINES, look.line, (v) => { look.line = v; apply('Changed the strings'); }));
    const mine = h('div', { class: 'mind-row' }, node ? [
      button('+ branch', () => child(find(picked)), { title: 'Tab' }),
      button('✎ words', () => write(picked), { title: 'Enter, or double-click' }),
      h('span', { class: 'mind-colors' }, COLORS.map((c, i) => button('', () => set('color', i, 'Colored a bubble'), { class: `swatch${node.color === i ? ' on' : ''}`, style: `background: ${c}`, 'aria-label': `color ${i + 1}` }))),
      choose('Shape', SHAPES, node.shape, (v) => set('shape', v, 'Reshaped a bubble')),
      choose('Size', SIZES, node.size, (v) => set('size', Number(v), 'Resized a bubble')),
      button('❀ picture', () => { pictureFor = picked; file.click(); }),
      node.image && button('× picture', () => { const n = find(picked); n.image = ''; n.text ||= 'idea'; apply('Took a picture out'); }),
      button('🔗 link', () => setLink(find(picked))),
      node.link && button('↗ open', () => follow(find(picked))),
      button(joining ? 'now click another…' : '∞ join / unjoin', () => { joining = !joining; drawTools(); }, { 'aria-pressed': String(joining) }),
      button('× remove', () => remove(picked), { title: 'Delete key' }),
    ] : h('span', { class: 'hint' }, 'click a bubble (or press an arrow key) to style it · double-click empty space for a new one · Tab branches, Enter writes, Shift+arrows move between bubbles'));
    tools.replaceChildren(main, mine);
  }

  // ---------- pointer ----------
  let tap = { id: null, at: 0 };
  desk.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const id = e.target.closest('.bubble')?.dataset.id;
    if (editing && id === editing.id) return;            // let her place the cursor
    e.preventDefault();
    finish();
    desk.focus({ preventScroll: true });
    const node = id && find(id);
    if (node && joining && picked && picked !== id) {
      const had = links.findIndex(l => l.includes(id) && l.includes(picked));
      if (had < 0) links.push([picked, id]); else links.splice(had, 1);
      joining = false;
      apply(had < 0 ? 'Joined two bubbles' : 'Unjoined two bubbles');
      return;
    }
    const moving = change && node ? id : null;
    drag = { moving, id, sx: e.clientX, sy: e.clientY, from: moving ? { x: node.x, y: node.y } : { x: cam.x, y: cam.y }, moved: false };
    try { desk.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  });
  desk.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    const node = drag.moving && find(drag.moving);
    if (node) {
      node.x = Math.round(drag.from.x + dx / cam.k);
      node.y = Math.round(drag.from.y + dy / cam.k);
      place(node);
      drawStrings();
    } else {
      cam.x = drag.from.x + dx;
      cam.y = drag.from.y + dy;
      applyCam();
    }
  });
  const end = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved) { if (d.moving) save('Moved a bubble'); return; }
    if (e.type !== 'pointerup') return;
    if (!change) { const n = find(d.id); if (n) follow(n); return; }
    const key = d.id ?? '';
    const twice = tap.id === key && e.timeStamp - tap.at < 400;     // counted here: capturing the pointer hides dblclick's target
    tap = { id: key, at: twice ? 0 : e.timeStamp };
    if (d.id) { select(d.id); if (twice) write(d.id); return; }
    select(null);
    if (twice) {
      const r = desk.getBoundingClientRect();
      addBubble((e.clientX - r.left - cam.x) / cam.k, (e.clientY - r.top - cam.y) / cam.k);
    }
  };
  desk.addEventListener('pointerup', end);
  desk.addEventListener('pointercancel', end);
  desk.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = desk.getBoundingClientRect();
    zoom(wheelFactor(e), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  desk.addEventListener('keydown', (e) => {
    if (!change) return;
    if (editing) {
      if (e.key === 'Escape') { e.preventDefault(); finish(false); desk.focus({ preventScroll: true }); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(); desk.focus({ preventScroll: true }); }
      else if (e.key === 'Tab') { e.preventDefault(); const id = editing.id; finish(); child(find(id)); }
      return;
    }
    const node = find(picked);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = ARROWS[e.key];
    if (!node) {                       // nothing picked yet: start at the first bubble
      if (nodes.length && (way || e.key === 'Enter')) { e.preventDefault(); pick(nodes[0]); }
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); child(node); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) sibling(node); else write(node.id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(node.id); }
    else if (e.key === 'Escape') select(null);
    else if (way) {
      e.preventDefault();
      if (e.shiftKey) { const next = neighbor(node, way); if (next) pick(next); return; }
      node.x += way[0] * 20;
      node.y += way[1] * 20;
      reveal(node);
      apply('Moved a bubble');
    }
  });

  // ---------- drawing ----------
  function bubble(n) {
    const full = () => {
      if (words.innerText.length <= MOST) return;
      words.textContent = words.innerText.slice(0, MOST);
      getSelection().selectAllChildren(words);
      getSelection().collapseToEnd();
      status(`A bubble holds ${MOST} letters ♡ the rest didn’t fit`);
    };
    const words = h('span', { class: 'bubble-words', hidden: !n.text, oninput: full, onblur: () => { if (editing?.words === words) finish(); },
      onpaste: (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); } }, n.text);
    let img = null;
    if (n.image) {
      img = h('img', { alt: '', draggable: 'false' });
      assetURL(n.image).then(url => { if (url) img.src = url; else img.remove(); });
    }
    return h('div', { class: `bubble shape-${n.shape} size-${n.size}${n.id === picked ? ' on' : ''}${n.link ? ' linked' : ''}`, dataset: { id: n.id }, title: n.link || null,
      style: { '--fill': COLORS[n.color] } }, img, words, n.link && h('span', { class: 'bubble-link', 'aria-hidden': 'true' }, '↗'));
  }

  function paint() {
    if (editing) return;
    if (!find(picked)) picked = null;
    desk.className = `mind-desk window backdrop-${look.backdrop}`;
    bubbles.clear();
    world.replaceChildren(strings, ...nodes.map(n => { const b = bubble(n); bubbles.set(n.id, b); return b; }));
    nodes.forEach(place);
    drawStrings();
    drawTools();
    applyCam();
  }

  function show(page) {
    const list = (v) => (Array.isArray(v) ? v : []);     // a hand-edited shared file can hold anything
    nodes = list(page.nodes).filter(n => n && typeof n === 'object').map(clean);
    links = list(page.links).filter(Array.isArray).map(l => [String(l[0]), String(l[1])]);
    look = { backdrop: known(BACKDROPS, page.backdrop, 'dots'), line: known(LINES, page.line, 'curve') };
    paint();           // while she is typing this waits: finishing redraws
  }

  return { el, show, fit, close: () => finish() };
}
