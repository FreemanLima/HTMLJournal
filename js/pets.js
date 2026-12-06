// Pets that wander over everything: they walk, hop between windows, nap, pounce
// at the pointer, chase toys, leave pawprints and bring little presents. They
// are only company: nothing happens if she ignores them, and they change nothing.

import { get, put } from './db.js';
import { sprite, SPECIES, COATS, WEAR, PET_W, PET_H } from './petart.js';
import { h, uid, rand, isTyping } from './util.js';
import { play } from './sounds.js';

const MOST = 12;
const G = 1500;
const OUT = 'htmljournal-pets-out';
// things with a top edge a pet can stand on
const LEDGES = '#app .window, #app .spread, #app .toy-stage';
const TOYS = { yarn: '🧶', carrot: '🥕', ball: '⚽' };

let record = { id: 'pets', kind: 'pets', list: [] };
let layer = null, frame = 0, last = 0;
let pets = [], toys = [], ledges = [], ledgesAt = 0, giftAt = 0;
const pointer = { x: -999, y: -999, down: false, moved: 0 };
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('htmljournal-pets') : null;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const scale = () => (innerWidth <= 600 ? 2 : 3);
const floor = () => document.querySelector('.statusbar')?.getBoundingClientRect().top || innerHeight;
const night = () => { const hour = new Date().getHours(); return hour >= 22 || hour < 7; };
function focusing() {
  try { const t = JSON.parse(localStorage.getItem('htmljournal-pomodoro')); return t?.phase === 'focus' && t.endsAt > Date.now(); } catch { return false; }
}
/** She is drawing, dragging or typing: keep out of the way. */
const busy = () => (pointer.down && !pets.some(p => p.state === 'held') && !toys.some(t => t.held)) || (document.activeElement && isTyping({ target: document.activeElement }));

// ---------- where there is room to stand ----------
function findLedges() {
  const size = scale(), tall = PET_H * size, ground = floor();
  ledges = [...document.querySelectorAll(LEDGES)].filter((el) => {
    if (el.closest('.floating, dialog')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 60 && r.top > tall * .8 && r.top < ground - 30 && r.right > 40 && r.left < innerWidth - 40;
  });
}
function spanOf(el) {
  if (!el) return { left: 0, right: innerWidth, y: floor() };
  if (!el.isConnected) return null;
  const r = el.getBoundingClientRect();
  const ground = floor();
  return r.width && r.top > PET_H * scale() * .8 && r.top < ground - 20 ? { left: r.left, right: r.right, y: r.top } : null;
}
/** The first thing under a falling body between two heights. */
function landing(x, from, to) {
  let best = null;
  for (const el of ledges) {
    const s = spanOf(el);
    if (s && x >= s.left && x <= s.right && s.y >= from - 1 && s.y <= to && (!best || s.y < best.y)) best = { el, y: s.y };
  }
  if (!best && to >= floor()) best = { el: null, y: floor() };
  return best;
}

// ---------- little effects ----------
function puff(text, x, y, cls = 'pet-puff', life = 1300) {
  const el = h('span', { class: cls, 'aria-hidden': 'true', style: { left: `${x}px`, top: `${y}px` } }, text);
  layer?.append(el);
  setTimeout(() => el.remove(), life);
  return el;
}
const hearts = (p, n = 3) => { for (let i = 0; i < n; i++) setTimeout(() => puff('♥', p.x + rand(-25, 25), p.y - PET_H * scale() + rand(-5, 15)), i * 140); };

function present(p) {
  const el = h('button', { type: 'button', class: 'pet-gift', title: `a present from ${p.data.name} ♡`, 'aria-label': `A present from ${p.data.name}`,
    style: { left: `${p.x + p.face * 30}px`, top: `${p.y}px` },
    onclick: () => { el.remove(); hearts(p, 5); play('chime'); } }, ['💗', '🌸', '🌼', '💌', '🍓', '⭐'][(Math.random() * 6) | 0]);
  layer.append(el);
  setTimeout(() => el.remove(), 25000);
}

// ---------- a pet ----------
function jump(p, x, y, el) {
  const apex = Math.max(40, Math.min(p.y, y) - 50);
  const vy = -Math.sqrt(2 * G * Math.max(10, p.y - apex));
  const time = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * (y - p.y)))) / G;
  Object.assign(p, { state: 'air', vx: (x - p.x) / Math.max(.2, time), vy, aim: el, ledge: undefined });
  p.face = x < p.x ? -1 : 1;
}

