// The laws the simulation is built from, as small functions that can be checked one by one. SI units.
export const G = 9.81;

/** Wetted area, wetted perimeter and surface width of a round pipe (diameter D) filled to depth h. */
export function circle(h, D) {
  const x = Math.min(Math.max(h / D, 0), 1), angle = 2 * Math.acos(1 - 2 * x);
  return { area: (D * D * (angle - Math.sin(angle))) / 8, wetted: (D * angle) / 2, width: D * Math.sin(angle / 2) };
}

/** Steady flow in a round pipe filled to depth h, on slope S with roughness n (Manning), in m³/s. */
export function pipeFlow(h, D, S, n) {
  const { area, wetted } = circle(h, D);
  return wetted ? (area * Math.cbrt(area / wetted) ** 2 * Math.sqrt(S)) / n : 0;
}

/** Depth of water running off a paved plane in steady rain, x metres from its upper edge (kinematic wave with Manning). */
export const sheetDepth = (x, rain, S, n) => ((n * rain * x) / Math.sqrt(S)) ** 0.6;

/** Green and Ampt: what soaks in during dt when the soil has already taken in F metres and water stands h deep on it.
 *  The rate is K (1 + (suction + h) room / F), taken at the end of the step. That gives a quadratic with one positive answer. */
export function soak(F, h, dt, { K, suction, room }) {
  const k = K * dt, a = (suction + h) * room, b = F - k;
  return Math.min(h, 0.5 * (-b + Math.sqrt(b * b + 4 * k * (F + a))));
}

/** Green and Ampt, exact: the time after which soil under water h deep has taken in F metres. */
export function soakTime(F, h, { K, suction, room }) {
  const a = (suction + h) * room;
  return (F - a * Math.log(1 + F / a)) / K;
}
