import { Street } from './engine.js?v=202612242301';
import { Scene } from './scene.js?v=202612242301';
import { NX, NZ, FRONT, PIECES, STORM, DOOR, HOLLOW, LONG, SOIL, PIPE, DRAINS, ground } from './street.js?v=202612242301';

const $ = (id) => document.getElementById(id), scene = $('scene'), marks = $('marks');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const PACE = 1.5;                 // minutes in the street for one second here
const AFTER = 8;                  // minutes the water still runs after the rain
const LEVELS = [5, 4];            // how many places you may plant, round after round
const WORD = { 5: 'five', 4: 'four', 3: 'three' };

let picture;
try { picture = new Scene($('picture')); } catch (e) {
  scene.insertAdjacentHTML('beforeend', '<p class="failed">This picture needs WebGL 2, which your browser does not offer.</p>');
  throw e;
}

// ---------- the light: three moods that blend into each other ----------
const MOODS = {
  before: { skyColor: [0.66, 0.73, 0.82], skyLow: [0.34, 0.33, 0.33], sunColor: [0.75, 0.66, 0.54], lampColor: [1.5, 0.82, 0.36], backTop: [0.1, 0.15, 0.2], backLow: [0.36, 0.38, 0.38], night: 0.32, wet: 0.12, storm: 0, expose: 0.92 },
  storm: { skyColor: [0.17, 0.225, 0.3], skyLow: [0.075, 0.085, 0.1], sunColor: [0, 0, 0], lampColor: [2.7, 1.32, 0.5], backTop: [0.022, 0.037, 0.056], backLow: [0.085, 0.115, 0.14], night: 1, wet: 1, storm: 1, expose: 1.15 },
  after: { skyColor: [0.36, 0.43, 0.56], skyLow: [0.24, 0.2, 0.19], sunColor: [2.5, 1.55, 0.86], lampColor: [1.8, 0.95, 0.4], backTop: [0.07, 0.13, 0.2], backLow: [0.56, 0.33, 0.23], night: 0.55, wet: 0.85, storm: 0, expose: 0.86 },
};
const SUN = [-0.62, 0.46, -0.64].map((v) => v / Math.hypot(0.62, 0.46, 0.64));
const mood = { ...structuredClone(MOODS.storm), sunDir: SUN };
function shift(to, t) { for (const [k, v] of Object.entries(MOODS[to])) mood[k] = Array.isArray(v) ? v.map((x, i) => mix(mood[k][i], x, t)) : mix(mood[k], v, t); }

