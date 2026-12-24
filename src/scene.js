// Draws the street block with WebGL 2: the model, its shadows, the mirror image in the wet street, the water and the rain.
// The water comes from the simulation: where it stands, how high, and which way it runs. The light is decoration.
import { model, STRIDE, DEEP, LAMPS } from './model.js?v=202612242301';
import { LONG, WIDE, NX, NZ, PIECES, DRAINS, DOOR, HOLLOW, LOW, ground } from './street.js?v=202612242301';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const MIRROR = 0.14; // height of the mirror plane, m
const LIGHTS = [...LAMPS.map(([x, y, z]) => [x, ground(x, z) + y, z]), [27.6, 1.7, 14], [32.6, 1.7, 14], [11.2, 1.6, 14.2], [16, 1.6, 14.2], [37.3, 1.6, 14.2], [41.6, 1.6, 14.2]];

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DShadow;
#define PIECES ${PIECES.length}
#define DRAINS ${DRAINS.length}
#define LIGHTS ${LIGHTS.length}
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float dice(int i, int j){ uint x = uint(i) * 1664525u + uint(j) * 1013904223u; x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return float(x >> 8) / 16777216.; }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float along(float x){ return .02 * (sqrt((x - ${LOW}.) * (x - ${LOW}.) + 9.) - 3.); }
float ground(vec2 q){ float a = along(q.x), z = q.y; return z < 3. ? a + .02 * (3. - z) : z < 9. ? a + .02 * (3. - abs(z - 6.)) : z < 12. ? a + .02 * (z - 9.) : a + .18 + .015 * (z - 12.); }
`;
const PLACE = `uniform float grown[PIECES]; uniform float time, wind;
in vec3 p, n, c, foot; in vec4 k; in float piece;
vec3 placed(){
  vec3 q = p; int i = int(abs(piece) + .5) - 1;
  if (piece > .5) { float g = grown[i]; if (foot.y > 50.) q.y -= (1. - g) * .4; else { float t = clamp(g * 1.7 - .7 * hash(foot.xz), 0., 1.); t = 1. + 2.2 * pow(t - 1., 3.) + 1.2 * pow(t - 1., 2.); q = foot + (p - foot) * t; } }
  else if (piece < -.5) { float g = grown[i]; if (foot.y > 50.) q.y -= g * .45; else { float t = 1. - smoothstep(0., .55, g); q = foot + (p - foot) * t; } }
  if (k.z == 3. || k.z == 14.) { float h = max(0., p.y - foot.y); q.xz += vec2(1., .35) * wind * min(h, 5.) * (.012 * sin(time * 2.1 + p.x * .8 + p.z) + .006 * sin(time * 5.3 + p.x * 3.) + .01); }
  return q;
}
`;
const DEPTH_V = HEAD + PLACE + `uniform mat4 cam; void main(){ vec3 q = placed(); if (k.z == 6.) q.y = -99.; gl_Position = cam * vec4(q, 1.); }`;
const DEPTH_F = HEAD + `void main(){}`;
const SOLID_V = HEAD + PLACE + `uniform mat4 cam; uniform float mirror; out vec3 at, no, co; out vec2 uv; flat out vec2 what;
void main(){ at = placed(); no = n; co = c; uv = k.xy; what = k.zw; vec3 q = at; if (mirror > .5) q.y = 2. * ${MIRROR} - q.y; gl_Position = cam * vec4(q, 1.); }`;
// Light that every surface shares: the open sky, the sun with its shadow, the lamps, and the shop windows.
const LIGHT = `uniform sampler2DShadow sunMap, skyMap; uniform mat4 sunCam, skyCam; uniform vec3 eye, sunDir, sunColor, skyColor, skyLow, lampColor; uniform vec4 lights[LIGHTS]; uniform float wet;
float sunlit(vec3 q, vec3 N){ vec3 s = (sunCam * vec4(q + N * .05 + sunDir * .04, 1.)).xyz * .5 + .5; float a = 0., t = hash(gl_FragCoord.xy) * 6.28; for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + .5) / 6.) * .0013, w = float(i) * 2.4 + t; a += texture(sunMap, vec3(s.xy + r * vec2(cos(w), sin(w)), s.z - .0008)); } return a / 6.; }
float open(vec3 q, vec3 N){ vec3 s = (skyCam * vec4(q + N * .5 + vec3(0., .06, 0.), 1.)).xyz * .5 + .5; float a = 0., t = hash(gl_FragCoord.yx) * 6.28; for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.) * .026, w = float(i) * 2.4 + t; a += texture(skyMap, vec3(s.xy + r * vec2(cos(w), sin(w)), s.z - .001)); } return a / 9.; }
vec3 lit(vec3 q, vec3 N, float soft){
  float up = .5 + .5 * N.y, ao = mix(.34, 1., open(q, N)); vec3 l = mix(skyLow, skyColor, up) * ao;
  float d = dot(N, sunDir); l += sunColor * max(0., mix(d, .5 + .5 * d, soft)) * (max(sunColor.r, .01) > .02 ? sunlit(q, N) : 0.);
  for (int i = 0; i < LIGHTS; i++) { vec3 v = lights[i].xyz - q; float r2 = dot(v, v); l += lampColor * lights[i].w * max(0., mix(dot(N, v) / sqrt(r2), 1., .22 + soft * .4)) / (1.1 + r2 * .42); }
  return l;
}
`;
// The picture in the wet street: the mirror image, smeared up and down by the rough ground.
const MIRROR_F = `uniform sampler2D mirrored; uniform mat4 cam;
vec3 reflected(vec3 q, vec2 bend, float rough){ vec4 s = cam * vec4(q.x, 2. * ${MIRROR} - q.y, q.z, 1.); vec2 u = s.xy / s.w * .5 + .5; vec3 sum = vec3(0.); float all = 0., j = hash(gl_FragCoord.xy) - .5;
  for (int i = -3; i <= 3; i++) { float f = (float(i) + j) / 3., w = exp(-f * f * 2.); vec2 o = u + bend * vec2(.6, 1.) + vec2(.12 * f * f * sign(f), f) * rough; sum += w * min(texture(mirrored, clamp(o, .002, .998)).rgb, vec3(6.)); all += w; } return sum / all; }
