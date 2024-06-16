"use client";

import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CommandPalette } from "./command-palette";
import { ShortcutSheet } from "./shortcut-sheet";
import { TopBar } from "./top-bar";

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function focusSearch(push: (href: string) => void) {
  const input = document.querySelector<HTMLInputElement>("[data-search-input]");
  if (input) input.focus();
  else push("/#search");
}

const oppositeTheme = () => (document.documentElement.classList.contains("dark") ? "light" : "dark");

/** Top bar plus the global keyboard layer: ⌘K palette, / to search, ? for shortcuts, ⌘⇧L for theme. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && key === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (mod && event.shiftKey && key === "l") {
        event.preventDefault();
        setTheme(oppositeTheme());
        return;
      }
      if (mod || event.altKey || isTyping(event.target)) return;
      if (event.key === "/") {
        event.preventDefault();
        focusSearch(router.push);
      } else if (event.key === "?") {
        event.preventDefault();
        setSheetOpen(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, setTheme]);

  return (
    <>
      <TopBar onOpenPalette={() => setPaletteOpen(true)} onShowShortcuts={() => setSheetOpen(true)} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onNewSearch={() => focusSearch(router.push)}
        onShowShortcuts={() => setSheetOpen(true)}
        onToggleTheme={() => setTheme(oppositeTheme())}
      />
      <ShortcutSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </>
  );
}
