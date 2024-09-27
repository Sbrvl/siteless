import { describe, expect, it } from "vitest";
import { releaseSnap, snapHeights, stepSnap } from "./sheet-snap";

const heights = snapHeights(800);

describe("snapHeights", () => {
  it("peeks at 120 px, stops at half, and leaves a gap above full", () => {
    expect(heights).toEqual({ peek: 120, half: 400, full: 744 });
  });

  it("never makes full shorter than the peek on a tiny container", () => {
    const tiny = snapHeights(100);
    expect(tiny.full).toBe(120);
    expect(tiny.peek).toBe(120);
  });
});

describe("releaseSnap", () => {
  it("takes the nearest snap on a slow release", () => {
    expect(releaseSnap("half", 520, 0.1, heights)).toBe("half");
    expect(releaseSnap("half", 650, 0.1, heights)).toBe("full");
    expect(releaseSnap("half", 200, -0.1, heights)).toBe("peek");
  });

  it("moves one step in the fling's direction from where the drag started", () => {
    expect(releaseSnap("peek", 140, 1.2, heights)).toBe("half");
    expect(releaseSnap("full", 700, -1.2, heights)).toBe("half");
  });
});

describe("stepSnap", () => {
  it("steps up and down and stops at the ends", () => {
    expect(stepSnap("peek", 1)).toBe("half");
    expect(stepSnap("half", -1)).toBe("peek");
    expect(stepSnap("full", 1)).toBe("full");
    expect(stepSnap("peek", -1)).toBe("peek");
  });
});
