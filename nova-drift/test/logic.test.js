import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDTH, HEIGHT, START_LIVES, INVULN_TIME, CELL_POINTS,
  createRng, clamp, circlesCollide, difficulty, createState, step,
} from '../src/logic.js';

const idle = { x: 0, y: 0 };

test('same seed produces the same random sequence', () => {
  const a = createRng(42);
  const b = createRng(42);
  const c = createRng(7);
  const seqA = Array.from({ length: 5 }, a);
  assert.deepEqual(seqA, Array.from({ length: 5 }, b));
  assert.notDeepEqual(seqA, Array.from({ length: 5 }, c));
  assert.ok(seqA.every((n) => n >= 0 && n < 1));
});

test('clamp keeps values in range', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clamp(5, 0, 10), 5);
});

test('circle collision: overlap, touching and apart', () => {
  assert.equal(circlesCollide({ x: 0, y: 0, r: 5 }, { x: 8, y: 0, r: 5 }), true);
  assert.equal(circlesCollide({ x: 0, y: 0, r: 5 }, { x: 10, y: 0, r: 5 }), false); // touching edge only
  assert.equal(circlesCollide({ x: 0, y: 0, r: 5 }, { x: 30, y: 30, r: 5 }), false);
});

test('difficulty increases over time and is capped', () => {
  const early = difficulty(0);
  const later = difficulty(30);
  assert.ok(later.spawnInterval < early.spawnInterval);
  assert.ok(later.rockSpeed > early.rockSpeed);
  assert.equal(difficulty(10_000).spawnInterval, 0.22);
  assert.equal(difficulty(10_000).rockSpeed, 520);
});

test('player moves with input and cannot leave the screen', () => {
  const s = createState(1);
  const startX = s.player.x;
  step(s, 0.05, { x: 1, y: 0 });
  assert.ok(s.player.x > startX);

  s.rocks = [];
  for (let i = 0; i < 200; i++) { s.rocks = []; s.invuln = 99; step(s, 0.05, { x: -1, y: -1 }); }
  assert.equal(s.player.x, s.player.r);
  assert.equal(s.player.y, s.player.r);

  for (let i = 0; i < 400; i++) { s.rocks = []; s.invuln = 99; step(s, 0.05, { x: 1, y: 1 }); }
  assert.equal(s.player.x, WIDTH - s.player.r);
  assert.equal(s.player.y, HEIGHT - s.player.r);
});

test('diagonal movement is not faster than straight movement', () => {
  const a = createState(1);
  const b = createState(1);
  step(a, 0.05, { x: 1, y: 0 });
  step(b, 0.05, { x: 1, y: 1 });
  const straight = a.player.x - WIDTH / 2;
  const diag = Math.hypot(b.player.x - WIDTH / 2, b.player.y - (HEIGHT - 70));
  assert.ok(Math.abs(straight - diag) < 1e-9);
});

test('getting hit costs a life and grants temporary invulnerability', () => {
  const s = createState(1);
  s.spawnTimer = 999;
  s.rocks.push({ x: s.player.x, y: s.player.y, r: 20, vx: 0, vy: 0, spin: 0, angle: 0 });
  const events = step(s, 0.016, idle);
  assert.deepEqual(events, ['hit']);
  assert.equal(s.lives, START_LIVES - 1);
  assert.ok(s.invuln > 0 && s.invuln <= INVULN_TIME);
  assert.equal(s.rocks.length, 0, 'the rock that hit is removed');

  // A second rock during invulnerability does nothing
  s.rocks.push({ x: s.player.x, y: s.player.y, r: 20, vx: 0, vy: 0, spin: 0, angle: 0 });
  assert.deepEqual(step(s, 0.016, idle), []);
  assert.equal(s.lives, START_LIVES - 1);
});

test('losing the last life ends the game and freezes the state', () => {
  const s = createState(1);
  s.lives = 1;
  s.spawnTimer = 999;
  s.rocks.push({ x: s.player.x, y: s.player.y, r: 20, vx: 0, vy: 0, spin: 0, angle: 0 });
  assert.deepEqual(step(s, 0.016, idle), ['hit', 'gameover']);
  assert.equal(s.over, true);
  const score = s.score;
  assert.deepEqual(step(s, 1, idle), []);
  assert.equal(s.score, score, 'no more points after game over');
});

test('collecting an energy cell adds points', () => {
  const s = createState(1);
  s.spawnTimer = 999;
  s.cellTimer = 999;
  s.cells.push({ x: s.player.x, y: s.player.y, r: 9, vy: 0 });
  const before = s.score;
  const events = step(s, 0.01, idle);
  assert.deepEqual(events, ['collect']);
  assert.equal(s.cells.length, 0);
  assert.ok(Math.abs(s.score - before - CELL_POINTS - 0.1) < 1e-9);
});

test('rocks spawn over time and are cleaned up once off-screen', () => {
  const s = createState(3);
  s.player.x = -1000; // keep the player out of the way (clamped back, so also make invulnerable)
  for (let i = 0; i < 60; i++) { s.invuln = 99; step(s, 0.05, idle); }
  assert.ok(s.rocks.length > 0, 'rocks spawned');
  assert.ok(s.rocks.every((r) => r.y - r.r < HEIGHT), 'no rocks below the screen');
});

test('a huge dt (tab switch) is clamped so objects cannot tunnel', () => {
  const s = createState(1);
  step(s, 10, idle);
  assert.ok(s.time <= 0.05 + 1e-9);
});

test('same seed + same inputs = identical game (replayable)', () => {
  const run = () => {
    const s = createState(123);
    for (let i = 0; i < 300; i++) step(s, 1 / 60, { x: Math.sin(i / 20), y: 0 });
    return { score: s.score, lives: s.lives, rocks: s.rocks.length, x: s.player.x };
  };
  assert.deepEqual(run(), run());
});