vec2 rings(vec2 q, float t, float cell){ vec2 g = floor(q / cell), s = vec2(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 id = g + vec2(i, j); float seed = hash(id), life = t * (1.1 + seed) + seed * 9., turn = floor(life), age = fract(life); vec2 m = (id + .2 + .6 * vec2(hash(id + turn * 1.7), hash(id * 1.3 + turn))) * cell, d = q - m; float r = length(d), w = (r - age * cell * .95) / (cell * .09); s += d / (r + 1e-4) * exp(-w * w) * w * (1. - age) * (1. - age); } return s; }
`;
const SOLID_F = HEAD + LIGHT + MIRROR_F + `in vec3 at, no, co; in vec2 uv; flat in vec2 what; out vec4 color;
uniform float time, mirror, night, storm, drowned, drift, hover, marks; uniform sampler2D sign_, line; uniform vec4 shafts[DRAINS]; uniform float grown[PIECES]; uniform vec3 paper;
float stripe(float v, float a, float b, float e){ return smoothstep(a - e, a + e, v) * (1. - smoothstep(b - e, b + e, v)); }
float tile(vec2 q, float gap){ vec2 f = abs(fract(q) - .5); return smoothstep(.5, .5 - gap, max(f.x, f.y)); }
int pieceAt(vec2 q){ return q.y < 3. ? int(q.x / 8.) : q.y > 9. && q.y < 12. ? 8 + int(q.x / 8.) : q.y > 15. && q.x > 44. && q.x < 56. ? 16 + 2 * int((q.x - 44.) / 6.) + int((q.y - 15.) / 6.) : -1; }
void main(){
  if (mirror > .5 && at.y < ${MIRROR} - .1) discard;
  float kind = what.x; vec3 N = normalize(no), V = normalize(eye - at), base = co, glow = vec3(0.); float soft = 0., gloss = 0., px = length(fwidth(at));
  if (kind != 3. && kind != 14. && dot(N, V) < 0.) N = -N;
  float damp = wet, mirrorAmount = 0., rough = .05; vec2 bend = vec2(0.);
  if (kind == 3.) { vec2 d = abs(uv - .5) * 2.; if (d.x * d.x + d.y * d.y * (1. + d.x) > 1.) discard; soft = .55; base *= 1.05; }
  else if (kind == 14.) { soft = .7; }
  else if (kind == 0.) { // street surfaces
    vec2 q = at.xz; float a = fbm(q * vec2(.35, .8)), fine = noise(q * 19.), grit = mix(noise(q * 60.), .5, smoothstep(.01, .05, px));
    bool walk = q.y > 12. && q.y < 15.5 && !(q.x > 44. && q.x < 56.), cross_ = q.y > 12. && q.y < 15. && !walk;
    base = vec3(.062, .066, .074) * (.72 + .55 * a) * (.8 + .4 * grit);
    float patch_ = smoothstep(.62, .64, noise(floor(q / vec2(3.7, 1.7)) + 3.1)) * tile(q / vec2(3.7, 1.7), .03); base *= 1. - .22 * patch_;
    float e = max(.012, px * .7); vec3 white = vec3(.55, .54, .5) * (.55 + .5 * smoothstep(.25, .6, fbm(q * 3.)));
    if (walk) { vec2 s = vec2(q.x / .8 + .5 * mod(floor(q.y / .5), 2.), q.y / .5); base = vec3(.31, .29, .26) * (.78 + .34 * hash(floor(s) + 2.)) * (.86 + .28 * fine) * mix(.52, 1., tile(s, .035 + px)); }
    else if (cross_ || (abs(q.y - 2.8) < .2) || (abs(q.y - 9.2) < .2)) { vec2 s = vec2(q.x / .2 + .5 * mod(floor(q.y / .2), 2.), q.y / .2); base = vec3(.17, .165, .16) * (.62 + .7 * hash(floor(s))) * mix(mix(.35, 1., tile(s, .16)), .85, smoothstep(.02, .06, px)); }
    else if (q.y > 3. && q.y < 9.) {
      float zebra = stripe(q.x, 36.6, 39.4, e) * stripe(fract((q.y - 3.) / 1.), .24, .76, e); float dash = stripe(q.y, 5.94, 6.06, e) * stripe(fract(q.x / 4.), .1, .6, e * .3) * (1. - stripe(q.x, 35.4, 40.6, .01));
      base = mix(base, white, max(zebra, dash) * .92); base *= 1. - .16 * (exp(-pow((abs(abs(q.y - 6.) - 1.5) - .75) / .28, 2.)));
      vec2 m = q - vec2(13.4, 4.4); m.x -= clamp(round(m.x / 27.), 0., 1.) * 27.; float r = length(m); if (r < .42) base = vec3(.075, .07, .066) * (.6 + .8 * tile(m / .1, .2)) * smoothstep(.42, .38, abs(r - .02)); // manholes
    } else if (q.y < 3. || q.y < 12.) { float x = q.x / 4., bay = stripe(abs(fract(x + .5) - .5) * 4., -1., .05, e); base = mix(base, white, bay * (q.y < 3. ? stripe(q.y, .3, 2.55, e) : stripe(q.y, 9.45, 11.7, e)) * .8); }
    else { float x = (q.x - 44.) / 3.; base = mix(base, white, stripe(abs(fract(x + .5) - .5) * 3., -1., .05, e) * (stripe(q.y, 16., 20.6, e) + stripe(q.y, 21.6, 26.2, e)) * .8); }
    int i = pieceAt(q); if (float(i) == hover && i >= 0) base = mix(base, base * 1.6 + vec3(.05, .11, .03), .8);
    float puddle = smoothstep(.5, .62, fbm(q * vec2(.42, .9) + 4.)); float smooth_ = walk ? .35 : 1.;
    vec2 r = (rings(q, time * 1.3, .5) + rings(q + 7.7, time * 1.1, .31)) * storm * smoothstep(.09, .02, px); bend = r * .02 * (.35 + puddle) + (vec2(fine, grit) - .5) * .008;
    rough = mix(.11, .012, puddle); mirrorAmount = wet * mix(.4, 1., puddle) * smooth_; base *= mix(1., .58, wet * (.6 + .4 * puddle)); N = normalize(N + vec3(r.x, 0., r.y) * .15);
  } else if (kind == 1.) { // windows
    float seed = what.y; bool car = seed > .965, shop = seed > .885 && !car; float room = fract(seed * 37.7), on_ = shop ? 1. : car ? 0. : step(.42, room);
    vec3 R = reflect(-V, N); base = vec3(.012, .016, .02); float f = .05 + .95 * pow(1. - max(0., dot(N, V)), 5.);
    vec3 sky = mix(skyLow * .8, skyColor, smoothstep(-.1, .5, R.y)) * (car ? 1.15 : .85) + sunColor * .1; glow = sky * (f + (car ? .28 : .2));
    if (seed > .9995) glow = vec3(0.);
    if (on_ > 0.) { vec2 w = uv; float curtain = shop ? 0. : smoothstep(.34, .3, abs(w.x - .5) + .06 * sin(w.y * 9. + seed * 60.) * .3); float lampy = exp(-3.5 * length((w - vec2(.5, .8)) * vec2(1., .8)));
      vec3 warm = shop ? mix(vec3(1., .5, .2), vec3(1., .68, .36), w.y) * (.65 + .8 * exp(-9. * pow(abs(w.y - .78), 2.))) : mix(vec3(1., .56, .24), vec3(1., .7, .42), curtain * .6) * (.38 + .9 * lampy) * mix(.55, 1., curtain);
      if (shop) { float shelf = stripe(w.y, .3, .33, .008) + stripe(w.y, .52, .55, .008), jar = step(.35, hash(floor(vec2(w.x * 26., w.y * 4.5)) + seed)) * stripe(fract(w.x * 26.), .2, .8, .1) * stripe(fract(w.y * 4.5 + .62), .08, .55, .05); warm *= 1. - .55 * clamp(shelf, 0., 1.) - .42 * jar * step(.2, w.y) * step(w.y, .74); }
      bool ours = shop && at.x > 25. && at.x < 35.; glow += warm * night * (shop ? 1.7 : .95) * (ours ? 1. - drowned : 1.); }
  } else if (kind == 4.) { glow = co * mix(.12, 5.5, night); }
  else if (kind == 5.) { vec2 s = vec2(uv.x / .24, uv.y / .3); s.x += .5 * mod(floor(s.y), 2.); vec2 f = fract(s); float far = smoothstep(.05, .16, px); base *= mix((.66 + .5 * hash(floor(s) + what.y * 9.)) * (.62 + .5 * smoothstep(0., .35, f.y)) * (.82 + .25 * sin(f.x * 3.14)), .84, far); base *= .85 + .3 * fbm(at.xz * .7); gloss = .5; }
  else if (kind == 7.) { float m = texture(sign_, vec2(uv.x, 1. - uv.y)).r; if (m < .4) discard; glow = co * night * 1.1 * (1. - drowned); }
  else if (kind == 8.) { float a = fbm(at.xz * 2.2), b = noise(at.xz * 14.); base = mix(vec3(.05, .035, .022), vec3(.1, .15, .035), smoothstep(.28, .62, a + .2 * b)) * (.7 + .6 * b); if (what.y > .5) base = mix(vec3(.12, .15, .04), vec3(.2, .12, .06), smoothstep(.5, .7, fbm(at.xz * .9 + 5.))) * (.7 + .6 * b); }
  else if (kind == 9.) { if (what.y > 8.5) base *= .72 + .4 * smoothstep(.2, .6, fract(uv.y / .09)); else if (what.y > 7.5) base *= .5 + .6 * step(.4, fract(uv.y / .12)); else { base = mix(co, vec3(.82, .76, .64), step(.5, fract(uv.x))); if (what.y > 1.5 && uv.y < .28 + .0 && length(vec2(fract(uv.x * 2.) - .5, (uv.y - .3) * 1.4)) > .5) discard; soft = .3; } }
  else if (kind == 10.) { gloss = 1.; }
  else if (kind == 11.) { base *= .9 + .16 * fbm(uv * 1.7 + what.y * 40.) + .05 * noise(uv * 40.); base *= mix(.72, 1., smoothstep(-.1, 1.1, uv.y + .5 * noise(uv * 2.3))); damp *= .5; }
  else if (kind == 12.) { vec2 s = vec2(uv.x / .24, uv.y / .08); s.x += .5 * mod(floor(s.y), 2.); float far = smoothstep(.02, .055, px); base *= mix(mix(1.25, .72 + .5 * hash(floor(s)), tile(s * vec2(1., 1.), .1)), .98, far) * (.86 + .28 * fbm(uv * .8)); damp *= .6; }
  else if (kind == 13.) { base *= .72 + .5 * noise(at.xz * 24.) + .15 * fbm(at.xz); if (hover > 19.5) { int i = int(hover); float x0 = i == 20 ? 9. : i == 21 ? 25. : 56., x1 = i == 20 ? 18. : i == 21 ? 35. : 64.; if (at.x > x0 && at.x < x1) base = base * 1.5 + vec3(.03, .09, .02); } }
  if (kind == 6.) { // the cut through the ground, with the sewer pipe drawn larger than it is
    vec2 q = uv; float top = ground(at.xz), y = q.y - top, x = q.x; bool frontal = at.z < .01; float n1 = fbm(q * vec2(1.1, 1.6)), n2 = noise(q * 9.);
    base = mix(vec3(.115, .07, .042), vec3(.07, .045, .03), smoothstep(-.5, -3., y)) * (.62 + .8 * n1) * (.85 + .3 * n2);
    vec2 s = q * vec2(1.5, 1.9), id = floor(s), o = vec2(hash(id + 3.), hash(id + 8.)) * .6 + .2; float st = length((fract(s) - o) * vec2(1., 1.3)) / (.08 + .13 * hash(id)); if (hash(id + 1.) > .52) base = mix(base, vec3(.17, .15, .13) * (.6 + .5 * hash(id)), smoothstep(1., .85, st));
    base = mix(base, vec3(.13, .125, .118) * (.55 + .7 * noise(q * 13.)), smoothstep(-.52 - .06 * n1, -.48, y)); base = mix(base, vec3(.035, .036, .04), smoothstep(-.17, -.16, y));
    if (frontal) {
      int i = int(x / 8.); float g = grown[clamp(i, 0, 7)]; vec4 d = texture(line, vec2(x / ${LONG}., .5)); // d: pipe filling, wet depth of the soil
      float bed = g * stripe(fract(x / 8.) * 8., .1, 7.9, .03) * step(-1.05, y); vec3 earth = vec3(.075, .045, .026) * (.7 + .6 * n1) * (.8 + .4 * n2); earth = mix(earth, earth * vec3(.42, .62, .85) + vec3(.0, .012, .02), smoothstep(.06, 0., -y - .2 - d.y)); base = mix(base, earth, bed);
      float c = -2.12 - .004 * (x - 32.), v = (q.y - c) / .46; vec3 stone = vec3(.24, .225, .205) * (.75 + .35 * noise(q * vec2(3., 11.))) * (1. - .5 * stripe(fract(x / 4.), .0, .012, .003)); 
      base = mix(base, stone, stripe(v, -1.24, 1.24, .02)); float in_ = stripe(v, -1., 1., .015), shaft = 0., sv = 0., sf = 0.;
      for (int k = 0; k < DRAINS; k++) { float dx = abs(x - shafts[k].x), up = step(c, q.y) * step(q.y, top - .02); base = mix(base, stone, up * step(v, 9.) * step(1.05, v) * (1. - smoothstep(.36, .37, dx))); float m = up * (1. - smoothstep(.27, .28, dx)); if (m > .5) { shaft = 1.; sv = (q.y - c - .46) / (top - c - .46); sf = shafts[k].z; sv = sv < shafts[k].y ? 1. : 0.; if (sv < .5 && sf > .02) sv = sf * .75 * smoothstep(.16 + .06 * sin(q.y * 9. + time * 14.), .04, dx) * (.6 + .4 * noise(vec2(x * 24., q.y * 3. + time * 9.))); } }
      vec3 dark = vec3(.018, .02, .022) * (1.3 + .8 * abs(v)); float level = d.x * 2. - 1. + .015 * sin(x * 3. - drift * 4.) * step(d.x, .98), w = smoothstep(level + .02, level - .02, v), stream = fbm(vec2(x * .55 - drift, v * 2.6)), press = smoothstep(.96, 1., d.x);
      vec3 water = mix(vec3(.012, .075, .1), vec3(.045, .2, .25), smoothstep(.35, .7, stream)) * (.75 + .5 * smoothstep(-1., 1., v)) + vec3(.2, .45, .5) * smoothstep(.06, 0., abs(v - level)) * (1. - press);
      if (in_ > .5) { base = mix(dark, dark, 1.); glow = water * w * (1.1 + .5 * press); } if (shaft > .5 && v > .96) { base = dark; glow = vec3(.03, .15, .19) * sv * (.9 + .5 * noise(vec2(x * 7., q.y * 4. + time))); }
      base *= 1.; glow *= .9;
    }
    float fade = smoothstep(-${DEEP}, -${DEEP} + .9, q.y); vec3 c = base * (mix(skyLow, skyColor, .6) * 1.5 + lampColor * .28) * mix(.25, 1., fade) * (frontal ? 1. : .55) + glow; color = vec4(c, 1.); return;
  }
  if (kind != 0. && kind != 1. && kind != 4.) { base *= mix(1., .74, damp * smoothstep(-.3, .6, N.y + .3)); }
  vec3 l = lit(at, N, soft), c = base * l + glow;
  if (kind == 3. || kind == 14.) c += base * sunColor * .5 * pow(max(0., dot(-V, sunDir)), 3.);
  if (gloss > 0. || (damp > .1 && N.y > .5 && kind != 0. && kind != 3. && kind != 14.)) { vec3 R = reflect(-V, N), H = normalize(V + sunDir); float f = .04 + .7 * pow(1. - max(0., dot(N, V)), 4.); c += (mix(skyLow, skyColor, smoothstep(-.2, .6, R.y)) * f * 1.4 + sunColor * pow(max(0., dot(N, H)), 90.) * 1.6) * max(gloss, damp * .55); for (int i = 0; i < 4; i++) { vec3 v = lights[i].xyz - at; c += lampColor * lights[i].w * pow(max(0., dot(R, normalize(v))), 60.) * 1.4 * gloss / (1. + dot(v, v) * .02); } }
  if (kind == 0. && mirror < .5 && mirrorAmount > .01) { float f = .035 + .75 * pow(1. - max(0., dot(N, V)), 3.2); c = c * (1. - f * mirrorAmount) + reflected(at, bend, rough) * f * mirrorAmount * 1.25; }
  color = vec4(c, 1.);
}`;
// Water that stands or runs on the street. Its height comes from the simulation.
const WATER_V = HEAD + `in vec3 q; uniform mat4 cam; uniform sampler2D level; out vec3 at; out vec2 flow; out float side, deep;
void main(){ vec2 xz = q.xy; vec4 s = textureLod(level, xz / vec2(${LONG}., ${WIDE}.), 0.); float y = s.r; side = q.z; flow = s.ba; if (q.z > -.5) { xz.y = 0.; float g = ground(vec2(xz.x, .01)); y = mix(g - .04, max(g - .04, s.r), q.z); } deep = s.r - ground(vec2(xz.x, .01)); at = vec3(xz.x, y, xz.y); gl_Position = cam * vec4(at, 1.); }`;
const WATER_F = HEAD + LIGHT + MIRROR_F + `in vec3 at; in vec2 flow; in float side, deep; out vec4 color; uniform float time, storm, grown[PIECES];
int pieceAt(vec2 q){ return q.y < 3. ? int(q.x / 8.) : q.y > 9. && q.y < 12. ? 8 + int(q.x / 8.) : q.y > 15. && q.x > 44. && q.x < 56. ? 16 + 2 * int((q.x - 44.) / 6.) + int((q.y - 15.) / 6.) : -1; }
vec2 ripple(vec2 p){ float e = .06, a = noise(p) + .5 * noise(p * 2.3 + 5.); return vec2(noise(p + vec2(e, 0.)) + .5 * noise((p + vec2(e, 0.)) * 2.3 + 5.) - a, noise(p + vec2(0., e)) + .5 * noise((p + vec2(0., e)) * 2.3 + 5.) - a) / e; }
void main(){
  if (side > -.5) { if (deep < .012) discard; float t = side; vec3 c = mix(vec3(.02, .07, .08), vec3(.08, .2, .21), t) * (skyColor * 2. + lampColor * .4) + skyColor * .9 * smoothstep(.8, 1., t); color = vec4(c * .8, .8); return; }
  vec2 q = at.xz; if (q.y > 15.02 && (q.x < 44. || q.x > 56.)) discard;
  int i = pieceAt(q); float g = i >= 0 ? grown[i] : 0., depth = at.y - (ground(q) - ${HOLLOW} * g); if (depth < .004) discard;
  float a0 = fract(time * .45), a1 = fract(time * .45 + .5), m = abs(a0 * 2. - 1.), quick = length(flow); vec2 v = flow * min(1., 1.6 / max(quick, .01)) * 1.4;
  vec2 b = mix(ripple((q - v * a0) * 3.1), ripple((q - v * a1) * 3.1 + 9.), m) * (.3 + 1.1 * min(quick * 2.2, 1.)) + ripple(q * 1.3 + time * .25) * .25, r = (rings(q, time * 1.3, .55) + rings(q + 3.1, time, .36) * .8) * storm * smoothstep(.09, .02, length(fwidth(q)));
  vec3 V = normalize(eye - at), N = normalize(vec3(-b.x * .05 - r.x * .1, 1., -b.y * .05 - r.y * .1)); float f = .03 + .97 * pow(1. - max(0., dot(N, V)), 4.);
  vec3 light = lit(at, vec3(0., 1., 0.), 0.), body = vec3(.2, .28, .27) * light; float thick = 1. - exp(-depth * 15.);
  vec3 H = normalize(V + sunDir); vec3 mirror_ = reflected(at, b * .007 + r * .016, .006 + .008 * storm) * 1.25 + sunColor * pow(max(0., dot(N, H)), 260.) * 4.;
  float edge = smoothstep(.035, .008, depth) * .3 + smoothstep(.35, .9, quick) * .18 * smoothstep(.45, .7, noise(q * 7. - v * time * .1)); body += light * edge;
  f = clamp(.3 + f * 1.5, 0., .92) * smoothstep(.0, .03, depth); float al = 1. - (1. - f) * (1. - thick * .86);
  color = vec4(mirror_ * f + body * thick * .86 * (1. - f), al);
}`;
const RAIN_V = HEAD + `in vec2 q; uniform mat4 cam; uniform vec2 view; uniform float time, storm; uniform vec4 lights[LIGHTS]; uniform vec3 lampColor, skyColor; out vec2 uv; out vec3 tint;
void main(){ int i = gl_InstanceID; vec2 h = vec2(dice(i, 1), dice(i, 2)); float fall = fract(dice(i, 3) + time * (.62 + .16 * dice(i, 4))), y = 18. - 19. * fall; vec3 a = vec3(h.x * 66. - 1.2 - y * .07, y, h.y * 27.6 - .3), b = a + vec3(.045, .62, 0.);
  float low = ground(a.xz); vec4 A = cam * vec4(a, 1.), B = cam * vec4(b, 1.); vec2 d = normalize((B.xy / B.w - A.xy / A.w) * view); float r = .75; vec4 P = q.x < .5 ? A : B; P.xy += vec2(-d.y, d.x) * q.y * r / view * 2. * P.w; uv = vec2(q.x, q.y);
  vec3 l = skyColor * .55; for (int k = 0; k < 6; k++) { vec3 v = lights[k].xyz - a; l += lampColor * lights[k].w * .5 / (1. + dot(v, v) * .5); } tint = l * step(h.y + h.x * .0, 2.) * step(low, a.y) * step(dice(i, 5), storm); gl_Position = P; }`;
const RAIN_F = HEAD + `in vec2 uv; in vec3 tint; out vec4 color; void main(){ float s = (1. - abs(uv.y)) * uv.x * (1.2 - uv.x) * 1.5; color = vec4(tint * s * .62, 0.); }`;
const SPLASH_V = HEAD + `in vec2 q; uniform mat4 cam; uniform vec2 view; uniform float time, storm; uniform sampler2D level; uniform vec3 skyColor, lampColor; uniform vec4 lights[LIGHTS]; out vec2 uv; out float age; out vec3 tint;
void main(){ int i = gl_InstanceID; float t = time * 3.4 + dice(i, 3) * 7.; int turn = int(floor(t)); age = fract(t); vec2 h = vec2(dice(i, turn * 2 + 10), dice(i, turn * 2 + 11)) * vec2(${LONG}., 15.); float y = max(ground(h), textureLod(level, h / vec2(${LONG}., ${WIDE}.), 0.).r); vec3 a = vec3(h.x, y, h.y);
  vec4 A = cam * vec4(a, 1.); float s = (.05 + .11 * age) * cam[1][1] * view.y * .5; vec2 o = vec2(q.x * 2. - 1., (q.y * .5 + .5) * 1.1); uv = o; A.xy += o * s / view * 2.; gl_Position = A; tint = skyColor * .9; for (int k = 0; k < 6; k++) { vec3 v = lights[k].xyz - a; tint += lampColor * lights[k].w * .5 / (1. + dot(v, v) * .5); } tint *= step(dice(i, 5), storm); }`;
const SPLASH_F = HEAD + `in vec2 uv; in float age; in vec3 tint; out vec4 color; void main(){ float r = length(uv * vec2(1., 1.25)), w = exp(-pow((r - .75) / .16, 2.)) * smoothstep(0., .2, uv.y); color = vec4(tint * w * (1. - age) * .5, 0.); }`;
const GLOW_V = HEAD + `in vec2 q; uniform mat4 cam; uniform vec2 view; uniform vec4 lights[LIGHTS]; uniform float size; out vec2 uv; flat out float power; void main(){ vec4 A = cam * vec4(lights[gl_InstanceID].xyz, 1.); uv = vec2(q.x * 2. - 1., q.y); power = lights[gl_InstanceID].w; A.xy += uv * size * cam[1][1] * vec2(view.y / view.x, 1.); gl_Position = A; }`;
const GLOW_F = HEAD + `in vec2 uv; flat in float power; out vec4 color; uniform vec3 lampColor; void main(){ float r = length(uv); color = vec4(lampColor * power * (exp(-r * r * 9.) * .055 + exp(-r * 5.5) * .05) * (1. - smoothstep(.7, 1., r)), 0.); }`;
const FULL_V = HEAD + `in vec2 q; out vec2 uv; void main(){ uv = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;
const BACK_F = HEAD + `in vec2 uv; out vec4 color; uniform vec3 backTop, backLow; uniform float time, storm, aspect; void main(){ float c = fbm(vec2(uv.x * 2.4 * aspect + time * .012, uv.y * 3.2)); vec3 b = mix(backLow, backTop, smoothstep(.12, .95, uv.y + (c - .5) * .28)); color = vec4(b * (.86 + .3 * c) * mix(.42, 1., smoothstep(0., .45, uv.y)), 1.); }`;
const BLUR_F = HEAD + `in vec2 uv; out vec4 color; uniform sampler2D from; uniform vec2 step_; uniform float cut; void main(){ vec3 s = vec3(0.); float t = 0.; for (float i = -6.; i <= 6.; i++) { float w = exp(-i * i / 14.); vec3 c = min(texture(from, uv + step_ * i).rgb, vec3(9.)); s += w * c * smoothstep(cut, cut * 2. + .001, max(c.r, max(c.g, c.b))); t += w; } color = vec4(s / t, 1.); }`;
const LAST_F = HEAD + `in vec2 uv; out vec4 color; uniform sampler2D sharp, soft, wide_; uniform float expose, fadeTop;
vec3 film(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){ vec3 c = texture(sharp, uv).rgb + texture(soft, uv).rgb * .16 + texture(wide_, uv).rgb * .2; c *= 1. - .35 * smoothstep(.45, 1., length((uv - .5) * vec2(1.05, 1.))); c = film(c * expose); color = vec4(pow(c, vec3(1. / 2.2)) + (hash(gl_FragCoord.xy) - .5) / 200., 1.); }`;

export class Scene {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('WebGL 2 is not available');
    this.canvas = canvas; this.deepColor = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    const make = (v, f) => this.#program(v, f);
    this.depth = make(DEPTH_V, DEPTH_F); this.solid = make(SOLID_V, SOLID_F); this.water = make(WATER_V, WATER_F); this.rain = make(RAIN_V, RAIN_F); this.splash = make(SPLASH_V, SPLASH_F); this.glow = make(GLOW_V, GLOW_F); this.back = make(FULL_V, BACK_F); this.blur = make(FULL_V, BLUR_F); this.last = make(FULL_V, LAST_F);
    const data = model(), fields = [['p', 3], ['n', 3], ['c', 3], ['k', 4], ['foot', 3], ['piece', 1]]; this.count = data.length / STRIDE;
    this.solidShape = this.#shape(this.solid, data, STRIDE, fields); this.depthShape = this.#shape(this.depth, this.solidShape.buffer, STRIDE, fields);
    const w = [], sx = 160, sz = 68; // the water: a sheet over the block, and its edge at the cut
    for (let i = 0; i < sx; i++) for (let j = 0; j < sz; j++) { const X = [(i / sx) * LONG, ((i + 1) / sx) * LONG], Z = [(j / sz) * WIDE, ((j + 1) / sz) * WIDE]; w.push(X[0], Z[0], -1, X[1], Z[0], -1, X[1], Z[1], -1, X[0], Z[0], -1, X[1], Z[1], -1, X[0], Z[1], -1); }
    for (let i = 0; i < sx; i++) { const a = (i / sx) * LONG, b = ((i + 1) / sx) * LONG; w.push(a, 0.2, 0, b, 0.2, 0, b, 0.2, 1, a, 0.2, 0, b, 0.2, 1, a, 0.2, 1); }
    this.waterShape = this.#shape(this.water, new Float32Array(w), 3, [['q', 3]]); this.waterCount = w.length / 3;
    const strip = new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]); this.rainShape = this.#shape(this.rain, strip, 2, [['q', 2]]); this.splashShape = this.#shape(this.splash, strip, 2, [['q', 2]]); this.glowShape = this.#shape(this.glow, strip, 2, [['q', 2]]);
    const full = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]); for (const k of ['back', 'blur', 'last']) this[k + 'Shape'] = this.#shape(this[k], full, 2, [['q', 2]]);
    this.levelMap = this.#texture(); this.line = this.#texture(); this.signMap = this.#texture(); this.#sign();
    this.sunMap = this.#shadow(2048); this.skyMap = this.#shadow(1024); this.dirty = true; this.grown = new Float32Array(PIECES.length);
    this.skyCam = this.#flat([0.0001, 1, 0.0001], 0.5);
  }
  #program(vert, frag) {
    const { gl } = this, prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const known = {}; return { prog, at: (name) => (known[name] ??= gl.getUniformLocation(prog, name)) };
  }
  #shape({ prog }, data, stride, fields) {
    const { gl } = this, vao = gl.createVertexArray(), old = data instanceof WebGLBuffer, buffer = old ? data : gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); if (!old) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let offset = 0; for (const [name, size] of fields) { const l = gl.getAttribLocation(prog, name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, offset * 4); } offset += size; }
    return { vao, buffer };
  }
  #texture() { const { gl } = this, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; }
  #sign() { const { gl } = this, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 112; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 112); g.fillStyle = '#fff'; g.font = '600 92px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('C A F É   R E G E N', 512, 60); gl.bindTexture(gl.TEXTURE_2D, this.signMap); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  #shadow(size) { const { gl } = this, tex = gl.createTexture(), fbo = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); return { tex, fbo, w: size, h: size }; }
  /** A view without perspective from direction d that holds the whole block, for the shadows. */
  #flat(d, pad = 0.5) {
    const ahead = unit(d.map((v) => -v)), right = unit(cross([0, 0, 1], ahead)), up = cross(ahead, right), pts = [0, LONG].flatMap((x) => [-0.6, 15].flatMap((y) => [0, WIDE].map((z) => [x, y, z]))), span = [right, up, ahead].map((a) => { const l = pts.map((p) => dot(p, a)); return [Math.min(...l) - pad, Math.max(...l) + pad]; }), m = new Float32Array(16);
    [right, up, ahead].forEach((a, i) => { const s = 2 / (span[i][1] - span[i][0]); a.forEach((v, k) => (m[k * 4 + i] = v * s)); m[12 + i] = -(span[i][0] + span[i][1]) / (span[i][1] - span[i][0]); }); m[15] = 1; return m;
  }
  #target(w, h) {
    const { gl } = this, tex = this.#texture(), fbo = gl.createFramebuffer(); if (this.deepColor) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fbo, w, h };
  }
  resize(view, detail) {
    const { gl, canvas } = this, w = Math.max(2, Math.round(view.w * detail)), h = Math.max(2, Math.round(view.h * detail)); canvas.width = w; canvas.height = h; this.view = view;
    for (const t of this.targets ?? []) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } if (this.multi) { gl.deleteFramebuffer(this.multi.fbo); this.multi.rb.forEach((r) => gl.deleteRenderbuffer(r)); } if (this.mirrorDepth) gl.deleteRenderbuffer(this.mirrorDepth);
    const q = (d) => [Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d))]; this.targets = [this.#target(w, h), this.#target(...q(3)), this.#target(...q(3)), this.#target(...q(10)), this.#target(...q(10))]; this.mirror = this.#target(...q(2)); this.targets.push(this.mirror);
    this.mirrorDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirrorDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.mirror.w, this.mirror.h); gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.mirrorDepth);
    const fbo = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], format = this.deepColor ? gl.RGBA16F : gl.RGBA8, most = Math.min(4, Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? [0]))); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    [[format, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, where], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, most, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, rb[i]); }); this.multi = { fbo, rb };
  }
  /** yaw, pitch: direction of view. stage: page pixels the block should fill. from, to: the part of the street to show, m. */
  look({ yaw, pitch, stage, from, to }) {
    const { view } = this, focus = 3.1 * Math.max(view.h, view.w * 0.6), ahead = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], right = unit(cross([0, 1, 0], ahead)), up = cross(ahead, right);
    const pts = [from, to].flatMap((x) => [[x, -DEEP * 0.8, 0], [x, 0, WIDE * 0.75], [x, 12.6, 21]]), mid = [(from + to) / 2, 3, 12]; let far = 200, box;
    for (let i = 0; i < 24; i++) { const eye = mid.map((m, k) => m - ahead[k] * far); this.eye = eye; const s = pts.map((p) => { const d = p.map((v, k) => v - eye[k]), z = dot(d, ahead); return [(focus * dot(d, right)) / z, (-focus * dot(d, up)) / z]; }), xs = s.map((p) => p[0]), ys = s.map((p) => p[1]); box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; far *= Math.max((box.x1 - box.x0) / stage.w, (box.y1 - box.y0) / stage.h) ** 0.9; }
    const cx = stage.x + stage.w / 2 - (box.x0 + box.x1) / 2, cy = stage.y + stage.h / 2 - (box.y0 + box.y1) / 2; this.lens = { right, up, ahead, focus, cx, cy, far };
    const zn = Math.max(1, far - 70), zf = far + 90, sx = (2 * focus) / view.w, sy = (2 * focus) / view.h, ox = (2 * cx) / view.w - 1, oy = 1 - (2 * cy) / view.h, A = (zf + zn) / (zf - zn), B = (-2 * zf * zn) / (zf - zn);
    const rows = [right.map((v, k) => v * sx + ahead[k] * ox), up.map((v, k) => v * sy + ahead[k] * oy), ahead.map((v) => v * A), ahead], shift = [0, 0, B, 0]; this.cam = new Float32Array(16); rows.forEach((r, i) => { r.forEach((v, k) => (this.cam[k * 4 + i] = v)); this.cam[12 + i] = -dot(r, this.eye) + shift[i]; });
  }
  project(x, y, z) { const { right, up, ahead, focus, cx, cy } = this.lens, d = [x - this.eye[0], y - this.eye[1], z - this.eye[2]], f = focus / dot(d, ahead); return { x: cx + f * dot(d, right), y: cy - f * dot(d, up), scale: f }; }
  /** The line of sight through a page pixel: a start and a direction. */
  ray(px, py) { const { right, up, ahead, focus, cx, cy } = this.lens; return { from: this.eye, to: unit(ahead.map((v, k) => v * focus + right[k] * (px - cx) + up[k] * (cy - py))) }; }

  /** levels: height of the water, unused, and the two directions of flow, for every cell. line: filling of the pipe and wet depth of the soil at the front. */
  upload(levels, line) { const { gl } = this; gl.bindTexture(gl.TEXTURE_2D, this.levelMap); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, NX, NZ, 0, gl.RGBA, gl.FLOAT, levels); gl.bindTexture(gl.TEXTURE_2D, this.line); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, NX, 1, 0, gl.RGBA, gl.FLOAT, line); }
  setGrown(values) { if (values.some((v, i) => v !== this.grown[i])) { this.grown.set(values); this.dirty = true; } }

  #use({ prog, at }, numbers) {
    const { gl } = this; gl.useProgram(prog); let slot = 0;
    for (const [k, v] of Object.entries(numbers)) {
      const list = k === 'grown' || k === 'lights' || k === 'shafts', where = at(list ? k + '[0]' : k); if (!where) continue;
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(where, slot++); }
      else if (typeof v === 'number') gl.uniform1f(where, v); else if (k === 'grown') gl.uniform1fv(where, v); else if (list) gl.uniform4fv(where, v);
      else if (v.length === 16) gl.uniformMatrix4fv(where, false, v); else gl[`uniform${v.length}fv`](where, v);
    }
  }
  /** mood: colours and strengths of the light. shafts: x, water level 0 to 1 and inflow of every storm drain. */
  draw({ time, mood, shafts, hover = -1, drift = 0, drowned = 0 }) {
    const { gl, canvas, cam, targets, grown } = this, W = canvas.width, H = canvas.height, into = (t, w = t?.w ?? W, h = t?.h ?? H) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t?.fbo ?? null); gl.viewport(0, 0, w, h); };
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    if (this.dirty || String(this.sunFor) !== String(mood.sunDir)) { this.sunFor = mood.sunDir; this.sunCam = this.#flat(mood.sunDir); gl.bindVertexArray(this.depthShape.vao); for (const [t, c] of [[this.sunMap, this.sunCam], [this.skyMap, this.skyCam]]) { into(t); gl.clear(gl.DEPTH_BUFFER_BIT); this.#use(this.depth, { cam: c, grown, time: 0, wind: 0 }); gl.drawArrays(gl.TRIANGLES, 0, this.count); } this.dirty = false; }
    const lamps = new Float32Array(LIGHTS.flatMap((l, i) => [...l, (i < 4 ? 1 : i < 6 ? 1.15 * (1 - drowned) : 0.55) * mood.night])), view = [this.view.w, this.view.h];
    const light = { sunMap: this.sunMap.tex, skyMap: this.skyMap.tex, sunCam: this.sunCam, skyCam: this.skyCam, sunDir: mood.sunDir, sunColor: mood.sunColor, skyColor: mood.skyColor, skyLow: mood.skyLow, lampColor: mood.lampColor, lights: lamps, wet: mood.wet, storm: mood.storm, time, grown, wind: 0.35 + mood.storm };
    const eye = this.eye, solid = { ...light, night: mood.night, drowned, drift, hover, sign_: this.signMap, line: this.line, shafts: new Float32Array(shafts.flat()) };
    into(this.mirror); gl.clearColor(...mood.backLow.map((v, i) => v * 0.6 + mood.skyColor[i] * 0.55), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); // what the street mirrors
    gl.bindVertexArray(this.solidShape.vao); this.#use(this.solid, { ...solid, cam, eye: [eye[0], 2 * MIRROR - eye[1], eye[2]], mirror: 1, mirrored: this.signMap }); gl.drawArrays(gl.TRIANGLES, 0, this.count);

    into(this.multi, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.backShape.vao); this.#use(this.back, { backTop: mood.backTop, backLow: mood.backLow, time, storm: mood.storm, aspect: W / H }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.solidShape.vao); this.#use(this.solid, { ...solid, cam, eye, mirror: 0, mirrored: this.mirror.tex }); gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.bindVertexArray(this.waterShape.vao); this.#use(this.water, { ...light, cam, eye, mirrored: this.mirror.tex, level: this.levelMap }); gl.drawArrays(gl.TRIANGLES, 0, this.waterCount);
    if (mood.storm > 0.01) { const r = { cam, view, time, storm: mood.storm, lights: lamps, lampColor: mood.lampColor, skyColor: mood.skyColor }; gl.bindVertexArray(this.splashShape.vao); this.#use(this.splash, { ...r, level: this.levelMap }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1500); gl.bindVertexArray(this.rainShape.vao); this.#use(this.rain, r); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 7000); }
    gl.bindVertexArray(this.glowShape.vao); this.#use(this.glow, { cam, view, lights: lamps, lampColor: mood.lampColor, size: 5.5 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.multi.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets[0].fbo); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindVertexArray(this.blurShape.vao);
    const smear = (from, to, dx, dy, cut) => { into(to); this.#use(this.blur, { from: from.tex, step_: [dx / to.w, dy / to.h], cut }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    smear(targets[0], targets[1], 1, 0, 0.9); smear(targets[1], targets[2], 0, 1, 0); smear(targets[2], targets[3], 1, 0, 0); smear(targets[3], targets[4], 0, 1, 0);
    into(null); this.#use(this.last, { sharp: targets[0].tex, soft: targets[2].tex, wide_: targets[4].tex, expose: mood.expose }); gl.bindVertexArray(this.lastShape.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
