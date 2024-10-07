import { glyphKey, hasStageBadge } from "./glyphs";
import type { MapTheme } from "./palette";

/** The presence values a pin can show; has-site places are dots, not pins. */
export type LeadPresence = "none" | "social_only";

/** Everything needed to draw one map image. Its id encodes it, so a missing image can be redrawn. */
export type IconSpec =
  | { kind: "pin"; presence: LeadPresence; glyph: string; theme: MapTheme }
  | { kind: "dot"; theme: MapTheme }
  | { kind: "cluster"; leads: boolean; theme: MapTheme }
  | { kind: "badge"; stage: string; theme: MapTheme };

// Prefixed so the basemap sprite's own images are never mistaken for ours.
const PREFIX = "sl";
const THEMES: readonly string[] = ["light", "dark"];
const PRESENCES: readonly string[] = ["none", "social_only"];

export function iconId(spec: IconSpec): string {
  switch (spec.kind) {
    case "pin":
      return [PREFIX, "pin", spec.presence, spec.glyph, spec.theme].join(":");
    case "dot":
      return [PREFIX, "dot", spec.theme].join(":");
    case "cluster":
      return [PREFIX, "cluster", spec.leads ? "leads" : "sites", spec.theme].join(":");
    case "badge":
      return [PREFIX, "badge", spec.stage, spec.theme].join(":");
  }
}

/** The spec behind one of our image ids, or null for any other id (a basemap sprite, a typo). */
export function parseIconId(id: string): IconSpec | null {
  const [prefix, kind, ...rest] = id.split(":");
  const theme = rest.at(-1) as MapTheme;
  if (prefix !== PREFIX || !THEMES.includes(theme)) return null;
  if (kind === "pin" && rest.length === 3 && PRESENCES.includes(rest[0]) && glyphKey(rest[1]) === rest[1])
    return { kind, presence: rest[0] as LeadPresence, glyph: rest[1], theme };
  if (kind === "dot" && rest.length === 1) return { kind, theme };
  if (kind === "cluster" && rest.length === 2 && (rest[0] === "leads" || rest[0] === "sites"))
    return { kind, leads: rest[0] === "leads", theme };
  if (kind === "badge" && rest.length === 2 && hasStageBadge(rest[0])) return { kind, stage: rest[0], theme };
  return null;
}

/** The image for a place: a red pin with its category glyph for a lead, a grey dot otherwise. */
export function placeIcon(place: { presence: string; category: string }, theme: MapTheme): string {
  if (place.presence === "none" || place.presence === "social_only")
    return iconId({ kind: "pin", presence: place.presence, glyph: glyphKey(place.category), theme });
  return iconId({ kind: "dot", theme });
}

/** The stage badge image, or null for a stage that shows none (new, lost, skipped). */
export const badgeIcon = (stage: string, theme: MapTheme): string | null =>
  hasStageBadge(stage) ? iconId({ kind: "badge", stage, theme }) : null;
