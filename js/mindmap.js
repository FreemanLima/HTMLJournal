// The mind map board: bubbles joined by strings. Without `change` it is read only
// (shared sites): she can still look around and zoom.

import { wheelFactor } from './glide.js';
import { h, uid, clone, clamp } from './util.js';
import { play } from './sounds.js';

const COLORS = ['#ffd1e6', '#e4d4ff', '#cdeaff', '#d2f5dc', '#fff1b8', '#ffd9c2'];
const NS = 'http://www.w3.org/2000/svg';
const num = (v) => (Number.isFinite(v) ? clamp(v, -20000, 20000) : 0);

export function mapBoard({ change } = {}) {
  const strings = document.createElementNS(NS, 'svg');
  strings.setAttribute('class', 'mind-strings');
  const world = h('div', { class: 'mind-world' }, strings);
  const desk = h('div', { class: 'mind-desk window' }, world);
  const tools = h('div', { class: 'mind-tools' });
  const el = h('div', { class: 'mind' }, tools, desk);

  const cam = { x: 0, y: 0, k: 1 };
  let nodes = [], links = [], picked = null, joining = false;
  const bubbles = new Map();
  const applyCam = () => { world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`; };

  function drawStrings() {
    strings.replaceChildren(...links.map(([a, b]) => {
      const p = nodes.find(n => n.id === a), q = nodes.find(n => n.id === b);
      if (!p || !q) return null;
      const line = document.createElementNS(NS, 'path');
      const mid = (p.x + q.x) / 2;
      line.setAttribute('d', `M${p.x} ${p.y}C${mid} ${p.y} ${mid} ${q.y} ${q.x} ${q.y}`);
      return line;
    }).filter(Boolean));
  }

  const place = (n) => { const b = bubbles.get(n.id); b.style.left = `${n.x}px`; b.style.top = `${n.y}px`; };

  const save = (label) => change({ nodes: clone(nodes), links: clone(links) }, label);

  function select(id) {
    picked = id;
    for (const [key, b] of bubbles) b.classList.toggle('on', key === id);
    drawTools();
  }

  function addBubble(x, y, from) {
    const node = { id: uid(), x: Math.round(x), y: Math.round(y), text: 'new idea', color: from ? from.color : 0 };
    nodes.push(node);
    if (from) links.push([from.id, node.id]);
    picked = node.id;
    play('pop');
    save('Added a bubble').then(() => rename(node.id));
  }

  /** Put a new bubble beside its parent, stepping down until there is room. */
  function child(from) {
    const side = from.x < 0 ? -1 : 1;
    const x = from.x + side * 220;
    let y = from.y;
    for (let i = 1; nodes.some(n => Math.abs(n.x - x) < 150 && Math.abs(n.y - y) < 70); i++) y = from.y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 90;
    addBubble(x, y, from);
  }

  function rename(id) {
    const node = nodes.find(n => n.id === id);
    if (!node) return;
    const text = prompt('What goes in this bubble?', node.text);
    if (text === null || !text.trim() || text.trim() === node.text) return;
    node.text = text.trim().slice(0, 200);
    save('Wrote in a bubble');
  }

  function remove(id) {
    nodes = nodes.filter(n => n.id !== id);
    links = links.filter(l => !l.includes(id));
    picked = null;
    play('crumple');
    save('Removed a bubble');
  }

  const button = (label, fn, extra = {}) => h('button', { type: 'button', class: 'btn small', onclick: fn, ...extra }, label);

  function zoom(f, cx = desk.clientWidth / 2, cy = desk.clientHeight / 2) {
    const k = clamp(cam.k * f, 0.2, 2.5);
    cam.x = cx - (cx - cam.x) * (k / cam.k);
    cam.y = cy - (cy - cam.y) * (k / cam.k);
    cam.k = k;
    applyCam();
  }

  function fit() {
    if (!nodes.length || !desk.clientWidth) { Object.assign(cam, { x: desk.clientWidth / 2, y: desk.clientHeight / 2, k: 1 }); applyCam(); return; }
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    const x0 = Math.min(...xs) - 130, x1 = Math.max(...xs) + 130, y0 = Math.min(...ys) - 80, y1 = Math.max(...ys) + 80;
    cam.k = clamp(Math.min(desk.clientWidth / (x1 - x0), desk.clientHeight / (y1 - y0)), 0.2, 1.2);
    cam.x = desk.clientWidth / 2 - (x0 + x1) / 2 * cam.k;
    cam.y = desk.clientHeight / 2 - (y0 + y1) / 2 * cam.k;
    applyCam();
  }

  function drawTools() {
    const node = nodes.find(n => n.id === picked);
    const view = [button('+', () => zoom(1.2), { title: 'Zoom in' }), button('−', () => zoom(1 / 1.2), { title: 'Zoom out' }), button('◎ see all', fit)];
    if (!change) { tools.replaceChildren(...view, h('span', { class: 'hint' }, 'drag to look around · scroll to zoom')); return; }
    tools.replaceChildren(...view,
      node ? button('+ branch', () => child(node)) : button('+ bubble', () => addBubble((desk.clientWidth / 2 - cam.x) / cam.k, (desk.clientHeight / 2 - cam.y) / cam.k)),
      ...(node ? [
        button('✎ words', () => rename(node.id)),
        button('❀ color', () => { node.color = (node.color + 1) % COLORS.length; save('Colored a bubble'); }),
        button(joining ? 'now click another…' : '∞ join / unjoin', () => { joining = !joining; drawTools(); }, { 'aria-pressed': String(joining) }),
        button('× remove', () => remove(node.id)),
      ] : []),
      h('span', { class: 'hint' }, node ? 'double-click a bubble to write in it' : 'click a bubble · double-click empty space for a new one'));
  }

  let drag = null;
  desk.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const id = e.target.closest('.bubble')?.dataset.id;
    const node = id && nodes.find(n => n.id === id);
    if (node && joining && picked && picked !== id) {
      const had = links.findIndex(l => l.includes(id) && l.includes(picked));
      if (had < 0) links.push([picked, id]); else links.splice(had, 1);
      joining = false;
      save(had < 0 ? 'Joined two bubbles' : 'Unjoined two bubbles');
      return;
    }
    drag = { node: change ? node : null, id, sx: e.clientX, sy: e.clientY, from: change && node ? { x: node.x, y: node.y } : { x: cam.x, y: cam.y }, moved: false };
    try { desk.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  });
  desk.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.node) {
      drag.node.x = Math.round(drag.from.x + dx / cam.k);
      drag.node.y = Math.round(drag.from.y + dy / cam.k);
      place(drag.node);
      drawStrings();
    } else {
      cam.x = drag.from.x + dx;
      cam.y = drag.from.y + dy;
      applyCam();
    }
  });
  let tap = { id: null, at: 0 };
  const end = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved) { if (d.node) save('Moved a bubble'); return; }
    if (!change || e.type !== 'pointerup') return;
    const key = d.id ?? '';
    const twice = tap.id === key && e.timeStamp - tap.at < 400;     // counted here: capturing the pointer hides dblclick's target
    tap = { id: key, at: twice ? 0 : e.timeStamp };
    if (d.id) { select(d.id); if (twice) rename(d.id); return; }
    joining = false;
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

  function show(page) {
    nodes = (page.nodes ?? []).map(n => ({ id: String(n.id), x: num(n.x), y: num(n.y), text: String(n.text ?? ''), color: Math.abs(num(n.color) | 0) % COLORS.length }));
    links = (page.links ?? []).filter(Array.isArray).map(l => [String(l[0]), String(l[1])]);
    if (!nodes.some(n => n.id === picked)) picked = null;
    bubbles.clear();
    world.replaceChildren(strings, ...nodes.map(n => {
      const b = h('div', { class: `bubble${n.id === picked ? ' on' : ''}`, dataset: { id: n.id }, tabindex: change ? 0 : -1, style: { background: COLORS[n.color] },
        onkeydown: (e) => {
          if (!change) return;
          if (e.key === 'Enter') { select(n.id); rename(n.id); }
          if (e.key === 'Delete') remove(n.id);
        }, onfocus: () => { if (change && !drag) select(n.id); } }, n.text);
      bubbles.set(n.id, b);
      return b;
    }));
    nodes.forEach(place);
    drawStrings();
    drawTools();
    applyCam();
  }

  return { el, show, fit };
}
