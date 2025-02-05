"use client";

import { useTheme } from "next-themes";
import type { ReactNode } from "react";
import { EXPORT_LABELS } from "@/components/runs/export-menu";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { AlertIcon, CheckIcon, MapIcon, TableIcon } from "@/components/ui/icons";
import type { Health } from "@/lib/api/client";
import { useHealth } from "@/lib/api/queries";
import { formatUsd } from "@/lib/format";
import { setPrefs, usePrefs, type Prefs } from "@/lib/prefs";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="lbl">
        {label}
        {hint && <small>{hint}</small>}
      </div>
      <div className="ctl">{children}</div>
    </div>
  );
}

function Key({ set, name }: { set: boolean | undefined; name: string }) {
  return (
    <div className="keyrow">
      {set === undefined ? (
        <span className="text-fg-3">Checking…</span>
      ) : set ? (
        <span className="ok">
          <CheckIcon />
          Set
        </span>
      ) : (
        <span className="bad">
          <AlertIcon />
          Missing
        </span>
      )}
      <span className="mono text-fg-2">{name}</span>
    </div>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, ReactNode][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** One column: what the server has (keys, mode, limits, from /health), then this browser's choices. */
export function SettingsView() {
  const health = useHealth();
  const prefs = usePrefs();
  const { theme = "system", setTheme } = useTheme();
  const limits = health.data?.limits;

  return (
    <div className="h-full overflow-auto">
      <div className="set-body">
        <section className="set-sec" aria-labelledby="keys">
          <h2 id="keys">Keys</h2>
          <p className="lead">
            Keys live in your <span className="mono">.env</span> file. The API reads them at start and only
            reports whether each one is set.
          </p>
          {health.isError && (
            <ErrorState title="The API is not answering" fix={health.error.message}>
              <Button size="sm" onClick={() => health.refetch()}>
                Check again
              </Button>
            </ErrorState>
          )}
          <Row
            label="Serper"
            hint="Google Maps listings, with reviews. Optional: without it, runs search OpenStreetMap for free."
          >
            <Key set={health.data?.keys.serper} name="SERPER_API_KEY" />
            <Button size="sm" onClick={() => health.refetch()} disabled={health.isFetching}>
              {health.isFetching ? "Checking…" : "Check again"}
            </Button>
          </Row>
          <Row
            label="Planner"
            hint="Writes the terms and picks the cities. Optional: without it, siteless plans for free with GeoNames place data (CC BY 4.0) and a built-in trade dictionary."
          >
            <Key set={health.data?.keys.llm} name="LLM_API_KEY" />
          </Row>
          <Row label="City database" hint="GeoNames cities the free planner reads places from.">
            <span>{gazetteerText(health.data?.gazetteer)}</span>
          </Row>
          <Row label="Mode">
            <span>
              {health.data ? (health.data.mode === "live" ? "Live" : "Demo") : "…"}{" "}
              <span className="text-2 text-fg-3">
                · demo mode replays sample data; set DEMO_MODE=true to turn it on
              </span>
            </span>
          </Row>
        </section>

        <section className="set-sec" aria-labelledby="limits">
          <h2 id="limits">Limits</h2>
          <p className="lead">
            Read from <span className="mono">.env</span>. A run over these is refused before it starts, or
            stops when it reaches them. Change them and restart the API.
          </p>
          <Row label="Cost per run">
            <span>
              <span className="mono">{limits ? formatUsd(limits.run_max_usd) : "…"}</span>{" "}
              <span className="mono text-2 text-fg-3">RUN_MAX_USD</span>
            </span>
          </Row>
          <Row label="Queries per run">
            <span>
              <span className="mono">{limits?.run_max_queries ?? "…"}</span>{" "}
              <span className="mono text-2 text-fg-3">RUN_MAX_QUERIES</span>
            </span>
          </Row>
          <Row label="Request rate">
            <span>
              <span className="mono">{limits?.serper_rps ?? "…"}</span> per second{" "}
              <span className="mono text-2 text-fg-3">SERPER_RPS</span>
            </span>
          </Row>
        </section>

        <section className="set-sec" aria-labelledby="appearance">
          <h2 id="appearance">Appearance</h2>
          <p className="lead">Saved in this browser.</p>
          <Row label="Theme">
            <Choice
              label="Theme"
              value={theme}
              options={[
                ["system", "System"],
                ["light", "Light"],
                ["dark", "Dark"],
              ]}
              onChange={setTheme}
            />
          </Row>
          <Row label="Open runs in">
            <Choice<Prefs["view"]>
              label="Default view"
              value={prefs.view}
              options={[
                [
                  "map",
                  <>
                    <MapIcon />
                    Map
                  </>,
                ],
                [
                  "table",
                  <>
                    <TableIcon />
                    Table
                  </>,
                ],
              ]}
              onChange={(view) => setPrefs({ view })}
            />
          </Row>
        </section>

        <section className="set-sec" aria-labelledby="export">
          <h2 id="export">Export</h2>
          <Row label="Default format">
            <Choice<Prefs["exportFormat"]>
              label="Default format"
              value={prefs.exportFormat}
              options={(Object.keys(EXPORT_LABELS) as Prefs["exportFormat"][]).map((format) => [
                format,
                EXPORT_LABELS[format],
              ])}
              onChange={(exportFormat) => setPrefs({ exportFormat })}
            />
          </Row>
        </section>
      </div>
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
