// Draws the whole picture in one shader: the evening sky, the houses, the wet street, and the ground cut open below it.
//
// Every pixel sends a ray from a camera above the street through the cut, which stands at z = 0 like a pane of glass.
// Below the ground the pane itself is seen: soil, storm drains, pipe. Above it the ray goes on until it meets the
// simulated water, the ground or a house. The water levels, the flow, the wet soil and the filling of the pipe are
// simulated; the light, the houses and the trees are not.
//
// Lengths in the picture are in units of about one metre for the houses. x: along, y: up, z: away from the viewer.
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
out vec4 color;
uniform sampler2D ground, line, tiles; // ground: height, water depth, speed along, speed towards us. line: pipe level, soil wet down to, height of the street at the front and at the houses
uniform vec2 view, cam;                // cam: height, distance to the cut
uniform vec4 frame;                    // pixels per unit, row of y = 0, middle of the screen in x, metres up to units
uniform vec4 pipe;                     // height of its middle at x = 0, slope, radius, how far its water has moved
uniform vec4 drains, falls, levels;    // where the storm drains are, what runs into them (-1 to 1), and how high the water stands in them
uniform float ratio, time, rain, hover, walker;
uniform vec3 skyTop, skyLow, glow, lamp, plaster, slate, asphalt, earth, clay, stone, water, deep, leaf, leafLit, grass, ember;

const float HALF = 16., BACK = 9., WALL = 10., HOUSE = 5.4;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float box(vec2 p, vec2 c, vec2 r, float soft){ vec2 d = abs(p - c) - r; return 1. - smoothstep(-soft, soft, max(d.x, d.y)); }

vec4 along(float x){ return texture(line, vec2(x / (2. * HALF) + .5, .5)); }
vec4 at(float x, float z){ return texture(ground, vec2(x / (2. * HALF) + .5, z / BACK)); }
float tile(float x, float z){ return abs(x) > HALF || z < 0. || z > BACK ? 0. : texture(tiles, vec2(x / (2. * HALF) + .5, z / BACK)).r; }
float lampLight(vec3 p){ float s = 0.; for (float k = -1.; k < 3.; k++) { vec3 d = p - vec3(k * 10.8 - 5.4, 4.7, 9.1); s += 1. / (1. + .16 * dot(d, d)); } return s; }

vec3 sky(vec2 p){ // p: page pixels
  float up = clamp(1. - p.y / (.42 * view.y), 0., 1.);
  vec3 c = mix(skyLow, skyTop, smoothstep(.0, .8, up));
  c += glow * .55 * exp(-up * 4.2) * (.5 + .5 * exp(-pow(p.x / view.x * 1.9 - 1.5, 2.)));
  float cloud = fbm(vec2(p.x / 260. - time * .02, p.y / 62.));
  c = mix(c, c * (1.28 - .35 * rain), smoothstep(.45, .85, cloud));
  return mix(c, c * .6, smoothstep(.55, .2, cloud) * (.4 + .5 * rain));
}

float eaves(float id){ return (hash(vec2(id, 3.)) < .34 ? 4.35 : 6.1) + .3 * hash(vec2(id, 8.)); }
float base(float id){ return along((id + .5) * HOUSE).a * frame.w + .2; }

