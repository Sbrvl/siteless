"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/ui/icons";

const NEXT_THEME = { system: "light", light: "dark", dark: "system" } as const;
type ThemeChoice = keyof typeof NEXT_THEME;

const ICONS = { system: MonitorIcon, light: SunIcon, dark: MoonIcon };

function isThemeChoice(value: string | undefined): value is ThemeChoice {
  return value === "system" || value === "light" || value === "dark";
}

const subscribe = () => () => {};

/** Cycles System, Light, Dark. Renders a placeholder until mounted, since the server cannot know the stored theme. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const current: ThemeChoice = isThemeChoice(theme) ? theme : "system";
  const Icon = ICONS[current];
  const next = NEXT_THEME[current];

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={mounted ? `Theme: ${current}. Switch to ${next}` : "Switch theme"}
      title={mounted ? `Theme: ${current}` : undefined}
      className="inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors duration-(--dur-fast) hover:bg-surface-hover hover:text-text"
    >
      {mounted ? <Icon /> : <span className="size-4" />}
    </button>
  );
}
