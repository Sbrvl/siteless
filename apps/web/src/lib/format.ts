import type { RunStatus } from "@/lib/api/client";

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

/** "Plumber in Montreal" from the niche and region as typed. */
export function runTitle(niche: string, region: string): string {
  return `${niche.charAt(0).toUpperCase()}${niche.slice(1)} in ${region}`;
}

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