// ---------- the game ----------
let phase = 'lost', round = 0, street = new Street(), chosen = new Set(), worst = 0, wet = false, first = true, losses = 0, held = 0, intro = !still, light = 'storm', drowned = 1;
const grown = new Float32Array(PIECES.length), budget = () => LEVELS[round], cm = (m) => (m * 100).toFixed(1).replace(/\.0$/, '');
const kept = () => { const b = street.balance(); return b.beds + b.soil + b.sunk + b.roofs; };
function say(title, text) { $('title').textContent = title; $('text').textContent = text; }
function show() {
  const free = budget() - chosen.size, plan = phase === 'plan';
  marks.inert = !plan; marks.classList.toggle('spent', free <= 0);
  $('go').hidden = phase === 'storm'; $('clock').hidden = phase !== 'storm'; $('again').hidden = !plan || !chosen.size; $('left').hidden = !(plan || phase === 'storm');
  if (plan) $('left').textContent = free ? `${free} ${free === 1 ? 'place' : 'places'} left` : 'All places chosen';
  $('go').textContent = { plan: 'Let it rain', lost: first ? 'Start planting' : 'Change the places', won: round < LEVELS.length - 1 ? `Now with ${WORD[LEVELS[round + 1]]} places` : 'Play again', storm: '' }[phase];
  buttons.forEach((b, k) => { b.setAttribute('aria-pressed', chosen.has(k)); });
}
function plan() {
  phase = 'plan'; first = intro = false; light = 'before'; street = new Street(); worst = 0; wet = false;
  for (const k of chosen) street.plant(k, true);
  say('Keep the café dry.', `The cloudburst is coming back. You can plant ${WORD[budget()]} places: parking spaces, parts of the car park, or flat roofs. ${small ? 'Swipe sideways to see more.' : 'Drag to look around.'}`); show();
}
function choose(k) {
  if (phase !== 'plan') return;
  if (chosen.has(k)) chosen.delete(k); else if (chosen.size < budget()) chosen.add(k); else { $('left').textContent = 'Take one away first'; return; }
  street.plant(k, chosen.has(k)); show();
}
function rain() { turn.centre = 30; phase = 'storm'; light = 'storm'; street = new Street(); for (const k of chosen) street.plant(k, true); worst = 0; wet = false; street.rain = STORM.rain / 3.6e6; say('Keep the café dry.', 'The first drops run to the drains.'); show(); }
function finish() {
  const tubs = Math.round((held * 1000) / 150 / 10) * 10; phase = wet ? 'lost' : 'won'; light = wet ? 'storm' : 'after';
  const back = held > 1 ? ` Your places held back ${Math.round(held)} m³ of water, about ${tubs} bathtubs.` : '';
  if (wet) losses++; else losses = 0;
  const hint = losses > 1 ? 'A hint: the street slopes down to the café from both sides. Low beds in that hollow hold the most water.' : 'Where does the water come from, and where does it collect?';
  if (wet) say('The café is flooded.', `The water stood ${cm(worst)} cm high at the door. The step is only ${cm(DOOR.step)} cm.${back} ${hint}`);
  else say('The café stays dry.', `The water at the door reached ${cm(worst)} cm and stayed below the step.${back}${round === LEVELS.length - 1 ? ' With four places, that is hard to beat.' : ''}`);
  show();
}
function next() { if (phase === 'plan') return rain(); if (phase === 'won') { round = (round + 1) % LEVELS.length; chosen = new Set(); } plan(); }
$('go').addEventListener('click', next);
$('again').addEventListener('click', () => { chosen = new Set(); plan(); });
function run(minutes) {
  const end = STORM.minutes + AFTER, before = street.time / 60; street.rain = before < STORM.minutes ? STORM.rain / 3.6e6 : 0;
  street.step(Math.min(minutes, end - before) * 60); const door = street.atDoor(); worst = Math.max(worst, door); if (worst > DOOR.step) wet = true;
  const now = street.time / 60; if (now <= STORM.minutes + 0.1) held = kept(); if (now >= end - 1e-6 || (wet && now >= STORM.minutes)) finish(); else if (now >= STORM.minutes && !wet) light = 'after';
}

