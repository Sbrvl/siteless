import { isPlainKey, isTextEntry } from "@/lib/keyboard";

export type AppKey = "palette" | "theme" | "undo" | "search" | "shortcuts";

/**
 * The global key a press means, if any. `/` and `?` are single printable keys, so they follow the
 * single-key switch in Settings; ⌘K, ⌘Z and ⌘⇧L always work.
 */
export function appKey(event: KeyboardEvent, singleKeys: boolean): AppKey | null {
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && key === "k") return "palette";
  if (mod && event.shiftKey && key === "l") return "theme";
  if (mod && key === "z" && !event.shiftKey && !isTextEntry(event.target)) return "undo";
  if (!singleKeys || !isPlainKey(event)) return null;
  if (event.key === "/") return "search";
  if (event.key === "?") return "shortcuts";
  return null;
}
