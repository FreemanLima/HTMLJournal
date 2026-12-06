// "Dump everything": copies of her windows, journals, diary entries and pages
// tumble onto an empty screen as solid things she can throw about. It only reads:
// nothing real moves or changes, and leaving puts it all away.

import { get } from './db.js';
import { listJournals, getSpreads, getCover, collageId, SPREAD_W, SPREAD_H, PAGE_W } from './journals.js';
import { spreadThumbnail, coverFace } from './spreadview.js';
import { listPosts } from './diary.js';
import { listPages } from './pages.js';
import { windowBody, COLUMNS } from './sides.js';
import { assetURL } from './assets.js';
import { renderRich } from './rich.js';
import { createWorld, box } from './physics.js';
import { h, rand, status } from './util.js';
import { play } from './sounds.js';

const MOST = 60;       // more than this and slower laptops start to stutter

const GRAVITY = {
  down: { label: '⬇ normal', g: [0, 1800] },
  moon: { label: '☾ moon', g: [0, 320] },
  heavy: { label: '⚓ heavy', g: [0, 4200] },
  up: { label: '⬆ upside down', g: [0, -1800] },
  left: { label: '⬅ to the left', g: [-1800, 0] },
  right: { label: '➡ to the right', g: [1800, 0] },
  space: { label: '✦ floating in space', g: [0, 0] },
};

const card = (title, ...body) => h('section', { class: 'window toy-card' },
  h('div', { class: 'titlebar' }, h('span', {}, title)), h('div', { class: 'window-body' }, body.flat().filter(Boolean)));

async function windowToy(w) {
  if (w.type === 'pomodoro') return card(w.title, h('p', { class: 'toy-big' }, '🍅'));
  if (w.type === 'tracker') return card('✿ my tracker', h('p', { class: 'toy-big' }, '🥰 😊 ✨ 😌'));
  const body = [await windowBody(w, async () => {})].flat().filter(Boolean);
  if (w.type === 'phone') return body[0];                       // a phone is solid enough on its own
  const el = card(w.title, body);
  for (const live of el.querySelectorAll('iframe, .tape-list, .slide-nav, .add-window, .todo-add')) live.remove();
  return el;
}

async function writingToy(title, meta, html) {
  const body = h('div', { class: 'rich' });
  await renderRich(body, html);
  const el = card(title, meta && h('p', { class: 'tiny' }, meta), body);
  el.classList.add('toy-writing');
  return el;
}

const windowsOf = (record) => COLUMNS.flatMap(c => record?.columns?.[c] ?? []).map(id => record.windows?.[id]).filter(Boolean);

/** Everything there is, as a list of makers, so only the chosen ones are built. */
async function everything() {
  const makers = [];
  const home = await get('settings', 'home') ?? (await import('./home.js')).DEFAULT_HOME;
  for (const w of windowsOf(home)) makers.push(() => windowToy(w));
  for (const journal of await listJournals()) {
    makers.push(async () => {
      const face = await coverFace(await getCover(journal), journal.cover, 'front', 230);
      face.classList.add('toy-book');
      return face;
    });
    (await getSpreads(journal)).forEach((spread, i) => makers.push(() => spreadToy(spread, i)));
  }
  for (const post of await listPosts()) {
    makers.push(() => writingToy(post.title || 'untitled ♡', new Date(post.at).toLocaleDateString(), post.html));
    const collage = await get('spreads', collageId(post.id));
    if (collage) makers.push(() => spreadToy(collage, 0));
  }
  for (const page of await listPages()) {
    makers.push(() => h('div', { class: 'toy-icon' }, h('span', { class: 'site-glyph' }, page.icon), h('span', {}, page.title)));
    if (page.type === 'map') {
      for (const node of (page.nodes ?? []).filter(n => n?.text).slice(0, 8)) makers.push(() => h('div', { class: 'toy-bubble' }, String(node.text)));
    } else {
      if (page.html) makers.push(() => writingToy(`${page.icon} ${page.title}`, null, page.html));
      for (const e of (page.entries ?? []).filter(e => e?.html || e?.title)) makers.push(() => writingToy(e.title || 'untitled ♡', new Date(e.at).toLocaleDateString(), e.html));
      for (const c of (page.cards ?? []).filter(c => c?.title || c?.text).slice(0, 8)) makers.push(() => h('div', { class: 'toy-bubble' }, [c.icon, c.title].filter(Boolean).join(' ') || String(c.text).slice(0, 40)));
      for (const w of windowsOf(page)) makers.push(() => windowToy(w));
    }
  }
  return makers;
}

