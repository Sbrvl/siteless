import type { PlaceStatus } from "@/lib/api/client";
import { CRM } from "@/lib/routes";

/** Where `g` and a letter go: Find, or a page of the CRM. */
export type GoTarget = "/" | (typeof CRM)[keyof typeof CRM];

export type ShortcutAction =
  | { type: "step"; by: 1 | -1 }
  | { type: "open" }
  | { type: "status"; status: PlaceStatus }
  | { type: "save" }
  | { type: "select" }
  | { type: "export" }
  | { type: "go"; to: GoTarget };

const STATUS_KEYS: Record<string, PlaceStatus> = {
  "1": "new",
  "2": "contacted",
  "3": "meeting",
  "4": "won",
  "5": "lost",
};

const SINGLE: Record<string, ShortcutAction> = {
  j: { type: "step", by: 1 },
  k: { type: "step", by: -1 },
  Enter: { type: "open" },
  s: { type: "save" },
  x: { type: "select" },
  e: { type: "export" },
  ...Object.fromEntries(
    Object.entries(STATUS_KEYS).map(([key, status]) => [key, { type: "status", status }]),
  ),
};

const GO: Record<string, ShortcutAction> = {
  m: { type: "go", to: "/" },
  c: { type: "go", to: CRM.leads },
  p: { type: "go", to: CRM.pipeline },
  l: { type: "go", to: CRM.lists },
  f: { type: "go", to: CRM.followUps },
};

/**
 * What a plain key press does on the map screen. `g` waits for the next key (`g m`, `g c`, `g p`, `g l`, `g f`);
 * any other key after it cancels the sequence and does nothing.
 */
export function keyAction(key: string, afterG: boolean): { action: ShortcutAction | null; afterG: boolean } {
  if (afterG) return { action: GO[key] ?? null, afterG: false };
  if (key === "g") return { action: null, afterG: true };
  return { action: SINGLE[key] ?? null, afterG: false };
}
