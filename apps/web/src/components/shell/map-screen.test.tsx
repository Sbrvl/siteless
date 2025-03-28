import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { renderInApp } from "@/test/render";
import { MapScreen } from "./map-screen";

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));
// The map needs WebGL; the screen around it is what this test is about.
vi.mock("@/components/map/lead-map", () => ({ default: () => <div data-testid="map" /> }));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal(
    "EventSource",
    class {
      addEventListener() {}
      close() {}
    },
  );
  // Every request stays pending: the screen shows its loading states.
  for (const method of ["GET", "POST"] as const) vi.spyOn(api, method).mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const box = () => screen.getByRole("searchbox", { name: "Search a trade in a place" });

describe("MapScreen", () => {
  it("keeps the search box, and what is typed in it, across explorer, plan and run (#20)", async () => {
    search = "";
    const { rerender } = renderInApp(<MapScreen />);
    const input = box();
    await userEvent.type(input, "roofers in Lav");
    for (const next of ["niche=plumbers&where=Laval", "run=0b0c2f2e-0000-4000-8000-000000000000", ""]) {
      search = next;
      rerender(<MapScreen />);
      expect(box()).toBe(input);
      expect(input).toHaveValue("roofers in Lav");
    }
  });
});
