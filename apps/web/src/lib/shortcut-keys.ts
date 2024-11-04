import type { PlaceStatus } from "@/lib/api/client";

export type ShortcutAction =
  | { type: "step"; by: 1 | -1 }
  | { type: "open" }
  | { type: "status"; status: PlaceStatus }
  | { type: "save" }
  | { type: "followUp" }
  | { type: "select" }
  | { type: "export" }
  | { type: "go"; to: "/" | "/pipeline" | "/lists" };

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
  f: { type: "followUp" },
  x: { type: "select" },
  e: { type: "export" },
  ...Object.fromEntries(
    Object.entries(STATUS_KEYS).map(([key, status]) => [key, { type: "status", status }]),
  ),
};

const GO: Record<string, ShortcutAction> = {
  m: { type: "go", to: "/" },
  p: { type: "go", to: "/pipeline" },
  l: { type: "go", to: "/lists" },
};

/**
 * What a plain key press does on the map screen. `g` waits for the next key (`g m`, `g p`, `g l`);
 * any other key after it cancels the sequence and does nothing.
 */
export function keyAction(key: string, afterG: boolean): { action: ShortcutAction | null; afterG: boolean } {
  if (afterG) return { action: GO[key] ?? null, afterG: false };
  if (key === "g") return { action: null, afterG: true };
  return { action: SINGLE[key] ?? null, afterG: false };
}