/** The front of a house. p: x, height. soft: how blurred, for reflections. */
vec3 house(vec2 p, float soft){
  float id = floor(p.x / HOUSE), y = p.y - base(id), x = fract(p.x / HOUSE) * HOUSE;
  float pick = hash(vec2(id, 1.)), high = eaves(id);
  vec3 tone = mix(plaster, mix(clay * 1.5, plaster * vec3(.72, .82, .8), step(.5, pick)), .75 * step(.3, pick)) * (.8 + .35 * hash(vec2(id, 5.)));
  vec3 wall = tone * (.75 + .4 * fbm(p * vec2(2.2, 1.1)));
  if (soft < .05 && pick > .3 && pick < .5) wall *= .86 + .14 * smoothstep(.0, .12, abs(fract(p.y * 4.5) - .5)); // courses of brick
  vec3 light = skyLow * .55 + glow * .1 + lamp * .42 * lampLight(vec3(p, WALL - .3));
  vec3 c = wall * light * (.72 + .28 * smoothstep(0., .7, high - y));
  c *= mix(.62, 1., smoothstep(.0, .5, min(x, HOUSE - x) + .28));
  // windows, three to a floor; at street level a shop or a door
  float floorNo = floor((y - 2.2) / 1.75), gap = HOUSE / 3., col = floor(x / gap);
  vec2 q; vec2 r; float lit, seed;
  if (y < 2.2) {
    float shop = step(.38, hash(vec2(id, 21.)));
    if (shop > .5) { q = vec2(x - HOUSE * (col < 2. ? .36 : .845), y - (col < 2. ? 1.02 : .92)); r = col < 2. ? vec2(1.5, .74) : vec2(.4, .92); lit = 1.15; seed = 31. + min(col, 1.); }
    else { q = vec2(fract(x / gap) * gap - gap * .5, y - (col == 1. ? .92 : 1.2)); r = col == 1. ? vec2(.42, .92) : vec2(.48, .55); lit = col == 1. ? .12 : step(.35, hash(vec2(id * 3. + col, 9.))); seed = 41. + col; }
    if (shop > .5 && soft < .3) { // an awning above the shop window
      float a = smoothstep(2.22, 2.16, y) * smoothstep(1.8, 1.86, y) * box(vec2(x, 0.), vec2(HOUSE * .36, 0.), vec2(1.66, 1.), .02);
      c = mix(c, mix(clay * 1.3, plaster, step(.5, fract(x * 2.2))) * (light * .8 + lamp * .25), a);
    }
  } else {
    q = vec2(fract(x / gap) * gap - gap * .5, y - 2.2 - (floorNo + .5) * 1.75 - .02); r = vec2(.42, .58);
    seed = col + 7. * floorNo; lit = step(.42, hash(vec2(id * 7. + seed, 13.))) * (.55 + .5 * hash(vec2(seed, id)));
    if (2.2 + (floorNo + 1.) * 1.75 > high - .1) r = vec2(-1.);
  }
  if (r.x > 0.) {
    float s = .02 + soft, inside = box(q, vec2(0.), r, s), rim = box(q, vec2(0.), r + .09, s) - inside;
    c = mix(c, plaster * 1.25 * light, clamp(rim, 0., 1.));
    vec2 w = q / r;
    float h = hash(vec2(seed, id * 1.7));
    vec3 warm = mix(lamp, ember, .5 * h) * (.95 - .3 * w.y * w.y) * (.75 + .35 * noise(q * 5. + seed * 9.));
    warm *= 1. - .5 * smoothstep(.42, .8, abs(w.x)) * step(.4, h);                               // curtains
    if (y < 2.2) warm *= .62 + .55 * step(.35, noise(vec2(q.x * 5. + seed, floor(q.y * 3.) * 3.1))) * smoothstep(.75, -.4, w.y); // things on shelves
    vec3 dark = mix(deep * 1.4, skyLow * .55, .5 + .5 * w.y);
    float bars = soft < .1 ? max(smoothstep(.05, .03, abs(q.x)), smoothstep(.04, .025, abs(q.y - r.y * .3))) : 0.;
    vec3 pane = mix(dark, warm * 1.25, clamp(lit, 0., 1.15));
    c = mix(c, mix(pane, tone * .16, bars * .85), inside);
    c += lamp * lit * .10 * exp(-max(length(max(abs(q) - r, 0.)), 0.) * 2.6);                    // light on the wall around it
  }
  float spout = abs(x - .16);                                                                    // the downpipe that brings the roof water
  if (soft < .1) c = mix(c, slate * (1.3 + lampLight(vec3(p, WALL)) * .8) * (.7 + .6 * smoothstep(.07, -.05, x - .16)), smoothstep(.075, .055, spout));
  if (soft < .1) c = mix(c, slate * .9, smoothstep(.12, .09, abs(y - high + .08)));               // gutter
  return c;
}

/** Rings where drops fall. Gives a slope. */
vec2 rings(vec2 p, float much){
  vec2 s = vec2(0.);
  for (float k = 0.; k < 3.; k++) {
    vec2 q = p * (1.5 + .55 * k) + k * 7.3, i = floor(q), f = fract(q) - .5;
    float h = hash(i + k), t = fract(time * (.9 + .5 * h) + h * 9.), n = floor(time * (.9 + .5 * h) + h * 9.);
    f -= .5 * (vec2(hash(i + n * .37), hash(i + n * .71 + 3.)) - .5);
    float d = length(f * vec2(1., 1.)), ring = d - t * .42;
    s += step(hash(i + n * 1.3 + 5.), much) * f / max(d, .02) * sin(ring * 46.) * exp(-ring * ring * 260.) * (1. - t);
  }
  return s;
}

