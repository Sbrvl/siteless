import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type Run } from "@/lib/api/client";
import { rememberShape, shapeOf } from "@/lib/run-shapes";
import { renderInApp } from "@/test/render";
import { RunsDrawer } from "./runs-drawer";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const city = { name: "Laval", region: "QC", lat: 45.6, lng: -73.7, radius_km: 5 };
const run = (id: string, area: Run["plan"]["area"]): Run =>
  ({
    id,
    niche: "roofers",
    region: area ? "Laval" : "Montreal",
    country: "CA",
    status: "done",
    leads: 3,
    created_at: "2026-12-19T12:00:00Z",
    plan: { area, cities: [city] },
  }) as Run;

const shape = [
  { lat: 45.5, lng: -73.8 },
  { lat: 45.5, lng: -73.6 },
  { lat: 45.7, lng: -73.7 },
];

describe("RunsDrawer", () => {
  it("names area runs after their town, with the area's outline, and runs a shape again as a shape", async () => {
    rememberShape("drawn", shape);
    const runs = [run("drawn", { lat: 45.6, lng: -73.7, radius_km: 5 }), run("named", null)];
    vi.spyOn(api, "GET").mockResolvedValue({ data: runs, response: new Response() } as never);
    vi.spyOn(api, "POST").mockResolvedValue({ data: run("again", null), response: new Response() } as never);
    renderInApp(<RunsDrawer open onOpenChange={() => {}} />);

    const [drawn, named] = await screen.findAllByRole("listitem");
    expect(drawn).toHaveTextContent("Roofers near Laval");
    expect(drawn.querySelector("[data-area-outline] path")).not.toBeNull();
    expect(within(drawn).getByRole("link", { name: "Open" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/\?run=drawn&shape=/),
    );
    expect(named).toHaveTextContent("Roofers in Montreal");
    expect(named.querySelector("[data-area-outline]")).toBeNull();

    await userEvent.click(within(drawn).getByRole("button", { name: "Run again" }));
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/\?run=again&shape=/));
    expect(shapeOf("again")).toEqual(shape);
  });
});
