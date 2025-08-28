import type { RunProgress } from "@/lib/api/run-events";

/** After this long, a first free search gets a word on why it is slow. */
export const SLOW_SEARCH_MS = 10_000;

/** "1:15" for 75 s; a clock behind the server's shows 0:00, not a negative time. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The search in flight, "plombier · Nanterre", or that the first one is starting. */
export function searchLine(progress: RunProgress): string {
  const current = progress.current;
  return current ? `${current.term} · ${current.city}` : "Starting the first search…";
}

export function foundLine(count: number): string {
  if (count === 0) return "No places found yet";
  return `${count} ${count === 1 ? "place" : "places"} found so far`;
}

/** Why the first free search is taking a while; null once it is quick, done, or paid. */
export function slowNote(progress: RunProgress, now: number): string | null {
  const current = progress.current;
  if (!current || current.source !== "osm" || progress.done > 0) return null;
  if (now - current.at < SLOW_SEARCH_MS) return null;
  return "Free OpenStreetMap searches can take up to a minute for a big area.";
}