vec4 tree(vec2 p, float size, float seed){ // p from the foot of the trunk; size: height
  vec2 q = p / size; if (abs(q.x) > .62 || q.y < 0. || q.y > 1.12) return vec4(0.);
  q.x += .012 * sin(time * 1.3 + seed * 5. + q.y * 3.) * (.5 + rain) * q.y;
  float low = size < 2.3 ? .44 : .64, wide = size < 2.3 ? .55 : .37, tall = size < 2.3 ? .5 : .36;
  float trunk = smoothstep(.03, .018, abs(q.x + .02 * sin(q.y * 9. + seed)) - .012 * (1. - q.y)) * step(q.y, low);
  float edge = fbm(q * 7. + seed * 3.7) + .45 * noise(q * 23. + seed);
  float d = length((q - vec2(0., low)) / vec2(wide, tall));
  float body = smoothstep(1.02, .92, d + .62 * (edge - .62)) * (size < 2.3 ? smoothstep(.0, .05, q.y - .16 * edge) : 1.);
  if (body + trunk < .01) return vec4(0.);
  float tuft = fbm(q * 13. + seed), up = clamp((q.y - low) / tall * .5 + .5, 0., 1.);
  vec3 c = mix(leaf * .5, leafLit, clamp(up * .75 + 1.5 * (tuft - .5), 0., 1.)) * (.55 + .75 * up);
  c = mix(earth * .5, c, body);
  return vec4(c, max(body, trunk));
}


vec3 street(vec3 p, vec3 dir, vec4 g){ // the ground and the water on it, seen from above
  float green = tile(p.x, p.z), wet = g.y * frame.w, film = smoothstep(.0002, .004, g.y);
  vec2 cell = vec2((p.x + HALF) / 4., p.z / 3.), in01 = fract(cell);
  float border = min(min(in01.x, 1. - in01.x) * 4., min(in01.y, 1. - in01.y) * 3.);
  float light = lampLight(p), grain = noise(p.xz * 26.);
  vec3 c = asphalt * (1. + .35 * grain + .6 * fbm(p.xz * vec2(1.1, 1.6)));
  c = mix(c, asphalt * .55, .5 * smoothstep(.035, .0, border));
  float dash = smoothstep(.09, .06, abs(p.z - 4.5)) * step(fract(p.x / 2. + .25), .5);
  c = mix(c, stone * 1.25, .62 * dash * (.7 + .3 * grain));
  float shade = 1.;
  if (green > .01) {
    float grown = smoothstep(0., .5, green + .35 * (noise(p.xz * 3.) - .5));
    float blades = noise(vec2(p.x * 17., p.z * 9. - p.x * 2.)), lumps = fbm(p.xz * 1.9);
    vec3 meadow = mix(grass * .5, grass * 1.35, blades * .65 + lumps * .55);
    meadow = mix(meadow, leafLit, .5 * smoothstep(.62, .8, noise(p.xz * 5.3 + 9.)));
    vec2 mid = (in01 - .5) * vec2(4., 3.);
    shade = 1. - .42 * smoothstep(1.7, .2, length(mid));
    c = mix(c, meadow * shade, grown);
    c = mix(c, stone * .95 * (.85 + .3 * grain), grown * smoothstep(.13, .10, border) );        // kerb stones around the bed
  }
  vec3 fall = skyLow * .85 + glow * .12 + lamp * .72 * light;
  c *= fall;

  // water: a thin running film on the asphalt, or a pool
  vec2 way = length(g.zw) > 1e-4 ? normalize(g.zw) : vec2(0., -1.);
  float speed = clamp(length(g.zw) * 3.5, 0., 1.), t1 = fract(time * .6), t2 = fract(t1 + .5), s1 = 0., s2 = 0.;
  for (float k = 0.; k < 5.; k++) { // drawn out along the simulated flow, and carried by it
    vec2 q = p.xz * vec2(5.5, 6.5) + way * k * .6, run = way * (1.2 + 3.2 * speed);
    s1 += noise(q - run * (t1 - .5) + floor(time * .6) * 3.7); s2 += noise(q - run * (t2 - .5) + floor(time * .6 + .5) * 5.3 + 40.); }
  float streak = (mix(s1, s2, abs(2. * t1 - 1.)) / 5. - .5) * 1.7;
  float pool = smoothstep(.06, .32, wet);
  vec2 bump = rings(p.xz, .15 + rain) * (.35 + .65 * film) * step(.001, rain);
  float swell = noise(p.xz * 2.3 + time * .6) + noise(p.xz * vec2(3.1, 4.7) - time * .5) - 1.;
  vec2 slope = bump * .5 + vec2(streak * .55, streak * .9) * film * (1. - .7 * pool) + swell * .13 * pool;

  // what the wet ground mirrors: the houses, the lamps, the sky
  float left = WALL - p.z, rise = -dir.y * left;
  vec2 m = vec2(p.x + dir.x * left + slope.x * (1.2 + left * .25), p.y + rise * 1.0 + slope.y * (1.4 + left * .35));
  float blur = mix(.34, .07, pool), rnd = hash(p.xz * 91.7) - .5;
  float top = eaves(floor(m.x / HOUSE)) + base(floor(m.x / HOUSE));
  vec3 mirror = m.y < top ? .5 * (house(m + vec2(0., rnd * blur * 1.6), blur) + house(m + vec2(.1 * rnd, -.7 * blur), blur)) : sky(vec2(m.x * 30. + 400., .2 * view.y)) * .9;
  for (float k = -1.; k < 3.; k++) { vec2 d = m - vec2(k * 10.8 - 5.4, 4.5); mirror += lamp * 1.7 * exp(-pow(abs(d.x) / mix(.34, .2, pool), 1.5) - pow(d.y / 2.3, 2.)); }
  float shine = mix(.34 + .16 * rain, .72, pool) * (.25 + .75 * film) * mix(1., .16 + .84 * smoothstep(.05, .35, wet), smoothstep(.2, .6, green));
  float body = 1. - exp(-wet * 3.);
  c = mix(c, (water * .62 + deep * .4) * (fall * .85 + .22), body * .86);
  c = mix(c, c * .55, .4 * film * (1. - pool));
  c += mirror * shine * (.78 + 1.6 * streak * (1. - pool));
  c += (skyLow * .5 + lamp * .5 * light) * film * (.5 * max(0., bump.y) + .8 * smoothstep(.10, .3, streak) * speed * (1. - pool));
  // storm drains: an iron grate at the front edge
  for (int k = 0; k < 4; k++) {
    vec2 q = vec2(p.x - drains[k], p.z - .55); float hole = box(q, vec2(0.), vec2(.55, .42), .02);
    vec3 iron = mix(deep * .25, slate * (1. + light), step(.45, fract(q.x * 5.4 + .25)) * .8 + .2 * step(.36, abs(q.y)));
    float under = exp(-wet * 1.6);
    c = mix(c, iron * (.5 + light * .3), hole * under * .95);
    float pull = length(q * vec2(1., 1.25));
    c += (skyLow * .7 + lamp * .4 * light) * film * smoothstep(1.7, .5, pull) * abs(falls[k]) * (.5 + .5 * sin(pull * 15. + time * 7. * sign(falls[k]) + 2. * noise(p.xz * 3.))) * .7;
  }
  if (hover >= 0. && abs(p.x) < HALF && floor(cell.x) + 8. * floor(cell.y) == hover) c = mix(c + ember * .07, ember, .85 * smoothstep(.10, .05, border));
  return c;
}

