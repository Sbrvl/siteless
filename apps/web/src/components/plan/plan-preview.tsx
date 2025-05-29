"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { Kbd } from "@/components/ui/kbd";
import { api, unwrap, type StoredPlan } from "@/lib/api/client";
import { keys, useHealth } from "@/lib/api/queries";
import { formatCount, formatUsd, runTitle } from "@/lib/format";
import { describeFilters, hasFilters, runHref, type SearchFilters } from "@/lib/search";
import { Chip, DroppedChip } from "./term-chip";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const languageName = (code: string) => languageNames.of(code) ?? code;

/** Enter belongs to the focused control (typing, or a button or link's own action), not the page. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName));

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border py-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-h2 font-semibold">{title}</h2>
        <p className="text-small text-muted">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function ChipSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="h-8 rounded-full bg-surface-hover"
          style={{ width: `${72 + ((i * 29) % 64)}px` }}
        />
      ))}
    </div>
  );
}

function PlanBody({ stored }: { stored: StoredPlan }) {
  const { plan } = stored;
  return (
    <>
      <Section title="Search terms" hint={formatCount(plan.sub_niches.length, "term")}>
        {[...new Set(plan.sub_niches.map((term) => term.language))].map((language) => (
          <div key={language} className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
            <h3 className="w-16 shrink-0 pt-1.5 text-caption font-medium text-muted">
              {languageName(language)}
            </h3>
            <ul className="flex flex-wrap gap-2">
              {plan.sub_niches
                .filter((term) => term.language === language)
                .map((term) => (
                  <Chip key={term.text} lang={language}>
                    {term.text}
                  </Chip>
                ))}
            </ul>
          </div>
        ))}
      </Section>
      <Section title="Cities" hint={formatCount(plan.cities.length, "city", "cities")}>
        <ul className="flex flex-wrap gap-2">
          {plan.cities.map((city) => (
            <Chip key={`${city.name}-${city.region}`}>
              {city.name}
              <span className="ml-1.5 text-caption text-subtle">{city.region}</span>
            </Chip>
          ))}
        </ul>
      </Section>
      {plan.dropped.length > 0 && (
        <Section title="Left out" hint="Hover or focus a term for the reason">
          <ul className="flex flex-wrap gap-2" aria-label="Terms and cities left out of the plan">
            {plan.dropped.map((item) => (
              <DroppedChip key={item.text} text={item.text} reason={item.reason} />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/** The plan step: what the planner will search, what it costs, and the one button that spends. */
export function PlanPreview({
  niche,
  where,
  filters,
}: {
  niche: string;
  where: string;
  /** Applied to the run's lead list; the search itself finds every business. */
  filters: SearchFilters;
}) {
  const router = useRouter();
  const health = useHealth();
  const demo = health.data?.mode === "demo";
  const plan = useQuery({
    queryKey: keys.plan(niche, where),
    queryFn: async () => unwrap(await api.POST("/plans", { body: { niche, region: where } })),
    enabled: Boolean(niche && where),
    staleTime: Infinity,
    retry: false,
  });
  const start = useMutation({
    mutationFn: async (planId: string) => unwrap(await api.POST("/runs", { body: { plan_id: planId } })),
    onSuccess: (run) => router.push(runHref(run.id, filters)),
  });
  const ready = plan.data !== undefined && !start.isPending && !start.isSuccess;
  const findLeads = () => plan.data && ready && start.mutate(plan.data.id);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.metaKey || event.ctrlKey || isTyping(event.target)) return;
      event.preventDefault();
      findLeads();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!niche || !where) {
    return (
      <EmptyState
        title="Start with a trade and a place."
        description="The plan step needs both, for example “plumbers in Laval”."
      >
        <Link
          href="/"
          className="inline-flex h-8 items-center rounded-md bg-accent px-3 font-medium text-accent-fg"
        >
          New search
        </Link>
      </EmptyState>
    );
  }

  const estimate = plan.data?.estimate;
  return (
    <div className="mx-auto flex max-w-[760px] flex-col px-4 pt-10 pb-40 sm:pt-16">
      <div className="mb-3 flex items-center gap-3 text-small text-muted">
        <span>Review the plan</span>
        <span aria-hidden="true">·</span>
        <Link href="/" className="underline decoration-border-hover underline-offset-4 hover:text-text">
          Change search
        </Link>
        {hasFilters(filters) && (
          <>
            <span aria-hidden="true">·</span>
            <span>Leads filtered to {describeFilters(filters)}</span>
          </>
        )}
        {demo && <DemoBadge />}
      </div>
      <h1 className="text-h1 font-semibold text-balance">{runTitle(niche, where)}</h1>
      <p className="mt-3 mb-8 max-w-[60ch] text-muted">
        {plan.data
          ? "The planner expanded your search into these terms and nearby cities, and a critic struck the ones that would bring the wrong businesses. Nothing is spent until you start."
          : "Picking search terms in the local languages and the cities around this place. Nothing is spent yet."}
      </p>

      {plan.isError ? (
        <ErrorState title="Could not plan this search" fix={plan.error.message}>
          <Button onClick={() => plan.refetch()}>Try again</Button>
          <Link
            href="/"
            className="inline-flex h-8 items-center rounded-md px-3 font-medium text-muted hover:text-text"
          >
            Change search
          </Link>
        </ErrorState>
      ) : plan.data ? (
        <PlanBody stored={plan.data} />
      ) : (
        <div role="status" aria-label="Planning the search" className="flex flex-col">
          <Section title="Search terms" hint="Planning…">
            <ChipSkeleton count={7} />
          </Section>
          <Section title="Cities" hint="Planning…">
            <ChipSkeleton count={6} />
          </Section>
        </div>
      )}

      {!plan.isError && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg/90 backdrop-blur">
          <div className="mx-auto flex max-w-[760px] flex-wrap items-center justify-between gap-3 px-4 py-4">
            <p aria-live="polite" className="font-mono text-small text-muted tabular-nums">
              {estimate ? (
                <>
                  <span className="text-text">{formatCount(estimate.queries, "query", "queries")}</span>
                  {demo ? (
                    <> · Demo data · free</>
                  ) : (
                    <>
                      {" "}
                      · ~{formatUsd(estimate.usd)} · {formatCount(estimate.credits, "credit")}
                    </>
                  )}
                </>
              ) : (
                "Planning…"
              )}
            </p>
            <div className="flex items-center gap-3">
              {start.isError && (
                <p role="alert" className="text-small text-danger">
                  {start.error.message}
                </p>
              )}
              <Button variant="primary" className="h-10 px-4" disabled={!ready} onClick={findLeads}>
                {start.isPending || start.isSuccess ? "Starting…" : "Find leads"}
                <Kbd>↵</Kbd>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
