import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type Run } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { shapeOf } from "@/lib/run-shapes";
import { planAreas, startingPlan, usePlan } from "./use-plan";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const shape = [
  { lat: 45.5, lng: -73.7 },
  { lat: 45.5, lng: -73.5 },
  { lat: 45.6, lng: -73.6 },
];

describe("startingPlan", () => {
  it("holds Start run only for the plan that was started, so the next plan can start", () => {
    const started = { isPending: false, isSuccess: true, variables: "plan-a" };
    expect(startingPlan(started, "plan-a")).toBe(true);
    expect(startingPlan(started, "plan-b")).toBe(false);
    expect(startingPlan({ isPending: true, isSuccess: false, variables: "plan-a" }, "plan-a")).toBe(true);
    expect(startingPlan({ isPending: false, isSuccess: false, variables: undefined }, "plan-a")).toBe(false);
  });
});

describe("usePlan start", () => {
  it("hands the started run to the run screen, so its progress shows before the first fetch", async () => {
    const run = { id: "run-1", status: "queued" } as Run;
    vi.spyOn(api, "POST").mockResolvedValue({ data: run, response: new Response() } as never);
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => usePlan({ niche: "plumber", where: "Laval", area: null, shape: null }, false),
      {
        wrapper,
      },
    );
    act(() => result.current.start.mutate("plan-1"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/?run=run-1"));
    expect(client.getQueryData(keys.run("run-1"))).toEqual(run);
  });
});

describe("a drawn shape's plan", () => {
  it("starts a run that keeps the shape, in its URL and in this browser", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({ data: { id: "run-2" }, response: new Response() } as never);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    );
    const area = { lat: 45.55, lng: -73.6, radius_km: 8 };
    const { result } = renderHook(() => usePlan({ niche: "plumber", where: "", area, shape }, false), {
      wrapper,
    });
    act(() => result.current.start.mutate("plan-2"));
    await waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/\?run=run-2&shape=/)));
    expect(shapeOf("run-2")).toEqual(shape);
  });

  it("draws the shape in place of its circle", () => {
    const plan = {
      sub_niches: [{ text: "plumber", language: "en" }],
      cities: [{ name: "Laval", region: "QC", lat: 45.55, lng: -73.6, radius_km: 8 }],
      area: { lat: 45.55, lng: -73.6, radius_km: 8 },
    } as never;
    expect(planAreas(plan, shape)[0]).toMatchObject({ radius_km: 8, shape });
    expect(planAreas(plan)[0].shape).toBeUndefined();
    const recorded = { ...(plan as object), area: null } as never;
    expect(planAreas(recorded, shape).map((area) => area.shape)).toEqual([undefined, shape]);
  });
});
