import test from 'node:test';
import assert from 'node:assert/strict';
import { circle, pipeFlow, soak, soakTime } from '../src/laws.js';
import { SOIL } from '../src/street.js';

const near = (got, want, part, what) => assert.ok(Math.abs(got / want - 1) < part, `${what}: ${got}, expected ${want}`);

test('a round pipe carries most when it is 94% full, 1.076 times as much as when it is full', () => {
  let best = 0, at = 0;
  for (let y = 0.5; y < 1; y += 0.0005) { const q = pipeFlow(y, 1, 0.01, 0.013); if (q > best) { best = q; at = y; } }
  near(at, 0.938, 0.002, 'depth of the largest flow');
  near(best / pipeFlow(1, 1, 0.01, 0.013), 1.076, 0.001, 'largest flow against full flow');
  near(pipeFlow(0.5, 1, 0.01, 0.013) / pipeFlow(1, 1, 0.01, 0.013), 0.5, 1e-9, 'half full, half the flow');
  near(circle(1, 1).area, Math.PI / 4, 1e-12, 'full area');
});

test('soaking in, step by step, follows the exact solution of Green and Ampt', () => {
  const h = 0.1, dt = 0.5; let F = 0, t = 0;
  for (const until of [0.02, 0.05, 0.1, 0.15]) {
    while (F < until) { F += soak(F, h, dt, SOIL); t += dt; }
    const exact = soakTime(F, h, SOIL);
    console.log(`  ${(F * 1000).toFixed(1)} mm soaked in after ${(t / 60).toFixed(2)} min, exact ${(exact / 60).toFixed(2)} min`);
    near(t, exact, 0.01, `time to take in ${F} m`);
  }
});
