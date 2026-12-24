// The street that is simulated: its size, its ground and its sewer. SI units.
// It is an invented street. Roughness and soil values come from published tables (see STUDY.md).
export const LONG = 150, WIDE = 14;           // the street, m
export const ROOFS = 20;                      // roofs and paved yards on each side that drain onto it, m
export const COLS = 8, ROWS = 3;              // the pieces of ground a visitor can change
export const NX = 48, NZ = 6;                 // cells of the simulation, along and across
export const LOW = 82;                        // the lowest place of the street, m from the left
export const PIPE = { D: 0.4, S: 0.0015, n: 0.013, cover: 0.8, slot: 0.01 }; // slot: width of the Preissmann slot as a part of D
export const DRAINS = [23, 52, 82, 123];      // where the storm drains are, m from the left
export const DRAIN = { shaft: 0.8, grate: 0.15, edge: 2, orifice: 0.6, weir: 1.66 }; // m², m², m, two coefficients
export const ASPHALT = 0.011, GRASS = 0.15;   // Manning roughness of the ground
export const SOIL = { K: 0.0299 / 3600, suction: 0.0613, room: 0.3, deep: 0.8, below: 0.0109 / 3600 }; // loamy sand on sandy loam
export const HOLLOW = 0.25;                   // a planted bed lies this much lower than the street, m

/** Height of the street, m. 0 is its lowest place, at the front. z: metres from the front. */
export const ground = (x, z) => 0.004 * (Math.sqrt((x - LOW) ** 2 + 36) - 6) + 0.01 * z;
/** Height of the lowest point of the pipe. */
export const invert = (x) => -PIPE.cover - PIPE.D - PIPE.S * (x - LOW);
