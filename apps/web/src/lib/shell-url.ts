import type { PlaceStatus } from "@/lib/api/client";

export type Bbox = [west: number, south: number, east: number, north: number];
export type Area = { lat: number; lng: number; radius_km: number };
/** A drawn shape's corners; its plan searches the circle around it and keeps the places inside. */
export type Shape = { lat: number; lng: number }[];

/** The result pills: leads only is on unless turned off; the others are off unless turned on. */
export type Pills = { leads: boolean; rated: boolean; phone: boolean; fresh: boolean };
export type Sort = "best" | "rating" | "reviews" | "distance";

/** What the map screen shows, all of it in the URL so reload, back and forward restore it. */
export type ShellState = {
  /** The run whose results the panel lists. */
  run: string | null;
  /** A search being planned: a trade and a place name, or a trade and a circle on the map. */
  niche: string;
  where: string;
  area: Area | null;
  /** The shape the area was drawn as; null for a circle. Also kept on the run it started. */
  shape: Shape | null;
  /** The open place card. */
  place: number | null;
  /** The stage filter of "Your places". */
  status: PlaceStatus | null;
  pills: Pills;
  sort: Sort;
  /** The viewport the user chose, rounded; null until they move the map. */
  bbox: Bbox | null;
};

export type ShellMode = "explore" | "plan" | "run";

const STATUSES: readonly string[] = ["new", "contacted", "meeting", "won", "lost"];
const SORTS: readonly string[] = ["best", "rating", "reviews", "distance"];

const numbers = (text: string | null, count: number) => {
  const words = (text ?? "").split(",");
  // Number("") and Number(" ") are 0, so an empty part would read as a real coordinate.
  if (words.length !== count || words.some((word) => !word.trim())) return null;
  const parts = words.map(Number);
  return parts.every(Number.isFinite) ? parts : null;
};

function parseBbox(text: string | null): Bbox | null {
  const parts = numbers(text, 4);
  if (!parts) return null;
  const [west, south, east, north] = parts;
  const valid = Math.abs(west) <= 180 && Math.abs(east) <= 180 && south < north && Math.abs(south) <= 90;
  return valid && Math.abs(north) <= 90 ? [west, south, east, north] : null;
}

function parseArea(text: string | null): Area | null {
  const parts = numbers(text, 3);
  if (!parts) return null;
  const [lat, lng, radius] = parts;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || !(radius >= 0.5 && radius <= 50)) return null;
  return { lat, lng, radius_km: radius };
}

/** The most corners a shape in a URL may have; the shape tool closes a shape when it reaches it. */
export const MAX_CORNERS = 64;

function parseShape(text: string | null): Shape | null {
  const pairs = (text ?? "").split(";");
  if (pairs.length < 3 || pairs.length > MAX_CORNERS) return null;
  const shape: Shape = [];
  for (const pair of pairs) {
    const [lat, lng] = numbers(pair, 2) ?? [NaN, NaN];
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
    shape.push({ lat, lng });
  }
  return shape;
}

/** The screen from the URL; anything missing or malformed takes its default. */
export function readShell(params: URLSearchParams): ShellState {
  const flags = new Set((params.get("f") ?? "").split(","));
  const place = Number(params.get("place"));
  const status = params.get("status") ?? "";
  const sort = params.get("sort") ?? "";
  return {
    run: params.get("run") || null,
    niche: params.get("niche")?.trim() ?? "",
    where: params.get("where")?.trim() ?? "",
    area: parseArea(params.get("area")),
    shape: parseShape(params.get("shape")),
    place: Number.isSafeInteger(place) && place > 0 ? place : null,
    status: STATUSES.includes(status) ? (status as PlaceStatus) : null,
    pills: {
      leads: !flags.has("all"),
      rated: flags.has("rated"),
      phone: flags.has("phone"),
      fresh: flags.has("fresh"),
    },
    sort: SORTS.includes(sort) ? (sort as Sort) : "best",
    bbox: parseBbox(params.get("bbox")),
  };
}

export const shellMode = (state: Pick<ShellState, "run" | "niche">): ShellMode =>
  state.run ? "run" : state.niche ? "plan" : "explore";

/** The search on screen as a key: a new one frames the map again and drops the cursor and selection. */
export function searchKey(state: ShellState): string {
  const mode = shellMode(state);
  if (mode === "run") return `run:${state.run}`;
  if (mode === "plan") {
    const where = state.area ? areaParam(state.area) : state.where;
    return `plan:${state.niche}|${where}|${state.shape ? shapeParam(state.shape) : ""}`;
  }
  return "explore";
}

/** The pills as the `f` parameter, or null when they are the default (leads only). */
export function pillsParam(pills: Pills): string | null {
  const flags = [
    !pills.leads && "all",
    pills.rated && "rated",
    pills.phone && "phone",
    pills.fresh && "fresh",
  ];
  const text = flags.filter(Boolean).join(",");
  return text || null;
}

export const bboxParam = (bbox: Bbox) => bbox.map((value) => Math.round(value * 1e4) / 1e4).join(",");
export const areaParam = (area: Area) =>
  [area.lat.toFixed(5), area.lng.toFixed(5), area.radius_km.toFixed(1)].join(",");

export const shapeParam = (shape: Shape) =>
  shape.map(({ lat, lng }) => `${lat.toFixed(5)},${lng.toFixed(5)}`).join(";");

/** The current URL with some parameters set (a string) or removed (null). */
export function hrefWith(params: URLSearchParams, change: Record<string, string | null>): string {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(change)) {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  return query ? `/?${query}` : "/";
}

/** A fresh plan for a trade in a named place: everything else about the screen is left behind. */
export const planHref = (niche: string, where: string) => `/?${new URLSearchParams({ niche, where })}`;

/** A fresh plan for a trade in a circle on the map, or in a shape drawn there. */
export const areaPlanHref = (niche: string, area: Area, shape: Shape | null = null) =>
  `/?${new URLSearchParams({ niche, area: areaParam(area), ...(shape && { shape: shapeParam(shape) }) })}`;

export const runHref = (id: string, shape: Shape | null = null) =>
  `/?run=${encodeURIComponent(id)}${shape ? `&shape=${encodeURIComponent(shapeParam(shape))}` : ""}`;

const KM_PER_DEGREE = 111.32;

/**
 * The visible map as a search circle: its centre, and the radius that reaches the nearer edge,
 * kept within what an area plan accepts (0.5–50 km). `capped` says the view was wider than 50 km.
 */
export function areaOfView([west, south, east, north]: Bbox): Area & { capped: boolean } {
  const lat = (south + north) / 2;
  const width = east >= west ? east - west : east + 360 - west;
  const lng = ((west + width / 2 + 540) % 360) - 180;
  const halfHeight = ((north - south) / 2) * KM_PER_DEGREE;
  const halfWidth = (width / 2) * KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const radius = Math.min(halfHeight, halfWidth);
  const radius_km = Math.round(Math.min(50, Math.max(0.5, radius)) * 10) / 10;
  return { lat, lng, radius_km, capped: radius > 50 };
}
