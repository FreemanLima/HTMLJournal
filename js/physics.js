// A tiny 2D physics world for the toy box: rotating rectangles that fall, stack,
// bounce and get thrown. Impulse solver in the manner of Box2D-lite. No library,
// so it works offline like everything else. Units are CSS pixels and seconds.

const SLOP = 0.6;           // overlap that is left alone, so resting piles stay quiet
const ITERATIONS = 12;
const SUBSTEPS = 3;
const MAX_SPEED = 2600;

export function box(x, y, w, h, { angle = 0, fixed = false } = {}) {
  const mass = w * h / 10000;
  return {
    x, y, a: angle, vx: 0, vy: 0, va: 0, hw: w / 2, hh: h / 2, fixed,
    im: fixed ? 0 : 1 / mass,
    ii: fixed ? 0 : 12 / (mass * (w * w + h * h)),
  };
}

/** Corners and outward edge normals, worked out once per substep. */
function shape(b) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  const v = [[-b.hw, -b.hh], [b.hw, -b.hh], [b.hw, b.hh], [-b.hw, b.hh]].map(([x, y]) => [b.x + x * c - y * s, b.y + x * s + y * c]);
  const n = [[s, -c], [c, s], [-s, c], [-c, -s]];       // top, right, bottom, left
  const rx = Math.abs(c) * b.hw + Math.abs(s) * b.hh, ry = Math.abs(s) * b.hw + Math.abs(c) * b.hh;
  b.v = v; b.n = n; b.min = [b.x - rx, b.y - ry]; b.max = [b.x + rx, b.y + ry];
}

/** The face of A that B is least inside of. */
function deepest(A, B) {
  let best = -Infinity, face = 0;
  for (let i = 0; i < 4; i++) {
    const [nx, ny] = A.n[i], [px, py] = A.v[i];
    let low = Infinity;
    for (const [x, y] of B.v) low = Math.min(low, (x - px) * nx + (y - py) * ny);
    if (low > best) { best = low; face = i; }
    if (low > 0) break;
  }
  return [best, face];
}

/** Up to two points where A and B touch; the normal points from A to B. */
function touch(A, B) {
  const [sa, fa] = deepest(A, B);
  if (sa > 0) return null;
  const [sb, fb] = deepest(B, A);
  if (sb > 0) return null;
  const flip = sb > sa * 0.95 + 0.1;                  // prefer A's face unless B's is clearly better
  const ref = flip ? B : A, inc = flip ? A : B, f = flip ? fb : fa;
  const [nx, ny] = ref.n[f];
  let g = 0, lowest = Infinity;
  for (let i = 0; i < 4; i++) {
    const d = inc.n[i][0] * nx + inc.n[i][1] * ny;
    if (d < lowest) { lowest = d; g = i; }
  }
  const v1 = ref.v[f], v2 = ref.v[(f + 1) % 4];
  const len = Math.hypot(v2[0] - v1[0], v2[1] - v1[1]);
  const tx = (v2[0] - v1[0]) / len, ty = (v2[1] - v1[1]) / len;
  let seg = [inc.v[g], inc.v[(g + 1) % 4]];
  const clip = (cx, cy, limit) => {                    // keep the part with p·c <= limit
    const d = seg.map(([x, y]) => x * cx + y * cy - limit);
    const out = seg.filter((_, i) => d[i] <= 0);
    if (d[0] * d[1] < 0) {
      const t = d[0] / (d[0] - d[1]);
      out.push([seg[0][0] + t * (seg[1][0] - seg[0][0]), seg[0][1] + t * (seg[1][1] - seg[0][1])]);
    }
    seg = out;
    return out.length === 2;
  };
  if (!clip(-tx, -ty, -(v1[0] * tx + v1[1] * ty))) return null;
  if (!clip(tx, ty, v2[0] * tx + v2[1] * ty)) return null;
  const points = [];
  seg.forEach(([x, y], i) => {
    const sep = (x - v1[0]) * nx + (y - v1[1]) * ny;
    if (sep <= 0) points.push({ x, y, depth: -sep, key: (flip ? 8 : 0) + f * 2 + i });
  });
  return points.length ? { nx: flip ? -nx : nx, ny: flip ? -ny : ny, points } : null;
}

function impulse(c, px, py) {
  const { A, B } = c;
  A.vx -= px * A.im; A.vy -= py * A.im; A.va -= (c.rax * py - c.ray * px) * A.ii;
  B.vx += px * B.im; B.vy += py * B.im; B.va += (c.rbx * py - c.rby * px) * B.ii;
}

/** Speed of B past A at the contact. */
const slide = (c) => [
  c.B.vx - c.B.va * c.rby - c.A.vx + c.A.va * c.ray,
  c.B.vy + c.B.va * c.rbx - c.A.vy - c.A.va * c.rax,
];

const give = (c, x, y) => {
  const ca = c.rax * y - c.ray * x, cb = c.rbx * y - c.rby * x;
  return 1 / (c.A.im + c.B.im + ca * ca * c.A.ii + cb * cb * c.B.ii);
};