vec3 earthAt(vec2 p, float below, float green, float soaked){ // the ground, cut open. below: depth under the surface
  float lumps = fbm(p * vec2(1.3, 2.3)), fine = noise(p * 19.);
  vec3 c = mix(earth, clay, smoothstep(.35, .7, fbm(vec2(p.x * .22, p.y * 1.15 + 1.6 * lumps)))) * (.55 + .7 * lumps + .22 * fine);
  vec2 i = floor(p * 1.9), f = fract(p * 1.9) - .5; vec2 o = vec2(hash(i), hash(i + 4.)) - .5; // stones
  float r = .1 + .16 * hash(i + 8.); if (hash(i + 2.) > .72) c = mix(c, stone * (.42 + .3 * smoothstep(r, -r, (f - o * .5).y * -1.) + .1 * fine), smoothstep(r, r - .05, length((f - o * .5) * vec2(.8, 1.2))));
  float bed = smoothstep(.0, .4, green);
  vec3 loam = earth * .62 * (.6 + .8 * lumps + .4 * fine);
  vec2 h = vec2(p.x * 3.1 + .5 * sin(p.y * 4. + p.x * 2.), p.y);
  loam += grass * .5 * smoothstep(.12, .0, abs(fract(h.x) - .5)) * smoothstep(1.7 * hash(vec2(floor(h.x), 1.)) + .2, 0., below) * .9; // roots
  c = mix(c, loam, bed * smoothstep(3.0, 2.75, below + .25 * (lumps - .5)));
  // wet soil: down to where the simulated water has come
  float edge = soaked - below + .3 * (lumps - .5), damp = bed * smoothstep(-.06, .10, edge) * step(.03, soaked);
  float drip = smoothstep(.62, .8, noise(vec2(p.x * 9., p.y * 2.6 + time * .7)));
  c = mix(c, c * .45 + water * (.30 + .5 * drip), damp * .85);
  c += water * .8 * bed * step(.03, soaked) * smoothstep(.1, .0, abs(edge));
  // the road: asphalt on gravel
  float road = 1. - bed;
  if (road > 0. && below < 1.2) {
    vec2 gp = p * vec2(4.4, 5.4), gi = floor(gp); float near1 = 9., near2 = 9., who = 0.;
    for (float a = -1.; a < 2.; a++) for (float b = -1.; b < 2.; b++) { vec2 n = gi + vec2(a, b); float d = length(gp - n - .15 - .7 * vec2(hash(n), hash(n + 5.))); if (d < near1) { near2 = near1; near1 = d; who = hash(n + 1.); } else near2 = min(near2, d); }
    c = mix(c, stone * (.3 + .4 * who + .12 * fine) * smoothstep(.02, .22, near2 - near1) + earth * .12, road * smoothstep(1.02, .94, below + .12 * lumps));
  }
  c = mix(c, asphalt * (1.1 + .9 * step(.8, noise(p * 22.)) + .4 * fine), road * smoothstep(.36, .33, below));
  return c * mix(1.05, .42, smoothstep(0., 6.5, below)) * 1.25;
}

