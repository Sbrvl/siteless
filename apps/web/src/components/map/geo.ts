export type LatLng = { lat: number; lng: number };
/** [[west, south], [east, north]], the shape MapLibre's fitBounds takes. */
export type Bounds = [[number, number], [number, number]];

const EARTH_KM = 6371.0088;
const EQUATOR_M = 40_075_016.686;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A circle of `km` around a point as a closed 64-sided [lng, lat] ring (close enough at city scale). */
export function circleRing(center: LatLng, km: number): [number, number][] {
  const dLat = (km / EARTH_KM) * (180 / Math.PI);
  const dLng = dLat / Math.cos(rad(center.lat));
  const ring = Array.from({ length: 64 }, (_, i): [number, number] => {
    const angle = (i / 64) * 2 * Math.PI;
    return [center.lng + dLng * Math.cos(angle), center.lat + dLat * Math.sin(angle)];
  });
  return [...ring, ring[0]];
}

/** The box around every point, or null when there are none. */
export function boundsOf(points: readonly LatLng[]): Bounds | null {
  if (points.length === 0) return null;
  const lngs = points.map((p) => p.lng);
  const lats = points.map((p) => p.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/** Ground metres per CSS pixel at a latitude and zoom, for MapLibre's 512 px tiles. */
export const metresPerPixel = (lat: number, zoom: number) =>
  (EQUATOR_M * Math.cos(rad(lat))) / (512 * 2 ** zoom);

/** The longest round distance (1, 2 or 5 times a power of ten) that fits in `maxWidth` pixels. */
export function scaleBar(metresPerPx: number, maxWidth: number): { label: string; width: number } {
  const max = metresPerPx * maxWidth;
  const power = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  const step = [5, 2, 1].map((n) => n * power).find((candidate) => candidate <= max) ?? power;
  const label = step >= 1000 ? `${step / 1000} km` : `${step} m`;
  return { label, width: Math.round(step / metresPerPx) };
}

const MIN_AREA_KM = 0.5;
const MAX_AREA_KM = 50;

/**
 * The circle an area plan takes for a drawn shape (the API searches circles, D22): centred on the
 * shape's box, reaching its farthest corner, rounded up to 0.1 km and kept within 0.5 to 50 km.
 * `capped` says the shape reaches past 50 km, so the circle does not cover all of it.
 */
export function circleAround(points: readonly LatLng[]): LatLng & { radius_km: number; capped: boolean } {
  const [[west, south], [east, north]] = boundsOf(points) ?? [
    [0, 0],
    [0, 0],
  ];
  const centre = { lat: (south + north) / 2, lng: (west + east) / 2 };
  const reach = Math.max(...points.map((point) => distanceKm(centre, point)));
  const radius_km = Math.min(MAX_AREA_KM, Math.max(MIN_AREA_KM, Math.ceil(reach * 10) / 10));
  return { ...centre, radius_km, capped: reach > MAX_AREA_KM };
}

/** Whether a point lies inside a shape (even-odd ray casting; the ring need not be closed). */
export function insideRing(point: LatLng, ring: readonly LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const crosses =
      a.lat > point.lat !== b.lat > point.lat &&
      point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng;
    if (crosses) inside = !inside;
  }
  return inside;
}
