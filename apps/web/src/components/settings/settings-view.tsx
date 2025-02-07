"use client";

import { ArrowLeft, CircleAlert, CircleCheck, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { EXPORT_LABELS, type ExportFormat } from "@/components/results/export";
import { LogoMark } from "@/components/shell/search-card";
import { SINGLE_KEYS_NOTE } from "@/components/shell/shortcuts";
import { Button, buttonClasses } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { ErrorState } from "@/components/ui/error-state";
import { Segmented } from "@/components/ui/segmented";
import type { Health } from "@/lib/api/client";
import { useHealth } from "@/lib/api/queries";
import { formatUsd } from "@/lib/format";
import { setPrefs, usePrefs } from "@/lib/prefs";

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border py-3.5 first-of-type:border-t-0">
      <div className="min-w-0 flex-1 basis-60">
        <div className="text-base font-medium text-fg">{label}</div>
        {hint && <p className="mt-0.5 text-sm text-fg-3">{hint}</p>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

function Section({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-xl bg-surface px-5 py-4 shadow-1">
      <h2 id={id} className="text-lg font-semibold text-fg">
        {title}
      </h2>
      {lead && <p className="mt-0.5 text-sm text-fg-3">{lead}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-surface-3 px-1 font-mono text-sm text-fg-2">{children}</code>
);

function KeyState({ set, name }: { set: boolean | undefined; name: string }) {
  return (
    <span className="flex items-center gap-2 text-sm">
      {set === undefined ? (
        <span className="text-fg-3">Checking…</span>
      ) : (
        <span className="flex items-center gap-1 font-medium text-fg-2">
          {set ? (
            <CircleCheck aria-hidden="true" className="size-4" />
          ) : (
            <CircleAlert aria-hidden="true" className="size-4" />
          )}
          {set ? "Set" : "Not set"}
        </span>
      )}
      <Code>{name}</Code>
    </span>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative h-6 w-10 rounded-full transition-colors duration-(--duration-fast)",
        checked ? "bg-action" : "bg-surface-3 ring-1 ring-border-strong ring-inset",
        focusRing,
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-1 transition-transform duration-(--duration-fast)",
          checked && "translate-x-4",
        )}
      />
    </button>
  );
}

const THEMES = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

/** What the server has (keys, mode, limits, from /health), then this browser's choices. */
export function SettingsView() {
  const health = useHealth();
  const prefs = usePrefs();
  const { theme = "system", setTheme } = useTheme();
  const limits = health.data?.limits;
  const mode = health.data
    ? health.data.mode === "live"
      ? "Live"
      : "Demo: replays sample data and spends nothing; set DEMO_MODE=false to search for real"
    : "…";

  return (
    <div className="h-dvh overflow-y-auto bg-bg">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
          <Link href="/" className={buttonClasses("quiet", "sm")}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Map
          </Link>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-fg">
            <LogoMark />
            Settings
          </h1>
        </div>
      </header>
      <main id="main" className="mx-auto grid max-w-2xl gap-4 px-4 py-6">
        <Section
          title="Keys"
          lead={
            <>
              Keys live in your <Code>.env</Code> file. The API reads them at start and only says whether each
              one is set.
            </>
          }
        >
          {health.isError && (
            <ErrorState
              title="The API is not answering"
              fix={health.error.message}
              onRetry={() => health.refetch()}
            />
          )}
          <Row
            label="Map listings"
            hint="Google Maps listings, with reviews. Optional: without it, runs search OpenStreetMap for free."
          >
            <KeyState set={health.data?.keys.serper} name="SERPER_API_KEY" />
          </Row>
          <Row
            label="Planner"
            hint="Writes the terms and picks the towns. Optional: without it, siteless plans for free with GeoNames place data (CC BY 4.0) and a built-in trade dictionary."
          >
            <KeyState set={health.data?.keys.llm} name="LLM_API_KEY" />
          </Row>
          <Row label="City database" hint="GeoNames cities the free planner reads places from.">
            <span className="text-sm text-fg-2">{gazetteerText(health.data?.gazetteer)}</span>
          </Row>
          <Row label="Mode" hint={mode}>
            <Button size="sm" onClick={() => health.refetch()} loading={health.isFetching}>
              Check again
            </Button>
          </Row>
        </Section>

        <Section
          title="Limits"
          lead={
            <>
              Read from <Code>.env</Code>. A run over these is refused before it starts, or stops when it
              reaches them.
            </>
          }
        >
          <Row label="Cost per run" hint={<Code>RUN_MAX_USD</Code>}>
            <span className="text-fg tabular-nums">{limits ? formatUsd(limits.run_max_usd) : "…"}</span>
          </Row>
          <Row label="Searches per run" hint={<Code>RUN_MAX_QUERIES</Code>}>
            <span className="text-fg tabular-nums">{limits?.run_max_queries ?? "…"}</span>
          </Row>
          <Row label="Requests per second" hint={<Code>SERPER_RPS</Code>}>
            <span className="text-fg tabular-nums">{limits?.serper_rps ?? "…"}</span>
          </Row>
        </Section>

        <Section title="This browser" lead="Saved here only.">
          <Row label="Theme">
            <Segmented
              label="Theme"
              options={THEMES}
              value={theme as (typeof THEMES)[number]["value"]}
              onValueChange={setTheme}
            />
          </Row>
          <Row label="Single-key shortcuts" hint={SINGLE_KEYS_NOTE}>
            <Switch
              label="Single-key shortcuts"
              checked={prefs.singleKeys}
              onChange={(singleKeys) => setPrefs({ singleKeys })}
            />
          </Row>
          <Row label="Export format">
            <Segmented<ExportFormat>
              label="Export format"
              options={(Object.keys(EXPORT_LABELS) as ExportFormat[]).map((value) => ({
                value,
                label: EXPORT_LABELS[value],
              }))}
              value={prefs.exportFormat}
              onValueChange={(exportFormat) => setPrefs({ exportFormat })}
            />
          </Row>
        </Section>
      </main>
    </div>
  );
}

/** The free planner's city database, as one line: loaded with its size, loading, or how to load it. */
export function gazetteerText(gazetteer: Health["gazetteer"] | undefined): string {
  if (!gazetteer) return "…";
  if (gazetteer.state === "loaded") return `Loaded · ${gazetteer.cities.toLocaleString("en")} cities`;
  if (gazetteer.state === "loading") return "Loading…";
  return "Not loaded · run siteless gazetteer load";
}
