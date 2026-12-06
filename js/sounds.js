// Little paper sounds, made on the spot with Web Audio (no sound files).

const KEY = 'htmljournal-muted';
let ctx = null;
let noise = null;

const muted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export function initSounds(toggle) {
  toggle.checked = !muted();
  toggle.addEventListener('change', () => {
    try { localStorage.setItem(KEY, toggle.checked ? '0' : '1'); } catch { /* just for this visit */ }
    if (toggle.checked) play('pop');
  });
}

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function envelope(at, peak, attack, length) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  g.connect(ctx.destination);
  return g;
}

/** A burst of filtered hiss, the stuff paper sounds are made of. */
function hiss({ at = 0, length = .2, from = 2000, to = from, q = 1, peak = .12, attack = .01 }) {
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(f).connect(envelope(t, peak, attack, length));
  src.start(t, Math.random() * .4, length + .05);
}

function tone({ at = 0, length = .12, from = 600, to = from, peak = .12, type = 'sine' }) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  o.connect(envelope(t, peak, .008, length));
  o.start(t);
  o.stop(t + length + .02);
}

const SOUNDS = {
  page: () => { hiss({ length: .42, from: 900, to: 4200, q: .8, peak: .14, attack: .2 }); hiss({ at: .4, length: .1, from: 1200, peak: .08 }); },
  flap: () => hiss({ length: .22, from: 700, to: 2400, q: .9, peak: .12, attack: .08 }),
  tape: () => { for (let i = 0; i < 7; i++) hiss({ at: i * .028, length: .035, from: 2600 + i * 260, q: 3, peak: .13, attack: .004 }); },
  beep: () => tone({ length: .07, from: 1250, peak: .035, type: 'square' }),
  purr: () => { for (let i = 0; i < 10; i++) tone({ at: i * .055, length: .05, from: 62, to: 52, peak: .09, type: 'sawtooth' }); },
  squeak: () => { tone({ length: .09, from: 1100, to: 1700, peak: .05 }); tone({ at: .11, length: .08, from: 1300, to: 1900, peak: .04 }); },
  yip: () => { tone({ length: .09, from: 420, to: 760, peak: .08, type: 'triangle' }); tone({ at: .13, length: .1, from: 480, to: 820, peak: .07, type: 'triangle' }); },
  pop: () => tone({ length: .11, from: 780, to: 230, peak: .16 }),
  glue: () => { tone({ length: .1, from: 190, to: 90, peak: .18 }); hiss({ length: .08, from: 900, peak: .07 }); },
  crumple: () => { for (let i = 0; i < 9; i++) hiss({ at: i * .025 + Math.random() * .015, length: .04, from: 1500 + Math.random() * 3500, q: 2, peak: .1, attack: .003 }); },
  chime: () => [660, 880, 1109, 1320].forEach((f, i) => tone({ at: i * .11, length: .6, from: f, peak: .08, type: 'triangle' })),
};

export function play(name) {
  if (muted() || !SOUNDS[name]) return;
  try { audio(); SOUNDS[name](); } catch { /* no audio on this computer: stay quiet */ }
}

const BY_LABEL = [
  [/^Taped|^Tore/, 'tape'],
  [/sticker/i, 'pop'],
  [/^(Unstuck|Removed|Deleted)/, 'crumple'],
  [/envelope/i, 'flap'],
  [/^(Glued|Duplicated|Added|Cut out)/, 'glue'],
];
/** The sound for an action, picked from its undo label. */
export function playFor(label) {
  const hit = BY_LABEL.find(([re]) => re.test(label));
  if (hit) play(hit[1]);
}
