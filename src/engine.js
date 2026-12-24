// Rain on a street, solved in steps of time. Three parts that exchange water and never lose any:
//   Surface: thin water running over the ground, in two directions (shallow water without the advection term, Manning friction)
//   soil:    planted ground that takes water in (Green and Ampt), stores it and passes it on downwards
//   Pipe:    water in the sewer, part full or under pressure (Saint-Venant with a Preissmann slot)
import { G, circle, soak } from './laws.js?v=202612242301';
import * as S from './street.js?v=202612242301';

/** Thin water on an uneven ground. Cells i (along) + j * nx (across). Closed at the sides, open or closed at the two ends. */
export class Surface {
  constructor({ nx, nz, dx, dz, bed, n, open = [false, false], endSlope = 0, crest = bed }) {
    Object.assign(this, { nx, nz, dx, dz, bed, n, open, endSlope, crest, h: new Float64Array(nx * nz), qx: new Float64Array((nx + 1) * nz), qz: new Float64Array(nx * (nz + 1)), left: 0 });
    this.keep = new Float64Array(nx * nz);
  }
  #flow(q, a, b, step, d) { // flow per metre of width from cell a to cell b
    const { h, bed, n } = this, up = h[a] + bed[a], down = h[b] + bed[b], deep = Math.max(up, down) - Math.max(bed[a], bed[b]);
    if (deep < 1e-6) return 0;
    const rough = Math.max(n[a], n[b]), drive = q - (G * deep * step * (down - up)) / d;
    // friction taken at the new time: q + k q|q| = drive, solved exactly
    const k = (G * step * rough * rough) / deep ** (7 / 3);
    return (Math.sign(drive) * (Math.sqrt(1 + 4 * k * Math.abs(drive)) - 1)) / (2 * k);
  }
  /** On smooth ground this scheme can slosh from cell to cell. Mixing a little of the neighbouring flows into each flow stops that (de Almeida and others, 2012). */
  #calm(q, count, stride, lines, jump) {
    for (let l = 0; l < lines; l++) {
      let before = q[l * jump];
      for (let k = 1; k < count - 1; k++) { const f = l * jump + k * stride, now = q[f]; q[f] = 0.8 * now + 0.1 * (before + q[f + stride]); before = now; }
    }
  }
  step(dt) {
    const { nx, nz, dx, dz, h, qx, qz, keep, open } = this;
    this.#calm(qx, nx + 1, 1, nz, nx + 1); this.#calm(qz, nz + 1, nx, nx, 1);
    for (let j = 0; j < nz; j++) {
      for (let i = 1; i < nx; i++) { const f = i + j * (nx + 1); qx[f] = this.#flow(qx[f], i - 1 + j * nx, i + j * nx, dt, dx); }
      const last = nx - 1 + j * nx, out = (c) => (Math.max(0, h[c] + this.bed[c] - this.crest[c]) ** (5 / 3) * Math.sqrt(this.endSlope)) / this.n[c]; // what stands above the crest runs away over the ends
      qx[j * (nx + 1)] = open[0] ? -out(j * nx) : 0;
      qx[nx + j * (nx + 1)] = open[1] ? out(last) : 0;
    }
    for (let j = 1; j < nz; j++) for (let i = 0; i < nx; i++) { const f = i + j * nx; qz[f] = this.#flow(qz[f], f - nx, f, dt, dz); }
    // no cell gives away more water than it has
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const c = i + j * nx, f = i + j * (nx + 1);
      const out = (dt * (Math.max(0, -qx[f]) + Math.max(0, qx[f + 1]))) / dx + (dt * (Math.max(0, -qz[c]) + Math.max(0, qz[c + nx]))) / dz;
      keep[c] = out > h[c] ? h[c] / out : 1;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i <= nx; i++) { const f = i + j * (nx + 1); qx[f] *= qx[f] > 0 ? (i ? keep[i - 1 + j * nx] : 1) : i < nx ? keep[i + j * nx] : 1; }
    for (let j = 1; j < nz; j++) for (let i = 0; i < nx; i++) { const f = i + j * nx; qz[f] *= qz[f] > 0 ? keep[f - nx] : keep[f]; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const c = i + j * nx, f = i + j * (nx + 1);
      h[c] = Math.max(0, h[c] + dt * ((qx[f] - qx[f + 1]) / dx + (qz[c] - qz[c + nx]) / dz));
      if (i === 0) this.left -= dt * qx[f] * dz;
      if (i === nx - 1) this.left += dt * qx[f + 1] * dz;
    }
  }
}

