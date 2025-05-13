import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { PLACES_LIMIT, usePlaces } from "./queries";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const page = { places: [], next_cursor: null, counts: { total: 0, presence: {}, status: {} } };

afterEach(() => vi.restoreAllMocks());

describe("usePlaces", () => {
  it("asks the API for the stage, so the 500 best are of that stage", async () => {
    const get = vi
      .spyOn(api, "GET")
      .mockResolvedValue({ data: page, response: new Response(null, { status: 200 }) } as never);
    renderHook(() => usePlaces([1, 2, 3, 4], "won"), { wrapper });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls[0][1]).toMatchObject({
      params: { query: { bbox: "1,2,3,4", status: "won", limit: PLACES_LIMIT } },
    });
    // A superseded viewport is cancelled on the API too.
    expect(get.mock.calls[0][1]).toHaveProperty("signal");
  });
});
