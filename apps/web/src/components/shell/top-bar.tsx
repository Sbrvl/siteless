"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Kbd } from "@/components/ui/kbd";
import { useRuns } from "@/lib/api/queries";
import { isTerminal } from "@/lib/format";

type TopBarProps = { onOpenPalette: () => void; onShowShortcuts: () => void };

const LINKS = [
  { href: "/", label: "Map", current: (path: string) => path === "/" || path.startsWith("/plan") },
  { href: "/runs", label: "Runs", current: (path: string) => path.startsWith("/runs") },
  { href: "/settings", label: "Settings", current: (path: string) => path.startsWith("/settings") },
];

const subscribe = () => () => {};
// The server renders the Mac hint; other platforms switch to Ctrl after hydration.
const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** The run still going, if any: a link with its live dot and query count, on every page. */
function LiveRun() {
  const live = useRuns().data?.find((run) => !isTerminal(run.status));
  if (!live) return null;
  const total = live.estimate.queries;
  const done = Math.min(total, live.cost?.queries ?? 0);
  return (
    <Link
      href={`/runs/${live.id}`}
      className="bar-live hide-m"
      aria-label={`Live run: ${live.niche} in ${live.region}`}
    >
      <span className="runstatus live">
        <span className="dot live-dot" />
      </span>
      {live.niche} · {live.region}
      <span className="mono">
        {done}/{total}
      </span>
      <span className="meter">
        <i style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </span>
    </Link>
  );
}

export function TopBar({ onOpenPalette, onShowShortcuts }: TopBarProps) {
  const pathname = usePathname();
  const apple = useSyncExternalStore(subscribe, isApple, () => true);

  return (
    <header className="bar">
      <Link href="/" className="wordmark">
        siteless
      </Link>
      <nav aria-label="Main" className="nav">
        {LINKS.map(({ href, label, current }) => (
          <Link key={href} href={href} aria-current={current(pathname) ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="bar-right">
        <LiveRun />
        <button
          type="button"
          onClick={onOpenPalette}
          aria-keyshortcuts="Meta+K Control+K"
          className="btn btn-ghost btn-sm hide-m"
        >
          Commands <Kbd>{apple ? "⌘K" : "Ctrl K"}</Kbd>
        </button>
        <button
          type="button"
          onClick={onShowShortcuts}
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts="?"
          className="btn btn-ghost btn-sm btn-icon hide-m mono"
        >
          ?
        </button>
      </div>
    </header>
  );
}