const TABLE = 4096;
/** A round pipe on a slope. Above the crown the water stands in a very narrow slot, so its level shows the pressure. */
export class Pipe {
  /** shafts: horizontal area of the shaft that stands on each cell, m². end: 'normal' (the pipe goes on, just as full) or 'closed'. */
  constructor({ cells, dx, D, S: slope, n, slot, invert, shafts = new Float64Array(cells), end = 'normal' }) {
    Object.assign(this, { cells, dx, D, slope, n, slot: slot * D, bed: invert, shafts, end, full: circle(D, D).area });
    this.A = new Float64Array(cells); this.u = new Float64Array(cells + 1); this.Q = new Float64Array(cells + 1); this.level = new Float64Array(cells);
    this.radius = new Float64Array(cells); this.inside = new Float64Array(cells); this.out = 0;
    // depth and hydraulic radius for every wetted area, looked up instead of solved
    this.depths = new Float64Array(TABLE + 1); this.radii = new Float64Array(TABLE + 1);
    for (let k = 1, h = 0; k <= TABLE; k++) {
      const want = (k / TABLE) * this.full; let lo = h, hi = D;
      for (let t = 0; t < 40; t++) { h = (lo + hi) / 2; if (circle(h, D).area < want) lo = h; else hi = h; }
      const c = circle(h, D); this.depths[k] = h; this.radii[k] = c.area / c.wetted;
    }
    this.radii[0] = 0; this.wave = Math.sqrt((G * this.full) / this.slot);
    this.maxStep = (0.6 * dx) / (this.wave + 3);
    this.levels();
  }
  levels() {
    const { A, full, level, bed, radius, inside, depths, radii, shafts, dx, slot, D } = this;
    for (let i = 0; i < this.cells; i++) {
      if (A[i] >= full) { level[i] = bed[i] + D + (A[i] - full) / (slot + shafts[i] / dx); radius[i] = D / 4; inside[i] = full; continue; }
      const at = (A[i] / full) * TABLE, k = at | 0, f = at - k;
      level[i] = bed[i] + depths[k] + (depths[k + 1] - depths[k]) * f; radius[i] = radii[k] + (radii[k + 1] - radii[k]) * f; inside[i] = A[i];
    }
  }
  /** inflow: m³/s into each cell, or null. */
  step(dt, inflow) {
    const { cells, dx, A, u, Q, level, radius, inside, n, slope, end } = this, was = this.before ??= new Float64Array(cells + 1);
    was.set(u);
    for (let f = 1; f <= cells; f++) {
      if (f === cells && end === 'closed') { u[f] = 0; continue; }
      const l = f - 1, r = Math.min(f, cells - 1), fall = f === cells ? -slope * dx : level[r] - level[l]; // past the end the pressure line goes on at the slope of the pipe
      const from = fall < 0 || was[f] > 0 ? (was[f] >= 0 ? l : r) : r, area = inside[from];
      if (area < 1e-7) { u[f] = 0; continue; }
      // advection, written so that momentum is kept
      const mean = 0.5 * (inside[l] + inside[r]), ql = 0.5 * (Q[f - 1] + Q[f]), qr = f === cells ? Q[f] : 0.5 * (Q[f] + Q[f + 1]);
      const ul = ql > 0 ? was[f - 1] : was[f], ur = qr > 0 ? was[f] : was[Math.min(f + 1, cells)];
      const carry = (qr * ur - ql * ul - was[f] * (qr - ql)) / (Math.max(mean, 1e-6) * dx);
      const drive = was[f] - dt * (carry + (G * fall) / dx), k = (dt * G * n * n) / Math.cbrt(radius[from]) ** 4;
      u[f] = (Math.sign(drive) * (Math.sqrt(1 + 4 * k * Math.abs(drive)) - 1)) / (2 * k);
    }
    for (let f = 1; f <= cells; f++) {
      const from = u[f] >= 0 ? f - 1 : Math.min(f, cells - 1);
      Q[f] = u[f] * inside[from];
      if (u[f] < 0 && f === cells) Q[f] = u[f] = 0;
    }
    for (let i = 0; i < cells; i++) { // no cell gives away more than it has
      const out = (dt * (Math.max(0, Q[i + 1]) + Math.max(0, -Q[i]))) / dx;
      if (out > A[i]) { const k = A[i] / out; if (Q[i + 1] > 0) Q[i + 1] *= k; if (Q[i] < 0) Q[i] *= k; }
    }
    for (let i = 0; i < cells; i++) A[i] = Math.max(0, A[i] + (dt * (Q[i] - Q[i + 1] + (inflow ? inflow[i] : 0))) / dx);
    this.out += dt * Q[cells];
    this.levels();
  }
  volume() { let v = 0; for (const a of this.A) v += a * this.dx; return v; }
}