vec3 cut(vec2 p, float dy, vec4 g, vec4 l){ // everything on the pane z = 0 below the surface
  float green = tile(p.x, .5), top = (g.x) * frame.w, street0 = l.b * frame.w;
  vec3 c = earthAt(p, top - p.y, green, l.y * frame.w);
  float px = 1. / frame.x, level = l.x * frame.w, mid = pipe.x - pipe.y * p.x, R = pipe.z, off = p.y - mid;
  vec3 lightIn = skyLow * .9 + lamp * .5;
  // shafts
  float inPipe = smoothstep(px, -px, abs(off) - R);
  for (int k = 0; k < 4; k++) {
    float x = p.x - drains[k], r = .5, q = falls[k];
    if (abs(x) > r + .14 || p.y > street0 || off < 0.) continue;
    float wall = smoothstep(r + .13 + px, r + .13 - px, abs(x));
    c = mix(c, stone * (.62 + .2 * noise(p * 14.)), wall * step(R * .8, off));
    float hollow = smoothstep(r + px, r - px, abs(x)) * step(R * .6, off);
    if (hollow > 0. && inPipe < 1.) {
      float curve = sqrt(max(0., 1. - x * x / (r * r))), down = street0 - p.y;
      vec3 s = stone * (.16 + .42 * curve) * (.8 + .25 * noise(p * vec2(9., 3.))) * (lightIn * (.3 + .9 * exp(-down * .9)) + .1);
      s *= .82 + .18 * smoothstep(.02, .06, abs(fract(p.y * 1.1) - .5));
      if (q > 0.) { // water falling in
        float fallTime = p.y * 1.4 + time * 6., n = noise(vec2(x * 13., fallTime)) * .6 + noise(vec2(x * 27., fallTime * 1.7)) * .5;
        float wide = r * (.35 + .65 * sqrt(q)); s = mix(s, water * .9 + skyLow * .8, smoothstep(.52 - .3 * q, .85, n) * smoothstep(wide, wide * .5, abs(x)) * (.45 + .5 * q));
      }
      if (p.y < levels[k] * frame.w) {
        float under = levels[k] * frame.w - p.y;
        vec3 w = mix(deep, water, .32 + .68 * exp(-under * .8)) * (.6 + .5 * curve);
        if (q < 0.) w += water * smoothstep(.5, .8, noise(vec2(x * 8., p.y * 2.2 - time * 4.))) * min(1., -q * 2.); // water coming back up
        s = w + (ember * .75) * smoothstep(3. * px, 0., under);
      }
      if (down < .13) s = mix(slate * 1.2, deep * .3, step(.5, fract(x * 5.4 + .25)));
      c = mix(c, s, hollow);
    }
  }
  // the pipe, its front half taken away
  float ring = smoothstep(px, -px, abs(off) - R - .15);
  float open = 0.; for (int k = 0; k < 4; k++) open = max(open, smoothstep(.5 + px, .5 - px, abs(p.x - drains[k])) * step(0., off));
  c = mix(c, stone * (.7 + .22 * noise(p * vec2(11., 17.))) * (.85 + .25 * off / R), ring * (1. - open));
  if (inPipe > 0.) {
    float b = off * dy, a = 1. + dy * dy, z = (-b + sqrt(max(0., b * b - a * (off * off - R * R)))) / a; // where the ray meets the back of the pipe
    float yb = off + dy * z, lv = level - mid;
    vec3 s = stone * (.24 + .34 * (yb / R * .5 + .5)) * (.8 + .3 * noise(vec2(p.x * 3., yb * 9.))) * (lightIn * .7 + .25);
    s *= .75 + .25 * smoothstep(.02, .05, abs(fract(p.x / 1.9) - .5) * 1.9);
    float run = p.x * 1.1 - pipe.w;
    float silk = fbm(vec2(run, off * 5.)) - .47;
    if (off < lv) {
      float under = lv - off;
      s = mix(deep, water, .28 + .72 * exp(-under * 1.35)) * (.92 + .16 * off / R) * (1. + 1.5 * silk);
      s += water * .32 * smoothstep(.5, .95, noise(vec2(run * 1.1, off * 11.)) * .6 + .5 * noise(vec2(run * 2.7 + 4., off * 23.)));
      if (lv < R) s = mix(s, ember * 1.05, .9 * smoothstep(2.6 * px, .6 * px, under));
    } else if (yb < lv) { // the surface of the water, seen from above
      float zs = (lv - off) / dy; vec2 w = vec2(run, zs * 3.);
      s = mix(water, skyLow, .35) * (.8 + .5 * zs / R) * (.8 + 1.1 * (fbm(w * vec2(1., 2.)) - .3));
    }
    c = mix(c, s, inPipe);
  }
  return c;
}

