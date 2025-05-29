import { describe, expect, it } from "vitest";
import { connectionNotice, currentStatus, stages } from "./run-header";

const states = (list: ReturnType<typeof stages>) => list.map((s) => `${s.label}:${s.state}`);

describe("stages", () => {
  it("is planning before the worker picks the run up", () =>
    expect(states(stages("queued", 0, 56))).toEqual([
      "Planning:active",
      "Searching 0/56:todo",
      "Enriching:todo",
      "Done:todo",
    ]));

  it("counts searched queries", () =>
    expect(states(stages("searching", 12, 56))).toEqual([
      "Planning:done",
      "Searching 12/56:active",
      "Enriching:todo",
      "Done:todo",
    ]));

  it("names how a run ended", () => {
    expect(states(stages("cancelled", 3, 56)).at(-1)).toBe("Cancelled:done");
    expect(states(stages("capped", 40, 56)).at(-1)).toBe("Capped:done");
    expect(states(stages("done", 56, 56))).toEqual([
      "Planning:done",
      "Searching 56/56:done",
      "Enriching:done",
      "Done:done",
    ]);
  });
});

describe("currentStatus", () => {
  it("follows the stream while the run is going", () =>
    expect(currentStatus("queued", "searching")).toBe("searching"));

  it("lets a terminal fetched status win over a stale streamed one", () =>
    expect(currentStatus("failed", "searching")).toBe("failed"));

  it("uses the fetched status before the stream says anything", () =>
    expect(currentStatus("planning", null)).toBe("planning"));
});

describe("connectionNotice", () => {
  it("says when live updates are reconnecting or offline", () => {
    expect(connectionNotice("searching", "reconnecting")).toMatch(/Reconnecting/);
    expect(connectionNotice("searching", "offline")).toMatch(/Offline/);
  });

  it("says nothing when the stream is live or the run has ended", () => {
    expect(connectionNotice("searching", "open")).toBeNull();
    expect(connectionNotice("done", "reconnecting")).toBeNull();
  });
});
