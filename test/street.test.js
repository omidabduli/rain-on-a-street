import test from 'node:test';
import assert from 'node:assert/strict';
import { Street } from '../src/engine.js';
import { pipeFlow } from '../src/laws.js';
import { PIPE, LONG, WIDE, ROOFS, COLS } from '../src/street.js';

const area = LONG * (WIDE + 2 * ROOFS), full = pipeFlow(PIPE.D, PIPE.D, PIPE.S, PIPE.n);
const rows = (street, list) => { for (const r of list) for (let c = 0; c < COLS; c++) street.plant(r * COLS + c, true); };

test('no water is lost or made, also when the rain and the ground change', () => {
  const s = new Street();
  for (const [mm, change] of [[60, []], [100, [0]], [30, [2]], [0, []], [80, [1]], [0, []]]) { s.rain = mm / 3.6e6; rows(s, change); s.step(1200); }
  for (let k = 0; k < 8; k++) s.plant(k, false);
  s.step(1200);
  const b = s.balance();
  console.log(`  ${b.rain.toFixed(1)} m³ of rain, ${b.error.toExponential(1)} m³ missing`);
  assert.ok(b.rain > 700 && Math.abs(b.error) < 1e-9 * b.rain);
});

test('in a steady light rain the pipe carries away exactly what falls', () => {
  const s = new Street(); s.rain = 20 / 3.6e6; s.step(3 * 3600);
  const leaving = s.pipe.out + s.surface.left; s.step(600);
  const rate = (s.pipe.out + s.surface.left - leaving) / 600;
  assert.ok(Math.abs(rate / (s.rain * area) - 1) < 0.001, `${rate} against ${s.rain * area}`);
});

test('the street floods once the rain is more than the full pipe can carry, and not before', () => {
  const limit = (full / area) * 3.6e6, high = [];
  for (const mm of [limit * 0.85, limit * 1.25]) { const s = new Street(); s.rain = mm / 3.6e6; s.step(3600); const a = s.balance().street; s.step(3600); high.push(s.balance().street / a); }
  console.log(`  the full pipe can carry ${limit.toFixed(1)} mm of rain an hour`);
  assert.ok(high[0] < 1.01, 'below the limit the water stays the same'); assert.ok(high[1] > 1.3, 'above it the water goes on rising');
});

test('one hour of 60 mm: paved, with one side planted, with both sides planted', () => {
  const known = [[26, 0, 0], [11, 187, 59], [6, 245, 104]]; // the table on the page: cm on the street, m³ in the beds, m³ soaked in
  [[], [0], [0, 2]].forEach((list, k) => {
    const s = new Street(); rows(s, list); s.rain = 60 / 3.6e6; s.step(3600);
    const b = s.balance(), got = [s.deepest() * 100, b.beds, b.soil + b.sunk];
    console.log(`  ${['all asphalt', 'one side', 'both sides'][k]}: ${got[0].toFixed(1)} cm on the street, ${got[1].toFixed(0)} m³ in the beds, ${got[2].toFixed(0)} m³ soaked in`);
    got.forEach((v, i) => assert.ok(Math.abs(v - known[k][i]) < 1, `${v} against ${known[k][i]}`));
  });
});
