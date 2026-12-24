import test from 'node:test';
import assert from 'node:assert/strict';
import { Street } from '../src/engine.js';
import { pipeFlow } from '../src/laws.js';
import { PIPE, PIECES, STORM, DOOR, ROOF_HOLDS } from '../src/street.js';

const full = pipeFlow(PIPE.D, PIPE.D, PIPE.S, PIPE.n);
/** The storm of the page on a street with these planted places. */
function storm(places) {
  const s = new Street(); let door = 0, deep = 0, held; for (const k of places) s.plant(k, true);
  for (let m = 0; m < STORM.minutes + 8; m++) { s.rain = m < STORM.minutes ? STORM.rain / 3.6e6 : 0; s.step(60); door = Math.max(door, s.atDoor()); deep = Math.max(deep, s.deepest()); if (m === STORM.minutes - 1) { const b = s.balance(); held = b.beds + b.soil + b.sunk + b.roofs; } }
  return { door: door * 100, deep: deep * 100, held };
}

test('no water is lost or made, also when the rain and the ground change', () => {
  const s = new Street(), change = [[60, [], []], [100, [0, 3, 11], []], [30, [16, 21], [0]], [0, [], [21]], [120, [4, 5, 20], [3]], [0, [], [11, 16]]];
  for (const [mm, on, off] of change) { s.rain = mm / 3.6e6; for (const k of on) s.plant(k, true); for (const k of off) s.plant(k, false); s.step(900); }
  const b = s.balance(); console.log(`  ${b.rain.toFixed(1)} m³ of rain, ${b.error.toExponential(1)} m³ missing`);
  assert.ok(b.rain > 160 && Math.abs(b.error) < 1e-9 * b.rain);
});

test('in a steady light rain the pipe carries away exactly what falls', () => {
  const s = new Street(); s.rain = 20 / 3.6e6; s.step(2 * 3600); const before = s.pipe.out; s.step(600);
  const rate = (s.pipe.out - before) / 600; assert.ok(Math.abs(rate / (s.rain * s.wide) - 1) < 0.001, `${rate} against ${s.rain * s.wide}`);
});

test('the street floods once the rain is more than the full pipe can carry, and not before', () => {
  const limit = (full / new Street().wide) * 3.6e6, grow = [];
  for (const mm of [limit * 0.85, limit * 1.25]) { const s = new Street(); s.rain = mm / 3.6e6; s.step(2400); const a = s.balance().street; s.step(2400); grow.push(s.balance().street / a); }
  console.log(`  the full pipe carries ${(full * 1000).toFixed(1)} l/s, that is ${limit.toFixed(1)} mm of rain an hour`);
  assert.ok(grow[0] < 1.02, `below the limit the water stays the same: ${grow[0]}`); assert.ok(grow[1] > 1.3, `above it the water goes on rising: ${grow[1]}`);
});

test('water does not jump up and down on the smooth street', () => {
  const s = new Street(); s.rain = STORM.rain / 3.6e6; let last = 0, most = 0; for (let t = 0; t < 1800; t += 2) { s.step(2); const d = s.deepest(); most = Math.max(most, Math.abs(d - last)); last = d; }
  assert.ok(most < 0.02, `largest jump in 2 seconds: ${most}`);
});

test('a green roof keeps the first 30 mm and lets the rest run', () => {
  const s = new Street(), k = PIECES.findIndex((p) => p.house?.cafe), r = s.roofs.find((q) => q.piece === k); s.plant(k, true); s.rain = 60 / 3.6e6; s.step(20 * 60);
  assert.ok(Math.abs(r.held / r.area - 0.02) < 1e-6); s.step(20 * 60); assert.ok(Math.abs(r.held / r.area - ROOF_HOLDS) < 1e-9);
});

test('the storm of the page on six streets', () => { // the table on the page: cm at the door, m³ held back
  const known = [['no place', [], 11, 0], ['five around the café', [3, 4, 10, 11, 12], 3.8, 56], ['five at the two ends', [0, 7, 8, 9, 15], 7.2, 18], ['three roofs and two beds', [3, 11, 20, 21, 22], 6.1, 36], ['four near the café', [2, 3, 4, 5], 4.2, 40], ['all 23 places', PIECES.map((_, k) => k), 0.2, 84]];
  for (const [name, places, door, held] of known) { const r = storm(places); console.log(`  ${name}: ${r.door.toFixed(1)} cm at the door, ${r.held.toFixed(0)} m³ held back, deepest ${r.deep.toFixed(0)} cm`); assert.ok(Math.abs(r.door - door) < 0.1, name); assert.ok(Math.abs(r.held - held) < 1, name); }
});

test('the game can be won with four places, but not with the three that come closest', () => {
  assert.ok(storm([2, 3, 4, 10]).door < DOOR.step * 100); const three = storm([2, 3, 4]).door; assert.ok(three > DOOR.step * 100 && three < 6.1, `${three}`);
});