async function spreadToy(spread, index) {
  const width = 250, k = width / SPREAD_W;
  const thumb = await spreadThumbnail(spread, index, width);
  // the thumbnail keeps room around the paper for overhanging pieces; the solid part is the paper
  const inner = thumb.querySelector('.spread');
  inner.style.left = '0';
  inner.style.top = '0';
  Object.assign(thumb.style, { width: `${width}px`, height: `${SPREAD_H * k}px` });
  thumb.classList.add('toy-spread');
  thumb.style.setProperty('--page', `${PAGE_W * k}px`);
  return thumb;
}

const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  return list;
};

export async function mountDump(root, route, { go }) {
  const world = createWorld();
  const stage = h('div', { class: 'toy-stage' });
  const info = h('span', { class: 'hint' }, 'gathering your things…');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let toys = [], walls = [], mode = 'down', frame = 0, last = 0, gone = false, ceilingAt = 0, building = 0;

  const gravity = h('select', { 'aria-label': 'Gravity', title: 'Gravity', onchange: () => { gravity.blur(); setGravity(gravity.value); } },
    Object.entries(GRAVITY).map(([key, m]) => h('option', { value: key }, m.label)));
  const bouncy = h('input', { type: 'checkbox', onchange: () => { world.bounce = bouncy.checked ? 0.82 : 0.15; if (bouncy.checked) world.shake(300); } });
  const view = h('main', { class: 'dump-view' },
    h('header', { class: 'toolbar window' }, h('div', { class: 'toolbar-row' },
      h('button', { class: 'btn', onclick: () => go('#/') }, '⌂ put it all away'),
      h('label', { class: 'tiny' }, 'gravity ', gravity),
      h('label', { class: 'tiny' }, bouncy, ' bouncy'),
      h('button', { class: 'btn', onclick: () => { world.shake(); play('crumple'); } }, '≋ shake'),
      h('button', { class: 'btn', onclick: () => { world.blast(stage.clientWidth / 2, stage.clientHeight * 0.75, 2400, Math.max(stage.clientWidth, 600)); play('pop'); } }, '💥 blast'),
      h('button', { class: 'btn', onclick: () => dump() }, '↻ dump again'),
      info)),
    stage);
  root.append(view);

  function setGravity(key) {
    mode = key;
    [world.gx, world.gy] = GRAVITY[key].g;
    ceilingAt = 0;
    placeWalls();
    for (const t of toys) {
      keepInside(t.body);
      if (key === 'space') { t.body.vx += rand(-90, 90); t.body.vy += rand(-90, 90); t.body.va += rand(-0.6, 0.6); }
    }
  }

  /** Floor, sides and ceiling. While things are still raining in, the ceiling stays high up. */
  function placeWalls() {
    const w = stage.clientWidth, hgt = stage.clientHeight, thick = 600;
    const top = ceilingAt && performance.now() < ceilingAt ? -6000 : 0;
    const wall = (x, y, ww, wh) => box(x, y, ww, wh, { fixed: true });
    world.bodies = world.bodies.filter(b => !walls.includes(b));
    walls = [wall(w / 2, hgt + thick / 2, w + thick * 2, thick), wall(w / 2, top - thick / 2, w + thick * 2, thick),
      wall(-thick / 2, (top + hgt) / 2, thick, hgt - top + thick * 2), wall(w + thick / 2, (top + hgt) / 2, thick, hgt - top + thick * 2)];
    world.bodies.unshift(...walls);
  }

  /** A thing squeezed through a wall (or left outside a shrunk window) comes back. */
  function keepInside(b) {
    const w = stage.clientWidth, hgt = stage.clientHeight;
    const low = ceilingAt ? -6000 : -40;
    if (b.x > -40 && b.x < w + 40 && b.y > low && b.y < hgt + 40 && Number.isFinite(b.a)) return;
    Object.assign(b, { x: rand(w * 0.25, w * 0.75), y: rand(hgt * 0.2, hgt * 0.5), a: 0, vx: 0, vy: 0, va: 0 });
  }

  const draw = (t) => { t.el.style.transform = `translate(${t.body.x - t.w / 2}px, ${t.body.y - t.h / 2}px) rotate(${t.body.a}rad) scale(${t.k})`; };

  function tick(now) {
    if (gone) return;
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (ceilingAt && now >= ceilingAt) { ceilingAt = 0; placeWalls(); }
    world.step(dt);
    for (const t of toys) { keepInside(t.body); draw(t); }
    frame = requestAnimationFrame(tick);
  }

  async function dump() {
    const turn = ++building;
    cancelAnimationFrame(frame);
    stage.replaceChildren();
    world.bodies = []; world.grab = null; toys = []; walls = [];
    const all = shuffle(await everything());
    const made = [];
    for (const make of all.slice(0, MOST)) {
      try { made.push(await make()); }
      catch (err) { console.warn('One thing would not come out', err); }
    }
    if (gone || turn !== building) return;
    const holders = made.map(el => h('div', { class: 'toy', inert: true }, el));
    stage.append(...holders);
    await Promise.all([...stage.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    if (gone || turn !== building) return;
    const sizes = holders.map(el => [Math.max(30, el.offsetWidth), Math.max(30, el.offsetHeight)]);
    // shrink everything together if there is more stuff than screen
    const area = sizes.reduce((n, [w, hgt]) => n + w * hgt, 0);
    const room = stage.clientWidth * stage.clientHeight;
    const k = Math.max(0.28, Math.min(1, Math.sqrt(room * 0.55 / Math.max(1, area))));
    let x = 0, y = -20, row = 0;
    toys = holders.map((el, i) => {
      const [w, hgt] = sizes[i];
      const bw = Math.min(w * k, stage.clientWidth - 20), bh = hgt * k;
      if (x + bw > stage.clientWidth - 10) { x = 0; y -= row + 40; row = 0; }
      const body = box(x + bw / 2 + 5 + rand(0, 8), y - bh / 2, bw, bh, { angle: rand(-0.25, 0.25) });
      body.va = rand(-1, 1);
      x += bw + 25; row = Math.max(row, bh);
      return { el, body, w, h: hgt, k: bw / w };
    });
    // reduced motion: lay them out in view, still, until she touches one
    if (calm) {
      const lift = -y + row + 20;
      for (const t of toys) { t.body.y = Math.min(stage.clientHeight - t.body.hh, t.body.y + lift); t.body.va = 0; }
    }
    ceilingAt = performance.now() + 3500;
    placeWalls();
    world.bodies.push(...toys.map(t => t.body));
    [world.gx, world.gy] = calm ? [0, 0] : GRAVITY[mode].g;
    toys.forEach(draw);
    info.textContent = !toys.length ? 'nothing to dump yet ♡ make something first'
      : `${toys.length}${all.length > toys.length ? ` of ${all.length}` : ''} things · drag and throw · click empty space to blast · just copies, nothing real moves`;
    play('crumple');
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  const point = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const [x, y] = point(e);
    const body = world.at(x, y);
    if (!body) { world.blast(x, y); play('pop'); return; }
    if (calm) [world.gx, world.gy] = GRAVITY[mode].g;
    const t = toys.find(t => t.body === body);
    stage.append(t.el);                                              // picked up: drawn on top
    world.bodies.push(...world.bodies.splice(world.bodies.indexOf(body), 1));
    world.hold(body, x, y);
    stage.classList.add('holding');
    try { stage.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  });
  stage.addEventListener('pointermove', (e) => { if (world.grab) [world.grab.x, world.grab.y] = point(e); });
  const letGo = () => { world.grab = null; stage.classList.remove('holding'); };
  stage.addEventListener('pointerup', letGo);
  stage.addEventListener('pointercancel', letGo);

  const resized = () => { placeWalls(); };
  addEventListener('resize', resized);
  dump().catch((err) => { console.error(err); status('Could not dump everything ♡', true); });

  return {
    async afterHistory() {},
    async refreshSettings() { await dump(); },
    unmount() { gone = true; cancelAnimationFrame(frame); removeEventListener('resize', resized); },
  };
}
