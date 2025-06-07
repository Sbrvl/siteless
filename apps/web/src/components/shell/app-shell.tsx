"use client";

import { useTheme } from "next-themes";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { usePrefs } from "@/lib/prefs";
import { runToastAction } from "@/lib/toast";
import { appKey } from "./app-keys";
import { CommandPalette } from "./command-palette";
import { PageFrame } from "./page-frame";
import { ShortcutSheet } from "./shortcut-sheet";
import { Toaster } from "./toaster";

function focusSearch(push: (href: string) => void) {
  const input = document.querySelector<HTMLInputElement>("[data-search-input]");
  if (input) input.select();
  else push("/");
}

const oppositeTheme = () => (document.documentElement.classList.contains("dark") ? "light" : "dark");

/** The global keys (⌘K, /, ?, ⌘Z and ⌘⇧L), the toasts, the palette and the shortcut sheet. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const framed = pathname.startsWith("/pipeline") || pathname.startsWith("/lists");
  const { setTheme } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { singleKeys } = usePrefs();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = appKey(event, singleKeys);
      if (action === "undo") {
        // Outside text fields, ⌘Z undoes the last status change while its toast is up.
        if (runToastAction()) event.preventDefault();
        return;
      }
      if (action) event.preventDefault();
      if (action === "palette") setPaletteOpen((open) => !open);
      else if (action === "theme") setTheme(oppositeTheme());
      else if (action === "search") focusSearch(router.push);
      else if (action === "shortcuts") setSheetOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, setTheme, singleKeys]);

  return (
    <>
      {framed ? <PageFrame>{children}</PageFrame> : children}
      <Toaster />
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
