"use client";

import { Tag, SAMPLE_DATA_TITLE } from "./tag";
import type { Run } from "@/lib/api/client";
import { formatNumber, runLabel } from "@/lib/format";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

/** "56 searches in English and French · 8 towns", from the run's plan. */
export function planSummary(plan: Run["plan"], queries: number): string {
  const languages = [...new Set(plan.sub_niches.map((term) => term.language))].map(
    (code) => languageNames.of(code) ?? code,
  );
  const towns = plan.area
    ? "the area on the map"
    : `${plan.cities.length} ${plan.cities.length === 1 ? "town" : "towns"}`;
  const words = languages.length ? ` in ${listFormat.format(languages)}` : "";
  return `${formatNumber(queries)} ${queries === 1 ? "search" : "searches"}${words} · ${towns}`;
}

type RunHeaderProps = {
  run: Run;
  demo: boolean;
  counts: { none: number; social: number; contacted: number; seen: number };
  /** 0–100 while the run is going; null once it has ended. */
  percent: number | null;
  failed: string | null;
  /** The run was drawn as a shape in this browser, so it is an area run even if its plan is not. */
  drawn?: boolean;
};

/** The run: where and what was searched, then four numbers, the first in the lead red. */
export function RunHeader({ run, demo, counts, percent, failed, drawn = false }: RunHeaderProps) {
  const stats = [
    [counts.none, "No website"],
    [counts.social, "Social only"],
    [counts.contacted, "Contacted"],
    [counts.seen, "Places seen"],
  ] as const;
  return (
    <div className="relative border-b border-border px-5 pt-1.5 pb-3">
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-fg-3">
        <Tag>{run.country}</Tag>
        {demo && <Tag title={SAMPLE_DATA_TITLE}>Sample data</Tag>}
        <span>{planSummary(run.plan, run.estimate.queries)}</span>
      </p>
      <h1 className="mt-1 text-xl font-semibold tracking-tight text-fg">{runLabel(run, drawn)}</h1>
      {failed && (
        <p role="alert" className="mt-1 text-sm text-fg-2">
          {failed}
        </p>
      )}
      <dl className="mt-3 grid grid-cols-4 gap-1.5">
        {stats.map(([value, label], index) => (
          <div key={label} className="flex flex-col-reverse rounded-[10px] border border-border px-2 py-2">
            <dt className="text-xs whitespace-nowrap text-fg-3">{label}</dt>
            <dd
              className={`text-lg font-semibold tabular-nums ${index === 0 && value > 0 ? "text-lead" : "text-fg"}`}
            >
              {formatNumber(value)}
            </dd>
          </div>
        ))}
      </dl>
      {percent !== null && (
        <div
          role="progressbar"
          aria-label="Search progress"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="absolute inset-x-0 bottom-0 h-0.5 bg-surface-3"
        >
          <div
            className="h-full bg-action transition-[width] duration-(--duration-slow) ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}