export function createWorld() {
  const world = { bodies: [], gx: 0, gy: 1800, bounce: 0.15, friction: 0.5, grab: null };
  let memory = new Map();                  // last substep's impulses, so stacks settle

  function contacts(dt) {
    const list = [], next = new Map();
    const all = world.bodies;
    for (const b of all) shape(b);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const A = all[i], B = all[j];
        if (A.fixed && B.fixed) continue;
        if (A.max[0] < B.min[0] || B.max[0] < A.min[0] || A.max[1] < B.min[1] || B.max[1] < A.min[1]) continue;
        const hit = touch(A, B);
        if (!hit) continue;
        for (const p of hit.points) {
          const c = { A, B, nx: hit.nx, ny: hit.ny, rax: p.x - A.x, ray: p.y - A.y, rbx: p.x - B.x, rby: p.y - B.y, key: `${i},${j},${p.key}` };
          c.mn = give(c, c.nx, c.ny);
          c.mt = give(c, -c.ny, c.nx);
          const [vx, vy] = slide(c);
          const into = vx * c.nx + vy * c.ny;
          c.target = Math.max(Math.min(260, 0.18 / dt * Math.max(0, p.depth - SLOP)), into < -120 ? -into * world.bounce : 0);
          const old = memory.get(c.key);
          c.pn = old?.pn ?? 0; c.pt = old?.pt ?? 0;
          list.push(c);
          next.set(c.key, c);
        }
      }
    }
    memory = next;
    return list;
  }

  /** The pointer pulls the spot she grabbed towards itself. */
  function pull(g) {
    const b = g.body;
    const c = Math.cos(b.a), s = Math.sin(b.a);
    const rx = g.lx * c - g.ly * s, ry = g.lx * s + g.ly * c;
    const wantX = (g.x - b.x - rx) * 18, wantY = (g.y - b.y - ry) * 18;
    const dx = wantX - (b.vx - b.va * ry), dy = wantY - (b.vy + b.va * rx);
    const k11 = b.im + ry * ry * b.ii, k12 = -rx * ry * b.ii, k22 = b.im + rx * rx * b.ii;
    const det = k11 * k22 - k12 * k12;
    const px = (k22 * dx - k12 * dy) / det * 0.35, py = (k11 * dy - k12 * dx) / det * 0.35;
    b.vx += px * b.im; b.vy += py * b.im; b.va += (rx * py - ry * px) * b.ii;
    b.va *= 0.98;
  }

  function substep(dt) {
    for (const b of world.bodies) {
      if (b.fixed) continue;
      b.vx += world.gx * dt; b.vy += world.gy * dt;
      const air = Math.exp(-0.15 * dt);
      b.vx *= air; b.vy *= air; b.va *= Math.exp(-0.5 * dt);
    }
    const list = contacts(dt);
    for (const c of list) impulse(c, c.nx * c.pn - c.ny * c.pt, c.ny * c.pn + c.nx * c.pt);
    for (let n = 0; n < ITERATIONS; n++) {
      if (world.grab) pull(world.grab);
      for (const c of list) {
        let [vx, vy] = slide(c);
        const pn = Math.max(0, c.pn + c.mn * (c.target - (vx * c.nx + vy * c.ny)));
        impulse(c, c.nx * (pn - c.pn), c.ny * (pn - c.pn));
        c.pn = pn;
        [vx, vy] = slide(c);
        const most = world.friction * c.pn;
        const pt = Math.max(-most, Math.min(most, c.pt - c.mt * (vy * c.nx - vx * c.ny)));
        impulse(c, -c.ny * (pt - c.pt), c.nx * (pt - c.pt));
        c.pt = pt;
      }
    }
    for (const b of world.bodies) {
      if (b.fixed) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > MAX_SPEED) { b.vx *= MAX_SPEED / speed; b.vy *= MAX_SPEED / speed; }
      b.va = Math.max(-25, Math.min(25, b.va));
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    }
  }

  world.step = (dt) => {
    const part = Math.min(dt, 1 / 30) / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) substep(part);
  };

  /** The topmost loose body under a point. */
  world.at = (x, y) => [...world.bodies].reverse().find((b) => {
    if (b.fixed) return false;
    const c = Math.cos(-b.a), s = Math.sin(-b.a), dx = x - b.x, dy = y - b.y;
    return Math.abs(dx * c - dy * s) <= b.hw && Math.abs(dx * s + dy * c) <= b.hh;
  });

  world.hold = (body, x, y) => {
    const c = Math.cos(-body.a), s = Math.sin(-body.a), dx = x - body.x, dy = y - body.y;
    world.grab = { body, lx: dx * c - dy * s, ly: dx * s + dy * c, x, y };
  };

  /** Throw everything away from a point; reach is how far the bang carries. */
  world.blast = (x, y, power = 1500, reach = 420) => {
    for (const b of world.bodies) {
      if (b.fixed) continue;
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1;
      const f = Math.max(0, 1 - d / reach) * power;
      if (!f) continue;
      b.vx += dx / d * f; b.vy += dy / d * f - f * 0.35;
      b.va += (Math.random() - 0.5) * f / 90;
    }
  };

  world.shake = (power = 900) => {
    for (const b of world.bodies) {
      if (b.fixed) continue;
      b.vx += (Math.random() - 0.5) * power * 2;
      b.vy += (Math.random() - 0.5) * power * 2;
      b.va += (Math.random() - 0.5) * 10;
    }
  };

  return world;
}
