import test from 'node:test';
import assert from 'node:assert/strict';
import { Pipe } from '../src/engine.js';
import { G, circle, pipeFlow } from '../src/laws.js';
import { PIPE } from '../src/street.js';

const near = (got, want, part, what) => assert.ok(Math.abs(got / want - 1) < part, `${what}: ${got}, expected ${want}`);
const { D, S, n, slot } = PIPE, dx = 3.125;
const make = (cells, more = {}) => new Pipe({ cells, dx, D, S, n, slot, invert: Float64Array.from({ length: cells }, (_, i) => -S * (i + 0.5) * dx), ...more });

test('steady flow in the pipe settles at the depth of Manning', () => {
  for (const y of [0.25, 0.5, 0.75]) {
    const p = make(48), inflow = new Float64Array(48); inflow[0] = pipeFlow(y * D, D, S, n);
    for (let t = 0; t < 4 * 3600; t += p.maxStep) p.step(p.maxStep, inflow);
    const got = (p.level[24] - p.bed[24]) / D;
    console.log(`  ${(inflow[0] * 1000).toFixed(1)} l/s: filled to ${got.toFixed(4)} of the height, Manning ${y}`);
    near(got, y, 0.005, 'depth');
  }
});

test('under pressure the pressure line falls as steeply as Manning says', () => {
  const p = make(48), inflow = new Float64Array(48), full = pipeFlow(D, D, S, n);
  inflow[0] = 1.5 * full;
  // hold the pressure at the end 1 m above the crown, so that the whole pipe is full
  p.A.fill(p.full); p.shafts[47] = 1e6; p.A[47] = p.full + (1e6 / dx) * 1; p.levels();
  for (let t = 0; t < 1800; t += p.maxStep) { inflow[47] = -p.Q[47] + p.Q[48]; p.step(p.maxStep, inflow); }
  const slope = (p.level[5] - p.level[40]) / (35 * dx);
  console.log(`  slope of the pressure line ${slope.toFixed(6)}, Manning ${(1.5 ** 2 * S).toFixed(6)}`);
  near(slope, 1.5 ** 2 * S, 0.005, 'slope');
});

test('a small wave runs through the pipe at the speed of theory, part full and under pressure', () => {
  for (const [name, depth] of [['half full', 0.5 * D], ['under pressure', D + 0.5]]) {
    const cells = 400, p = new Pipe({ cells, dx: 1, D, S: 0, n: 1e-5, slot, invert: new Float64Array(cells), end: 'closed' });
    const c = circle(Math.min(depth, D), D), width = depth > D ? slot * D : c.width, area = depth > D ? c.area + width * (depth - D) : c.area;
    const theory = Math.sqrt((G * c.area) / width);
    p.A.fill(area); for (let i = 0; i < cells; i++) p.A[i] += width * 0.002 * Math.exp(-(((i - 200) / 8) ** 2)); p.levels();
    const run = 120 / theory; let t = 0; const dt = Math.min(p.maxStep, run / 200);
    while (t < run) { p.step(dt); t += dt; }
    let top = 210; for (let i = 210; i < cells; i++) if (p.level[i] > p.level[top]) top = i;
    const [a, b, d] = [p.level[top - 1], p.level[top], p.level[top + 1]], speed = (top + (0.5 * (a - d)) / (a - 2 * b + d) - 200) / t;
    console.log(`  ${name}: ${speed.toFixed(2)} m/s, theory ${theory.toFixed(2)} m/s`);
    near(speed, theory, 0.02, 'wave speed');
  }
});