function rest(p, state = 'sit', seconds = rand(2, 6)) { Object.assign(p, { state, until: seconds, vx: 0, vy: 0 }); }

function choose(p, span) {
  if (calm()) return rest(p, night() ? 'sleep' : 'sit', 8);
  if (focusing()) return rest(p, 'sleep', 6);
  if (Math.random() < (night() ? .65 : .1)) return rest(p, 'sleep', rand(8, 20));      // mostly asleep at night
  const dice = Math.random();
  if (dice > .95 && performance.now() > giftAt && !busy()) { giftAt = performance.now() + 90000; present(p); return rest(p, 'happy', 2); }
  if (dice > .7) {
    // somewhere else to sit: up or down onto a window, or back to the floor
    const near = [...ledges, null].filter(el => el !== p.ledge).map(el => ({ el, s: spanOf(el) }))
      .filter(({ s }) => s && p.y - s.y < 430 && Math.max(s.left - p.x, p.x - s.right, 0) < 380);
    const to = near[(Math.random() * near.length) | 0];
    if (to) return jump(p, rand(to.s.left + 30, Math.max(to.s.left + 31, to.s.right - 30)), to.s.y, to.el);
  }
  if (dice > .55 || !span) return rest(p);
  Object.assign(p, { state: 'walk', target: rand(span.left + 20, span.right - 20), speed: rand(45, 80), until: 8 });
}

function think(p, dt, now) {
  const size = scale(), half = PET_W * size / 2;
  p.until -= dt;
  if (p.state === 'held') {
    p.vx = (pointer.x - p.x) / Math.max(dt, .016) * .5; p.vy = (pointer.y + PET_H * size * .7 - p.y) / Math.max(dt, .016) * .5;
    p.x = pointer.x; p.y = pointer.y + PET_H * size * .7;
    return;
  }
  if (p.state === 'air') {
    const was = p.y;
    p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < half || p.x > innerWidth - half) { p.x = Math.max(half, Math.min(innerWidth - half, p.x)); p.vx *= -.5; }
    if (p.vy <= 0) return;
    const hit = landing(p.x, was, p.y);
    // while hopping to one spot, other ledges on the way are passed by
    if (hit && (p.aim === undefined || hit.el === p.aim || !p.aim?.isConnected || p.y > (spanOf(p.aim)?.y ?? 0) + 40)) {
      Object.assign(p, { y: hit.y, ledge: hit.el, aim: undefined });
      rest(p, 'sit', rand(1, 3));
    }
    return;
  }
  const span = spanOf(p.ledge);
  if (!span || p.x < span.left - 4 || p.x > span.right + 4 || Math.abs(span.y - p.y) > 60) {
    Object.assign(p, { state: 'air', vx: 0, vy: 0, aim: undefined, ledge: undefined });
    return;
  }
  p.y = span.y;                                          // ride along as the page scrolls
  const sleepy = focusing();
  if (sleepy && p.state !== 'sleep' && p.state !== 'happy') return rest(p, 'sleep', 6);

  const toy = !sleepy && !calm() && toys.find(t => !t.held);
  if (toy && p.state !== 'happy') {
    const dx = toy.x - p.x;
    if (Math.abs(dx) < 34 && Math.abs(toy.y - p.y) < 50) {
      toy.vx = (dx < 0 ? -1 : 1) * rand(120, 380); toy.vy = -rand(250, 520); toy.y -= 4;
      if (Math.random() < .3) { hearts(p, 1); play(SPECIES[p.data.species]?.sound); }
      return rest(p, 'happy', .6);
    }
    if (p.y - toy.y > 120 && Math.abs(dx) < 260 && toy.still) { const hit = landing(toy.x, toy.y - 6, floor() + 1); if (hit && hit.el !== p.ledge) return jump(p, toy.x, hit.y, hit.el); }
    Object.assign(p, { state: 'walk', target: toy.x, speed: 130, until: .3 });
  }

  // pounce at the pointer when it wanders close
  if (!toy && !sleepy && !calm() && p.state === 'sit' && now > p.pounceAt && pointer.moved > 40 && !busy()) {
    const dx = pointer.x - p.x, dy = pointer.y - (p.y - 30);
    if (Math.abs(dx) > 50 && Math.abs(dx) < 170 && dy < 30 && dy > -150) {
      p.pounceAt = now + rand(12000, 30000);
      puff('✦', pointer.x, pointer.y - 10);
      jump(p, pointer.x, p.y, p.ledge);
      return;
    }
  }

  if (p.state === 'walk') {
    const dx = p.target - p.x;
    p.face = dx < 0 ? -1 : 1;
    p.x += p.face * Math.min(Math.abs(dx), p.speed * dt);
    if ((p.walked += p.speed * dt) > 24) { p.walked = 0; puff('🐾', p.x - p.face * 18, p.y - 5, 'pet-print', 4000); }
    if (p.x < half * .5 || p.x > innerWidth - half * .5) { p.x = Math.max(half * .5, Math.min(innerWidth - half * .5, p.x)); p.target = p.x; }
    if (Math.abs(p.target - p.x) < 2 || p.until <= 0) rest(p);
  } else if (p.until <= 0) choose(p, span);
  else if (p.state === 'sleep' && Math.random() < dt * .5) puff('z', p.x + p.face * 22, p.y - PET_H * size * .55, 'pet-puff pet-z', 1600);
}