// ---------- the marks on the places ----------
const NAME = { bed: (p) => `Parking spaces ${p.side === 'front' ? 'on the near side' : 'by the houses'}, ${p.x0} to ${p.x1} m`, park: (p) => `Car park, ${p.z0 < 20 ? 'front' : 'back'} ${p.x0 < 50 ? 'left' : 'right'}`, roof: (p) => (p.house.cafe ? 'Roof of the café' : `Flat roof, ${p.x0} to ${p.x1} m`) };
const top = (p) => (p.kind === 'roof' ? ground((p.x0 + p.x1) / 2, FRONT - 0.01) + p.house.high : ground((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2));
const buttons = PIECES.map((p, k) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', NAME[p.kind](p)); b.addEventListener('click', (e) => { if (e.detail === 0) choose(k); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) hover = k; }); b.addEventListener('blur', () => { hover = -1; }); return marks.appendChild(b); });

// ---------- looking around ----------
let view = { w: 1, h: 1 }, small = false, detail = Math.min(1.5, devicePixelRatio || 1), stage, yaw = 0, pitch = 0, centre = 30, turn = { yaw: 0, pitch: 0, centre: 30 }, hover = -1;
function resize() {
  const r = scene.getBoundingClientRect(), head = scene.querySelector('.numbers').getBoundingClientRect(), words = scene.querySelector('.words').getBoundingClientRect(), foot = scene.querySelector('.control').getBoundingClientRect().top - r.top; small = r.width <= 760; view = { w: r.width, h: r.height };
  const y = small ? head.bottom - r.top + 4 : Math.min(150, (words.bottom - r.top) * 0.78); stage = small ? { x: 8, y, w: r.width - 16, h: foot - y } : { x: r.width * 0.035, y, w: r.width * 0.93, h: foot - y + 8 }; picture.resize(view, detail);
}
function look(dt) {
  const t = Math.min(1, dt * 9); yaw = mix(yaw, turn.yaw, t); pitch = mix(pitch, turn.pitch, t); centre = mix(centre, turn.centre, t);
  picture.look(small ? { yaw: 0.36 + yaw, pitch: 0.5 + pitch, stage, from: centre - 11, to: centre + 11 } : { yaw: 0.27 + yaw, pitch: 0.43 + pitch, stage, from: 0, to: LONG });
}
/** The place under a page pixel, or -1. */
function placeAt(px, py) {
  const { from, to } = picture.ray(px, py), hit = (y) => { const t = (y - from[1]) / to[1]; return [from[0] + to[0] * t, from[2] + to[2] * t]; };
  for (let k = 0; k < PIECES.length; k++) { const p = PIECES[k]; if (p.kind !== 'roof') continue; const [x, z] = hit(top(p)); if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return k; }
  let [x, z] = hit(0.2); for (let i = 0; i < 4; i++) [x, z] = hit(ground(clamp(x, 0, LONG), clamp(z, 0, 26.9)));
  return PIECES.findIndex((p) => p.kind !== 'roof' && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1);
}
let grip = null; const spot = (e) => { const r = scene.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const over = (e) => { const m = e.target.closest?.('#marks button'); return phase !== 'plan' ? -1 : m ? buttons.indexOf(m) : placeAt(...spot(e)); };
scene.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('.control')) return; grip = { id: e.pointerId, x: e.clientX, y: e.clientY, k: over(e), moved: false, ...turn }; });
scene.addEventListener('pointermove', (e) => {
  if (grip?.id === e.pointerId) {
    const dx = e.clientX - grip.x, dy = e.clientY - grip.y; if (!grip.moved && Math.hypot(dx, dy) > 7) { grip.moved = true; scene.setPointerCapture(e.pointerId); scene.classList.add('turning'); }
    if (grip.moved) { hover = -1; if (small) turn.centre = clamp(grip.centre - dx / picture.project(centre, 0, 6).scale, 11, LONG - 11); else { turn.yaw = clamp(grip.yaw + dx * 0.0022, -0.52, 0.4); turn.pitch = clamp(grip.pitch + dy * 0.0016, -0.18, 0.5); } }
  } else if (e.pointerType !== 'touch') { hover = over(e); scene.classList.toggle('over', hover >= 0); }
});
scene.addEventListener('pointerup', (e) => { if (grip?.id !== e.pointerId) return; const { moved, k } = grip; grip = null; scene.classList.remove('turning'); if (!moved && k >= 0 && k === over(e)) choose(k); });
for (const type of ['pointercancel', 'pointerleave']) scene.addEventListener(type, (e) => { if (type === 'pointercancel' || !grip) { grip = null; hover = -1; scene.classList.remove('turning', 'over'); } });

// ---------- the water in the picture ----------
const levels = new Float32Array(NX * NZ * 4), line = new Float32Array(NX * 4), shown = new Float32Array(NX * NZ);
function upload(dt) {
  const { surface, bed, top: T, house, pipe, soil } = street, t = Math.min(1, dt * (phase === 'storm' ? 12 : 2.2));
  for (let c = 0; c < NX * NZ; c++) shown[c] = mix(shown[c], house[c] ? 0 : surface.h[c], t);
  for (let c = 0; c < NX * NZ; c++) {
    const i = c % NX, j = (c / NX) | 0, f = i + j * (NX + 1), h = shown[c], thin = Math.max(h, 0.02), floor = (k) => T[k] - (bed[k] ? HOLLOW : 0); let y = floor(c) + h;
    if (h < 0.006 || house[c]) { let s = 0, n = 0; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const I = i + a, J = j + b, k = I + J * NX; if (I < 0 || J < 0 || I >= NX || J >= NZ || house[k] || shown[k] < 0.006 || bed[k] !== bed[c]) continue; s += floor(k) + shown[k]; n++; } y = n ? Math.min(s / n, house[c] ? 9 : floor(c) + 0.002) : floor(c) - 0.03; if (house[c] && !n) y = -1; }
    levels[4 * c] = y; levels[4 * c + 1] = h; levels[4 * c + 2] = (0.5 * (surface.qx[f] + surface.qx[f + 1])) / thin; levels[4 * c + 3] = (0.5 * (surface.qz[c] + surface.qz[c + NX])) / thin;
  }
  for (let i = 0; i < NX; i++) { line[4 * i] = clamp((pipe.level[i] - pipe.bed[i]) / PIPE.D, 0, 1); line[4 * i + 1] = soil[i] / SOIL.room; }
  picture.upload(levels, line);
}

