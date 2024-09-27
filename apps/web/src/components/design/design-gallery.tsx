"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Segmented } from "@/components/ui/segmented";
import { ActionsSection } from "./actions-section";
import { CompositionSection } from "./composition-section";
import { DataSection } from "./data-section";
import { FeedbackSection } from "./feedback-section";
import { OverlaysSection } from "./overlays-section";
import { SelectionSection } from "./selection-section";
import { SheetSection } from "./sheet-section";
import { TokensSection } from "./tokens-section";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;
type Theme = (typeof THEMES)[number]["value"];
const isTheme = (value: string | undefined): value is Theme => THEMES.some((theme) => theme.value === value);

const CONTENTS = [
  ["composition", "Composition"],
  ["tokens", "Tokens"],
  ["actions", "Actions"],
  ["selection", "Selection"],
  ["data", "Place data"],
  ["overlays", "Overlays"],
  ["states", "States"],
  ["sheet", "Sheet"],
] as const;

const noop = () => () => {};

/** The /design page: every component and state, switchable between light and dark. */
export function DesignGallery() {
  const { theme, setTheme } = useTheme();
  // next-themes only knows the theme after hydration; render the switch then, so it never flips.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  return (
    <div className="h-full overflow-y-auto bg-surface font-sans text-fg">
      <div className="mx-auto max-w-[1200px] px-8 pb-24">
        <header className="flex flex-wrap items-end justify-between gap-6 pt-12 pb-8">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-fg-2">
              <span aria-hidden="true" className="grid size-[22px] place-items-center rounded-[7px] bg-lead">
                <span className="size-2 rounded-full bg-white" />
              </span>
              siteless
            </p>
            <h1 className="mt-3 text-[32px] leading-10 font-semibold tracking-tight text-fg">
              Design system
            </h1>
            <p className="mt-2 max-w-[62ch] text-lg text-fg-2">
              A calm maps product for finding leads. Colour has two jobs: red marks a lead, blue marks an
              action. Everything else is grey.
            </p>
          </div>
          {hydrated && (
            <Segmented
              label="Theme"
              options={THEMES}
              value={isTheme(theme) ? theme : "system"}
              onValueChange={setTheme}
            />
          )}
        </header>
        <nav aria-label="Sections" className="flex flex-wrap gap-x-5 gap-y-2 pb-6 text-sm font-medium">
          {CONTENTS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="text-action no-underline hover:underline">
              {label}
            </a>
          ))}
        </nav>
        <CompositionSection />
        <TokensSection />
        <ActionsSection />
        <SelectionSection />
        <DataSection />
        <OverlaysSection />
        <FeedbackSection />
        <SheetSection />
      </div>
    </div>
  );
}
