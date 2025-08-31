import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { mailtoHref, useDraftPitch } from "./pitches";

afterEach(() => vi.restoreAllMocks());

describe("mailtoHref", () => {
  it("carries subject and body, spaces and line breaks encoded for mail apps", () => {
    const href = mailtoHref({ subject: "A site for Plomberie Test", body: "Hello,\nA + B & C" });
    expect(href).toBe(
      "mailto:?subject=A%20site%20for%20Plomberie%20Test&body=Hello%2C%0AA%20%2B%20B%20%26%20C",
    );
  });
});

describe("useDraftPitch", () => {
  it("refreshes the place and the CRM's leads, since a pitch adds the place to the CRM", async () => {
    const client = new QueryClient();
    client.setQueryData(["crm-leads"], []);
    client.setQueryData(["place", 7], { id: 7 });
    vi.spyOn(api, "POST").mockResolvedValue({
      data: { channel: "email", subject: "s", body: "b" },
      response: new Response(null, { status: 201 }),
    } as never);
    const { result } = renderHook(() => useDraftPitch(7), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await result.current.mutateAsync({ channel: "email", language: null });
    expect(client.getQueryState(["crm-leads"])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["place", 7])?.isInvalidated).toBe(true);
  });
});
