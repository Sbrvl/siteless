import { readShell, shapeParam, type Shape } from "./shell-url";

const KEY = "siteless:run-shapes";
// Enough for a long history; the oldest go first.
const KEEP = 200;

/**
 * The shape each run in this browser was drawn as. The API searches the circle around a shape (D22),
 * so the shape itself lives here, for the runs drawer's outline and links; the run's URL carries it too.
 */
function saved(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    // A hand-edited or corrupt entry is dropped, not fatal: the runs still open, as circles.
    return {};
  }
}

export function rememberShape(runId: string, shape: Shape) {
  const entries = Object.entries({ ...saved(), [runId]: shapeParam(shape) }).slice(-KEEP);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (error) {
    // Storage full or turned off: the run has started and its URL still carries the shape.
    console.warn("Could not keep the run's shape in this browser", error);
  }
}

export function shapeOf(runId: string): Shape | null {
  const text = saved()[runId];
  return typeof text === "string" ? readShell(new URLSearchParams({ shape: text })).shape : null;
}
