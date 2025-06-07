"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isPlainKey } from "@/lib/keyboard";
import { usePrefs } from "@/lib/prefs";
import { keyAction } from "@/lib/shortcut-keys";
import { RunsDrawer } from "./runs-drawer";
import { LogoMark } from "./search-card";
import { TopControls } from "./top-controls";

/** `g m`, `g p` and `g l` here too; the map screen handles its own with the rest of its keys. */
function useGoKeys() {
  const router = useRouter();
  const { singleKeys } = usePrefs();
  const afterG = useRef(false);
  useEffect(() => {
    if (!singleKeys) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isPlainKey(event)) return;
      const next = keyAction(event.key, afterG.current);
      afterG.current = next.afterG;
      if (next.action?.type === "go") {
        event.preventDefault();
        router.push(next.action.to);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, singleKeys]);
}

/**
 * Pipeline and Lists: the same view switch, runs and settings as over the map, in a bar above a
 * full-height page.
 */
export function PageFrame({ children }: { children: ReactNode }) {
  const [runsOpen, setRunsOpen] = useState(false);
  useGoKeys();
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[64px_minmax(0,1fr)] bg-bg">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-3 md:px-4">
        <Link
          href="/"
          className="flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-fg no-underline"
        >
          <LogoMark />
          <span className="max-[480px]:sr-only">siteless</span>
        </Link>
        <TopControls tight onRuns={() => setRunsOpen(true)} />
      </header>
      <main id="main" tabIndex={-1} className="relative min-h-0 overflow-hidden outline-none">
        {children}
      </main>
      <RunsDrawer open={runsOpen} onOpenChange={setRunsOpen} />
    </div>
  );
}
