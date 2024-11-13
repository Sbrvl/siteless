"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { WorldMap } from "@/components/home/world-map";
import { MapShell, useIsMobile } from "@/components/map/map-shell";
import { SearchBox } from "@/components/search/search-box";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { CheckIcon, DroppedIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";
import { api, unwrap, type StoredPlan } from "@/lib/api/client";
import { keys, useHealth } from "@/lib/api/queries";
import { formatCount, formatNumber, formatUsd, runLabel } from "@/lib/format";
import { isTyping } from "@/lib/keyboard";
import { describeFilters, hasFilters, planHref, runHref, type SearchFilters } from "@/lib/search";
import { PlanError } from "./plan-error";
import type { PlanArea } from "@/components/map/lead-map";

const LeadMap = dynamic(() => import("@/components/map/lead-map"), { ssr: false });
const ignore = () => {};

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const languageName = (code: string) => languageNames.of(code) ?? code;
const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

function Section({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  return (
    <section className="plan-sec">
      <header>
        <h2 className="text-3 font-semibold">{title}</h2>
        {count && <span className="count">{count}</span>}
      </header>
      {children}
    </section>
  );
}

function SkeletonSection({ title }: { title: string }) {
  return (
    <section className="plan-sec" aria-hidden="true">
      <h2 className="mb-2 text-3 font-semibold text-fg-3">{title}</h2>
      <div className="grid gap-3">
        {[120, 160, 96, 140].map((width) => (
          <div key={width} className="flex items-center gap-2">
            <div className="skel w-3.5" />
            <div className="skel" style={{ width }} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Seconds since planning started, to one decimal; mounted only while the planner works. */
function Elapsed() {
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(started);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);
  return <span className="mono text-2 text-fg-2">{((now - started) / 1000).toFixed(1)} s</span>;
}

type Limits = { run_max_usd: number; run_max_queries: number } | undefined;

/** Whether the server would refuse this plan; demo runs replay recordings and have no limit. */
const overLimit = ({ estimate }: StoredPlan, demo: boolean, limits: Limits) =>
  !demo &&
  limits !== undefined &&
  (estimate.queries > limits.run_max_queries || estimate.usd > limits.run_max_usd);

function PlanBody({ stored, demo, limits }: { stored: StoredPlan; demo: boolean; limits: Limits }) {
  const { plan, estimate } = stored;
  const languages = [...new Set(plan.sub_niches.map((term) => term.language))];
  const over = overLimit(stored, demo, limits);
  return (
    <>
      <Section title="Search terms" count={`${plan.sub_niches.length} kept · ${plan.dropped.length} dropped`}>
        {languages.map((language) => (
          <div key={language}>
            <h3 className="lang-name">{languageName(language)}</h3>
            <ul className="terms" aria-label={`${languageName(language)} terms`}>
              {plan.sub_niches
                .filter((term) => term.language === language)
                .map((term) => (
                  <li key={term.text} className="term" lang={language}>
                    <CheckIcon />
                    <span className="truncate">{term.text}</span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        {plan.dropped.length > 0 && (
          <ul className="grid gap-2" aria-label="Terms and cities left out of the plan">
            {plan.dropped.map((item) => (
              <li key={item.text} className="dropped">
                <DroppedIcon />
                <div>
                  <s>{item.text}</s>
                  <p className="why">Dropped in review: {item.reason}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Cities" count={`${plan.cities.length} · searched one by one`}>
        <ul className="terms" aria-label="Cities">
          {plan.cities.map((city) => (
            <li key={`${city.name}-${city.region}`} className="term">
              <CheckIcon />
              <span className="truncate">{city.name}</span>
              <span className="r">{city.region}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Cost">
        <table className="ledger">
          <tbody>
            <tr>
              <td>
                {formatCount(plan.sub_niches.length, "term")} ×{" "}
                {formatCount(plan.cities.length, "city", "cities")}
              </td>
              <td className="r">{formatCount(estimate.queries, "query", "queries")}</td>
            </tr>
            {!demo && (
              <tr>
                <td>{formatCount(estimate.queries, "query", "queries")} × 3 credits</td>
                <td className="r">{formatNumber(estimate.credits)} credits</td>
              </tr>
            )}
            <tr className="total">
              <td>Estimate</td>
              <td className="r">
                {demo
                  ? "free: sample data"
                  : `${formatNumber(estimate.credits)} credits · ${formatUsd(estimate.usd)}`}
              </td>
            </tr>
            {limits && !demo && (
              <tr className={over ? "over" : ""}>
                <td>{over ? "Over the server limit per run" : "Server limit per run"}</td>
                <td className="r">
                  {formatCount(limits.run_max_queries, "query", "queries")} · {formatUsd(limits.run_max_usd)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Section>
    </>
  );
}

/** The plan step, in the pane over the map: what will be searched, what it costs, and the button that spends. */
export function PlanPreview({
  niche,
  where,
  filters,
}: {
  niche: string;
  where: string;
  filters: SearchFilters;
}) {
  const router = useRouter();
  const health = useHealth();
  const mobile = useIsMobile();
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
  const ready =
    plan.data !== undefined &&
    !plan.isFetching &&
    !start.isPending &&
    !start.isSuccess &&
    !overLimit(plan.data, demo, health.data?.limits);
  const startRun = () => plan.data && ready && start.mutate(plan.data.id);

  // ⌘↵ starts from anywhere; a plain ↵ too, unless a field, button or link has the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return;
      if (!(event.metaKey || event.ctrlKey) && isTyping(event.target)) return;
      event.preventDefault();
      startRun();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const search = (
    <SearchBox
      key={`${niche}|${where}`}
      initialNiche={niche}
      initialWhere={where}
      busy={plan.isFetching}
      filters={filters}
      onSearch={(request) => router.push(planHref({ ...request, filters }))}
    />
  );

  const stored = plan.data;
  const settled = stored !== undefined && !plan.isFetching;
  const areas: PlanArea[] =
    (settled &&
      stored.plan.cities.flatMap((city) =>
        city.lat != null && city.lng != null
          ? [
              {
                lat: city.lat,
                lng: city.lng,
                radius_km: city.radius_km ?? 8,
                label: `${city.name}\n${formatCount(stored.plan.sub_niches.length, "query", "queries")}`,
              },
            ]
          : [],
      )) ||
    [];
  const inset = mobile
    ? { left: 0, bottom: (typeof window === "undefined" ? 0 : window.innerHeight) * 0.56 }
    : { left: 408, bottom: 0 };
  const languages = stored
    ? listFormat.format([...new Set(stored.plan.sub_niches.map((t) => languageName(t.language)))])
    : "";

  let body: ReactNode;
  let foot: ReactNode = null;
  if (!niche || !where) {
    body = (
      <div className="pane-sec">
        <h1 className="text-4 font-semibold">Start with a trade and a place.</h1>
        <p className="mt-1 text-fg-2">The plan needs both, for example “plumbers in Laval”.</p>
      </div>
    );
  } else if (plan.isError && !plan.isFetching) {
    body = (
      <div className="p-4">
        <PlanError
          message={plan.error.message}
          niche={niche}
          where={where}
          examples={demo ? (health.data?.demo_searches ?? []) : []}
          filters={filters}
          onRetry={() => plan.refetch()}
        />
      </div>
    );
  } else if (!settled) {
    body = (
      <div role="status" aria-label="Planning the search">
        <div className="pane-sec">
          <div className="pane-title">
            <h1>{runLabel({ niche, region: where })}</h1>
            <span className="spacer" />
            <span className="spin" aria-hidden="true" />
            <Elapsed />
          </div>
          <p className="mt-1.5 text-2 text-fg-2">
            Planning: writing terms in the local languages, choosing the cities and reviewing the terms.
            Usually 5–10 s. Free. The map moves to {where} when it is ready.
          </p>
        </div>
        <SkeletonSection title="Search terms" />
        <SkeletonSection title="Cities" />
        <SkeletonSection title="Cost" />
      </div>
    );
    foot = (
      <>
        <Link href="/" className="btn">
          Cancel
        </Link>
        <span className="spacer" />
        <Button variant="primary" disabled>
          Start run
        </Button>
      </>
    );
  } else {
    body = (
      <>
        <div className="pane-sec">
          <div className="pane-title">
            <h1>{runLabel(stored)}</h1>
            <span className="tag">{stored.country}</span>
            {demo && <DemoBadge />}
          </div>
          <p className="mt-0.5 text-2 text-fg-3">
            Plan · {stored.plan.region} · {languages} · nothing spent yet
          </p>
          {hasFilters(filters) && (
            <p className="mt-1 text-2 text-fg-2">Leads filtered to {describeFilters(filters)}</p>
          )}
        </div>
        <PlanBody stored={stored} demo={demo} limits={health.data?.limits} />
      </>
    );
    foot = (
      <>
        <Button onClick={() => plan.refetch()}>Plan again</Button>
        <span className="spacer" />
        <Button variant="primary" disabled={!ready} onClick={startRun} aria-keyshortcuts="Meta+Enter">
          {start.isPending || start.isSuccess
            ? "Starting…"
            : `Start run · ${demo ? "free" : `${formatNumber(stored.estimate.credits)} credits`}`}
          <Kbd>⌘↵</Kbd>
        </Button>
      </>
    );
  }

  return (
    <MapShell
      world={areas.length === 0}
      map={
        areas.length > 0 ? (
          <LeadMap
            places={[]}
            selectedId={null}
            hoveredId={null}
            onSelect={ignore}
            onHover={ignore}
            fit="areas"
            inset={inset}
            planAreas={areas}
          />
        ) : (
          <WorldMap />
        )
      }
      paneLabel="Plan"
      tall
      pane={
        <>
          <div className="pane-search hide-m">{search}</div>
          <div className="pane-body" aria-busy={plan.isFetching}>
            {body}
            {start.isError && (
              <p role="alert" className="px-4 py-2 text-2 text-danger">
                {start.error.message}
              </p>
            )}
          </div>
          {foot && <div className="pane-foot">{foot}</div>}
        </>
      }
    >
      <div className="float mobile-only">{search}</div>
    </MapShell>
  );
}
