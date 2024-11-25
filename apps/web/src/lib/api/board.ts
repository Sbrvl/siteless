import type { components } from "./schema";

type Schemas = components["schemas"];
export type Board = Schemas["Pipeline"];
export type BoardColumn = Schemas["PipelineColumn"];
export type Card = Schemas["PlaceRow"];
export type Stage = Schemas["PlaceStatus"];

const NO_DATE = "9999-12-31";

/** The API's card order: soonest follow-up first (none last), then best score, then id. */
export function compareCards(a: Card, b: Card): number {
  const first = a.follow_up_at ?? NO_DATE;
  const second = b.follow_up_at ?? NO_DATE;
  if (first !== second) return first < second ? -1 : 1;
  return b.score - a.score || a.id - b.id;
}

/**
 * Moves the loaded cards named in `moves` to their new stage: out of their column, into the target
 * in board order, with both counts kept true. Moving them back with their old stages undoes it.
 */
export function moveCards(board: Board, moves: ReadonlyMap<number, Stage>): Board {
  const moving = new Map<number, Card>();
  for (const column of board.columns)
    for (const card of column.cards) {
      const stage = moves.get(card.id);
      if (stage && stage !== column.status) moving.set(card.id, { ...card, status: stage });
    }
  if (moving.size === 0) return board;
  return {
    columns: board.columns.map((column) => {
      const kept = column.cards.filter((card) => !moving.has(card.id));
      const arriving = [...moving.values()].filter((card) => card.status === column.status);
      const left = column.cards.length - kept.length;
      if (left === 0 && arriving.length === 0) return column;
      return {
        ...column,
        count: column.count - left + arriving.length,
        cards: [...kept, ...arriving].sort(compareCards),
      };
    }),
  };
}

/**
 * Adds a column's next page in board order; a card already shown (one moved in by hand) is not shown
 * twice, and one that ranks after the new cards moves below them.
 */
export function appendPage(board: Board, page: BoardColumn): Board {
  return {
    columns: board.columns.map((column) => {
      if (column.status !== page.status) return column;
      const shown = new Set(column.cards.map((card) => card.id));
      return {
        ...page,
        cards: [...column.cards, ...page.cards.filter((card) => !shown.has(card.id))].sort(compareCards),
      };
    }),
  };
}

/** Changes one card wherever it is, re-sorting its column (a new follow-up date moves it). */
export function patchCard(board: Board, id: number, change: Partial<Card>): Board {
  return {
    columns: board.columns.map((column) =>
      column.cards.some((card) => card.id === id)
        ? {
            ...column,
            cards: column.cards
              .map((card) => (card.id === id ? { ...card, ...change } : card))
              .sort(compareCards),
          }
        : column,
    ),
  };
}

/** Every loaded card with the given ids and its current stage, to move them back with. */
export function stagesOf(board: Board | undefined, ids: readonly number[]): Map<number, Stage> {
  const wanted = new Set(ids);
  const stages = new Map<number, Stage>();
  for (const column of board?.columns ?? [])
    for (const card of column.cards) if (wanted.has(card.id)) stages.set(card.id, column.status);
  return stages;
}
