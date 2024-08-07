import { describe, expect, it } from "vitest";
import type { Run } from "@/lib/api/client";
import { INITIAL_PROGRESS } from "@/lib/api/run-events";
import { connectionNotice, costText, currentStatus, runNumbers } from "./run-header";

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

describe("runNumbers", () => {
  const run = {
    status: "searching",
    estimate: { queries: 72, credits: 216, usd: 0.22 },
    cost: { queries: 30, credits: 90, usd: 0.09 },
  } as Run;

  it("takes the larger of the fetched and streamed counts", () => {
    const numbers = runNumbers(run, { ...INITIAL_PROGRESS, status: "searching", done: 38, credits: 114 });
    expect(numbers).toMatchObject({ done: 38, total: 72, credits: 114, percent: 53 });
  });

  it("counts every query as done once the run is done", () => {
    expect(runNumbers({ ...run, status: "done" }, INITIAL_PROGRESS)).toMatchObject({
      done: 72,
      percent: 100,
    });
  });
});

describe("costText", () => {
  it("waits for the mode instead of guessing live", () => expect(costText(undefined, true, 0, 0)).toBeNull());
  it("says free for sample data", () => expect(costText(true, true, 0, 0)).toBe("free"));
  it("says free (cached) for a finished live run that spent nothing", () =>
    expect(costText(false, true, 0, 0)).toBe("free (cached)"));
  it("shows credits and dollars otherwise", () =>
    expect(costText(false, true, 168, 0.17)).toBe("168 credits · $0.17"));
});
