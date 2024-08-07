// Equal Earth projection (Šavrič, Patterson and Jenny, 2018) into the world map's 1000 × 470 frame,
// cropped to 84° N and 58° S. scripts/world-land.mjs projects the coastlines with the same formula.
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
const M = Math.sqrt(3) / 2;
export const WORLD_W = 1000;
export const WORLD_H = 470;

function equalEarth(lon: number, lat: number): [number, number] {
  const lambda = (lon * Math.PI) / 180;
  const theta = Math.asin(M * Math.sin((lat * Math.PI) / 180));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const x = (lambda * Math.cos(theta)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = theta * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x, y];
}

const X_MAX = equalEarth(180, 0)[0];
const Y_TOP = equalEarth(0, 84)[1];
const Y_BOTTOM = equalEarth(0, -58)[1];

/** Longitude and latitude to x, y on the world map. */
export function projectWorld(lon: number, lat: number): [number, number] {
  const [x, y] = equalEarth(lon, lat);
  return [((x + X_MAX) / (2 * X_MAX)) * WORLD_W, ((Y_TOP - y) / (Y_TOP - Y_BOTTOM)) * WORLD_H];
}
