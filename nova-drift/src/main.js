import { WIDTH, HEIGHT, createState, step } from './logic.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const ui = {
  score: document.getElementById('score'),
  lives: document.getElementById('lives'),
  best: document.getElementById('best'),
  overlay: document.getElementById('overlay'),
  title: document.getElementById('overlay-title'),
  text: document.getElementById('overlay-text'),
};

const BEST_KEY = 'nova-drift-best';
let best = Number(localStorage.getItem(BEST_KEY)) || 0;
let state = createState(Date.now());
let mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'over'
let flash = 0;
const particles = [];

// Starfield: three parallax layers
const stars = Array.from({ length: 120 }, () => ({
  x: Math.random() * WIDTH,
  y: Math.random() * HEIGHT,
  layer: 1 + Math.floor(Math.random() * 3),
}));

// ---------- Input ----------
const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  if (e.key === 'Enter' || e.key === ' ') {
    if (mode === 'menu' || mode === 'over') start();
    else if (mode === 'paused') setMode('playing');
  }
  if (e.key.toLowerCase() === 'p' || e.key === 'Escape') {
    if (mode === 'playing') setMode('paused');
    else if (mode === 'paused') setMode('playing');
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => {
  keys.clear();
  if (mode === 'playing') setMode('paused');
});

// Touch / mouse drag: the ship follows the pointer
let pointer = null;
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: ((e.clientX - rect.left) / rect.width) * WIDTH, y: ((e.clientY - rect.top) / rect.height) * HEIGHT };
}
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing') return start();
  pointer = toGame(e);
});
canvas.addEventListener('pointermove', (e) => { if (pointer) pointer = toGame(e); });
addEventListener('pointerup', () => { pointer = null; });
ui.overlay.addEventListener('click', () => {
  if (mode === 'paused') setMode('playing');
  else start();
});

function readInput() {
  if (pointer) {
    const dx = pointer.x - state.player.x;
    const dy = pointer.y - state.player.y;
    const d = Math.hypot(dx, dy);
    return d < 4 ? { x: 0, y: 0 } : { x: dx / Math.max(d, 40), y: dy / Math.max(d, 40) };
  }
  const has = (...k) => k.some((key) => keys.has(key));
  return {
    x: (has('arrowright', 'd') ? 1 : 0) - (has('arrowleft', 'a') ? 1 : 0),
    y: (has('arrowdown', 's') ? 1 : 0) - (has('arrowup', 'w') ? 1 : 0),
  };
}

// ---------- Game flow ----------
function start() {
  state = createState(Date.now());
  particles.length = 0;
  setMode('playing');
}

function setMode(next) {
  mode = next;
  ui.overlay.hidden = mode === 'playing';
  if (mode === 'paused') {
    ui.title.textContent = 'Paused';
    ui.text.textContent = 'Press P or tap to continue';
  } else if (mode === 'over') {
    const score = Math.floor(state.score);
    const isBest = score > best;
    if (isBest) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    ui.title.textContent = isBest ? 'New best!' : 'Game over';
    ui.text.textContent = `Score ${score} · Press Enter or tap to fly again`;
  }
  updateHud();
}

function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 180;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, color });
  }
}

function updateHud() {
  ui.score.textContent = Math.floor(state.score);
  ui.lives.textContent = '♥'.repeat(Math.max(0, state.lives)) || '—';
  ui.best.textContent = best;
}

// ---------- Rendering ----------
function draw(dt) {
  ctx.fillStyle = '#070a18';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const s of stars) {
    if (mode === 'playing') s.y += s.layer * 22 * dt;
    if (s.y > HEIGHT) { s.y = 0; s.x = Math.random() * WIDTH; }
    ctx.fillStyle = `rgba(200,215,255,${0.25 * s.layer})`;
    ctx.fillRect(s.x, s.y, s.layer, s.layer);
  }

  // Energy cells
  for (const c of state.cells) {
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r * 2.2);
    g.addColorStop(0, '#b6fff0');
    g.addColorStop(0.4, '#2ee6c0');
    g.addColorStop(1, 'rgba(46,230,192,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rocks: irregular polygons
  for (const r of state.rocks) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rad = r.r * (0.8 + 0.2 * Math.sin(i * 2.7 + r.r));
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = '#4a4f6a';
    ctx.strokeStyle = '#8a90b5';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Player ship (blinks while invulnerable)
  const p = state.player;
  if (!(state.invuln > 0 && Math.floor(state.invuln * 10) % 2 === 0) && !state.over) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + 8 + Math.random() * 8);
    ctx.lineTo(6, 12);
    ctx.fill();
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(14, 14);
    ctx.lineTo(0, 7);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5c7cfa';
    ctx.beginPath();
    ctx.arc(0, -2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / 0.6);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  if (flash > 0) {
    ctx.fillStyle = `rgba(255,80,80,${flash * 0.5})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (mode === 'playing') {
    const events = step(state, dt, readInput());
    for (const ev of events) {
      if (ev === 'hit') { flash = 1; burst(state.player.x, state.player.y, '#ff6b6b', 20); }
      if (ev === 'collect') burst(state.player.x, state.player.y, '#2ee6c0', 10);
      if (ev === 'gameover') setMode('over');
    }
    updateHud();
  }

  flash = Math.max(0, flash - dt * 3);
  for (const pt of particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);

  draw(dt);
  requestAnimationFrame(frame);
}

updateHud();
requestAnimationFrame(frame);
