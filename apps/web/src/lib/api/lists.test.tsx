import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { useListActions, useListMembership, type PlaceList } from "./lists";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

afterEach(() => vi.restoreAllMocks());

describe("useListActions.remove", () => {
  it("treats the empty 204 answer as success", async () => {
    vi.spyOn(api, "DELETE").mockResolvedValue({ response: new Response(null, { status: 204 }) } as never);
    const { result } = renderHook(() => useListActions(), { wrapper });
    await expect(result.current.remove(3)).resolves.toBeUndefined();
  });

  it("throws the API's message for an unknown list", async () => {
    vi.spyOn(api, "DELETE").mockResolvedValue({
      error: { detail: "No list 3" },
      response: new Response(null, { status: 404 }),
    } as never);
    const { result } = renderHook(() => useListActions(), { wrapper });
    await expect(result.current.remove(3)).rejects.toThrow("No list 3");
  });
});

describe("useListMembership.add", () => {
  it("sends a large selection in requests of 500 and refreshes the CRM's leads", async () => {
    const client = new QueryClient();
    client.setQueryData(["crm-leads"], []);
    const list = { id: 4, name: "Laval" } as PlaceList;
    const post = vi.spyOn(api, "POST").mockImplementation((async (
      _path: string,
      init: { body: { ids: number[] } },
    ) => ({
      data: { changed: init.body.ids, list },
      response: new Response(null, { status: 200 }),
    })) as never);
    const ids = Array.from({ length: 1001 }, (_, i) => i + 1);
    const { result } = renderHook(() => useListMembership(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await expect(result.current.add(list, ids)).resolves.toBe(true);
    const calls = post.mock.calls as unknown as [string, { body: { ids: number[] } }][];
    const sizes = calls.map(([, init]) => init.body.ids.length);
    expect(sizes).toEqual([500, 500, 1]);
    expect(client.getQueryState(["crm-leads"])?.isInvalidated).toBe(true);
  });
});
