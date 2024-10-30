import { describe, expect, it } from "vitest";
import { isTabStop, rovingTarget } from "./roving";

const VIEWS = ["map", "pipeline", "lists"] as const;

describe("rovingTarget", () => {
  it("moves forward and back with the arrows, wrapping at the ends", () => {
    expect(rovingTarget(VIEWS, "map", "ArrowRight")).toBe("pipeline");
    expect(rovingTarget(VIEWS, "lists", "ArrowDown")).toBe("map");
    expect(rovingTarget(VIEWS, "map", "ArrowLeft")).toBe("lists");
    expect(rovingTarget(VIEWS, "pipeline", "ArrowUp")).toBe("map");
  });

  it("jumps to the ends with Home and End", () => {
    expect(rovingTarget(VIEWS, "pipeline", "Home")).toBe("map");
    expect(rovingTarget(VIEWS, "map", "End")).toBe("lists");
  });

  it("ignores other keys", () => {
    expect(rovingTarget(VIEWS, "map", "a")).toBeNull();
    expect(rovingTarget(VIEWS, "map", "Enter")).toBeNull();
  });
});

describe("with nothing checked", () => {
  it("makes the first radio the tab stop and enters the group at either end", () => {
    const stages = ["new", "contacted", "meeting"];
    expect(isTabStop(stages, "lost", "new")).toBe(true);
    expect(isTabStop(stages, "lost", "contacted")).toBe(false);
    expect(isTabStop(stages, "contacted", "contacted")).toBe(true);
    expect(isTabStop(stages, "contacted", "new")).toBe(false);
    expect(rovingTarget(stages, "lost", "ArrowRight")).toBe("new");
    expect(rovingTarget(stages, "lost", "ArrowLeft")).toBe("meeting");
  });
});
