// Old "dumb" phones as windows: photos of real ones (see img/phones/CREDITS.md)
// with our own little pixel screens, drawn on a canvas, laid over theirs.

import { h } from './util.js';
import { play } from './sounds.js';

// All positions are pixels of the photo. screen: the glass's corners, clockwise
// from top left. cut: the phone's outline, where the photo has a background.
// keys: [x, y] of each button; hit: how big an area answers. w × h: our screen.
const pad = (rows) => Object.fromEntries('123456789*0#'.split('').map((k, i) => [k, rows[i]]));
const MODELS = {
  brick: { label: 'Nokia 3310, the brick', file: 'brick.png', by: 'smial, Free Art License', show: 170, box: [62, 28, 372, 852],
    w: 84, h: 60, mono: ['#8dab6c', '#202b17'], screen: [[113, 250], [367, 250], [364, 429], [121, 430]], hit: [66, 46],
    keys: { prev: [147, 516], ok: [237, 482], next: [310, 527],
      ...pad([[134, 596], [243, 611], [351, 597], [137, 659], [244, 670], [349, 659], [140, 721], [243, 732], [345, 721], [143, 783], [243, 794], [342, 784]]) } },
  banana: { label: 'Nokia 8110, the banana', file: 'banana.jpg', by: 'Gautam Sid7, CC BY-SA 4.0', show: 125, box: [126, 80, 268, 872],
    w: 80, h: 108, screen: [[161, 153], [360, 154], [354, 422], [160, 418]], hit: [56, 24],
    cut: '133,112 147,93 172,83 232,80 302,82 362,88 384,101 393,120 376,400 368,460 362,640 356,660 346,800 339,944 300,951 200,948 142,939 127,915 130,700 134,660 136,460 138,300 133,140',
    keys: { prev: [189, 491], ok: [250, 515], next: [311, 492],
      ...pad([[188, 562], [248, 566], [308, 566], [188, 587], [247, 591], [308, 590], [187, 611], [246, 615], [306, 613], [186, 635], [245, 639], [305, 638]]) } },
  flip: { label: 'Motorola Razr, the pink flip', file: 'flip.jpg', by: 'Beamish4, CC BY-SA 4.0', show: 210, box: [124, 89, 640, 1101],
    w: 88, h: 114, screen: [[202, 265], [424, 199], [512, 483], [299, 550]], hit: [70, 40],
    cut: '129,193 139,168 173,139 231,111 290,98 380,93 425,96 448,107 456,127 519,346 566,509 589,522 594,559 570,576 686,925 720,952 734,979 747,993 760,1070 747,1085 718,1118 641,1158 561,1178 480,1186 459,1169 433,1111 424,1085 404,1034 284,669 270,640 272,605 258,605 233,539 144,254 129,215',
    navHit: [34, 44], keys: { prev: [446, 761], ok: [485, 747], next: [525, 736],
      ...pad([[424, 862], [517, 827], [603, 798], [434, 907], [529, 874], [622, 842], [447, 950], [543, 916], [636, 884], [470, 990], [560, 961], [638, 931]]) } },
  swivel: { label: 'Sidekick, the swivel texter', file: 'swivel.jpg', by: 'SergioFLS, CC0', show: 330, box: [28, 66, 1250, 798],
    w: 128, h: 68, screen: [[418, 110], [922, 113], [948, 376], [390, 373]], hit: [60, 58],
    cut: '333,68 975,77 981,91 1030,343 1100,347 1182,356 1216,377 1236,450 1256,600 1272,730 1276,780 1256,811 1190,826 1080,841 1040,855 900,863 600,863 300,858 180,846 90,826 40,796 29,750 55,640 95,480 130,380 160,355 200,345 290,340 296,340',
    keys: { prev: [213, 408], ok: [1139, 546], next: [1089, 410],
      ...pad([[372, 507], [431, 507], [493, 506], [556, 506], [621, 506], [684, 506], [746, 506], [808, 506], [870, 506], [793, 765], [932, 507], [932, 765]]) } },
};

