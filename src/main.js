import { Street } from './engine.js?v=202612242214';
import { Scene } from './scene.js?v=202612242214';
import { pipeFlow } from './laws.js?v=202612242214';
import { LONG, WIDE, ROOFS, COLS, ROWS, NX, NZ, PIPE, SOIL, invert } from './street.js?v=202612242214';

const PACE = 60;                       // one second here is one minute of rain
const HALF = 16, BACK = 9;             // the street in the picture: 32 units long and 9 deep
const CARRIES = (pipeFlow(PIPE.D, PIPE.D, PIPE.S, PIPE.n) / (LONG * (WIDE + 2 * ROOFS))) * 3.6e6; // the rain a full pipe can carry away, mm an hour
const $ = (id) => document.getElementById(id);
const scene = $('scene'), slider = $('rain'), pieces = $('pieces');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- the picture ----------
let picture;
try {
  picture = new Scene($('picture'));
} catch (e) {
  scene.querySelector('.street').insertAdjacentHTML('beforeend', '<p class="failed">This picture needs WebGL 2, which your browser does not offer.</p>');
  throw e;
}
const styles = getComputedStyle(document.documentElement); // colours live in street.css
picture.setPalette(Object.fromEntries(Scene.palette.map((k) => {
  const hex = styles.getPropertyValue('--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())).trim();
  return [k, [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 1.35)];
})));

// scale: pixels per unit; row: where the edge of the street stands; tall: units drawn for one metre of water, soil and pipe
let view = { w: 1, h: 1 }, small = false, scale = 40, row = 400, middle = 0, tall = 3.6, high = 13, detail = Math.min(1.5, devicePixelRatio || 1);
const AWAY = 22;
function resize() {
  const r = scene.getBoundingClientRect(), floor = scene.querySelector('.control').getBoundingClientRect().top - r.top;
  view = { w: r.width, h: r.height }; small = r.width <= 760;
  scale = small ? Math.max(r.width / 18, 20) : Math.min(r.width / 32, r.height / 18.5);
  tall = small ? 5 : 3.6; high = small ? 21 : 13; middle = small ? 0.9 : 0;
  row = floor - (small ? 7.2 : 5.35) * scale;
  $('stretch').textContent = `about ${Math.round((tall * LONG) / (2 * HALF))}`;
  fit(); outline();
}
function fit() { const c = $('picture'); c.width = Math.round(view.w * detail); c.height = Math.round(view.h * detail); }
const across = (x) => (x / LONG - 0.5) * 2 * HALF; // metres along the street to units
/** Where a place in the picture's space is on the screen, in page pixels. */
function project(x, y, z) {
  const k = AWAY / (AWAY + z);
  return { x: view.w / 2 + (x - middle) * k * scale, y: row - (high + (y - high) * k) * scale };
}

// ---------- the street ----------
const OPENING = 60;
let street, running = !still, used = false, drift = 0;
const grown = new Float32Array(COLS * ROWS);
function begin(minutes) {
  const planted = street ? [...street.green] : [];
  street = new Street(); planted.forEach((g, k) => street.plant(k, !!g));
  street.rain = +slider.value / 3.6e6; street.step(minutes * 60);
}
slider.value = OPENING;
begin(still ? 25 : 4); // the page opens a few minutes into a cloudburst; with reduced motion, on the flooded street

const groundData = new Float32Array(NX * NZ * 4), lineData = new Float32Array(NX * 4);
function upload(dt) {
  const { surface, pipe, soil } = street;
  for (let c = 0; c < NX * NZ; c++) {
    const i = c % NX, j = (c / NX) | 0, f = i + j * (NX + 1), h = surface.h[c], thin = Math.max(h, 0.003);
    groundData[4 * c] = surface.bed[c]; groundData[4 * c + 1] = h;
    groundData[4 * c + 2] = (0.5 * (surface.qx[f] + surface.qx[f + 1])) / thin; groundData[4 * c + 3] = (0.5 * (surface.qz[c] + surface.qz[c + NX])) / thin;
  }
  for (let i = 0; i < NX; i++) { lineData[4 * i] = pipe.level[i]; lineData[4 * i + 1] = soil[i] / SOIL.room; lineData[4 * i + 2] = street.top[i]; lineData[4 * i + 3] = street.top[i + (NZ - 1) * NX]; }
  for (let k = 0; k < grown.length; k++) grown[k] = street.green[k] ? Math.min(1, grown[k] + dt * 0.9) : Math.max(0, grown[k] - dt * 2);
  picture.upload(0, NX, NZ, groundData); picture.upload(1, NX, 1, lineData); picture.upload(2, COLS, ROWS, grown);
}
/** Height of the ground, and of the water if there is any, in units. x and z in units. */
function heightAt(x, z) {
  const a = clamp(((x / (2 * HALF) + 0.5) * NX - 0.5), 0, NX - 1.001), b = clamp((z / BACK) * NZ - 0.5, 0, NZ - 1.001), i = a | 0, j = b | 0;
  const H = (i, j) => street.surface.h[i + j * NX] + street.surface.bed[i + j * NX], u = a - i, v = b - j;
  return tall * ((H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v);
}

// ---------- changing the ground ----------
const buttons = Array.from({ length: COLS * ROWS }, (_, k) => {
  const b = document.createElement('button'), r = (k / COLS) | 0;
  b.type = 'button'; b.tabIndex = k ? -1 : 0; b.dataset.k = k; b.where = `Piece ${(k % COLS) + 1} of ${COLS}, ${['front side', 'middle', 'side of the houses'][r]}`;
  b.addEventListener('click', () => { use(); set(k, !street.green[k]); });
  b.addEventListener('focus', () => { hover = b.matches(':focus-visible') ? k : -1; });
  b.addEventListener('blur', () => { hover = -1; });
  return pieces.appendChild(b);
});
let hover = -1;
function outline() { // the buttons lie on the pieces they change, for the keyboard and for screen readers
  buttons.forEach((b, k) => {
    const x = (k % COLS) * 4 - HALF, z = ((k / COLS) | 0) * 3, y = heightAt(x + 2, z + 1.5), a = project(x, y, z), d = project(x + 4, y, z), top = project(x, y, z + 3).y;
    Object.assign(b.style, { left: `${a.x}px`, top: `${top}px`, width: `${d.x - a.x}px`, height: `${a.y - top}px` });
  });
}
function set(k, green) {
  street.plant(k, green);
  const b = buttons[k]; b.setAttribute('aria-pressed', green); b.setAttribute('aria-label', `${b.where}: ${green ? 'planted' : 'asphalt'}`);
  const any = street.green.some(Boolean); $('plant').textContent = any ? 'Back to asphalt' : 'Plant both sides';
}
buttons.forEach((_, k) => set(k, false));
pieces.addEventListener('keydown', (e) => {
  const k = +e.target.dataset.k, way = { ArrowLeft: k % COLS ? -1 : 0, ArrowRight: k % COLS < COLS - 1 ? 1 : 0, ArrowUp: k < COLS * (ROWS - 1) ? COLS : 0, ArrowDown: k >= COLS ? -COLS : 0 }[e.key];
  if (way === undefined) return;
  e.preventDefault(); buttons[k].tabIndex = -1; buttons[k + way].tabIndex = 0; buttons[k + way].focus();
});
/** The piece of street under a place on the screen, or -1. */
function pieceAt(px, py) {
  const x = (px - view.w / 2) / scale + middle, y = (row - py) / scale, slope = (y - high) / AWAY;
  const found = (z) => { const X = x + ((x - middle) / AWAY) * z; return Math.abs(X) < HALF ? Math.floor((X + HALF) / 4) + COLS * Math.min(ROWS - 1, Math.floor(z / 3)) : -1; };
  const edge = heightAt(x, 0);
  if (y < edge) return edge - y < 0.8 ? found(0) : -1;
  for (let z = 0; z < BACK; z += 0.1) if (y + slope * z < heightAt(x + ((x - middle) / AWAY) * z, z)) return found(z);
  return -1;
}
if (matchMedia('(pointer: coarse)').matches) $('hint').textContent = 'Tap or drag on the street to plant it.';
let brush = null;
const use = () => { used = true; running = true; };
const spot = (e) => { const r = scene.getBoundingClientRect(); return pieceAt(e.clientX - r.left, e.clientY - r.top); };
pieces.addEventListener('pointerdown', (e) => {
  const k = spot(e); if (e.button || k < 0) return;
  brush = { id: e.pointerId, green: !street.green[k], first: k, touch: e.pointerType === 'touch', moved: false }; pieces.setPointerCapture(e.pointerId);
  if (!brush.touch) { use(); set(k, brush.green); }
});
pieces.addEventListener('pointermove', (e) => {
  const k = spot(e);
  if (brush?.id === e.pointerId) {
    if (brush.touch && k !== brush.first && !brush.moved) { brush.moved = true; use(); set(brush.first, brush.green); }
    if (k >= 0 && (!brush.touch || brush.moved)) set(k, brush.green);
  }
  if (e.pointerType !== 'touch') { hover = k; pieces.style.cursor = k < 0 ? 'default' : 'pointer'; }
});
pieces.addEventListener('pointerup', () => { if (brush?.touch && !brush.moved) { use(); set(brush.first, brush.green); } brush = null; }); // a finger that scrolls the page plants nothing
for (const type of ['pointercancel', 'lostpointercapture']) pieces.addEventListener(type, () => { brush = null; });
pieces.addEventListener('pointerleave', () => { hover = -1; });
$('plant').addEventListener('click', () => {
  use(); const any = street.green.some(Boolean);
  for (let k = 0; k < COLS * ROWS; k++) set(k, !any && ((k / COLS) | 0) !== 1);
});

// ---------- the slider ----------
function setRain() {
  street.rain = +slider.value / 3.6e6; $('mm').textContent = slider.value;
  slider.setAttribute('aria-valuetext', `${slider.value} millimetres of rain an hour`);
}
slider.addEventListener('input', () => { use(); setRain(); });
$('restart').addEventListener('click', () => { use(); begin(0); setRain(); });
setRain();

// ---------- words ----------
let caption = '', lastWords = 0, wasDeep = 0, rising = 0;
function words(now) {
  if (now - lastWords < 150) return;
  lastWords = now;
  const deep = street.deepest() * 100, fill = street.filled(), b = street.balance(), planted = street.green.reduce((s, g) => s + g, 0), mm = +slider.value;
  rising += (deep - wasDeep - rising) * 0.3; wasDeep = deep;
  const back = street.drains.some((d) => d.flow < -0.001), pressed = fill > 0.985, flood = deep > 9 && pressed;
  $('full').textContent = Math.round(fill * 100); $('deep').textContent = Math.round(deep);
  $('clock').textContent = `Minute ${Math.floor(street.time / 60)}`;
  const text = flood && planted && rising < -0.02 ? 'The water sinks into the ground.'
    : flood && planted && b.beds > planted * 10 ? 'The beds are full too. Every sponge has a limit.'
    : flood ? (back ? 'The pipe is full. Water comes back up out of a drain.' : 'The pipe is full. The street is flooding.')
    : pressed && mm > 0 ? 'The pipe is full. It cannot take any more.'
    : planted >= COLS && deep < 3.5 && mm >= 40 ? 'Same rain, dry street.'
    : mm === 0 ? 'No rain. The water runs off.'
    : planted ? 'The beds hold back part of the rain.' : mm > CARRIES ? 'The pipe is filling up.' : 'The drains can take this rain.';
  if (text !== caption) $('caption').textContent = caption = text;
  $('pipe').lastElementChild.textContent = pressed ? 'full, under pressure' : `${Math.round(fill * 100)}% full`;
  $('drain').lastElementChild.textContent = back ? 'coming back up' : 'down to the pipe';
  $('soil').lastElementChild.textContent = planted ? `has taken in ${Math.round(b.soil + b.sunk)} m³` : 'stays dry under asphalt';
  $('run').dataset.deep = flood ? 1 : '';
  $('run').firstElementChild.textContent = flood ? 'Standing water' : 'Runoff';
  $('run').lastElementChild.textContent = flood ? 'it cannot leave' : 'rain that runs off the asphalt';
}
/** Put a name at the first of its places that is free. */
function name(el, places) {
  const p = places.find(Boolean);
  el.style.opacity = p ? 1 : 0;
  if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
}
function names() {
  const paved = (k) => !street.green[k];
  const under = (x, y) => project(across(x), y, 0), soilY = -PIPE.cover * tall * 0.56;
  name($('pipe'), [under(102.5, invert(102.5) * tall + PIPE.D * tall * 0.5)]);
  name($('soil'), [under(small ? 101 : 102.5, soilY)]);
  const d = under(82, soilY); d.x -= 0.66 * scale + $('drain').offsetWidth / 2; name($('drain'), [d]); // its line touches the shaft
  const on = (x, z, k) => paved(k) && paved(k - 1) && { ...project(across(x), heightAt(across(x), z), z) };
  const first = on(small ? 66 : 40, 4.5, small ? 11 : 10), second = on(small ? 85 : 100, 4.5, small ? 12 : 13), deep = $('run').dataset.deep;
  name($('run'), [deep && !small ? second : first, deep && !small ? first : second, on(small ? 66 : 40, 1.6, small ? 3 : 2), on(small ? 66 : 40, 7.5, small ? 19 : 18)]);
  name($('hint'), [!used && { ...project(small ? middle : across(100), heightAt(0, 1.5), small ? 1.9 : 2.2) }]);
}

// ---------- every frame ----------
let last = 0, visible = true, clock = 0, slow = 0, counted = 0, wet = OPENING / 100, walker = 3;
const watch = new ResizeObserver(resize); watch.observe(scene); watch.observe(scene.querySelector('.control'));
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(scene);
resize();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (!visible) return;
  if (running) {
    street.step(dt * PACE); clock += dt;
    let speed = 0; for (const u of street.pipe.u) speed += u / NX;
    drift = (drift + dt * speed * 2.4) % 1000; walker += dt * 0.75; if (walker > HALF + 6) walker = -HALF - 6;
  }
  wet += (+slider.value / 100 - wet) * Math.min(1, dt * 3);
  upload(dt);
  const spots = street.drains.map((d) => across(d.x)), falls = street.drains.map((d) => clamp(Math.sign(d.flow) * Math.sqrt(Math.abs(d.flow) / 0.06), -1, 1));
  const at0 = (invert(LONG / 2) + PIPE.D / 2) * tall, slope = (PIPE.S * tall * LONG) / (2 * HALF);
  picture.draw({ view: [view.w, view.h], cam: [high, AWAY], frame: [scale, row, middle, tall], pipe: [at0, slope, (PIPE.D / 2) * tall, drift], drains: spots, falls, levels: street.drains.map((d) => street.pipe.level[d.i]),
    ratio: detail, time: clock + 7, rain: wet, hover, walker });
  words(now); names();
  // A slow graphics chip gets a coarser picture instead of a jerky one.
  slow += dt; if (++counted === 40) {
    if (slow / 40 > 0.024 && detail > 0.6) { detail *= 0.8; fit(); }
    slow = counted = 0;
  }
}
requestAnimationFrame(frame);
