import test from 'node:test';
import assert from 'node:assert/strict';
import { Surface } from '../src/engine.js';
import { sheetDepth } from '../src/laws.js';

const near = (got, want, part, what) => assert.ok(Math.abs(got / want - 1) < part, `${what}: ${got}, expected ${want}`);

test('steady rain on a paved slope gives the depth of the kinematic wave, and in the right time', () => {
  const nx = 100, dx = 1, slope = 0.01, n = 0.011, rain = 60 / 3.6e6;
  const s = new Surface({ nx, nz: 1, dx, dz: 1, bed: Float64Array.from({ length: nx }, (_, i) => slope * (nx - i - 0.5) * dx), n: new Float64Array(nx).fill(n), open: [false, true], endSlope: slope });
  const arrive = ((n * nx * dx) / Math.sqrt(slope)) ** 0.6 / rain ** 0.4; // theory: the time until the whole slope runs steadily
  let t = 0, early = 0;
  const go = (until) => { while (t < until) { for (let i = 0; i < nx; i++) s.h[i] += rain * 0.2; s.step(0.2); t += 0.2; } };
  go(arrive * 0.5); early = s.h[nx - 1];
  near(early, rain * t, 0.01, 'before the wave arrives the depth is simply the rain so far');
  go(arrive * 3);
  let worst = 0;
  for (let i = 9; i < nx; i++) worst = Math.max(worst, Math.abs(s.h[i] / sheetDepth((i + 1) * dx, rain, slope, n) - 1));
  console.log(`  depth at the end ${(s.h[nx - 1] * 1000).toFixed(3)} mm, exact ${(sheetDepth(nx * dx, rain, slope, n) * 1000).toFixed(3)} mm, largest difference ${(worst * 100).toFixed(2)}%`);
  assert.ok(worst < 0.02);
});

test('still water on uneven ground stays still', () => {
  const nx = 20, nz = 6, bed = Float64Array.from({ length: nx * nz }, (_, c) => 0.1 * Math.sin(c * 1.7));
  const s = new Surface({ nx, nz, dx: 2, dz: 2, bed, n: new Float64Array(nx * nz).fill(0.011) });
  for (let c = 0; c < nx * nz; c++) s.h[c] = 0.3 - bed[c];
  for (let k = 0; k < 2000; k++) s.step(0.3);
  for (let c = 0; c < nx * nz; c++) assert.ok(Math.abs(s.h[c] + bed[c] - 0.3) < 1e-9);
});
