import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { useListActions } from "./lists";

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