export class Street {
  constructor() {
    const { NX, NZ } = S, cells = NX * NZ, dx = S.LONG / NX, dz = S.WIDE / NZ, at = (x, z) => Math.floor(x / dx) + NX * Math.floor(z / dz);
    Object.assign(this, { dx, dz, cell: dx * dz, time: 0, rain: 0, green: new Uint8Array(S.PIECES.length) });
    this.top = Float64Array.from({ length: cells }, (_, c) => S.ground(((c % NX) + 0.5) * dx, (((c / NX) | 0) + 0.5) * dz));
    this.house = new Uint8Array(cells); this.bed = new Uint8Array(cells); // which cells lie under a house, and which are planted
    this.roofs = S.HOUSES.map((h) => {
      for (let x = h.x0; x < h.x1; x += dx) for (let z = S.FRONT; z < S.WIDE; z += dz) this.house[at(x, z)] = 1;
      const wide = h.x1 - h.x0, row = S.FRONT - dz / 2; // two rain pipes, one at each corner, end on the pavement
      return { area: wide * (S.WIDE - S.FRONT), yard: wide * S.YARDS, green: false, held: 0, down: [at(h.x0 + dx / 2, row), at(h.x1 - dx / 2, row)], piece: S.PIECES.findIndex((p) => p.house === h) };
    });
    const bed = this.top.slice(); this.house.forEach((h, c) => { if (h) bed[c] = 50; }); // walls: water cannot get in
    this.surface = new Surface({ nx: NX, nz: NZ, dx, dz, bed, n: new Float64Array(cells).fill(S.ASPHALT) });
    this.soil = new Float64Array(cells);     // water in the soil, m
    const shafts = new Float64Array(NX);
    this.drains = S.DRAINS.map(([i, j]) => { shafts[i] += S.DRAIN.shaft; return { i, c: i + j * NX, flow: 0 }; });
    this.pipe = new Pipe({ cells: NX, dx, ...S.PIPE, invert: Float64Array.from({ length: NX }, (_, i) => S.invert((i + 0.5) * dx)), shafts });
    this.inflow = new Float64Array(NX);
    this.wide = S.LONG * S.WIDE + this.roofs.reduce((a, r) => a + r.yard, 0); // all the ground the rain falls on, m²
    this.cells = S.PIECES.map((p) => { const list = []; if (p.kind !== 'roof') for (let x = p.x0; x < p.x1; x += dx) for (let z = p.z0; z < p.z1; z += dz) list.push(at(x, z)); return list; });
    this.door = at(S.DOOR.x, S.FRONT - dz / 2);
    this.fallen = 0; this.sunk = 0; // m³: all rain so far, and all water that has passed through the soil into the ground below
  }

  /** Change one piece. The water on it stays; the water in its soil goes on into the ground below. */
  plant(k, green) {
    if (!!this.green[k] === green) return;
    this.green[k] = green ? 1 : 0;
    const roof = this.roofs.find((r) => r.piece === k); if (roof) { roof.green = green; if (!green) { this.surface.h[roof.down[0]] += roof.held / this.cell; roof.held = 0; } }
    for (const c of this.cells[k]) {
      this.bed[c] = green ? 1 : 0;
      this.surface.bed[c] = this.top[c] - (green ? S.HOLLOW : 0);
      this.surface.n[c] = green ? S.GRASS : S.ASPHALT;
      if (!green) { this.sunk += this.soil[c] * this.cell; this.soil[c] = 0; }
    }
  }

