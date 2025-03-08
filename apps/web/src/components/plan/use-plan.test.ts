import { describe, expect, it } from "vitest";
import { startingPlan } from "./use-plan";

describe("startingPlan", () => {
  it("holds Start run only for the plan that was started, so the next plan can start", () => {
    const started = { isPending: false, isSuccess: true, variables: "plan-a" };
    expect(startingPlan(started, "plan-a")).toBe(true);
    expect(startingPlan(started, "plan-b")).toBe(false);
    expect(startingPlan({ isPending: true, isSuccess: false, variables: "plan-a" }, "plan-a")).toBe(true);
    expect(startingPlan({ isPending: false, isSuccess: false, variables: undefined }, "plan-a")).toBe(false);
  });
});
