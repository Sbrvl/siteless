"use client";

import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { isPlainKey, isTextEntry } from "@/lib/keyboard";
import { runToastAction } from "@/lib/toast";
import { CommandPalette } from "./command-palette";
import { ShortcutSheet } from "./shortcut-sheet";
import { Toaster } from "./toaster";
import { TopBar } from "./top-bar";

function focusSearch(push: (href: string) => void) {
  // The home page keeps a second search box for mobile; focus the one on screen.
  const input = [...document.querySelectorAll<HTMLInputElement>("[data-search-input]")].find(
    (element) => element.offsetParent !== null,
  );
  if (input) input.focus();
  else push("/#search");
}

const oppositeTheme = () => (document.documentElement.classList.contains("dark") ? "light" : "dark");

/** The 44 px bar over a full-height main, plus the global keys: ⌘K, /, ?, ⌘Z and ⌘⇧L. */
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
      } else if (mod && event.shiftKey && key === "l") {
        event.preventDefault();
        setTheme(oppositeTheme());
      } else if (mod && key === "z" && !event.shiftKey && !isTextEntry(event.target)) {
        // Outside text fields, ⌘Z undoes the last status change while its toast is up.
        if (runToastAction()) event.preventDefault();
      } else if (isPlainKey(event) && event.key === "/") {
        event.preventDefault();
        focusSearch(router.push);
      } else if (isPlainKey(event) && event.key === "?") {
        event.preventDefault();
        setSheetOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, setTheme]);

  return (
    <div className="app">
      <TopBar onOpenPalette={() => setPaletteOpen(true)} onShowShortcuts={() => setSheetOpen(true)} />
      <main id="main" tabIndex={-1} className="main outline-none">
        {children}
      </main>
      <Toaster />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onNewSearch={() => focusSearch(router.push)}
        onShowShortcuts={() => setSheetOpen(true)}
        onToggleTheme={() => setTheme(oppositeTheme())}
      />
      <ShortcutSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  );
}
