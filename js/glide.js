// Smooth zooming, shared by the page editor and the map.

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Wheel movement in pixels (Firefox may count in lines). */
export const wheelPixels = (e, d = e.deltaY) => d * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);

/** How much one wheel or pinch movement zooms. Pinches send many tiny steps, mice a few big ones. */
export function wheelFactor(e) {
  const d = Math.max(-120, Math.min(120, wheelPixels(e)));
  return Math.exp(-d * (Math.abs(d) < 30 ? 0.01 : 0.0018));
}

/** Runs step(part) every frame, part being how far to move towards the goal, until step says false. */
export function glider(step) {
  let frame = 0, last = 0;
  const tick = (now) => {
    const part = calm() ? 1 : 1 - Math.exp(-Math.max(8, now - last) / 70);
    last = now;
    frame = step(part) ? requestAnimationFrame(tick) : 0;
  };
  return {
    start() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } },
    stop() { cancelAnimationFrame(frame); frame = 0; },
  };
}
