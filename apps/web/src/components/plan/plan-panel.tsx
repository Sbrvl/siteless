"use client";

import { Check, CircleSlash } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { SAMPLE_DATA_TITLE, Tag } from "@/components/results/tag";
import type { StoredPlan } from "@/lib/api/client";
import { formatCount, formatNumber, formatUsd } from "@/lib/format";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const languageName = (code: string) => languageNames.of(code) ?? code;

export type Limits = { run_max_usd: number; run_max_queries: number } | undefined;

/** Whether the server would refuse this plan; demo runs replay recordings and have no limit. */
export const overLimit = ({ estimate }: StoredPlan, demo: boolean, limits: Limits) =>
  !demo &&
  limits !== undefined &&
  (estimate.queries > limits.run_max_queries || estimate.usd > limits.run_max_usd);

function Section({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  return (
    <section className="border-b border-border px-5 py-4">
      <header className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-fg">{title}</h2>
        {count && <span className="text-sm text-fg-3">{count}</span>}
      </header>
      {children}
    </section>
  );
}

function Kept({ children, lang }: { children: ReactNode; lang?: string }) {
  return (
    <li lang={lang} className="flex min-w-0 items-center gap-2 py-0.5 text-base text-fg">
      <Check aria-hidden="true" className="size-4 shrink-0 text-fg-3" />
      <span className="truncate">{children}</span>
    </li>
  );
}

/** What will be searched and what it costs: terms by language, the places, and the cost ledger. */
export function PlanBody({ stored, demo, limits }: { stored: StoredPlan; demo: boolean; limits: Limits }) {
  const { plan, estimate } = stored;
  const languages = [...new Set(plan.sub_niches.map((term) => term.language))];
  const over = overLimit(stored, demo, limits);
  return (
    <>
      <Section title="Search terms" count={`${plan.sub_niches.length} kept · ${plan.dropped.length} dropped`}>
        {languages.map((language) => (
          <div key={language} className="mt-1">
            <h3 className="text-sm font-medium text-fg-3">{languageName(language)}</h3>
            <ul aria-label={`${languageName(language)} terms`} className="grid grid-cols-2 gap-x-3">
              {plan.sub_niches
                .filter((term) => term.language === language)
                .map((term) => (
                  <Kept key={term.text} lang={language}>
                    {term.text}
                  </Kept>
                ))}
            </ul>
          </div>
        ))}
        {plan.dropped.length > 0 && (
          <ul aria-label="Terms and cities left out of the plan" className="mt-3 grid gap-2">
            {plan.dropped.map((item) => (
              <li key={item.text} className="flex gap-2 text-base">
                <CircleSlash aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-3" />
                <div>
                  <s className="text-fg-2">{item.text}</s>
                  <p className="text-sm text-fg-3">Dropped in review: {item.reason}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={plan.area ? "Area" : "Towns"} count={formatCount(plan.cities.length, "place")}>
        <ul aria-label="Towns" className="grid grid-cols-2 gap-x-3">
          {plan.cities.map((city) => (
            <Kept key={`${city.name}-${city.region}`}>
              {city.name}
              {city.radius_km ? <span className="text-fg-3"> · {city.radius_km} km</span> : null}
            </Kept>
          ))}
        </ul>
      </Section>
      <Section title="Cost">
        <table className="w-full text-base">
          <tbody className="[&_td]:py-1 [&_td:last-child]:text-right [&_td:last-child]:tabular-nums">
            <tr className="text-fg-2">
              <td>
                {formatCount(plan.sub_niches.length, "term")} × {formatCount(plan.cities.length, "place")}
              </td>
              <td>{formatCount(estimate.queries, "search", "searches")}</td>
            </tr>
            <tr className="border-t border-border font-semibold text-fg">
              <td>Estimate</td>
              <td>
                {demo
                  ? "free: sample data"
                  : `${formatNumber(estimate.credits)} credits · ${formatUsd(estimate.usd)}`}
              </td>
            </tr>
            {limits && !demo && (
              <tr className={over ? "font-semibold text-fg" : "text-fg-3"}>
                <td>{over ? "Over the server limit per run" : "Server limit per run"}</td>
                <td>
                  {formatCount(limits.run_max_queries, "search", "searches")} ·{" "}
                  {formatUsd(limits.run_max_usd)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Section>
    </>
  );
}

/** The plan's header: country, mode and languages, and that nothing has been spent. */
export function PlanHeader({ stored, demo, title }: { stored: StoredPlan; demo: boolean; title: string }) {
  const languages = [...new Set(stored.plan.sub_niches.map((term) => languageName(term.language)))];
  return (
    <div className="border-b border-border px-5 pt-1.5 pb-3">
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-fg-3">
        <Tag>{stored.country}</Tag>
        {demo && <Tag title={SAMPLE_DATA_TITLE}>Sample data</Tag>}
        <span>Plan · {new Intl.ListFormat("en").format(languages)} · nothing spent yet</span>
      </p>
      <h1 className="mt-1 text-xl font-semibold tracking-tight text-fg">{title}</h1>
    </div>
  );
}

export function PlanSkeleton({ title, where }: { title: string; where: string }) {
  return (
    <div role="status" aria-label="Planning the search" className="border-b border-border px-5 pt-1.5 pb-4">
      <h1 className="mt-1 text-xl font-semibold tracking-tight text-fg">{title}</h1>
      <p className="mt-1 text-sm text-fg-2">
        Planning: terms in the local languages, the towns to search, and a review of both. Usually a few
        seconds, and free. The map moves to {where} when it is ready.
      </p>
      <div className="mt-4 grid gap-2.5">
        {["w-2/5", "w-3/5", "w-1/2", "w-2/3", "w-1/3"].map((width) => (
          <Skeleton key={width} className={`h-3.5 ${width}`} />
        ))}
      </div>
    </div>
  );
}

export function StartButton({
  label,
  disabled,
  onStart,
}: {
  label: string;
  disabled: boolean;
  onStart: () => void;
}) {
  return (
    <Button
      variant="primary"
      disabled={disabled}
      onClick={onStart}
      aria-keyshortcuts="Meta+Enter Control+Enter"
    >
      {label}
      <Kbd className="ml-1 border-white/30 text-on-action max-[760px]:hidden pointer-coarse:hidden">⌘↵</Kbd>
    </Button>
  );
}