function draw(p, now) {
  const size = scale();
  const pose = p.state === 'walk' ? `walk${Math.floor(now / 150) % 2}` : p.state === 'air' ? 'walk1' : p.state;
  const blink = (now + p.phase) % 3800 < 130;
  const art = sprite(p.data, pose, blink && pose === 'sit');
  if (p.drawn !== art) { p.g.clearRect(0, 0, PET_W, PET_H); p.g.drawImage(art, 0, 0); p.drawn = art; }
  p.el.style.width = `${PET_W * size}px`;
  p.el.style.transform = `translate(${Math.round(p.x - PET_W * size / 2)}px, ${Math.round(p.y - (PET_H - .5) * size)}px)`;
  p.canvas.style.transform = p.face < 0 ? 'scaleX(-1)' : '';
}

function makePet(data) {
  const canvas = h('canvas', { width: PET_W, height: PET_H });
  const tag = h('span', { class: 'pet-name' }, data.name);
  const el = h('div', { class: 'pet', role: 'button', 'aria-label': `${data.name} the ${data.species}` }, canvas, tag);
  const p = { data, el, canvas, g: canvas.getContext('2d'), x: rand(60, Math.max(61, innerWidth - 60)), y: rand(60, 200), vx: 0, vy: 0, face: Math.random() < .5 ? -1 : 1, state: 'air', until: 1, walked: 0, rubbed: 0, pounceAt: performance.now() + 8000, phase: rand(0, 3000) };
  const cheer = () => { p.rubbed = 0; if (p.state === 'air' || p.state === 'held') return; rest(p, 'happy', 2.2); hearts(p); play(SPECIES[data.species]?.sound); };
  let press = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    press = { x: e.clientX, y: e.clientY };
    try { el.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  });
  el.addEventListener('pointermove', (e) => {
    if (press) {
      if (p.state !== 'held' && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { Object.assign(p, { state: 'held', ledge: undefined }); el.classList.add('held'); }
    } else if (!pointer.down && (p.rubbed += Math.abs(e.movementX) + Math.abs(e.movementY)) > 160) cheer();
  });
  const release = (e) => {
    if (!press) return;
    press = null;
    if (p.state === 'held') {
      el.classList.remove('held');
      Object.assign(p, { state: 'air', aim: undefined, vx: Math.max(-900, Math.min(900, p.vx)), vy: Math.max(-900, Math.min(600, p.vy)) });
    } else if (e.type === 'pointerup') cheer();
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  return p;
}

// ---------- toys ----------
export function throwToy(kind) {
  if (!layer) setOut(true);
  if (!layer) return;
  if (toys.length >= 3) toys.shift().el.remove();
  const el = h('div', { class: 'pet-toy', role: 'button', 'aria-label': kind, title: 'throw me again' }, TOYS[kind]);
  const t = { el, x: rand(innerWidth * .3, innerWidth * .7), y: 80, vx: rand(-300, 300), vy: -100, age: 0, spin: 0, held: false, still: false };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); t.held = true; t.age = 0; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  const release = () => { t.held = false; };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  layer.append(el);
  toys.push(t);
}

