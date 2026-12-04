// Old-web sparkle cursor trail. Toggle persists in localStorage.

const GLYPHS = ['✦', '✧', '⋆', '✩', '♡'];
const COLORS = ['#ff7eb6', '#ffd166', '#9be7ff', '#c3a6ff', '#ffffff'];
const KEY = 'htmljournal.sparkles';

export function initSparkles(toggle) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = localStorage.getItem(KEY) ? localStorage.getItem(KEY) === '1' : !reduced;
  toggle.checked = on;
  toggle.addEventListener('change', () => {
    on = toggle.checked;
    localStorage.setItem(KEY, on ? '1' : '0');
  });

  let last = 0;
  document.addEventListener('pointermove', (e) => {
    if (!on || e.buttons) return;          // no sparkles while dragging things
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    const s = document.createElement('span');
    s.className = 'sparkle';
    s.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
    s.style.left = `${e.clientX + (Math.random() * 10 - 5)}px`;
    s.style.top = `${e.clientY + (Math.random() * 10 - 5)}px`;
    s.style.color = COLORS[(Math.random() * COLORS.length) | 0];
    s.style.fontSize = `${8 + Math.random() * 8}px`;
    document.body.append(s);
    s.addEventListener('animationend', () => s.remove());
  }, { passive: true });
}
