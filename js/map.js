// Map view: the whole journal spread out on a desk. Drag spreads around, scroll
// to zoom, drag the desk to look around, click a spread to open it.

import { glider, wheelFactor } from './glide.js';
import { getJournal, getSpreads, getCover, updateJournal, SPREAD_W, SPREAD_H } from './journals.js';
import { spreadThumbnail, overhang } from './spreadview.js';
import { h, clone, clamp, status } from './util.js';
import { shareDialog } from './share.js';

const CARD_W = 300;        // width of a spread on the desk
const GAP = 46;
const COLS = 3;

export async function mountMap(root, route, { go }) {
  let journal = await getJournal(route.journalId);
  if (!journal) { go('#/'); return null; }

  const world = h('div', { class: 'map-world' });
  const desk = h('div', { class: 'map-desk window' }, world);
  const view = h('main', { class: 'map-view' },
    h('header', { class: 'toolbar window' },
      h('div', { class: 'toolbar-row' },
        h('button', { class: 'btn', onclick: () => go('#/') }, '⌂ shelf'),
        h('strong', { class: 'journal-title', style: { '--cover': journal.cover } }, journal.title),
        h('button', { class: 'btn', onclick: () => go(`#/j/${journal.id}`) }, '✎ pages'),
        h('button', { class: 'btn', onclick: () => go(`#/j/${journal.id}/cover`) }, '♡ cover'),
        h('button', { class: 'btn', onclick: () => shareDialog(journal) }, '💌 share'),
        h('span', { class: 'sep' }),
        h('button', { class: 'btn', title: 'Zoom in', onclick: () => zoomBy(1.2) }, '+'),
        h('button', { class: 'btn', title: 'Zoom out', onclick: () => zoomBy(1 / 1.2) }, '−'),
        h('button', { class: 'btn', onclick: () => fitAll() }, '◎ see all'),
        h('button', { class: 'btn', title: 'Put the spreads back in order', onclick: () => tidy() }, '▦ tidy up'),
        h('span', { class: 'hint' }, 'drag spreads to arrange · drag the desk to look around · scroll to zoom · click to open'))),
    desk);
  root.append(view);

  const cam = { x: 0, y: 0, k: 1 };
  let cards = [];
  const applyCam = () => { world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`; };
  const place = (card) => { card.el.style.left = `${card.pos.x}px`; card.el.style.top = `${card.pos.y}px`; };

  let goal = null;            // where the camera is gliding to
  const glide = glider((part) => {
    if (!goal) return false;
    const done = part === 1 || Math.abs(Math.log(goal.k / cam.k)) < 0.002 && (goal.at || Math.hypot(goal.x - cam.x, goal.y - cam.y) < 0.5);
    const t = done ? 1 : part;
    const k = cam.k * (goal.k / cam.k) ** t;
    if (goal.at) {              // zooming: the spot under the pointer stays put
      cam.x = goal.at.x - (goal.at.x - cam.x) * (k / cam.k);
      cam.y = goal.at.y - (goal.at.y - cam.y) * (k / cam.k);
    } else {
      cam.x += (goal.x - cam.x) * t;
      cam.y += (goal.y - cam.y) * t;
    }
    cam.k = k;
    applyCam();
    if (done) goal = null;
    return !done;
  });
  const halt = () => { goal = null; glide.stop(); };

  function zoomBy(f, cx = desk.clientWidth / 2, cy = desk.clientHeight / 2) {
    goal = { k: clamp((goal?.k ?? cam.k) * f, 0.15, 3), at: { x: cx, y: cy } };
    glide.start();
  }

  function fitAll(now = false) {
    if (!cards.length) return;
    const x0 = Math.min(...cards.map(c => c.pos.x)), y0 = Math.min(...cards.map(c => c.pos.y));
    const x1 = Math.max(...cards.map(c => c.pos.x + c.el.offsetWidth)), y1 = Math.max(...cards.map(c => c.pos.y + c.el.offsetHeight));
    const k = clamp(Math.min((desk.clientWidth - 60) / (x1 - x0), (desk.clientHeight - 60) / (y1 - y0)), 0.15, 1.5);
    const to = { k, x: (desk.clientWidth - (x1 - x0) * k) / 2 - x0 * k, y: (desk.clientHeight - (y1 - y0) * k) / 2 - y0 * k };
    if (now) { halt(); Object.assign(cam, to); applyCam(); return; }
    goal = to;
    glide.start();
  }

  function defaultPos(i) {
    const ov = overhang();
    const rowH = CARD_W * (SPREAD_H + ov * 2) / (SPREAD_W + ov * 2) + 30 + GAP;
    return { x: (i % COLS) * (CARD_W + GAP), y: Math.round(Math.floor(i / COLS) * rowH) };
  }

  async function render() {
    const sheets = [await getCover(journal), ...await getSpreads(journal)];
    cards = await Promise.all(sheets.map(async (sheet, i) => {
      const cover = sheet.kind === 'cover';
      const key = cover ? 'cover' : sheet.id;
      const thumb = await spreadThumbnail(sheet, i - 1, CARD_W);
      thumb.querySelector('.spread').style.setProperty('--cover', journal.cover);
      const label = cover ? '♡ cover' : `pages ${i * 2 - 1}–${i * 2}`;
      const open = () => go(`#/j/${journal.id}/${cover ? 'cover' : i}`);
      const el = h('div', { class: 'map-card', tabindex: 0, role: 'button', 'aria-label': `Open ${label}`,
        style: { '--tilt': `${((i * 37) % 7 - 3) * 0.6}deg` },
        onkeydown: (e) => { if (e.key === 'Enter') open(); } },
        h('span', { class: 'pin' }), thumb, h('span', { class: 'map-label' }, label));
      const card = { el, key, open, pos: { ...(journal.map?.[key] ?? defaultPos(i)) } };
      place(card);
      return card;
    }));
    world.replaceChildren(...cards.map(c => c.el));
  }

  async function tidy() {
    if (journal.map) {
      const next = clone(journal);
      delete next.map;
      await updateJournal(journal, next, 'Tidied the map');
      journal = next;
      await render();
    }
    fitAll();
    status('All tidy ✿');
  }

  let drag = null;
  desk.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    halt();
    const card = cards.find(c => c.el.contains(e.target));
    drag = { card, sx: e.clientX, sy: e.clientY, from: card ? { ...card.pos } : { x: cam.x, y: cam.y }, moved: false };
    try { desk.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  });
  desk.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved && drag.card) {
      world.append(drag.card.el);          // picked up: on top of the pile
      drag.card.el.classList.add('lifted');
    }
    drag.moved = true;
    if (drag.card) {
      drag.card.pos = { x: Math.round(drag.from.x + dx / cam.k), y: Math.round(drag.from.y + dy / cam.k) };
      place(drag.card);
    } else {
      cam.x = drag.from.x + dx;
      cam.y = drag.from.y + dy;
      applyCam();
    }
  });
  const end = async (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.card) return;
    d.card.el.classList.remove('lifted');
    if (!d.moved) { if (e.type === 'pointerup') d.card.open(); return; }
    const next = clone(journal);
    next.map = { ...next.map, [d.card.key]: d.card.pos };
    const before = journal;
    journal = next;
    await updateJournal(before, next, 'Moved a spread on the map');
    status('Moved a spread on the map');
  };
  desk.addEventListener('pointerup', end);
  desk.addEventListener('pointercancel', end);
  desk.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = desk.getBoundingClientRect();
    zoomBy(wheelFactor(e), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  await render();
  fitAll(true);

  return {
    async afterHistory() {
      const j = await getJournal(journal.id);
      if (!j) { go('#/'); return; }
      journal = j;
      await render();
    },
    unmount() { halt(); },
  };
}