function moveToy(t, dt) {
  if (t.held) {
    t.vx = Math.max(-900, Math.min(900, (pointer.x - t.x) / Math.max(dt, .016) * .6)); t.vy = Math.max(-900, Math.min(900, (pointer.y + 14 - t.y) / Math.max(dt, .016) * .6));
    t.x = pointer.x; t.y = pointer.y + 14;
  } else {
    t.age += dt;
    const was = t.y;
    t.vy += G * dt; t.x += t.vx * dt; t.y += t.vy * dt;
    if (t.x < 16 || t.x > innerWidth - 16) { t.x = Math.max(16, Math.min(innerWidth - 16, t.x)); t.vx *= -.7; }
    const hit = t.vy > 0 && landing(t.x, was, t.y);
    if (hit) { t.y = hit.y; t.vy = t.vy > 120 ? -t.vy * .55 : 0; t.vx *= .96; }
    if (t.y > floor()) { t.y = floor(); t.vy = 0; }
    t.still = Math.abs(t.vy) < 40;
  }
  t.spin += t.vx * dt * 2;
  t.el.style.transform = `translate(${t.x - 16}px, ${t.y - 30}px) rotate(${t.spin}deg)`;
}

// ---------- the loop ----------
function tick(now) {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (now > ledgesAt) { findLedges(); ledgesAt = now + 600; }
  layer.classList.toggle('shy', !!busy());
  for (const t of toys) moveToy(t, dt);
  toys = toys.filter((t) => { if (t.age < 30) return true; t.el.remove(); return false; });
  for (const p of pets) { think(p, dt, now); draw(p, now); }
  pointer.moved *= .9;
  frame = requestAnimationFrame(tick);
}

const isOut = () => { try { return localStorage.getItem(OUT) !== '0'; } catch { return true; } };

