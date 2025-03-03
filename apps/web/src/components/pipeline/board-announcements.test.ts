import type { Active, Over } from "@dnd-kit/core";
import { describe, expect, it } from "vitest";
import { makePlace } from "@/test/place";
import { BOARD_ANNOUNCEMENTS as say } from "./board-announcements";

const active = {
  id: 1,
  data: { current: { card: makePlace({ id: 1, name: "Plomberie Dubois" }) } },
} as unknown as Active;
const over = (id: string) => ({ id }) as unknown as Over;

describe("drag announcements", () => {
  it("speak the place's name and the stage words, not ids", () => {
    expect(say.onDragStart({ active })).toBe("Picked up Plomberie Dubois.");
    expect(say.onDragOver({ active, over: over("meeting") })).toBe("Plomberie Dubois is over Meeting.");
    expect(say.onDragOver({ active, over: null })).toBe("Plomberie Dubois is not over a column.");
    expect(say.onDragEnd({ active, over: over("contacted") })).toBe("Moved Plomberie Dubois to Contacted.");
    expect(say.onDragEnd({ active, over: over("new") })).toBe("Plomberie Dubois stays in New.");
    expect(say.onDragCancel({ active, over: null })).toBe("Plomberie Dubois stays in New.");
  });
});
