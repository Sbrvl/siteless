import type { Run, RunStatus } from "@/lib/api/client";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const count = new Intl.NumberFormat("en-US");

/** Dollars with at least cents; sub-cent amounts keep three decimals so they never read as $0.00. */
export function formatUsd(value: number): string {
  if (value > 0 && value < 0.01) return `$${value.toFixed(3)}`;
  return usd.format(value);
}

export function formatCount(value: number, noun: string, plural = `${noun}s`): string {
  return `${count.format(value)} ${value === 1 ? noun : plural}`;
}

type Labelled = Pick<Run, "niche" | "region"> & { plan?: Pick<Run["plan"], "area" | "cities"> };

/**
 * A search as titles, lists and the palette name it, in sentence case: "Plumbers in Lisbon", or for
 * an area on the map (or a shape drawn in this browser) "Plumbers near Laval", after its main town.
 */
export function runLabel(run: Labelled, drawn = false): string {
  const text = searchText(run, drawn);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** The same, as the search box shows it: the trade as typed, "plumbers near Laval". */
export function searchText({ niche, region, plan }: Labelled, drawn = false): string {
  const near = drawn || Boolean(plan?.area);
  const where = near ? (plan?.cities[0]?.name ?? region) : region;
  return `${niche} ${near ? "near" : "in"} ${where}`;
}

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** "Today 13:38", "Yesterday 17:20", then "17 Dec 09:12", in the browser's time zone. */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const days = Math.round(
    (new Date(now).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000,
  );
  const day = days === 0 ? "Today" : days === 1 ? "Yesterday" : dayMonth.format(date);
  return `${day} ${clock.format(date)}`;
}

/** "2:41" for a run that took 2 minutes 41 seconds; null until it has both ends. */
export function formatDuration(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  // "took 0:00" says nothing: a run that ended within a second shows no duration.
  if (ms < 1000) return null;
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export const formatNumber = (value: number) => count.format(value);

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "3 minutes ago", "yesterday"; anything under a minute is "just now". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = (new Date(iso).getTime() - now.getTime()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export const TERMINAL_STATUSES: ReadonlySet<RunStatus> = new Set(["done", "failed", "cancelled", "capped"]);

export const isTerminal = (status: RunStatus) => TERMINAL_STATUSES.has(status);
