import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Health } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { KeyCallout } from "./key-callout";

const free = {
  mode: "live",
  planner: "deterministic",
  place_source: "osm",
  keys: { serper: false, llm: false },
  gazetteer: { state: "loaded", cities: 34298 },
} as Health;

function show(health: Health) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(keys.health, health);
  return render(
    <QueryClientProvider client={client}>
      <KeyCallout />
    </QueryClientProvider>,
  );
}

describe("KeyCallout", () => {
  it("says a keyless install is in free mode, with one link to Settings", () => {
    show(free);
    const note = screen.getByRole("status");
    expect(note).toHaveTextContent("Free mode: places from OpenStreetMap, planning offline.");
    expect(note).toHaveTextContent("Add a Serper key for more businesses.");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/key missing/i)).not.toBeInTheDocument();
  });

  it("says the city database is being prepared while it loads", () => {
    show({ ...free, gazetteer: { state: "loading", cities: 0 } });
    expect(screen.getByRole("status")).toHaveTextContent("Preparing the city database…");
  });

  it("gives the load command when the city database is missing", () => {
    show({ ...free, gazetteer: { state: "missing", cities: 0 } });
    expect(screen.getByRole("alert")).toHaveTextContent("siteless gazetteer load");
  });

  it("stays out of the way with Serper and a model, and in demo mode", () => {
    const { container, unmount } = show({
      ...free,
      planner: "llm",
      place_source: "serper",
      keys: { serper: true, llm: true },
    });
    expect(container).toBeEmptyDOMElement();
    unmount();
    expect(show({ ...free, mode: "demo", planner: "demo" }).container).toBeEmptyDOMElement();
  });
});
