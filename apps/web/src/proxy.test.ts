import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const forwarded = (response: Response) => response.headers.get("x-middleware-request-authorization");

afterEach(() => vi.unstubAllEnvs());

describe("proxy", () => {
  it("adds the bearer token to forwarded API requests when API_TOKEN is set", () => {
    vi.stubEnv("API_TOKEN", "t".repeat(32));
    const response = proxy(new NextRequest("http://localhost:3000/api/runs"));
    expect(forwarded(response)).toBe(`Bearer ${"t".repeat(32)}`);
  });

  it("replaces any token the browser sent", () => {
    vi.stubEnv("API_TOKEN", "t".repeat(32));
    const request = new NextRequest("http://localhost:3000/api/runs", {
      headers: { Authorization: "Bearer forged" },
    });
    expect(forwarded(proxy(request))).toBe(`Bearer ${"t".repeat(32)}`);
  });

  it("leaves requests alone without a token", () => {
    vi.stubEnv("API_TOKEN", "");
    expect(forwarded(proxy(new NextRequest("http://localhost:3000/api/runs")))).toBeNull();
  });

  it("carries the token only in request-override headers, which Next strips from the response", () => {
    vi.stubEnv("API_TOKEN", "t".repeat(32));
    const response = proxy(new NextRequest("http://localhost:3000/api/runs"));
    const carriers = [...response.headers].filter(([, value]) => value.includes("t".repeat(32)));
    expect(carriers.map(([name]) => name)).toEqual(["x-middleware-request-authorization"]);
  });
});
