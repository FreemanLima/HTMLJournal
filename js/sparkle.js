// Old-web sparkle cursor trail. Shapes, colors and on/off come from her settings.

import { settings, saveSettings } from './settings.js';
import { clone } from './util.js';

export function initSparkles(toggle) {
  toggle.checked = settings().cursor.sparkles;
  toggle.addEventListener('change', () => {
    const next = clone(settings());
    next.cursor.sparkles = toggle.checked;
    saveSettings(next, toggle.checked ? 'Sparkles on' : 'Sparkles off');
  });

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  document.addEventListener('pointermove', (e) => {
    const c = settings().cursor;
    if (!c.sparkles || reduced || e.buttons) return;   // no sparkles while dragging things
    const glyphs = [...(c.glyphs || '✦')];
    const colors = c.colors?.length ? c.colors : ['#fff'];
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    const s = document.createElement('span');
    s.className = 'sparkle';
    s.textContent = glyphs[(Math.random() * glyphs.length) | 0];
    s.style.left = `${e.clientX + (Math.random() * 10 - 5)}px`;
    s.style.top = `${e.clientY + (Math.random() * 10 - 5)}px`;
    s.style.color = colors[(Math.random() * colors.length) | 0];
    s.style.fontSize = `${8 + Math.random() * 8}px`;
    document.body.append(s);
    s.addEventListener('animationend', () => s.remove());
  }, { passive: true });
}
