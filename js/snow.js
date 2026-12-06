// Snow that settles on the tops of windows, pages and fallen toys, and piles up at
// the bottom of the screen. Wiping the pointer through a pile brushes it off.
// It is drawn on a layer clicks pass straight through.

import { h } from './util.js';

const KEY = 'htmljournal-snow';
const BIN = 5;               // width of one column of a pile
const DEEPEST = 26, FLOOR_DEEPEST = 48;
const SURFACES = '.home-view .window:not(.window .window), .page-view .window:not(.window .window), .map-view .toolbar, .toy';

export function initSnow(toggle) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let canvas = null, ctx = null, frame = 0, last = 0;
  let flakes = [], piles = new Map(), floor = [];
  let pointer = null;

  const bins = (width) => new Float32Array(Math.max(1, Math.ceil(width / BIN)));

  function surfaces() {
    const out = [];
    for (const el of document.querySelectorAll(SURFACES)) {
      const r = el.getBoundingClientRect();
      if (r.width < 30 || r.bottom < 0 || r.top > innerHeight) continue;
      if (el.classList.contains('toy')) {
        // only things lying fairly flat can hold snow
        const m = new DOMMatrix(getComputedStyle(el).transform);
        if (Math.abs(Math.atan2(m.b, m.a)) > 0.12) { piles.delete(el); continue; }
      }
      let pile = piles.get(el);
      if (!pile || pile.length !== Math.ceil(r.width / BIN)) { pile = bins(r.width); piles.set(el, pile); }
      out.push({ left: r.left, top: r.top, width: r.width, pile, most: DEEPEST });
    }
    for (const el of piles.keys()) if (!el.isConnected) piles.delete(el);
    const bottom = document.querySelector('.statusbar')?.getBoundingClientRect().top || innerHeight;
    if (floor.length !== Math.ceil(innerWidth / BIN)) floor = bins(innerWidth);
    out.push({ left: 0, top: bottom, width: innerWidth, pile: floor, most: FLOOR_DEEPEST });
    return out;
  }

  function settle(s, i, amount) {
    for (const [d, share] of [[0, 1], [-1, 0.6], [1, 0.6], [-2, 0.25], [2, 0.25]]) {
      const j = i + d;
      if (j >= 0 && j < s.pile.length) s.pile[j] = Math.min(s.most * Math.min(1, 0.35 + Math.min(j, s.pile.length - 1 - j) / 4), s.pile[j] + amount * share);
    }
  }

  const flake = (y = -10) => ({ x: Math.random() * innerWidth, y, r: 1.2 + Math.random() * 2.2, v: 35 + Math.random() * 55, sway: Math.random() * 6.3, vx: 0 });

  function brush(list) {
    if (!pointer) return;
    const { x, y, dx } = pointer;
    pointer.dx = 0;
    if (!dx) return;
    for (const s of list) {
      if (y > s.top + 8 || y < s.top - s.most - 8) continue;
      for (let i = Math.floor((x - 18 - s.left) / BIN); i <= (x + 18 - s.left) / BIN; i++) {
        if (i < 0 || i >= s.pile.length || s.pile[i] < 1) continue;
        if (Math.random() < 0.3 && flakes.length < 500) flakes.push({ x: s.left + i * BIN, y: s.top - s.pile[i], r: 1.5 + Math.random() * 2, v: -60 - Math.random() * 80, sway: 0, vx: dx * 4 + (Math.random() - 0.5) * 80, loose: true });
        s.pile[i] *= 0.35;
      }
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(innerWidth * ratio) || canvas.height !== Math.round(innerHeight * ratio)) {
      canvas.width = Math.round(innerWidth * ratio);
      canvas.height = Math.round(innerHeight * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const list = surfaces();
    brush(list);
    const falling = flakes.filter(f => !f.loose).length;
    if (falling < Math.min(220, innerWidth / 7) && Math.random() < dt * 80) flakes.push(flake());
    flakes = flakes.filter((f) => {
      const was = f.y;
      if (f.loose) { f.v += 320 * dt; f.vx *= 0.98; }
      f.sway += dt * 1.6;
      f.x += (f.vx + Math.sin(f.sway) * 14) * dt;
      f.y += f.v * dt;
      if (f.v > 0 && !f.loose) {
        for (const s of list) {
          const i = Math.floor((f.x - s.left) / BIN);
          if (i < 0 || i >= s.pile.length) continue;
          const surface = s.top - s.pile[i];
          if (was <= surface && f.y >= surface && s.pile[i] < s.most - 1 && Math.random() < 0.7) { settle(s, i, f.r * 0.55); return false; }
        }
      }
      return f.y < innerHeight + 10 && f.x > -30 && f.x < innerWidth + 30;
    });
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(120,140,190,.45)';
    for (const s of list) {
      if (!s.pile.some(v => v > 0.5)) continue;
      ctx.beginPath();
      ctx.moveTo(s.left, s.top + 1);
      s.pile.forEach((v, i) => ctx.lineTo(s.left + Math.min(s.width, i * BIN + BIN / 2), s.top - v));
      ctx.lineTo(s.left + s.width, s.top + 1);
      ctx.fill();
      ctx.stroke();
    }
    for (const f of flakes) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.3);
      ctx.fill();
      ctx.stroke();
    }
    frame = requestAnimationFrame(tick);
  }

  const moved = (e) => { pointer = { x: e.clientX, y: e.clientY, dx: (pointer?.dx ?? 0) + (pointer ? e.clientX - pointer.x : 0) }; };

  function start() {
    if (canvas) return;
    canvas = h('canvas', { class: 'snow-layer', 'aria-hidden': 'true' });
    ctx = canvas.getContext('2d');
    document.body.append(canvas);
    // some snow already in the air, so it doesn't take a while to arrive
    flakes = Array.from({ length: calm.matches ? 0 : 60 }, () => flake(Math.random() * innerHeight * 0.7));
    addEventListener('pointermove', moved, { passive: true });
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', moved);
    canvas?.remove();
    canvas = null; flakes = []; piles = new Map(); floor = []; pointer = null;
  }

  let on = false;
  try { on = localStorage.getItem(KEY) === '1'; } catch { /* off */ }
  toggle.checked = on;
  toggle.addEventListener('change', () => {
    try { localStorage.setItem(KEY, toggle.checked ? '1' : '0'); } catch { /* just this visit */ }
    toggle.checked ? start() : stop();
  });
  if (on) start();
}