// ---------- every frame ----------
let last = 0, seen = true, clock = 4, drift = 0, slow = 0, counted = 0, told = 0;
function words(now) {
  if (now - told < 160) return; told = now; const fill = street.filled(), door = phase === 'lost' ? worst : street.atDoor(), minute = street.time / 60;
  $('mm').textContent = phase === 'storm' ? Math.round(street.rain * 3.6e6) : phase === 'lost' ? STORM.rain : 0; $('full').textContent = Math.round(fill * 100); $('door').textContent = door < 0.002 ? '0' : (door * 100).toFixed(door < 0.0995 ? 1 : 0); $('doorbox').classList.toggle('high', (phase === 'lost' ? worst : door) > DOOR.step);
  if (phase !== 'storm') return;
  $('left').textContent = `Minute ${Math.floor(minute)}`; $('clock').firstElementChild.style.transform = `scaleX(${clamp(minute / (STORM.minutes + AFTER), 0, 1)})`;
  const text = wet ? 'The water is over the step and runs into the café.' : minute >= STORM.minutes ? 'The rain is over. The rest of the water runs off.' : door > DOOR.step * 0.6 ? 'The water is close to the step.' : fill > 0.985 ? (chosen.size ? 'The pipe is full. Now your places have to hold the water.' : 'The pipe is full. The water stays on the street.') : minute > 3 ? 'The drains swallow the rain, and the pipe fills up.' : 'The first drops run to the drains.';
  if ($('text').textContent !== text) $('text').textContent = text;
}
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(0.05, real); last = now; if (!seen) return;
  if (phase === 'storm') run(dt * PACE);
  if (intro) { street.step(dt * PACE * 60); worst = Math.max(worst, street.atDoor()); wet = worst > DOOR.step; if (street.time >= STORM.minutes * 60) intro = false; }
  if (!still || phase === 'storm') { clock += dt * (still ? 0.25 : 1); let u = 0; for (const v of street.pipe.u) u += v / NX; drift = (drift + dt * u * 1.6) % 1000; }
  shift(light, 1 - Math.exp(-dt * (light === 'after' ? 0.9 : 1.6))); drowned = mix(drowned, wet ? 1 : 0, Math.min(1, dt * 2.5));
  for (let k = 0; k < grown.length; k++) grown[k] = chosen.has(k) ? Math.min(1, grown[k] + dt * 1.1) : Math.max(0, grown[k] - dt * 2);
  picture.setGrown(grown); upload(dt); look(dt);
  const near = still ? 0 : drowned * (0.5 + 0.5 * Math.sin(clock * 31) * Math.sin(clock * 7.3)) * (drowned < 0.97 ? 0.6 : 0);
  picture.draw({ time: clock, mood, hover, drift, drowned: clamp(drowned + near, 0, 1), shafts: DRAINS.map(([i, j], k) => { const g = ground(i + 0.5, j + 0.5), y = street.pipe.level[i]; return [i + 0.5, clamp((y + PIPE.cover) / (g + PIPE.cover), 0, 1), clamp(Math.abs(street.drains[k].flow) / 0.02, 0, 1), 0]; }) });
  if (phase === 'plan') buttons.forEach((b, k) => { const p = PIECES[k], q = picture.project((p.x0 + p.x1) / 2, top(p) + (chosen.has(k) ? 0.9 : 0.1), (p.z0 + p.z1) / 2); b.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`; b.style.visibility = q.x < 14 || q.x > view.w - 14 ? 'hidden' : ''; b.classList.toggle('near', hover === k); });
  { const x = small ? centre + 1 : 47, q = picture.project(x, -2.12, 0); $('pipename').style.transform = `translate(${q.x.toFixed(1)}px, ${(q.y + q.scale * 0.95).toFixed(1)}px)`; }
  words(now);
  slow += Math.min(0.1, real); if (++counted === 40) { if (slow / 40 > 0.026 && detail > 0.6) { detail *= 0.8; picture.resize(view, detail); } slow = counted = 0; } // a slow graphics chip gets a coarser picture instead of a jerky one
}

// The page opens in the middle of the storm, on the street as it is, and the water climbs to the door. With reduced motion it opens at the end of it.
street.rain = STORM.rain / 3.6e6; street.step((still ? STORM.minutes : 15) * 60); worst = street.atDoor(); wet = worst > DOOR.step; drowned = wet ? 1 : 0; street.surface.h.forEach((h, c) => { shown[c] = street.house[c] ? 0 : h; });
say('Keep the café dry.', `A cloudburst. The pipe under this street is full, and the water climbs to the café door. Plant ${WORD[budget()]} places and try the same rain again.`); show();
const watch = new ResizeObserver(resize); watch.observe(scene); watch.observe(scene.querySelector('.control')); new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(scene);
resize(); requestAnimationFrame(frame);
