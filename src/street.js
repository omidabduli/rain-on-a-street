// The street block that is simulated: ground, houses, storm drains and the sewer. SI units.
// It is an invented place. Roughness and soil values come from published tables (see STUDY.md).
// x runs along the street, z from the front edge to the houses, y upwards. Cells are one metre wide.
export const LONG = 64, WIDE = 27;            // the block, m
export const NX = 64, NZ = 27;
export const LOW = 30;                        // the lowest place of the street, m from the left
export const ROAD = [3, 9], KERB = 12, FRONT = 15; // parking lane 0 to 3, road, parking lane 9 to 12, pavement, houses
export const YARDS = 8;                       // paved yards behind the houses that drain to the front, m deep
export const HOUSES = [
  { x0: 0, x1: 9, high: 9.6, roof: 'pitched' }, { x0: 9, x1: 18, high: 8.4, roof: 'flat' }, { x0: 18, x1: 25, high: 10.6, roof: 'pitched' },
  { x0: 25, x1: 35, high: 6.6, roof: 'flat', cafe: true }, { x0: 35, x1: 44, high: 9.8, roof: 'pitched' }, { x0: 56, x1: 64, high: 9, roof: 'flat' },
];
export const PARK = { x0: 44, x1: 56 };       // the car park between two houses
export const DOOR = { x: 30, step: 0.05 };    // the door of the café and the height of its step
export const PIPE = { D: 0.25, S: 0.002, n: 0.013, cover: 0.9, slot: 0.01 }; // slot: width of the Preissmann slot as a part of D
export const DRAINS = [[8, 3], [20, 8], [30, 3], [31, 8], [43, 8], [55, 3]]; // cells with a storm drain
export const DRAIN = { shaft: 0.5, grate: 0.12, edge: 1.6, orifice: 0.6, weir: 1.66 }; // m², m², m, two coefficients
export const ASPHALT = 0.011, GRASS = 0.15;   // Manning roughness of the ground
export const SOIL = { K: 0.0299 / 3600, suction: 0.0613, room: 0.3, deep: 0.8, below: 0.0109 / 3600 }; // loamy sand on sandy loam
export const HOLLOW = 0.25;                   // a planted bed lies this much lower than the street, m
export const ROOF_HOLDS = 0.03;               // rain that a thin green roof keeps, m
export const STORM = { rain: 120, minutes: 30 }; // the cloudburst, mm an hour

const valley = (x) => 0.02 * (Math.sqrt((x - LOW) ** 2 + 9) - 3);
/** Height of the ground, m. 0 is the gutter at the lowest place. */
export function ground(x, z) {
  const along = valley(x), [a, b] = ROAD, middle = (a + b) / 2;
  if (z < a) return along + 0.02 * (a - z);
  if (z < b) return along + 0.02 * ((b - a) / 2 - Math.abs(z - middle));
  if (z < KERB) return along + 0.02 * (z - b);
  return along + 0.06 + 0.12 + 0.015 * (z - KERB);
}
/** Height of the lowest point of the pipe. */
export const invert = (x) => -PIPE.cover - PIPE.D - PIPE.S * (x - LOW);

// What a visitor can change: pieces of the two parking lanes, of the car park, and the flat roofs.
export const PIECES = [
  ...Array.from({ length: 8 }, (_, k) => ({ kind: 'bed', side: 'front', x0: 8 * k, x1: 8 * k + 8, z0: 0, z1: 3 })),
  ...Array.from({ length: 8 }, (_, k) => ({ kind: 'bed', side: 'houses', x0: 8 * k, x1: 8 * k + 8, z0: 9, z1: 12 })),
  ...[0, 1].flatMap((i) => [0, 1].map((j) => ({ kind: 'park', x0: 44 + 6 * i, x1: 50 + 6 * i, z0: 15 + 6 * j, z1: 21 + 6 * j }))),
  ...HOUSES.filter((h) => h.roof === 'flat').map((h) => ({ kind: 'roof', x0: h.x0, x1: h.x1, z0: FRONT, z1: WIDE, house: h })),
];
