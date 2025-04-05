import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type Run } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { startingPlan, usePlan } from "./use-plan";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => vi.restoreAllMocks());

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
    const { result } = renderHook(() => usePlan({ niche: "plumber", where: "Laval", area: null }, false), {
      wrapper,
    });
    act(() => result.current.start.mutate("plan-1"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/?run=run-1"));
    expect(client.getQueryData(keys.run("run-1"))).toEqual(run);
  });
});
