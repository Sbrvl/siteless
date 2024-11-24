import type { Active, Announcements, Over } from "@dnd-kit/core";
import type { Card, Stage } from "@/lib/api/board";
import { STAGE_WORDS } from "@/lib/api/pipeline";

const nameOf = (active: Active) => (active.data.current?.card as Card | undefined)?.name ?? "The card";
const stageOf = (active: Active) => (active.data.current?.card as Card | undefined)?.status ?? "new";
const stays = (active: Active) => `${nameOf(active)} stays in ${STAGE_WORDS[stageOf(active)]}.`;

/** What a screen reader hears during a drag: the place's name and stage words, never ids. */
export const BOARD_ANNOUNCEMENTS = {
  onDragStart: ({ active }: { active: Active }) => `Picked up ${nameOf(active)}.`,
  onDragOver: ({ active, over }: { active: Active; over: Over | null }) =>
    over
      ? `${nameOf(active)} is over ${STAGE_WORDS[over.id as Stage]}.`
      : `${nameOf(active)} is not over a column.`,
  onDragEnd: ({ active, over }: { active: Active; over: Over | null }) =>
    over && over.id !== stageOf(active)
      ? `Moved ${nameOf(active)} to ${STAGE_WORDS[over.id as Stage]}.`
      : stays(active),
  onDragCancel: ({ active }: { active: Active; over: Over | null }) => stays(active),
} satisfies Announcements;
