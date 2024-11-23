import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { useFollowUps } from "./follow-ups";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

afterEach(() => vi.restoreAllMocks());

describe("useFollowUps", () => {
  it("waits for the browser's date before asking (none during hydration)", () => {
    const get = vi.spyOn(api, "GET");
    const { result } = renderHook(() => useFollowUps("today", ""), { wrapper });
    expect(get).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});