/** The CSS transform that lays a w × h rectangle onto four corners (clockwise from top left). */
function onto(w, hgt, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w,
    (x3 - x0 + k * x3) / hgt, (y3 - y0 + k * y3) / hgt, 0, k / hgt, 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`;
}

const SCREENS = { clock: 'clock', snake: 'snake', love: 'beating heart', cat: 'dancing cat', sky: 'fireworks', sms: 'my message', photo: 'my picture' };

export const PHONE_FIELDS = [
  ['title', 'Window title'],
  ['model', 'Which phone', 'select', Object.entries(MODELS).map(([k, m]) => [k, m.label])],
  ['screen', 'What the screen shows first', 'select', Object.entries(SCREENS)],
  ['message', 'A message for the screen'],
  ['photos', 'A picture for the screen', 'photo'],
];

// ---------- a 3 × 5 pixel alphabet, so small writing stays crisp ----------
const GLYPHS = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
  K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
  U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757', 7: '71222', 8: '75757', 9: '75716',
  '!': '22202', '?': '61202', '.': '00002', ',': '00024', ':': '02020', '-': '00700', '\'': '22000', '/': '11244', '<': '12421', '>': '42124',
  '♡': '05720', ' ': '00000',
};

function write(g, text, x, y, size = 1) {
  for (const raw of text) {
    const rows = GLYPHS[raw === '♥' ? '♡' : raw.toUpperCase()] ?? GLYPHS['?'];
    [...rows].forEach((bits, r) => {
      for (let c = 0; c < 3; c++) if (+bits & (4 >> c)) g.fillRect(x + c * size, y + r * size, size, size);
    });
    x += 4 * size;
  }
}
const middle = (g, text, width, y, size = 1) => write(g, text, Math.round((width - (text.length * 4 - 1) * size) / 2), y, size);

function wrap(text, letters) {
  const lines = [''];
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > letters) { lines.push(word.slice(0, letters)); word = word.slice(letters); lines.push(''); }
    const line = lines.at(-1);
    if (!line) lines[lines.length - 1] = word;
    else if (line.length + word.length < letters) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  return lines.filter(Boolean);
}

function sprite(g, art, x, y, size) {
  art.forEach((row, r) => [...row].forEach((c, i) => { if (c === '#') g.fillRect(x + i * size, y + r * size, size, size); }));
}
const HEART = ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'];
const CATS = [
  ['#.......#....', '##.....##....', '#########....', '#.#####.#...#', '####.####...#', '#########..##', '.#######..##.', '..#########..', '..#########..', '..##....##...', '.##......##..'],
  ['.#.......#...', '.##.....##...', '.#########..#', '.#.#####.#..#', '.####.####..#', '.#########.##', '..#######.##.', '..#########..', '..#########..', '...##..##....', '...##..##....'],
];

// ---------- the screens ----------
// each gets { g, W, H, t (frame), pal: {bg, ink, a, b, c}, w (window), photo }
function clock({ g, W, H, t, pal }) {
  const now = new Date();
  g.fillStyle = pal.ink;
  for (let i = 0; i < 4; i++) g.fillRect(2 + i * 3, 8 - i * 2, 2, i * 2 + 1);        // signal
  g.strokeStyle = pal.ink; g.strokeRect(W - 13.5, 2.5, 10, 5); g.fillRect(W - 3, 4, 1, 2); g.fillRect(W - 12, 4, 7, 2);
  const size = Math.max(2, Math.floor(W / 28));
  g.fillStyle = pal.a;
  middle(g, `${String(now.getHours()).padStart(2, '0')}${t % 8 < 4 ? ':' : ' '}${String(now.getMinutes()).padStart(2, '0')}`, W, Math.round(H / 2 - size * 3.5), size);
  g.fillStyle = pal.ink;
  middle(g, now.toDateString().slice(0, 10), W, Math.round(H / 2 + size * 3));
  middle(g, 'MENU', W, H - 7);
}

function love({ g, W, H, t, pal, w }) {
  const big = Math.max(2, Math.floor(H / 20));
  const size = big + (t % 6 < 2 ? 1 : 0);
  g.fillStyle = pal.a;
  sprite(g, HEART, Math.round(W / 2 - 4.5 * size), Math.round(H / 2 - 4 * size - 4), size);
  g.fillStyle = pal.b;
  for (let i = 0; i < 6; i++) write(g, '♡', (i * 29 + 5) % (W - 4), H - ((t * (1 + i % 3) + i * 17) % (H + 6)));
  g.fillStyle = pal.ink;
  const words = w.message || 'i love you';
  if (words.length * 4 <= W) middle(g, words, W, H - 8);
  else write(g, words, W - (t * 2) % (W + words.length * 4), H - 8);       // too long: it scrolls past
}

function cat({ g, W, H, t, pal }) {
  const size = Math.max(2, Math.floor(H / 20));
  const step = Math.floor(t / 3) % 2;
  g.fillStyle = pal.a;
  sprite(g, CATS[step], Math.round(W / 2 - 6.5 * size + Math.sin(t / 6) * 5), Math.round(H / 2 - 6 * size - step * 2), size);
  g.fillStyle = pal.b;
  write(g, '♡', 4, 6 + (t % 10 < 5 ? 0 : 2), 2);
  write(g, '♡', W - 11, 10 - (t % 10 < 5 ? 0 : 2), 2);
  g.fillStyle = pal.ink;
  g.fillRect(4, H - 9, W - 8, 1);
  middle(g, t % 20 < 10 ? 'MEOW' : 'PURR', W, H - 6);
}

function sky({ g, W, H, t, pal }) {
  for (let k = 0; k < 3; k++) {
    const life = (t + k * 9) % 26, round = Math.floor((t + k * 9) / 26);
    const x = 12 + ((round * 37 + k * 31) % (W - 24)), y = 10 + ((round * 23 + k * 13) % Math.max(8, H - 28));
    g.fillStyle = [pal.a, pal.b, pal.c][(round + k) % 3];
    if (life < 8) g.fillRect(x, Math.round(H - (H - y) * life / 8), 1, 3);
    else for (let i = 0; i < 14; i++) {
      const r = (life - 8) * 1.1, angle = i * Math.PI / 7;
      if (life < 22 || i % 2) g.fillRect(Math.round(x + Math.cos(angle) * r), Math.round(y + Math.sin(angle) * r + (life - 8) ** 2 / 40), 1, 1);
    }
  }
  g.fillStyle = pal.ink;
  for (let x = 0; x < W; x += 7) g.fillRect(x, H - 4 - (x * 5) % 9, 6, 14);
}

function sms({ g, W, H, t, pal, w }) {
  g.fillStyle = pal.ink;
  g.fillRect(0, 0, W, 9);
  g.fillStyle = pal.bg;
  write(g, '1 NEW MESSAGE', 2, 2);
  g.fillStyle = pal.ink;
  const lines = wrap(w.message || 'thinking of you ♡', Math.floor((W - 4) / 4));
  const typed = (t * 2) % (lines.join('').length + 60);
  const fits = Math.floor((H - 12) / 7);
  let left = typed, shown = [];
  for (const line of lines) { if (left <= 0) break; shown.push(line.slice(0, left)); left -= line.length; }
  shown = shown.slice(-fits);
  shown.forEach((line, i) => write(g, line, 2, 12 + i * 7));
}

function snakeGame(W, H) {
  const cell = 4, cols = Math.floor(W / cell), rows = Math.floor((H - 8) / cell);
  let body, way, next, food, score, mine = false, dead = 0;
  const free = () => {
    let spot;
    do spot = [(Math.random() * cols) | 0, (Math.random() * rows) | 0]; while (body.some(p => p[0] === spot[0] && p[1] === spot[1]));
    return spot;
  };
  const start = () => { body = [[3, 2], [2, 2], [1, 2]]; way = next = [1, 0]; score = 0; food = free(); };
  start();
  const hits = ([x, y]) => x < 0 || y < 0 || x >= cols || y >= rows || body.slice(0, -1).some(p => p[0] === x && p[1] === y);
  /** Left alone, it plays itself. */
  function think() {
    const [x, y] = body[0];
    const options = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(d => !hits([x + d[0], y + d[1]]));
    const far = (d) => Math.abs(food[0] - x - d[0]) + Math.abs(food[1] - y - d[1]);
    next = options.sort((a, b) => far(a) - far(b))[0] ?? way;
  }
  return {
    steer(dx, dy) {
      if (!mine) { mine = true; start(); }
      if (dx !== -way[0] || dy !== -way[1]) next = [dx, dy];
    },
    draw({ g, t, pal }) {
      if (t % (mine ? 3 : 2) === 0) {            // a bit gentler when she is steering
        if (dead) { if (--dead === 0) { mine = false; start(); } }
        else {
          if (!mine) think();
          way = next;
          const head = [body[0][0] + way[0], body[0][1] + way[1]];
          if (hits(head)) { if (mine) { dead = 18; play('crumple'); } else start(); }
          else {
            body.unshift(head);
            if (head[0] === food[0] && head[1] === food[1]) { score++; food = free(); if (mine) play('beep'); } else body.pop();
          }
        }
      }
      g.fillStyle = pal.ink;
      write(g, mine ? `SCORE ${score}` : 'PRESS 2 4 6 8', 1, 1);
      g.fillRect(0, 7, W, 1);
      for (const [x, y] of body) g.fillRect(x * cell, 8 + y * cell, cell - 1, cell - 1);
      g.fillStyle = pal.a;
      g.fillRect(food[0] * cell + 1, 8 + food[1] * cell, 1, 3);
      g.fillRect(food[0] * cell, 9 + food[1] * cell, 3, 1);
      if (dead) { g.fillStyle = pal.bg; g.fillRect(0, H / 2 - 6, W, 13); g.fillStyle = pal.ink; middle(g, 'GAME OVER', W, Math.round(H / 2 - 2)); }
    },
  };
}

/** Her picture, shrunk to the screen; on the green screens it is dithered to two shades. */
async function screenPhoto(id, assetURL, model) {
  const src = id && await assetURL(id);
  if (!src) return null;
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return null; }
  const c = h('canvas', { width: model.w, height: model.h });
  const g = c.getContext('2d');
  const k = Math.max(model.w / img.naturalWidth, model.h / img.naturalHeight);
  g.drawImage(img, (model.w - img.naturalWidth * k) / 2, (model.h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  if (model.mono) {
    const data = g.getImageData(0, 0, model.w, model.h);
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const [light, dark] = model.mono.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    for (let i = 0; i < data.data.length; i += 4) {
      const p = i / 4, x = p % model.w, y = (p / model.w) | 0;
      const bright = data.data[i] * .3 + data.data[i + 1] * .59 + data.data[i + 2] * .11;
      const colour = data.data[i + 3] > 100 && bright < (bayer[(y % 4) * 4 + (x % 4)] + .5) * 16 ? dark : light;
      data.data.set([...colour, 255], i);
    }
    g.putImageData(data, 0, 0);
  }
  return c;
}

const COLOUR = {
  clock: ['#2b1250', '#fff', '#ff8fd0', '#8fe3ff', '#ffe066'],
  snake: ['#0e2a1c', '#9dffb0', '#ff6b8f', '#ffe066', '#8fe3ff'],
  love: ['#ffd9ec', '#7a1f52', '#ff3d8f', '#b06bff', '#ff8fb8'],
  cat: ['#bfe9ff', '#33305a', '#4a3b6b', '#ff5fa2', '#ffb000'],
  sky: ['#0b0b2e', '#2c2c66', '#ff6bc1', '#7fffe0', '#ffe066'],
  sms: ['#fff6fb', '#5a2140', '#ff3d8f', '#b06bff', '#ffb000'],
  photo: ['#222', '#fff', '#fff', '#fff', '#fff'],
};

export async function phone(w, assetURL) {
  const key = Object.hasOwn(MODELS, w.model) ? w.model : 'brick';
  const model = MODELS[key];
  const order = Object.keys(SCREENS);
  const photo = await screenPhoto(w.photos?.[0], assetURL, model);
  if (!photo) order.splice(order.indexOf('photo'), 1);
  let now = order.includes(w.screen) ? w.screen : 'clock';
  let game = snakeGame(model.w, model.h);
  let t = 0, seen = false, waited = 0;

  const canvas = h('canvas', { class: 'phone-screen', width: model.w, height: model.h, role: 'img', 'aria-label': `Phone screen: ${SCREENS[now]}` });
  const g = canvas.getContext('2d');
  function draw() {
    const [bg, ink, a, b, c] = model.mono ? [model.mono[0], model.mono[1], model.mono[1], model.mono[1], model.mono[1]] : COLOUR[now];
    const frame = { g, W: model.w, H: model.h, t, w, pal: { bg, ink, a, b, c } };
    g.fillStyle = bg;
    g.fillRect(0, 0, model.w, model.h);
    if (now === 'snake') game.draw(frame);
    else if (now === 'photo') g.drawImage(photo, 0, 0);
    else ({ clock, love, cat, sky, sms })[now](frame);
  }
  const show = (name) => { now = name; t = 0; if (name === 'snake') game = snakeGame(model.w, model.h); canvas.setAttribute('aria-label', `Phone screen: ${SCREENS[name]}`); draw(); };
  const turn = (n) => show(order[(order.indexOf(now) + n + order.length) % order.length]);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timer = setInterval(() => {
    if (canvas.isConnected) seen = true;
    else if (seen || ++waited > 80) { clearInterval(timer); return; }
    if (document.hidden || (still && now !== 'snake' && now !== 'clock')) return;
    t++;
    draw();
  }, 120);
  if (still) t = 12;
  draw();

  const STEER = { 2: [0, -1], 4: [-1, 0], 6: [1, 0], 8: [0, 1] };
  function press(k) {
    play('beep');
    if (k === 'prev') turn(-1);
    else if (k === 'next') turn(1);
    else if (k === 'ok') show(now === 'snake' ? 'clock' : 'snake');
    else if (STEER[k]) { if (now !== 'snake') show('snake'); game.steer(...STEER[k]); }
    else if (k === '*') show('love');
    else if (k === '#') show('sms');
    else show(order[Number(k) % order.length]);
  }
  const names = { prev: 'Previous screen', ok: 'Snake', next: 'Next screen' };
  const [bx, by, bw, bh] = model.box;
  canvas.style.transform = onto(model.w, model.h, model.screen);
  const picture = h('img', { class: 'phone-photo', src: new URL(`../img/phones/${model.file}`, import.meta.url).href, alt: '', draggable: false });
  if (model.cut) picture.style.clipPath = `polygon(${model.cut.split(' ').map(p => p.split(',').map(n => `${n}px`).join(' ')).join(', ')})`;
  const place = (x, y, [wide, tall]) => ({ left: `${x - wide / 2}px`, top: `${y - tall / 2}px`, width: `${wide}px`, height: `${tall}px` });
  const layer = h('div', { class: 'phone-layer' }, picture, canvas,
    Object.entries(model.keys).map(([k, [x, y]]) => h('button', { type: 'button', class: 'phone-key', 'aria-label': names[k] ?? `Key ${k}`, title: names[k] ?? k,
      style: place(x, y, (names[k] && model.navHit) || model.hit), onclick: () => press(k) })));
  const shell = h('div', { class: `phone phone-${key}`, title: `${model.label} · photo: ${model.by}`, style: { width: `${model.show}px`, aspectRatio: `${bw} / ${bh}` } }, layer);
  const fit = (width) => { layer.style.transform = `scale(${width / bw}) translate(${-bx}px, ${-by}px)`; };
  fit(model.show);
  new ResizeObserver(([entry]) => { if (entry.contentRect.width) fit(entry.contentRect.width); }).observe(shell);
  shell.tabIndex = 0;
  shell.setAttribute('aria-label', `${model.label}. Arrow keys play snake.`);
  shell.addEventListener('keydown', (e) => {
    const k = { ArrowUp: '2', ArrowLeft: '4', ArrowRight: '6', ArrowDown: '8' }[e.key] ?? (/^[0-9*#]$/.test(e.key) ? e.key : null);
    if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    press(k);
  });
  return shell;
}