  #exchange(dt) { // storm drains, between the street and the pipe
    const { surface, pipe, inflow } = this, { grate, edge, orifice, weir, shaft } = S.DRAIN;
    for (const d of this.drains) inflow[d.i] = 0;
    for (const d of this.drains) {
      const c = d.c, rim = this.top[c], street = surface.h[c] + surface.bed[c], below = pipe.level[d.i];
      let q = 0; // into the pipe
      if (below <= rim) { const over = street - rim; if (over > 0) q = Math.min(weir * edge * over ** 1.5, orifice * grate * Math.sqrt(2 * G * over)); }
      else { const head = Math.max(street, rim) - below; q = Math.sign(head) * orifice * grate * Math.sqrt(2 * G * Math.abs(head)); }
      // never past the point where both levels are equal, and never more than there is
      const most = q > 0 ? Math.min((street - rim) * this.cell, Math.max(0, below > rim ? street - below : 1e9) * shaft * 0.5) : Math.max(0, below - Math.max(street, rim)) * shaft * 0.5;
      q = Math.sign(q) * Math.min(Math.abs(q), most / dt);
      surface.h[c] = Math.max(0, surface.h[c] - (q * dt) / this.cell);
      inflow[d.i] += q; d.flow += (q - d.flow) * Math.min(1, dt / 5);
    }
  }

  /** Move on by `seconds` of rain at `this.rain` (m/s). */
  step(seconds) {
    const { surface, pipe, soil, dz, cell } = this, { SOIL } = S, room = SOIL.deep * SOIL.room;
    while (seconds > 1e-9) {
      let deep = 0.02; for (const h of surface.h) if (h > deep) deep = h;
      const dt = Math.min(seconds, 0.5, (0.6 * dz) / Math.sqrt(2 * G * deep));
      seconds -= dt; this.time += dt;
      const wet = this.rain * dt;
      this.fallen += wet * this.wide;
      for (const r of this.roofs) {
        const keep = r.green ? Math.min(wet * r.area, S.ROOF_HOLDS * r.area - r.held) : 0; r.held += keep;
        const down = wet * (r.area + r.yard) - keep; for (const c of r.down) surface.h[c] += down / 2 / cell;
      }
      for (let c = 0; c < surface.h.length; c++) {
        if (this.house[c]) continue;
        surface.h[c] += wet;
        if (!this.bed[c]) continue;
        const down = Math.min(soil[c], (dt * SOIL.below * soil[c]) / room);
        soil[c] -= down; this.sunk += down * cell;
        const take = Math.min(room - soil[c], soak(soil[c], surface.h[c], dt, SOIL));
        surface.h[c] -= take; soil[c] += take;
      }
      surface.step(dt);
      const parts = Math.ceil(dt / pipe.maxStep);
      for (let p = 0; p < parts; p++) { this.#exchange(dt / parts); pipe.step(dt / parts, this.inflow); }
    }
  }

  /** Where all the water is, m³. */
  balance() {
    let street = 0, beds = 0, soil = 0;
    this.surface.h.forEach((h, c) => { if (this.bed[c]) beds += h * this.cell; else street += h * this.cell; soil += this.soil[c] * this.cell; });
    const roofs = this.roofs.reduce((a, r) => a + r.held, 0), pipe = this.pipe.volume(), out = this.pipe.out;
    return { rain: this.fallen, street, beds, soil, roofs, sunk: this.sunk, pipe, out, error: this.fallen - street - beds - soil - roofs - this.sunk - pipe - out };
  }
  /** Water at the door of the café, m. */
  atDoor() { return this.surface.h[this.door]; }
  /** Deepest water on paved ground, m. */
  deepest() { let d = 0; this.surface.h.forEach((h, c) => { if (h > d && !this.bed[c]) d = h; }); return d; }
  /** How full the pipe is, 0 to 1. */
  filled() { let v = 0; for (const a of this.pipe.inside) v += a; return v / (this.pipe.full * this.pipe.cells); }
}
