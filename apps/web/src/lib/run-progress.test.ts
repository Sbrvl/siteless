import { describe, expect, it } from "vitest";
import { INITIAL_PROGRESS, type RunProgress } from "@/lib/api/run-events";
import { formatElapsed, foundLine, searchLine, slowNote } from "./run-progress";

const started = (source: "osm" | "serper", at: number, done = 0): RunProgress => ({
  ...INITIAL_PROGRESS,
  done,
  current: { term: "plombier", city: "Nanterre", source, at },
});

describe("formatElapsed", () => {
  it("shows minutes and zero-padded seconds", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(9_400)).toBe("0:09");
    expect(formatElapsed(75_000)).toBe("1:15");
    expect(formatElapsed(3_600_000)).toBe("60:00");
  });

  it("never goes negative when the clocks disagree", () => expect(formatElapsed(-5_000)).toBe("0:00"));
});

describe("searchLine", () => {
  it("names the term and the town being searched", () =>
    expect(searchLine(started("osm", 0))).toBe("plombier · Nanterre"));

  it("says the first search is starting before any is announced", () =>
    expect(searchLine(INITIAL_PROGRESS)).toBe("Starting the first search…"));
});

describe("foundLine", () => {
  it("counts places found so far, in the singular for one", () => {
    expect(foundLine(0)).toBe("No places found yet");
    expect(foundLine(1)).toBe("1 place found so far");
    expect(foundLine(251)).toBe("251 places found so far");
  });
});

describe("slowNote", () => {
  it("explains a slow first OpenStreetMap search", () =>
    expect(slowNote(started("osm", 1_000), 12_000)).toMatch(
      /Free OpenStreetMap searches can take up to a minute/,
    ));

  it("stays quiet while the search is quick", () =>
    expect(slowNote(started("osm", 1_000), 5_000)).toBeNull());

  it("stays quiet after the first search and for paid searches", () => {
    expect(slowNote(started("osm", 1_000, 1), 60_000)).toBeNull();
    expect(slowNote(started("serper", 1_000), 60_000)).toBeNull();
    expect(slowNote(INITIAL_PROGRESS, 60_000)).toBeNull();
  });
});