/** Bring the pets on screen in line with the list she keeps. */
function sync() {
  const wanted = isOut() ? record.list.slice(0, MOST) : [];
  if (!wanted.length) {
    cancelAnimationFrame(frame);
    layer?.remove(); layer = null; pets = []; toys = [];
    return;
  }
  if (!layer) {
    layer = h('div', { class: 'pet-layer' });
    document.body.append(layer);
    ledgesAt = 0;
    giftAt = performance.now() + 40000;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  pets = wanted.map((data) => {
    const p = pets.find(p => p.data.id === data.id) ?? makePet(data);
    Object.assign(p, { data, drawn: null });
    p.el.querySelector('.pet-name').textContent = data.name;
    p.el.setAttribute('aria-label', `${data.name} the ${data.species}`);
    if (!p.el.isConnected) layer.append(p.el);
    return p;
  });
  for (const el of layer.querySelectorAll('.pet')) if (!pets.some(p => p.el === el)) el.remove();
}

let toggle = null;
function setOut(out) {
  try { localStorage.setItem(OUT, out ? '1' : '0'); } catch { /* this visit only */ }
  if (toggle) toggle.checked = out;
  sync();
}

let saving = Promise.resolve();
function save() {
  const copy = structuredClone(record);
  saving = saving.then(async () => { await put('settings', copy); tabs?.postMessage(1); });
  sync();
  return saving;
}

// ---------- the pets box ----------
function openPets() {
  const list = h('div', { class: 'pet-list' });
  const adders = h('p', { class: 'pet-add' });
  const choose = (pet, key, options, label) => {
    const sel = h('select', { 'aria-label': label, onchange: () => { pet[key] = sel.value; save(); drawList(); } }, options.map(([v, t]) => h('option', { value: v }, t)));
    sel.value = pet[key];
    return sel;
  };
  function drawList() {
    list.replaceChildren(...(record.list.length ? record.list.map((pet) => {
      const face = h('canvas', { width: PET_W, height: PET_H, class: 'pet-face' });
      face.getContext('2d').drawImage(sprite(pet, 'sit'), 0, 0);
      const name = h('input', { type: 'text', maxlength: 24, value: pet.name, 'aria-label': 'Name', onchange: () => { pet.name = name.value.trim() || pet.name; name.value = pet.name; save(); } });
      return h('div', { class: 'pet-row' }, face, name,
        choose(pet, 'coat', Object.entries(COATS).map(([k, c]) => [k, c[0]]), 'Colour'),
        choose(pet, 'wear', Object.entries(WEAR), 'Wearing'),
        h('button', { type: 'button', class: 'mini', title: `Say goodbye to ${pet.name}`, 'aria-label': `Remove ${pet.name}`, onclick: () => {
          if (!confirm(`Say goodbye to ${pet.name}?`)) return;
          record.list = record.list.filter(x => x !== pet);
          save(); drawList();
        } }, '×'));
    }) : [h('p', { class: 'hint' }, 'no pets yet ♡ pick one below')]));
    adders.replaceChildren(...Object.entries(SPECIES).map(([species, s]) => h('button', { type: 'button', class: 'btn', disabled: record.list.length >= MOST, onclick: () => {
      const free = s.names.filter(n => !record.list.some(p => p.name === n));
      const coat = { cat: ['ginger', 'calico', 'grey', 'black'], bunny: ['white', 'cream', 'pink', 'lilac'], puppy: ['cocoa', 'spotty', 'cream', 'ginger'] }[species];
      record.list.push({ id: `pet-${uid()}`, species, name: (free.length ? free : s.names)[(Math.random() * (free.length || s.names.length)) | 0], coat: coat[(Math.random() * coat.length) | 0], wear: 'none' });
      setOut(true); save(); play('pop'); drawList();
    } }, `+ ${s.label}`)), record.list.length >= MOST && h('span', { class: 'hint' }, `${MOST} is a full house ♡`) || '');
  }
  const dlg = h('dialog', { class: 'window dialog pet-dialog' },
    h('div', { class: 'titlebar' }, h('span', {}, '🐾 my pets')),
    h('div', { class: 'window-body' }, list, adders,
      h('p', { class: 'pet-add' }, 'throw a toy: ', Object.entries(TOYS).map(([kind, icon]) => h('button', { type: 'button', class: 'btn', 'aria-label': `Throw the ${kind}`, title: kind,
        onclick: () => { if (!record.list.length) return; dlg.close(); setOut(true); throwToy(kind); } }, icon))),
      h('p', { class: 'hint' }, 'rub a pet to pet it, or pick it up and drop it. untick “pets out” at the bottom to send them to bed.'),
      h('div', { class: 'dialog-buttons' }, h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, 'done ♡'))));
  dlg.addEventListener('close', () => dlg.remove());
  drawList();
  document.body.append(dlg);
  dlg.showModal();
}

const load = async () => {
  const kept = await get('settings', 'pets');
  record = { id: 'pets', kind: 'pets', list: (Array.isArray(kept?.list) ? kept.list : []).filter(p => p && p.id && Object.hasOwn(SPECIES, p.species)) };
  sync();
};

export async function initPets({ button, checkbox }) {
  toggle = checkbox;
  toggle.checked = isOut();
  toggle.addEventListener('change', () => setOut(toggle.checked));
  button.addEventListener('click', openPets);
  addEventListener('pointermove', (e) => { pointer.moved = Math.min(200, pointer.moved + Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y)); pointer.x = e.clientX; pointer.y = e.clientY; }, { capture: true, passive: true });
  addEventListener('pointerdown', (e) => { pointer.down = true; pointer.x = e.clientX; pointer.y = e.clientY; }, true);
  for (const type of ['pointerup', 'pointercancel', 'blur', 'dragend', 'drop']) addEventListener(type, () => { pointer.down = false; }, true);
  addEventListener('pets:cheer', () => {
    for (const p of pets) if (p.state !== 'held' && p.state !== 'air') { rest(p, 'happy', 2); hearts(p, 2); }
  });
  tabs?.addEventListener('message', load);
  await load();
}
