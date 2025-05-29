"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Kbd } from "@/components/ui/kbd";
import { ThemeToggle } from "./theme-toggle";

type TopBarProps = { onOpenPalette: () => void; onShowShortcuts: () => void };

const LINKS = [
  { href: "/", label: "Search", current: (path: string) => path === "/" || path.startsWith("/plan") },
  { href: "/runs", label: "Runs", current: (path: string) => path.startsWith("/runs") },
];
// Settings arrives with onboarding; it is shown so the shape of the app is clear.
const UPCOMING = ["Settings"];

const subscribe = () => () => {};
// The server renders the Mac hint; other platforms switch to Ctrl after hydration.
const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

export function TopBar({ onOpenPalette, onShowShortcuts }: TopBarProps) {
  const pathname = usePathname();
  const navItem = "text-small rounded-md px-2.5 py-1.5";
  const apple = useSyncExternalStore(subscribe, isApple, () => true);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-12 max-w-[1200px] items-center gap-6 px-4">
        <Link href="/" className="font-display text-[22px] leading-none text-text italic">
          siteless
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          {LINKS.map(({ href, label, current }) => (
            <Link
              key={href}
              href={href}
              aria-current={current(pathname) ? "page" : undefined}
              className={`${navItem} text-muted hover:text-text aria-[current=page]:bg-surface-active aria-[current=page]:text-text`}
            >
              {label}
            </Link>
          ))}
          {UPCOMING.map((label) => (
            <span
              key={label}
              title="Arrives with onboarding"
              className={`${navItem} hidden cursor-not-allowed text-subtle sm:inline`}
            >
              {label}
              <span className="sr-only"> (coming soon)</span>
            </span>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenPalette}
            aria-keyshortcuts="Meta+K Control+K"
            className="hidden h-8 items-center gap-2 rounded-md px-2 text-small text-muted hover:bg-surface-hover hover:text-text sm:inline-flex"
          >
            Commands <Kbd>{apple ? "⌘K" : "Ctrl K"}</Kbd>
          </button>
          <button
            type="button"
            onClick={onShowShortcuts}
            aria-label="Keyboard shortcuts"
            aria-keyshortcuts="?"
            className="inline-flex size-8 items-center justify-center rounded-md font-mono text-muted hover:bg-surface-hover hover:text-text"
          >
            ?
          </button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
