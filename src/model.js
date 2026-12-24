// The street block as one 3D model: ground, houses, café, cars, lamps, trees and beds. Everything here is decoration
// around the simulated ground in street.js. Metres, true to scale. Only the sewer pipe in the cut is drawn larger.
import { LONG, WIDE, ROAD, KERB, FRONT, HOUSES, PARK, DOOR, DRAINS, PIECES, HOLLOW, ground } from './street.js?v=202612242301';

export const STRIDE = 17; // numbers per corner: place 3, normal 3, colour 3, across and up 2, kind, seed, foot 3, piece
export const DEEP = 3.3;  // thickness of the block, m
// What a surface is made of. The shader in scene.js paints each kind.
export const K = { street: 0, pane: 1, plain: 2, leaf: 3, lamp: 4, tiles: 5, cut: 6, sign: 7, grass: 8, stripes: 9, gloss: 10, plaster: 11, brick: 12, gravel: 13, blade: 14 };

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const shade = (c, k) => c.map((v) => v * k);
const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const LAMPS = [[6, 4.7, 12.9], [21.5, 4.7, 12.9], [38.5, 4.7, 12.9], [54, 4.7, 12.9]];

export function model() {
  const out = [], roll = dice(11), pick = (l) => l[Math.floor(roll() * l.length)], span = (a, b) => a + (b - a) * roll();
  const SLIDE = [0, 99, 0]; // this foot means: move up or down as a whole
  let foot = [0, 0, 0], piece = 0; // corners made inside grow() rise with the planting of a piece, those inside go() leave with it
  const grow = (k, at, make) => { foot = at; piece = k + 1; make(); piece = 0; foot = [0, 0, 0]; };
  const go = (k, at, make) => { foot = at; piece = -k - 1; make(); piece = 0; foot = [0, 0, 0]; };
  const corner = (p, n, c, uv, kind, seed) => out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], uv[0], uv[1], kind, seed, foot[0], foot[1], foot[2], piece);
  const tri = (a, b, c, color, kind = K.plain, seed = 0, uv = [[0, 0], [1, 0], [1, 1]], normals) => { const n = normals ?? Array(3).fill(unit(cross(minus(b, a), minus(c, a)))); corner(a, n[0], color, uv[0], kind, seed); corner(b, n[1], color, uv[1], kind, seed); corner(c, n[2], color, uv[2], kind, seed); };
  const quad = (a, b, c, d, color, kind, seed, w = 1, h = 1, normals) => { tri(a, b, c, color, kind, seed, [[0, 0], [w, 0], [w, h]], normals && [normals[0], normals[1], normals[2]]); tri(a, c, d, color, kind, seed, [[0, 0], [w, h], [0, h]], normals && [normals[0], normals[2], normals[3]]); };
  const box = (x0, x1, y0, y1, z0, z1, color, kind = K.plain, seed = 0) => {
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], color, kind, seed, x1 - x0, y1 - y0); quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, kind, seed, x1 - x0, y1 - y0);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, kind, seed, z1 - z0, y1 - y0); quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], color, kind, seed, z1 - z0, y1 - y0);
    quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], color, kind, seed, x1 - x0, z1 - z0);
  };
  const lathe = (x, y, z, rings, sides, color, kind = K.plain, seed = 0) => { // rings: [radius, height]
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < sides; i++) {
      const [r0, y0] = rings[r], [r1, y1] = rings[r + 1], a = (i / sides) * 2 * Math.PI, b = ((i + 1) / sides) * 2 * Math.PI, at = (R, Y, t) => [x + R * Math.cos(t), y + Y, z + R * Math.sin(t)];
      const l = Math.max(1e-4, Math.hypot(y1 - y0, r0 - r1)), lean = (r0 - r1) / l, up = (y1 - y0) / l, n = (t) => [Math.cos(t) * up, lean, Math.sin(t) * up];
      quad(at(r0, y0, a), at(r0, y0, b), at(r1, y1, b), at(r1, y1, a), color, kind, seed, 1, 1, [n(a), n(b), n(b), n(a)]);
    }
  };
  const rod = (a, b, r, color, kind) => { const d = unit(minus(b, a)), s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s), at = (p, k, q = r) => { const w = (k / 6) * 2 * Math.PI, c = Math.cos(w), e = Math.sin(w), n = s.map((v, i) => v * c + t[i] * e); return [p.map((v, i) => v + n[i] * q), n]; }; for (let k = 0; k < 6; k++) { const [A, n] = at(a, k), [B, m] = at(a, k + 1), [C] = at(b, k + 1, r * 0.6), [D] = at(b, k, r * 0.6); quad(A, B, C, D, color, kind, 0, 1, 1, [n, m, m, n]); } };

  const greens = ['#6f9440', '#7da04a', '#5d8a43', '#88a552'].map(hex), bark = hex('#5b4a3c');

  // ---------- the ground ----------
  const sheet = (x0, x1, z0, z1, sx, sz, kind, lift = 0, color = [1, 1, 1], seed = 0) => {
    for (let i = 0; i < sx; i++) for (let j = 0; j < sz; j++) {
      const X = [x0 + ((x1 - x0) * i) / sx, x0 + ((x1 - x0) * (i + 1)) / sx], Z = [z0 + ((z1 - z0) * j) / sz, z0 + ((z1 - z0) * (j + 1)) / sz], e = 1e-4, at = (x, z) => [x, ground(x, Math.min(z1 - e, Math.max(z0 + e, z))) + lift, z], P = [at(X[0], Z[0]), at(X[1], Z[0]), at(X[1], Z[1]), at(X[0], Z[1])];
      quad(...P, color, kind, seed);
    }
  };
  const middle = (ROAD[0] + ROAD[1]) / 2;
  sheet(0, LONG, ROAD[0], middle, 64, 1, K.street); sheet(0, LONG, middle, ROAD[1], 64, 1, K.street); // the road
  for (const [a, b] of [[0, PARK.x0], [PARK.x0, PARK.x1], [PARK.x1, LONG]]) sheet(a, b, KERB, a === PARK.x0 ? FRONT : FRONT + 0.4, Math.round(b - a), 1, K.street); // the pavement
  for (let x = 0; x < LONG; x += 1) { const y = ground(x + 0.5, KERB + 0.01), low = ground(x + 0.5, KERB - 0.01); box(x + 0.012, x + 0.988, low - 0.4, y + 0.012, KERB - 0.16, KERB + 0.02, shade(hex('#a7a49d'), span(0.86, 1.05)), K.plain); }

  PIECES.forEach((p, k) => {
    if (p.kind === 'roof') return;
    const n = Math.round(p.x1 - p.x0), i = 0.16, y = (x, z) => ground(x, Math.min(p.z1 - 0.01, Math.max(p.z0 + 0.01, z)));
    go(k, SLIDE, () => sheet(p.x0, p.x1, p.z0, p.z1, n, 1, K.street)); // the asphalt lid sinks away when the piece is planted
    const zTop = p.side === 'houses' ? p.z1 - i : p.z1;
    { // the bed below it: a stone edge, short walls and the sunken ground
      const stone = hex('#b9b2a5'), rim = 0.035;
      const edge = (x0, x1, z0, z1) => { for (let s = 0, m = Math.max(1, Math.round((x1 - x0) / 1)); s < m; s++) { const a = x0 + ((x1 - x0) * s) / m, b = x0 + ((x1 - x0) * (s + 1)) / m; for (let t = 0, q = Math.max(1, Math.round((z1 - z0) / 1)); t < q; t++) { const c = z0 + ((z1 - z0) * t) / q, d = z0 + ((z1 - z0) * (t + 1)) / q, h = y((a + b) / 2, (c + d) / 2); box(a + 0.008, b - 0.008, h - HOLLOW - 0.1, h + rim, c + 0.008, d - 0.008, shade(stone, span(0.85, 1.05))); } } };
      grow(k, SLIDE, () => { edge(p.x0, p.x1, p.z0 + 0.01, p.z0 + i); edge(p.x0, p.x1, zTop - i, zTop); edge(p.x0, p.x0 + i, p.z0 + i, zTop - i); edge(p.x1 - i, p.x1, p.z0 + i, zTop - i); });
      grow(k, SLIDE, () => sheet(p.x0 + i, p.x1 - i, p.z0 + i, zTop - i, n * 2, 3, K.grass, -HOLLOW));
    }
    plants(k, p, (x, z) => y(x, z) - HOLLOW);
  });

  // ---------- plants ----------
  function leaves(x, y, z, r, count, color, size, seed) { // a cloud of leaves with soft, round shading
    for (let c = 0; c < count; c++) {
      const u = span(-0.75, 1), t = roll() * 6.283, q = Math.sqrt(1 - u * u), n = [q * Math.cos(t), u, q * Math.sin(t)], R = r * span(0.72, 1.04), P = [x + n[0] * R, y + n[1] * R * 0.84, z + n[2] * R];
      const a = unit([roll() - 0.5, roll() - 0.5, roll() - 0.5]), b = unit(cross(a, n)), d = unit(cross(n, b)), s = size * span(0.7, 1.3), tilt = span(-0.5, 0.5), e = b.map((v, i) => (v + n[i] * tilt) * s), f = d.map((v) => v * s);
      const at = (i, j) => P.map((v, m) => v + e[m] * i + f[m] * j), col = shade(color, span(0.72, 1.28) * (0.72 + 0.34 * u)), nn = Array(4).fill(unit([n[0], n[1] + 0.35, n[2]]));
      quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), col, K.leaf, seed + roll(), 1, 1, nn);
    }
  }
  function tree(x, y, z, high, r) {
    const color = pick(greens), lean = [span(-0.2, 0.2), span(-0.15, 0.15)], top = [x + lean[0], y + high - r * 1.1, z + lean[1]];
    rod([x, y - 0.1, z], top, 0.11 + high * 0.012, bark);
    const puffs = [[0, 0.15, 0, 1]]; for (let i = 0; i < 5; i++) { const t = (i / 5) * 6.283 + roll(); puffs.push([Math.cos(t) * 0.62, span(-0.32, 0.12), Math.sin(t) * 0.55, span(0.55, 0.72)]); }
    puffs.push([span(-0.2, 0.2), 0.72, 0, 0.62]);
    for (const [a, b, c, q] of puffs) { rod([top[0], top[1] - r * 0.5, top[2]], [top[0] + a * r, top[1] + b * r, top[2] + c * r], 0.045, bark); leaves(top[0] + a * r, top[1] + b * r + r * 0.1, top[2] + c * r, r * q * 0.72, Math.round(150 * q), color, 0.17, 0.3); }
  }
  function blades(x, y, z, high, count, color, wide = 0.02, spread = 0.12) { for (let i = 0; i < count; i++) { const t = roll() * 6.283, h = high * span(0.6, 1.15), a = [x + span(-spread, spread), y, z + span(-spread, spread)], d = [Math.cos(t) * h * span(0.1, 0.55), Math.sin(t) * h * span(0.1, 0.55)], s = [-Math.sin(t) * wide, Math.cos(t) * wide], m = [a[0] + d[0] * 0.4, y + h * 0.7, a[2] + d[1] * 0.4], e = [a[0] + d[0], y + h, a[2] + d[1]], n = Array(4).fill(unit([d[0], 1.1, d[1]])), c = shade(color, span(0.75, 1.3));
    quad([a[0] - s[0], y, a[2] - s[1]], [a[0] + s[0], y, a[2] + s[1]], [m[0] + s[0], m[1], m[2] + s[1]], [m[0] - s[0], m[1], m[2] - s[1]], shade(c, 0.7), K.blade, 0, 1, 1, n); tri([m[0] - s[0], m[1], m[2] - s[1]], [m[0] + s[0], m[1], m[2] + s[1]], e, c, K.blade, 0, [[0, 1], [1, 1], [0.5, 2]], n.slice(1)); } }
  function flower(x, y, z, high, color) { blades(x, y, z, high * 0.7, 3, hex('#7c9a4a'), 0.018, 0.05); rod([x, y, z], [x, y + high, z], 0.009, hex('#7c9a4a')); for (let i = 0; i < 5; i++) { const t = (i / 5) * 6.283, a = [x, y + high, z], b = [x + Math.cos(t) * 0.075, y + high + 0.03, z + Math.sin(t) * 0.075], c = [x + Math.cos(t + 0.9) * 0.075, y + high + 0.03, z + Math.sin(t + 0.9) * 0.075]; tri(a, b, c, color, K.blade, 0, undefined, Array(3).fill([0, 1, 0])); } }
  function plants(k, p, low) {
    const inX = () => span(p.x0 + 0.4, p.x1 - 0.4), inZ = () => span(p.z0 + 0.4, p.z1 - 0.45), at = (x, z, make) => grow(k, [x, low(x, z), z], () => make(x, low(x, z), z)), petals = ['#d8567f', '#e9b94a', '#8a78c8', '#f2efe6', '#e07a4a'].map(hex);
    if (p.kind === 'park') { at((p.x0 + p.x1) / 2 + span(-0.8, 0.8), (p.z0 + p.z1) / 2 + span(-0.5, 0.9), (x, y, z) => tree(x, y, z, span(4.8, 5.8), span(1.8, 2.1))); }
    else if (p.side === 'houses') for (const x of k === 11 ? [25.6] : [p.x0 + 2, p.x0 + 6]) at(x + span(-0.3, 0.3), 10.5, (a, y, z) => tree(a, y, z, span(4, 4.9), span(1.25, 1.5)));
    else at(p.x0 + (k % 2 ? 1.6 : 6.4), 1.5, (x, y, z) => tree(x, y, z, 2.9, 0.95));
    for (let i = 0; i < 4; i++) at(inX(), inZ(), (x, y, z) => { const r = span(0.28, 0.46); leaves(x, y + r * 0.6, z, r, 60, pick(greens), 0.085, 0.6); });
    const area = (p.x1 - p.x0) * (p.z1 - p.z0);
    for (let i = 0; i < area * 3.4; i++) at(inX(), inZ(), (x, y, z) => blades(x, y, z, span(0.3, 0.8), 7, pick(['#8fae52', '#a9b862', '#6f9a4b'].map(hex))));
    const tint = pick(petals); for (let i = 0; i < area * 2.2; i++) at(inX(), inZ(), (x, y, z) => flower(x, y, z, span(0.35, 0.62), roll() < 0.7 ? tint : pick(petals)));
  }

  // ---------- houses ----------
  const looks = [ // wall, trim, roof, kind of ground floor
    { wall: '#d9b98a', trim: '#f1e8d8', roof: '#8d4a38', shut: '#5b7568' }, { wall: '#a9564a', trim: '#e9dcc8', roof: '#6d6a66', brick: true }, { wall: '#8fa9a6', trim: '#f3ece0', roof: '#5a5f69', shut: '#e6dcc9' },
    { wall: '#efe3cc', trim: '#fbf6ec', roof: '#7a7770' }, { wall: '#c98a6b', trim: '#f4e9da', roof: '#7f4637', shut: '#4d5f63' }, { wall: '#c7c3b4', trim: '#f4efe3', roof: '#74726c' },
  ];
  /** A wall with real window openings. at(u, v, d): u along, v up, d out of the wall. holes: [u0, u1, v0, v1, make]. */
  function wall(at, w, h, holes, color, kind, seed) {
    const us = [...new Set([0, w, ...holes.flatMap((q) => [q[0], q[1]])])].sort((a, b) => a - b), vs = [...new Set([-0.6, h, ...holes.flatMap((q) => [q[2], q[3]])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const [a, b, c, d] = [us[i], us[i + 1], vs[j], vs[j + 1]]; if (holes.some((q) => a >= q[0] - 1e-6 && b <= q[1] + 1e-6 && c >= q[2] - 1e-6 && d <= q[3] + 1e-6)) continue;
      const P = [at(a, c, 0), at(b, c, 0), at(b, d, 0), at(a, d, 0)], T = [[a, c], [b, c], [b, d], [a, d]]; tri(P[0], P[1], P[2], color, kind, seed, [T[0], T[1], T[2]]); tri(P[0], P[2], P[3], color, kind, seed, [T[0], T[2], T[3]]);
    }
  }
  const slab = (at, u0, u1, v0, v1, d0, d1, color, kind = K.plain, seed = 0) => { // a box on a wall
    const p = (u, v, d) => at(u, v, d), w = u1 - u0, h = v1 - v0; quad(p(u0, v0, d1), p(u1, v0, d1), p(u1, v1, d1), p(u0, v1, d1), color, kind, seed, w, h); quad(p(u0, v1, d0), p(u1, v1, d0), p(u1, v1, d1), p(u0, v1, d1), color, kind, seed, w, d1 - d0); quad(p(u0, v0, d0), p(u1, v0, d0), p(u1, v0, d1), p(u0, v0, d1), color, kind, seed, w, d1 - d0);
    quad(p(u0, v0, d0), p(u0, v1, d0), p(u0, v1, d1), p(u0, v0, d1), color, kind, seed); quad(p(u1, v0, d0), p(u1, v1, d0), p(u1, v1, d1), p(u1, v0, d1), color, kind, seed);
  };
  function opening(at, [u0, u1, v0, v1], trim, seed, bars = [1, 1], deep = 0.17) {
    const j = shade(trim, 0.8), f = 0.055; // reveal, frame, glass
    quad(at(u0, v0, 0), at(u0, v0, -deep), at(u0, v1, -deep), at(u0, v1, 0), j); quad(at(u1, v0, 0), at(u1, v0, -deep), at(u1, v1, -deep), at(u1, v1, 0), j); quad(at(u0, v1, 0), at(u1, v1, 0), at(u1, v1, -deep), at(u0, v1, -deep), shade(j, 0.7)); quad(at(u0, v0, 0), at(u1, v0, 0), at(u1, v0, -deep), at(u0, v0, -deep), trim);
    quad(at(u0, v0, -deep), at(u1, v0, -deep), at(u1, v1, -deep), at(u0, v1, -deep), [1, 1, 1], K.pane, seed);
    const bar = (a, b, c, d) => slab(at, a, b, c, d, -deep, -deep + 0.05, trim); bar(u0, u0 + f, v0, v1); bar(u1 - f, u1, v0, v1); bar(u0, u1, v1 - f, v1); bar(u0, u1, v0, v0 + f);
    for (let i = 1; i <= bars[0]; i++) { const u = u0 + ((u1 - u0) * i) / (bars[0] + 1); bar(u - 0.02, u + 0.02, v0, v1); } for (let i = 1; i <= bars[1]; i++) { const v = v0 + ((v1 - v0) * (bars[1] === 1 ? 0.64 : i / (bars[1] + 1))); bar(u0, u1, v - 0.02, v + 0.02); }
  }
  HOUSES.forEach((h, k) => {
    const L = looks[k], wallC = hex(L.wall), trim = hex(L.trim), roofC = hex(L.roof), w = h.x1 - h.x0, mid = (h.x0 + h.x1) / 2, y0 = ground(h.cafe ? DOOR.x : mid, FRONT - 0.01), kind = L.brick ? K.brick : K.plaster, H = h.high, seed = k * 0.137;
    const front = (u, v, d) => [h.x0 + u, y0 + v, FRONT - d], left = (u, v, d) => [h.x0 - d, y0 + v, FRONT + u], right = (u, v, d) => [h.x1 + d, y0 + v, FRONT + u], holes = [], first = 3.35, floors = Math.floor((H - first + 0.2) / 2.9), bays = Math.round(w / 2.25);
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) { const c = ((b + 0.5) * w) / bays, v = first + 0.62 + f * 2.85, q = [c - 0.52, c + 0.52, v, v + 1.55]; holes.push(q); const s = seed + f * 0.31 + b * 0.071;
      opening(front, q, trim, s); slab(front, q[0] - 0.12, q[1] + 0.12, v - 0.1, v, 0, 0.14, trim); slab(front, q[0] - 0.08, q[1] + 0.08, q[3], q[3] + 0.13, 0, 0.05, trim);
      if (L.shut) for (const e of [-1, 1]) { const u = e < 0 ? q[0] - 0.5 : q[1] + 0.04; slab(front, u, u + 0.46, v - 0.02, q[3] + 0.02, 0.02, 0.07, hex(L.shut), K.stripes, 9); }
      if (roll() < 0.4) { slab(front, q[0] - 0.02, q[1] + 0.02, v, v + 0.17, 0.02, 0.2, hex('#7a4a35')); for (let i = 0; i < 7; i++) leaves(h.x0 + q[0] + 0.08 + i * 0.15, y0 + v + 0.23, FRONT - 0.13, 0.11, 12, i % 2 ? hex('#5d8a43') : pick(['#d8567f', '#e07a4a', '#e9b94a'].map(hex)), 0.05, 0.6); }
    }
    if (h.cafe) cafe(front, w, holes, trim);
    else {
      const d = k === 5 ? 1.6 : w / 2, shop = k === 1 || k === 4;
      const door = [d - 0.55, d + 0.55, 0.08, 2.5]; holes.push(door); opening(front, door, trim, 0.95, [0, 0]); slab(front, door[0] + 0.06, door[1] - 0.06, 0.08, 1.95, -0.16, -0.1, hex(['#3f5a52', '#33414f', '#8a3f33', '#fff', '#41574b', '#6b4b36'][k])); slab(front, door[0] - 0.15, door[1] + 0.15, -0.2, 0.08, 0, 0.35, hex('#b3aea3')); slab(front, door[0] - 0.12, door[1] + 0.12, 2.5, 2.66, 0, 0.09, trim);
      const sides = [[0.55, d - 1.05], [d + 1.05, w - 0.55]].filter(([a, b]) => b - a > 1);
      for (const [a, b] of sides) if (shop) { const q = [a, b, 0.6, 2.6]; holes.push(q); opening(front, q, trim, 0.92 + k * 0.001, [2, 0]); slab(front, a - 0.1, b + 0.1, 2.62, 2.95, 0, 0.12, hex(k === 1 ? '#2f4a45' : '#5b3a4a')); }
        else for (let c = 0, n = Math.max(1, Math.round((b - a) / 2.2)); c < n; c++) { const m = a + ((c + 0.5) * (b - a)) / n, q = [m - 0.5, m + 0.5, 1, 2.6]; holes.push(q); opening(front, q, trim, seed + 0.5 + c * 0.13 + a * 0.01); slab(front, q[0] - 0.1, q[1] + 0.1, 0.9, 1, 0, 0.13, trim); }
    }
    slab(front, 0, w, first - 0.12, first + 0.06, 0, 0.09, trim); if (!h.cafe) { const at = holes.filter((q) => q[2] < 0.5).flatMap((q) => [q[0] - 0.15, q[1] + 0.15]).sort((a, b) => a - b); for (const [a, b] of [[0, at[0]], [at[1], w]]) slab(front, a, b, -0.6, 0.45, 0, 0.05, shade(wallC, 0.55), K.plaster, seed); }
    wall(front, w, H, holes, wallC, kind, seed);
    const D = WIDE - FRONT, sideHoles = [];
    if (k === 4 || k === 5) for (const f of [0, 1]) for (const u of [3, 8]) sideHoles.push([u, u + 0.9, 3.9 + f * 2.85, 5.3 + f * 2.85]);
    const flank = k === 5 ? left : right; for (const q of sideHoles) { opening(flank, q, trim, seed + q[0] * 0.07 + q[2] * 0.03); slab(flank, q[0] - 0.1, q[1] + 0.1, q[2] - 0.1, q[2], 0, 0.12, trim); }
    wall(left, D, H, flank === left ? sideHoles : [], shade(wallC, 0.93), kind, seed + 0.5); wall(right, D, H, flank === right ? sideHoles : [], shade(wallC, 0.93), kind, seed + 0.6);
    quad([h.x0, y0, WIDE], [h.x1, y0, WIDE], [h.x1, y0 + H, WIDE], [h.x0, y0 + H, WIDE], wallC, kind, seed, w, H);
    for (const x of [h.x0 + 0.16, h.x1 - 0.16]) { rod([x, y0 + 0.15, FRONT - 0.09], [x, y0 + H - 0.05, FRONT - 0.09], 0.05, hex('#8b8f90'), K.gloss); rod([x, y0 + 0.15, FRONT - 0.09], [x, y0 + 0.05, FRONT - 0.3], 0.05, hex('#8b8f90'), K.gloss); }
    const Y = y0 + H;
    if (h.roof === 'pitched') {
      const top = 3.6, o = 0.45, ez = FRONT - o, e = Y - 0.12, R = Y + top, m = (FRONT + WIDE) / 2, slope = Math.hypot(m - ez, R - e);
      quad([h.x0 - 0.06, e, ez], [h.x1 + 0.06, e, ez], [h.x1 + 0.06, R, m], [h.x0 - 0.06, R, m], roofC, K.tiles, seed, w, slope); quad([h.x0 - 0.06, e, WIDE + o], [h.x1 + 0.06, e, WIDE + o], [h.x1 + 0.06, R, m], [h.x0 - 0.06, R, m], roofC, K.tiles, seed, w, slope);
      for (const x of [h.x0, h.x1]) tri([x, Y, FRONT], [x, Y, WIDE], [x, R - 0.05, m], shade(wallC, 0.93), kind, seed, [[0, 0], [12, 0], [6, top]]);
      box(h.x0 - 0.06, h.x1 + 0.06, e - 0.1, e + 0.05, ez - 0.13, ez + 0.02, hex('#8b8f90'), K.gloss); box(h.x0 - 0.06, h.x1 + 0.06, R - 0.06, R + 0.1, m - 0.13, m + 0.13, shade(roofC, 0.8));
      const ds = w > 8 ? [0.28, 0.72] : [0.5]; for (const f of ds) { const x = h.x0 + w * f, z = FRONT + 1.5, b = e + ((z - ez) / (m - ez)) * (R - e) - 0.15, dor = (u, v, d) => [x - 0.75 + u, b + v, z - d]; wall(dor, 1.5, 1.75, [[0.3, 1.2, 0.35, 1.5]], trim, K.plaster, seed); opening(dor, [0.3, 1.2, 0.35, 1.5], shade(trim, 0.95), seed + f); for (const s of [-0.75, 0.75]) quad([x + s, b, z], [x + s, b + 1.75, z], [x + s, b + 1.75, z + 3.3], [x + s, b, z + 0.2], shade(trim, 0.85), K.plaster); quad([x - 0.9, b + 1.7, z - 0.2], [x, b + 2.3, z - 0.2], [x, b + 2.3, z + 4], [x - 0.9, b + 1.7, z + 3.4], roofC, K.tiles, seed, 3, 1.1); quad([x + 0.9, b + 1.7, z - 0.2], [x, b + 2.3, z - 0.2], [x, b + 2.3, z + 4], [x + 0.9, b + 1.7, z + 3.4], roofC, K.tiles, seed, 3, 1.1); tri([x - 0.75, b + 1.75, z], [x + 0.75, b + 1.75, z], [x, b + 2.25, z], trim, K.plaster); }
      const cx = h.x0 + w * (k ? 0.18 : 0.5); box(cx - 0.35, cx + 0.35, R - 1.6, R + 0.95, m - 1.1, m - 0.5, hex('#8d5140'), K.brick, 0.4); box(cx - 0.42, cx + 0.42, R + 0.95, R + 1.07, m - 1.17, m - 0.43, hex('#a9a296')); for (const d of [-0.17, 0.17]) lathe(cx + d, R + 1.07, m - 0.8, [[0.09, 0], [0.075, 0.3], [0, 0.3]], 8, hex('#9a5a43'));
    } else {
      const t = 0.24, up = 0.55, id = PIECES.findIndex((p) => p.house === h), r = Y - 0.06;
      slab(front, -0.05, w + 0.05, H - 0.12, H + 0.02, 0, 0.16, trim);
      box(h.x0, h.x1, Y - 0.1, Y + up, FRONT, FRONT + t, wallC, kind, seed); box(h.x0, h.x1, Y - 0.1, Y + up, WIDE - t, WIDE, wallC, kind, seed); box(h.x0, h.x0 + t, Y - 0.1, Y + up, FRONT + t, WIDE - t, wallC, kind, seed); box(h.x1 - t, h.x1, Y - 0.1, Y + up, FRONT + t, WIDE - t, wallC, kind, seed);
      const cap = (a, b, c, d) => box(a - 0.05, b + 0.05, Y + up, Y + up + 0.07, c - 0.05, d + 0.05, trim); cap(h.x0, h.x1, FRONT, FRONT + t); cap(h.x0, h.x1, WIDE - t, WIDE); cap(h.x0, h.x0 + t, FRONT, WIDE); cap(h.x1 - t, h.x1, FRONT, WIDE);
      quad([h.x0, r, FRONT], [h.x1, r, FRONT], [h.x1, r, WIDE], [h.x0, r, WIDE], hex('#8d8a84'), K.gravel, 0, w, D);
      const vx = h.x1 - 2.2, vz = WIDE - 3; box(vx - 0.7, vx + 0.7, r, r + 0.9, vz - 0.5, vz + 0.5, hex('#a8aaa8'), K.stripes, 8); box(h.x0 + 1, h.x0 + 2.4, r, r + 0.35, WIDE - 4, WIDE - 2.4, hex('#c9c6bd')); quad([h.x0 + 1.1, r + 0.36, WIDE - 3.9], [h.x0 + 2.3, r + 0.36, WIDE - 3.9], [h.x0 + 2.3, r + 0.36, WIDE - 2.5], [h.x0 + 1.1, r + 0.36, WIDE - 2.5], [1, 1, 1], K.pane, 0.93);
      grow(id, [mid, r - 0.14, FRONT + 6], () => quad([h.x0 + t, r + 0.12, FRONT + t], [h.x1 - t, r + 0.12, FRONT + t], [h.x1 - t, r + 0.12, WIDE - t], [h.x0 + t, r + 0.12, WIDE - t], [1, 1, 1], K.grass, 1));
      const clear = (x, z) => !(z > WIDE - 4.2 && (x < h.x0 + 2.6 || x > vx - 0.9));
      for (let i = 0; i < w * D * 3.2; i++) { const x = span(h.x0 + 0.5, h.x1 - 0.5), z = span(FRONT + 0.5, WIDE - 0.5); if (clear(x, z)) grow(id, [x, r + 0.1, z], () => { if (roll() < 0.62) blades(x, r + 0.1, z, span(0.2, 0.5), 6, pick(['#8fae52', '#b3a85e', '#7f9a4b'].map(hex))); else if (roll() < 0.6) leaves(x, r + 0.16, z, span(0.12, 0.26), 16, pick(['#7da04a', '#b0705a', '#c9a84e'].map(hex)), 0.07, 0.6); else flower(x, r + 0.1, z, span(0.2, 0.42), pick(['#e9b94a', '#d8567f', '#f2efe6'].map(hex))); }); }
    }
  });
  function cafe(front, w, holes, trim) {
    const wood = hex('#2f5148'), d = DOOR.x - 25, gold = hex('#e8c47c'), s = DOOR.step;
    for (const q of [[0.6, d - 0.9, 0.55, 2.55], [d + 0.9, w - 0.6, 0.55, 2.55]]) { holes.push(q); opening(front, q, wood, 0.9, [2, 0], 0.22); slab(front, q[0], q[1], -0.3, 0.45, 0, 0.07, wood); slab(front, q[0] - 0.05, q[1] + 0.05, 0.45, 0.55, 0, 0.16, shade(wood, 1.5)); }
    const door = [d - 0.58, d + 0.58, s, 2.55]; holes.push(door); opening(front, door, wood, 0.9, [0, 0], 0.3); slab(front, door[0] + 0.05, door[1] - 0.05, s, 0.75, -0.28, -0.2, wood); slab(front, d + 0.38, d + 0.42, 1, 1.35, -0.22, -0.12, gold, K.gloss);
    slab(front, d - 0.75, d + 0.75, -0.4, s, 0, 0.34, hex('#cfc8ba'));
    for (const u of [0.42, d - 0.74, d + 0.74, w - 0.42]) slab(front, u - 0.13, u + 0.13, -0.3, 2.75, 0, 0.1, wood);
    slab(front, 0.25, w - 0.25, 2.68, 3.28, 0, 0.13, wood); { const a = front(d - 2.6, 2.7, 0.135), b = front(d + 2.6, 2.7, 0.135), c = front(d + 2.6, 3.26, 0.135), e = front(d - 2.6, 3.26, 0.135); quad(a, b, c, e, gold, K.sign, 0); }
    for (const [a, b] of [[0.3, d - 0.85], [d + 0.85, w - 0.3]]) { const o = 1.55, hi = 2.72, lo = 2.18, n = Math.round((b - a) / 0.36) * 0.5; // awnings
      quad(front(a, lo, o), front(b, lo, o), front(b, hi, 0.13), front(a, hi, 0.13), hex('#c4553a'), K.stripes, 1, n, 1); quad(front(a, lo - 0.24, o), front(b, lo - 0.24, o), front(b, lo, o), front(a, lo, o), hex('#c4553a'), K.stripes, 2, n, 1);
      for (const u of [a, b]) tri(front(u, lo, o), front(u, hi, 0.13), front(u, lo, 0.13), hex('#a84630')); }
    for (const x of [26.6, 33.6]) { const y = ground(x, 13.6), z = 13.75; lathe(x, y, z, [[0.24, 0], [0.24, 0.03], [0.035, 0.05], [0.035, 0.7], [0.38, 0.71], [0.38, 0.75], [0, 0.75]], 16, hex('#4a4f4d')); for (const e of [-0.72, 0.72]) { const c = hex('#a65a3a'), X = x + e; box(X - 0.2, X + 0.2, y + 0.43, y + 0.47, z - 0.2, z + 0.2, c); for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) rod([X + a, y, z + b], [X + a, y + (Math.sign(a) === Math.sign(e) ? 0.92 : 0.45), z + b], 0.018, hex('#4a4f4d')); const B = X + Math.sign(e) * 0.18; box(B - 0.015, B + 0.015, y + 0.62, y + 0.92, z - 0.19, z + 0.19, c); } }
    for (const x of [DOOR.x - 1.15, DOOR.x + 1.15]) { const y = ground(x, 14.6); lathe(x, y, 14.62, [[0.17, 0], [0.23, 0.42], [0.2, 0.42], [0, 0.4]], 14, hex('#b8684a')); leaves(x, y + 0.72, 14.62, 0.32, 90, hex('#4f7d3f'), 0.07, 0.6); }
  }

  // ---------- the car park wall ----------
  { const y = ground(50, FRONT + 6); box(PARK.x0, PARK.x1, y - 0.6, y + 2.3, WIDE - 0.25, WIDE, hex('#a8604e'), K.brick, 0.2); box(PARK.x0, PARK.x1, y + 2.3, y + 2.4, WIDE - 0.31, WIDE, hex('#c9c0b0')); }

  // ---------- lamps ----------
  for (const [x, , z] of LAMPS) { const y = ground(x, z), c = hex('#27302f'); lathe(x, y, z, [[0.16, 0], [0.15, 0.35], [0.075, 0.5], [0.05, 4.2], [0.05, 4.3]], 12, c); lathe(x, y + 4.3, z, [[0.05, 0], [0.19, 0.12]], 6, c); lathe(x, y + 4.42, z, [[0.17, 0], [0.24, 0.48]], 6, hex('#ffd59a'), K.lamp); lathe(x, y + 4.9, z, [[0.3, 0], [0.26, 0.06], [0.06, 0.3], [0, 0.36]], 6, c); }

  // ---------- drains ----------
  for (const [i, j] of DRAINS) { const x = i + 0.5, z = j + 0.5, y = ground(x, z), c = hex('#33373a'); box(x - 0.45, x + 0.45, y - 0.2, y + 0.006, z - 0.3, z + 0.3, hex('#0a0c0e')); for (let b = 0; b < 8; b++) box(x - 0.42 + b * 0.112, x - 0.365 + b * 0.112, y, y + 0.018, z - 0.28, z + 0.28, c); for (const s of [-1, 1]) { box(x - 0.47, x + 0.47, y, y + 0.02, z + s * 0.29 - 0.03, z + s * 0.29 + 0.03, c); box(x + s * 0.45 - 0.03, x + s * 0.45 + 0.03, y, y + 0.02, z - 0.3, z + 0.3, c); } }

  // ---------- cars: a side outline pulled to the width of a car, with rounded shoulders ----------
  function car(x, z, turn, color, van) {
    const y = ground(x, z), c = Math.cos(turn), s = Math.sin(turn), L = van ? 4.7 : 4.1, W = 0.86, at = (u, v, w) => [x + u * c - w * s, y + v, z + u * s + w * c], a = L / 2;
    const low = van ? [[-a, 0.3], [-a - 0.02, 0.62], [-a + 0.02, 1.02], [a - 0.95, 1.06], [a - 0.14, 0.86], [a, 0.62], [a - 0.02, 0.3]] : [[-a, 0.3], [-a - 0.03, 0.6], [-a + 0.06, 0.88], [a - 1.15, 0.92], [a - 0.2, 0.74], [a, 0.56], [a - 0.02, 0.3]];
    const high = van ? [[-a + 0.02, 1.02], [-a + 0.1, 1.78], [a - 1.9, 1.86], [a - 0.95, 1.06]] : [[-a + 0.1, 0.88], [-a + 0.55, 1.4], [-a + 1.9, 1.47], [a - 1.15, 0.92]];
    const extrude = (P, w, inset, kind, col, side) => { const cu = P.reduce((q, p) => q + p[0], 0) / P.length, cv = P.reduce((q, p) => q + p[1], 0) / P.length; // sides, shoulders, top
      const N = P.length, inn = P.map(([u, v]) => [cu + (u - cu) * (1 - inset * 0.35), v > cv ? v - inset * 0.05 : v]);
      for (const e of [-1, 1]) for (let i = 1; i + 1 < N; i++) tri(at(...inn[0], e * w), at(...inn[i], e * w), at(...inn[i + 1], e * w), side ?? col, side ? K.pane : kind, side ? 0.97 : 0);
      for (let i = 0; i + 1 < N; i++) { const b = w - 0.09; quad(at(...P[i], -b), at(...P[i], b), at(...P[i + 1], b), at(...P[i + 1], -b), col, kind); for (const e of [-1, 1]) quad(at(...P[i], e * b), at(...P[i + 1], e * b), at(...inn[i + 1], e * w), at(...inn[i], e * w), col, kind); } };
    extrude(low, W, 0.1, K.gloss, color);
    const roof = high.map(([u, v]) => [u, v]); extrude(roof, W - 0.09, 0.3, K.gloss, color, [1, 1, 1]);
    const strip = (p, q, w) => { const m = (f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], o = 0.012; const [A, B] = [m(0.12), m(0.9)]; quad(at(A[0], A[1] + o, -w), at(A[0], A[1] + o, w), at(B[0], B[1] + o, w), at(B[0], B[1] + o, -w), [1, 1, 1], K.pane, 0.97); }; strip(high[3], high[2], W - 0.22); strip(high[0], high[1], W - 0.22);
    for (const e of [-1, 1]) for (const f of [0.29, van ? 0.6 : 0.465]) { const u = -a + L * f; quad(at(u - 0.03, 0.9, e * (W - 0.085)), at(u + 0.03, 0.9, e * (W - 0.085)), at(u + 0.03, 1.4, e * (W - 0.1)), at(u - 0.03, 1.4, e * (W - 0.1)), color, K.gloss); }
    for (const u of [-a + 0.78, a - 0.8]) for (const e of [-1, 1]) { const r = 0.31, q = e * (W - 0.02), n = 14; for (let i = 0; i < n; i++) { const t0 = (i / n) * 6.2832, t1 = ((i + 1) / n) * 6.2832, P = (t, R, w) => at(u + Math.cos(t) * R, r + Math.sin(t) * R, w); tri(at(u, r, q), P(t0, r, q), P(t1, r, q), hex('#141516')); tri(at(u, r, q + e * 0.012), P(t0, r * 0.6, q + e * 0.012), P(t1, r * 0.6, q + e * 0.012), hex('#b4b7b8'), K.gloss); quad(P(t0, r, q), P(t1, r, q), P(t1, r, q - e * 0.2), P(t0, r, q - e * 0.2), hex('#141516')); } }
    for (const e of [-0.58, 0.58]) { quad(at(a + 0.012, 0.58, e - 0.15), at(a + 0.012, 0.58, e + 0.15), at(a - 0.06, 0.7, e + 0.15), at(a - 0.06, 0.7, e - 0.15), hex('#f4efe0'), K.gloss); quad(at(-a - 0.035, 0.62, e - 0.14), at(-a - 0.035, 0.62, e + 0.14), at(-a - 0.02, 0.78, e + 0.14), at(-a - 0.02, 0.78, e - 0.14), hex('#a8281f'), K.gloss); }
    quad(at(-a, 0.28, -0.7), at(a, 0.28, -0.7), at(a, 0.28, 0.7), at(-a, 0.28, 0.7), hex('#0b0c0d'));
  }
  const paints = ['#b5442f', '#e6e1d6', '#3d6470', '#d8a13c', '#7f8a8c', '#2f3a44', '#8aa08c', '#c9b48e'].map(hex); let paint = 3;
  const parked = [[0, 5.6], [1, 2.6], [2, 5.4], [4, 5.8], [5, 2.2], [7, 3.2], [8, 2.4], [9, 5.2], [10, 2.6], [12, 5.6], [13, 2.4], [14, 5.5], [15, 4.2]];
  for (const [k, u] of parked) { const p = PIECES[k], x = p.x0 + u, z = (p.z0 + p.z1) / 2 + (p.side === 'houses' ? -0.05 : 0.1); go(k, [x, ground(x, z), z], () => car(x, z, (p.side === 'houses' ? 0 : Math.PI) + span(-0.02, 0.02), paints[paint++ % 8], roll() < 0.25)); }
  for (const k of [16, 17, 18, 19]) { const p = PIECES[k]; for (const u of k === 18 ? [1.5] : k === 17 ? [1.6, 4.4] : [4.3]) { const x = p.x0 + u, z = (p.z0 + p.z1) / 2; go(k, [x, ground(x, z), z], () => car(x, z, Math.PI / 2 * (p.z0 > 18 ? -1 : 1), paints[paint++ % 8], false)); } }

  // ---------- the sides of the block ----------
  const face = (at, len) => { for (let i = 0; i < len; i++) { const a = at(i), b = at(i + 1), e = [1, 1, 1]; tri([a[0], -DEEP, a[2]], [b[0], -DEEP, b[2]], b, e, K.cut, 0, [[i, -DEEP], [i + 1, -DEEP], [i + 1, b[1]]]); tri([a[0], -DEEP, a[2]], b, a, e, K.cut, 0, [[i, -DEEP], [i + 1, b[1]], [i, a[1]]]); } };
  face((i) => [i, ground(i, 0.001), 0], LONG);
  for (const x of [-0.015, LONG + 0.015]) face((i) => [x, ground(x, Math.min(i, WIDE)), i], WIDE);
  return new Float32Array(out);
}
