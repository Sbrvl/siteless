import { STAGES } from "@/components/ui/status-tag";
import type { Stage } from "@/lib/api/board";

/** Keys 1–5 name the stages in board order. */
export function stageForKey(key: string): Stage | null {
  const index = Number(key) - 1;
  return Number.isInteger(index) && index >= 0 && index < STAGES.length ? STAGES[index].value : null;
}

const link = (card: Element | null | undefined) => card?.querySelector<HTMLElement>("a[href]") ?? null;

/**
 * Moves focus from a card with the arrows (or j and k): up and down within its column, left and right to the
 * first card of the next column that has one. Returns whether the key was an arrow it handled.
 */
export function focusCard(card: HTMLElement, key: string): boolean {
  const column = card.closest("[data-column]");
  const cards = [...(column?.querySelectorAll<HTMLElement>("[data-card]") ?? [])];
  const index = cards.indexOf(card);
  let target: HTMLElement | null = null;
  if (key === "ArrowDown" || key === "j") target = link(cards[index + 1]);
  else if (key === "ArrowUp" || key === "k") target = link(cards[index - 1]);
  else if (key === "ArrowRight" || key === "ArrowLeft") {
    const columns = [...document.querySelectorAll("[data-column]")];
    const step = key === "ArrowRight" ? 1 : -1;
    for (let at = columns.indexOf(column!) + step; at >= 0 && at < columns.length; at += step) {
      target = link(columns[at].querySelector("[data-card]"));
      if (target) break;
    }
  } else return false;
  target?.focus();
  target?.closest("[data-card]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

/**
 * Puts focus back on a card once it shows in its new column (the move re-renders it there), for up
 * to half a second of frames.
 */
export function refocusCard(id: number, stage: string, frames = 30) {
  requestAnimationFrame(() => {
    const card = document.querySelector(`[data-column="${stage}"] [data-card="${id}"]`);
    if (!card) {
      if (frames > 0) refocusCard(id, stage, frames - 1);
      return;
    }
    link(card)?.focus();
    card.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
