// Pure game logic for Nova Drift: no DOM, no canvas, no Date.now().
// Everything is driven by step(state, dt, input), so it is fully unit-testable.

export const WIDTH = 800;
export const HEIGHT = 600;
export const START_LIVES = 3;
export const INVULN_TIME = 1.5; // seconds of safety after a hit
export const CELL_POINTS = 25;

/** Small seeded PRNG (mulberry32), so a seed always produces the same game. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function circlesCollide(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const r = a.r + b.r;
  return dx * dx + dy * dy < r * r;
}

/** Difficulty curve: rocks spawn faster and fall faster over time, with caps. */
export function difficulty(time) {
  return {
    spawnInterval: Math.max(0.22, 1.0 - time * 0.018),
    rockSpeed: Math.min(520, 140 + time * 6),
  };
}

export function createState(seed = 1) {
  return {
    player: { x: WIDTH / 2, y: HEIGHT - 70, r: 14, speed: 340 },
    rocks: [],
    cells: [],
    score: 0,
    lives: START_LIVES,
    time: 0,
    spawnTimer: 0.6,
    cellTimer: 2.5,
    invuln: 0,
    over: false,
    rng: createRng(seed),
  };
}

function spawnRock(state) {
  const { rng } = state;
  const r = 12 + rng() * 22;
  const { rockSpeed } = difficulty(state.time);
  state.rocks.push({
    x: r + rng() * (WIDTH - 2 * r),
    y: -r,
    r,
    vx: (rng() - 0.5) * 80,
    vy: rockSpeed * (0.75 + rng() * 0.5),
    spin: (rng() - 0.5) * 4,
    angle: 0,
  });
}

function spawnCell(state) {
  const { rng } = state;
  state.cells.push({ x: 30 + rng() * (WIDTH - 60), y: -10, r: 9, vy: 120 });
}

/**
 * Advances the game by dt seconds.
 * input: { x: -1..1, y: -1..1 } movement direction (keyboard or touch).
 * Returns an array of events ('hit', 'collect', 'gameover') for sound/effects.
 */
export function step(state, dt, input = { x: 0, y: 0 }) {
  const events = [];
  if (state.over) return events;
  dt = Math.min(dt, 0.05); // avoid tunnelling after a tab switch

  state.time += dt;
  state.score += dt * 10; // survival points
  state.invuln = Math.max(0, state.invuln - dt);

  // Player movement (diagonals normalised so they aren't faster)
  const p = state.player;
  const len = Math.hypot(input.x, input.y);
  if (len > 0) {
    const k = Math.min(1, len) / len;
    p.x += input.x * k * p.speed * dt;
    p.y += input.y * k * p.speed * dt;
  }
  p.x = clamp(p.x, p.r, WIDTH - p.r);
  p.y = clamp(p.y, p.r, HEIGHT - p.r);

  // Spawning
  state.spawnTimer -= dt;
  while (state.spawnTimer <= 0) {
    spawnRock(state);
    state.spawnTimer += difficulty(state.time).spawnInterval;
  }
  state.cellTimer -= dt;
  if (state.cellTimer <= 0) {
    spawnCell(state);
    state.cellTimer = 2 + state.rng() * 2;
  }

  // Movement + cleanup
  for (const r of state.rocks) {
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.angle += r.spin * dt;
  }
  for (const c of state.cells) c.y += c.vy * dt;
  state.rocks = state.rocks.filter((r) => r.y - r.r < HEIGHT && r.x > -50 && r.x < WIDTH + 50);
  state.cells = state.cells.filter((c) => c.y - c.r < HEIGHT);

  // Collisions
  if (state.invuln === 0) {
    const hit = state.rocks.findIndex((r) => circlesCollide(p, r));
    if (hit !== -1) {
      state.rocks.splice(hit, 1);
      state.lives -= 1;
      state.invuln = INVULN_TIME;
      events.push('hit');
      if (state.lives <= 0) {
        state.over = true;
        events.push('gameover');
        return events;
      }
    }
  }
  const before = state.cells.length;
  state.cells = state.cells.filter((c) => !circlesCollide(p, c));
  const collected = before - state.cells.length;
  if (collected) {
    state.score += collected * CELL_POINTS;
    events.push('collect');
  }

  return events;
}
