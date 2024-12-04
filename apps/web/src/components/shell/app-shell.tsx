"use client";

import { useTheme } from "next-themes";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { isPlainKey, isTextEntry } from "@/lib/keyboard";
import { runToastAction } from "@/lib/toast";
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
