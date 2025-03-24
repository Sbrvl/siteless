"use client";

import { Layers } from "lucide";
import { useEffect, useId, useRef, useState } from "react";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { BASEMAPS, type Basemap } from "./basemap";
import { Glyph } from "./glyph";

const BASEMAP_LABELS: Record<Basemap, string> = { default: "Default", bright: "Bright", dark: "Dark" };
const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * The layers button, bottom left, and its menu: the basemap (Default follows the theme), the lead
 * density shading and has-site places. Choices are saved in this browser.
 */
/** `basemapOnly` hides the place toggles where there are no places (the plan map). */
type LayersMenuProps = {
  basemapOnly?: boolean;
  /** Whether "Show all places" can add anything: a run has its website places; the explorer has none. */
  allPlaces?: boolean;
};

export function LayersMenu({ basemapOnly = false, allPlaces = true }: LayersMenuProps) {
  const prefs = usePrefs();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    const close = (refocus: boolean) => {
      setOpen(false);
      if (refocus) button.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close(true);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  // Arrow keys move the choice, as in any radio group.
  const onArrow = (event: React.KeyboardEvent) => {
    const step = ARROW_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = BASEMAPS[(BASEMAPS.indexOf(prefs.basemap) + step + BASEMAPS.length) % BASEMAPS.length];
    setPrefs({ basemap: next });
    panel.current?.querySelectorAll<HTMLElement>("[role=radio]")[BASEMAPS.indexOf(next)]?.focus();
  };

  return (
    <div className="map-layers">
      <button
        ref={button}
        type="button"
        className="map-btn map-layers-btn"
        aria-label="Layers"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Glyph node={Layers} />
        <span>Layers</span>
      </button>
      {open && (
        <div ref={panel} id={id} role="dialog" aria-label="Map layers" className="map-layers-menu">
          <div role="radiogroup" aria-label="Map style" className="map-styles" onKeyDown={onArrow}>
            {BASEMAPS.map((basemap) => (
              <button
                key={basemap}
                type="button"
                role="radio"
                aria-checked={prefs.basemap === basemap}
                tabIndex={prefs.basemap === basemap ? 0 : -1}
                className="map-style"
                onClick={() => setPrefs({ basemap })}
              >
                <i className={`map-swatch ${basemap}`} aria-hidden="true" />
                {BASEMAP_LABELS[basemap]}
              </button>
            ))}
          </div>
          {!basemapOnly && (
            <>
              <label className="map-toggle">
                <input
                  type="checkbox"
                  checked={prefs.density}
                  onChange={(event) => setPrefs({ density: event.target.checked })}
                />
                Lead density
              </label>
              {allPlaces && (
                <label className="map-toggle">
                  <input
                    type="checkbox"
                    checked={prefs.showAll}
                    onChange={(event) => setPrefs({ showAll: event.target.checked })}
                  />
                  Show all places
                </label>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