float streaks(vec2 p, float wide, float tall, float speed, float seed){
  p.x += p.y * .07; float i = floor(p.x / wide), h = hash(vec2(i, seed));
  float y = p.y / tall - time * speed * (.85 + .3 * h) + h * 31., n = floor(y);
  float on = step(hash(vec2(i + n * 3.7, seed + 2.)), .06 + .62 * rain) * step(.001, rain);
  float x = abs(fract(p.x / wide) - .3 - .4 * hash(vec2(i, n)));
  return on * smoothstep(1.1 / wide, .3 / wide, x) * smoothstep(.0, .3, fract(y)) * smoothstep(.36, .3, fract(y));
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, view.y * ratio - gl_FragCoord.y) / ratio;
  vec2 p = vec2((px.x - .5 * view.x) / frame.x + frame.z, (frame.y - px.y) / frame.x);
  vec3 dir = vec3((p.x - frame.z) / cam.y, (p.y - cam.x) / cam.y, 1.), c;
  float V = frame.w, far = 99.;
  vec4 g = at(p.x, 0.), l = texture(line, vec2(p.x / (2. * HALF) + .5, .5));
  float front = g.x * V, face = g.y > .004 ? front + g.y * V : front;
  if (p.y < front) {
    c = cut(p, dir.y, g, l); far = -1.;
  } else if (p.y < face) { // the water on the street, cut by the pane
    float under = face - p.y, green = tile(p.x, .5);
    c = mix(deep, water, .3 + .7 * exp(-under * 1.7)) * (.8 + .5 * fbm(vec2(p.x * 1.4 - time * .3, p.y * 6.)));
    c = mix(c, c * .6 + grass * .35, .5 * step(.3, green) * smoothstep(.4, .7, noise(vec2(p.x * 12., p.y * 1.5))) * smoothstep(.7, .1, p.y - front));
    c += ember * .9 * smoothstep(2.4 / frame.x, .5 / frame.x, under);
    far = -1.;
    for (int k = 0; k < 4; k++) if (abs(p.x - drains[k]) < .8) { float q = falls[k]; if (q < 0.) c += water * .7 * min(1., -q * 2.5) * smoothstep(.8, .1, abs(p.x - drains[k])) * smoothstep(.45, .8, noise(vec2(p.x * 7., p.y * 3. - time * 4.))); }
    // the riser of a drain that stands in a planted bed
    if (green > .3) for (int k = 0; k < 4; k++) if (abs(p.x - drains[k]) < .6 && p.y < front + .25 * V) c = mix(c, stone * .5, .7);
  } else {
    // follow the ray over the street until it meets the water or the ground
    float z = 0., step1 = BACK / 30., was = p.y - face; vec4 q = g; bool hit = false;
    for (int k = 1; k <= 30; k++) {
      z = float(k) * step1; vec3 r = vec3(p, 0.) + dir * z; q = at(r.x, z);
      float over = r.y - (q.x + q.y) * V;
      if (over < 0.) { z -= step1 * over / (over - was); hit = true; break; }
      was = over;
    }
    if (hit) { vec3 r = vec3(p, 0.) + dir * z; c = street(r, dir, at(r.x, z)); far = z; }
    else {
      vec3 r = vec3(p, 0.) + dir * WALL; float id = floor(r.x / HOUSE), low = base(id);
      float kerb = along(p.x + dir.x * BACK).a * V, yk = p.y + dir.y * BACK;
      if (yk < kerb + .2) { c = stone * (.5 + .2 * noise(vec2(floor((p.x + dir.x * BACK) * 1.6), 2.))) * (skyLow + lamp * lampLight(vec3(r.x, kerb, BACK)) * .6) * (.7 + .3 * smoothstep(.02, .06, abs(fract((p.x + dir.x * BACK) * 1.6) - .5))) * mix(.6, 1., smoothstep(-1., .2, yk - kerb));
        c = mix(c, grass * (.5 + .5 * noise(vec2(p.x * 14., yk * 6.))) * (skyLow + lamp * lampLight(vec3(r.x, kerb, BACK)) * .6), smoothstep(.1, .6, tile(p.x + dir.x * 8.9, 8.9)) * smoothstep(.0, -.08, yk - kerb)); far = BACK; }
      else if (r.y < low) { float zz = (low - p.y) / dir.y; vec3 w = vec3(p, 0.) + dir * zz; c = stone * .42 * (.75 + .4 * noise(w.xz * 9.)) * (.85 + .15 * step(.05, abs(fract(w.x * .9) - .5))) * (skyLow * .9 + lamp * .8 * lampLight(w));
        vec2 m = vec2(w.x + dir.x * (WALL - zz), low + -dir.y * (WALL - zz)) + rings(w.xz, rain) * .3; c += house(m, .25) * .3; far = zz; }
      else if (r.y < low + eaves(id)) { c = house(r.xy, 0.); far = WALL; }
      else {
        float e = low + eaves(id), s = .85, zr = (p.y - e + WALL * s) / (s - dir.y), x = p.x + dir.x * zr; far = 60.;
        c = sky(px);
        // chimneys, then the roof in front of them
        vec3 u = vec3(p, 0.) + dir * 12.6; float ic = floor(u.x / HOUSE), ec = base(ic) + eaves(ic), cx = (ic + .25 + .5 * hash(vec2(ic, 17.))) * HOUSE;
        if (abs(u.x - cx) < .42 && u.y < ec + 3.5) c = clay * (.42 + .25 * noise(u.xy * vec2(5., 11.))) * (skyLow + .25) * (u.x < cx - .2 ? .7 : 1.) * (u.y > ec + 3.3 ? 1.5 : 1.);
        if (zr < 13. ) {
          float up = (zr - WALL) * 1.3, row = floor(up * 3.2), shift = .5 * mod(row, 2.);
          float gleam = smoothstep(.55, .8, fbm(vec2(x * 2.2, up * 1.2 + time * .25 * step(.01, rain))));
          c = slate * (.62 + .35 * hash(vec2(floor(x * 2.6 + shift), row)) + .25 * hash(vec2(id, 6.))) * (skyLow * 1.05 + .06);
          c *= .7 + .3 * smoothstep(.0, .22, fract(up * 3.2));
          c += skyLow * .22 * gleam * (.3 + rain) + glow * .05;
          c = mix(c, c * .6, smoothstep(.1, .0, min(fract(x / HOUSE), 1. - fract(x / HOUSE)) * HOUSE));
        }
      }
    }
    // lamps, somebody walking home, trees: from the back to the front
    if (far > 9.) {
      vec3 r = vec3(p, 0.) + dir * 9.1; float k = floor((r.x + 5.4) / 10.8 + .5), x = r.x + 5.4 - k * 10.8, y = r.y - along(r.x).a * V - .2;
      if (k > -2. && k < 3.) {
        float post = max(smoothstep(.06, .04, abs(x)) * step(y, 4.35) * step(0., y), box(vec2(x, y), vec2(0., .2), vec2(.11, .2), .02));
        c = mix(c, deep * .5, post);
        float d = length(vec2(x, y - 4.55)); c = mix(c, deep * .4, box(vec2(x, y), vec2(0., 4.85), vec2(.3, .05), .02));
        c = mix(c, vec3(1.5, 1.2, .8), smoothstep(.25, .19, d)); c += lamp * (.55 * exp(-d * 1.5) + .16 * exp(-d * .5));
      }
      r = vec3(p, 0.) + dir * 9.5; vec2 q = vec2(r.x - walker, r.y - along(r.x).a * V - .2);
      if (abs(q.x) < 1. && q.y < 2.2 && q.y > -.02) {
        float s = sin(time * 6.), body = box(q, vec2(.0, .86), vec2(.17 - .05 * (q.y - .86), .42), .02);
        body = max(body, smoothstep(.13, .11, length(q - vec2(.02, 1.42))));
        body = max(body, step(q.y, .5) * step(0., q.y) * max(smoothstep(.07, .05, abs(q.x - s * .22 * (.5 - q.y))), smoothstep(.07, .05, abs(q.x + s * .22 * (.5 - q.y)))));
        body = max(body, smoothstep(.022, .012, abs(q.x - .1)) * step(.9, q.y) * step(q.y, 1.9));
        vec2 u = (q - vec2(.1, 1.62)) / vec2(.68, .44); float roof = smoothstep(1.02, .98, length(u)) * step(0., u.y - .1 * abs(sin(u.x * 7.8)));
        c = mix(c, deep * .55 + lamp * .05, body); c = mix(c, clay * 1.25 * (.5 + .5 * u.y + .25 * cos(u.x * 7.8)), roof);
      }
    }
    for (float row = 2.; row >= 0.; row--) {
      float zc = 3. * row + 1.5; if (far < zc) continue;
      vec3 r = vec3(p, 0.) + dir * zc; float col = floor((r.x + HALF) / 4.), mid = col * 4. - HALF + 2.;
      if (abs(r.x) >= HALF) continue;
      float grown = tile(mid, zc); if (grown < .02) continue;
      float seed = col * 3. + row * 7., size = (row < .5 ? 1.95 : row < 1.5 ? 2.9 : 4.3) * (.88 + .24 * hash(vec2(seed, 2.))) * smoothstep(0., 1., grown);
      float lean = (hash(vec2(seed, 5.)) - .5) * .9;
      vec4 t = tree(vec2(r.x - mid - lean, r.y - at(mid, zc).x * V), size, seed);
      if (t.a > 0.) c = mix(c, t.rgb * (skyLow * 1.1 + lamp * .75 * lampLight(r)), t.a);
    }
  }
  if (p.y > front) { // falling rain
    float s = streaks(px, 13., 210., 5.2, 1.) * .5 + streaks(px + 40., 21., 300., 4.6, 2.) * .7 + streaks(px + 90., 37., 420., 4.1, 3.);
    c += (skyLow * .8 + lamp * .22 + .05) * s * (.34 + .2 * rain) * smoothstep(0., .5, p.y - face + .4);
    c = mix(c, skyLow * .8 + glow * .06, .16 * rain * smoothstep(0., 12., far));                                      // the air gets grey
  }
  c *= mix(1., .44, smoothstep(.32, .15, px.y / view.y) * mix(1., .75, smoothstep(.45, .6, px.x / view.x)));                          // darker behind the words
  float edge = length((px / view - .5) * vec2(1.05, .85));
  c *= 1. - .4 * smoothstep(.42, .85, edge);
  c = c / (1. + .22 * c) * 1.12;
  color = vec4(c + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
}`;
const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const PALETTE = ['skyTop', 'skyLow', 'glow', 'lamp', 'plaster', 'slate', 'asphalt', 'earth', 'clay', 'stone', 'water', 'deep', 'leaf', 'leafLit', 'grass', 'ember'];

export class Scene {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('WebGL 2 is not available');
    this.canvas = canvas;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    const known = {};
    this.at = (name) => (known[name] ??= gl.getUniformLocation(prog, name));
    ['ground', 'line', 'tiles'].forEach((name, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, unit === 2 ? gl.NEAREST : gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.at(name), unit);
    });
  }
  /** unit 0: the ground, 1: the line along the pipe, 2: the pieces of the street */
  upload(unit, w, h, data) {
    const { gl } = this, [inner, format] = unit === 2 ? [gl.R16F, gl.RED] : [gl.RGBA16F, gl.RGBA];
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, gl.FLOAT, data);
  }
  setPalette(colors) { for (const k of PALETTE) this.gl.uniform3fv(this.at(k), colors[k]); }
  static palette = PALETTE;
  draw(values) {
    const { gl, canvas } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const [k, v] of Object.entries(values)) { if (Array.isArray(v)) gl[`uniform${v.length}fv`](this.at(k), v); else gl.uniform1f(this.at(k), v); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
