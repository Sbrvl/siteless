import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SearchBarDemo } from "@/components/search/search-bar-demo";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { Kbd } from "@/components/ui/kbd";

export const metadata: Metadata = { title: "Style guide" };

const COLORS = [
  "bg",
  "surface",
  "surface-hover",
  "surface-active",
  "border",
  "border-control",
  "text",
  "text-muted",
  "text-subtle",
  "accent",
  "accent-soft",
  "success",
  "warning",
  "danger",
];

// Measured with the WCAG 2.x formula against --bg (light / dark).
const CONTRAST = [
  ["Text", "16.5", "17.2"],
  ["Muted text", "5.4", "7.4"],
  ["Subtle text", "4.6", "5.0"],
  ["Accent as text", "5.3", "7.3"],
  ["Label on accent", "5.6", "7.0"],
  ["Control border", "3.5", "3.5"],
];

const TYPE_SCALE = [
  ["display-xl", "64/68 Instrument Serif", "font-display text-display-xl"],
  ["display", "44/48 Instrument Serif", "font-display text-display"],
  ["title", "28/34 Instrument Serif", "font-display text-title"],
  ["h1", "20/28 Geist 600", "text-h1 font-semibold"],
  ["h2", "16/24 Geist 600", "text-h2 font-semibold"],
  ["body", "14/20 Geist 400", "text-body"],
  ["small", "13/18 Geist 400", "text-small"],
  ["caption", "12/16 Geist 500", "text-caption font-medium"],
  ["mono", "13/18 Geist Mono", "text-small font-mono"],
];

const ELEVATION = [
  ["xs", "shadow-xs"],
  ["sm", "shadow-sm"],
  ["md", "shadow-md"],
  ["lg", "shadow-lg"],
];

const MOTION = [
  ["--dur-instant", "0ms", "Anything a key press triggers"],
  ["--dur-fast", "150ms", "Hover colour, flash on split"],
  ["--dur-base", "200ms", "Popovers, search thumb"],
  ["--dur-slow", "250ms", "Dialogs, step changes"],
  ["--ease-out", "cubic-bezier(.23, 1, .32, 1)", "Every enter"],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-caption font-medium tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

function ThemePanel({ theme }: { theme: "light" | "dark" }) {
  return (
    <div className={`${theme} flex flex-col gap-12 rounded-lg border border-border bg-bg p-8 text-text`}>
      <p className="text-h1 font-semibold capitalize">{theme}</p>

      <Section title="Colour">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLORS.map((token) => (
            <li key={token} className="flex flex-col gap-1.5">
              <span
                className="h-12 rounded-md border border-border"
                style={{ background: `var(--${token})` }}
              />
              <code className="font-mono text-caption text-muted">--{token}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <ul className="flex flex-col gap-3">
          {TYPE_SCALE.map(([name, spec, className]) => (
            <li key={name} className="flex items-baseline justify-between gap-4">
              <span className={`${className} truncate`}>Plumbers in Laval</span>
              <code className="shrink-0 font-mono text-caption text-muted">
                {name} · {spec}
              </code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Radius and elevation">
        <div className="flex flex-wrap gap-4">
          {ELEVATION.map(([size, shadow]) => (
            <div
              key={size}
              className={`flex size-20 items-end rounded-lg bg-surface p-2 font-mono text-caption text-muted ${shadow}`}
            >
              {size}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Motion">
        <dl className="grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1 text-small">
          {MOTION.map(([token, value, use]) => (
            <div key={token} className="contents">
              <dt className="font-mono">{token}</dt>
              <dd className="font-mono text-muted">{value}</dd>
              <dd className="text-muted">{use}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Controls">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Run search</Button>
          <Button>Export</Button>
          <Button variant="ghost">Cancel</Button>
          <DemoBadge />
          <span className="flex gap-1">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </div>
      </Section>

      <Section title="States">
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState
            title="Find businesses that still need a website."
            description="Run a search and the businesses without a site show up here, newest first."
          >
            <Button variant="primary">New search</Button>
          </EmptyState>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <SkeletonRows count={3} />
        </div>
      </Section>
    </div>
  );
}

export default function StyleguidePage() {
  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-title">Style guide</h1>
        <p className="max-w-[68ch] text-muted">
          Tokens, type and components in both themes. Every value here is a CSS variable in globals.css.
        </p>
      </header>
      <div className="grid gap-6 xl:grid-cols-2">
        <ThemePanel theme="light" />
        <ThemePanel theme="dark" />
      </div>
      {/* Rendered once in the page theme: two copies would duplicate the search landmark and the alert. */}
      <div className="flex flex-col gap-12 rounded-lg border border-border bg-bg p-8">
        <Section title="Contrast">
          <table className="w-full text-small">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="py-1 font-medium">Pair on --bg</th>
                <th className="py-1 text-right font-medium">Light</th>
                <th className="py-1 text-right font-medium">Dark</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {CONTRAST.map(([pair, light, dark]) => (
                <tr key={pair} className="border-t border-border">
                  <td className="py-1 font-sans">{pair}</td>
                  <td className="py-1 text-right">{light}:1</td>
                  <td className="py-1 text-right">{dark}:1</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title="Search bar">
          <SearchBarDemo />
        </Section>
        <Section title="Error state">
          <ErrorState
            title="Serper rejected the API key (401)."
            fix="The key may be mistyped or revoked. Paste a fresh one in Settings, then retry."
          >
            <Button variant="primary">Open Settings</Button>
            <Button variant="ghost">Retry</Button>
          </ErrorState>
        </Section>
      </div>
    </div>
  );
}
