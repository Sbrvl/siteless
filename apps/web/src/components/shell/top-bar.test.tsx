import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Run } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { TopBar } from "./top-bar";

vi.mock("next/navigation", () => ({ usePathname: () => "/runs/abc" }));

function renderBar(runs: Partial<Run>[] = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(keys.runs, runs);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<TopBar onOpenPalette={vi.fn()} onShowShortcuts={vi.fn()} />, { wrapper });
}

describe("TopBar", () => {
  it("names the palette button by its visible label", () => {
    renderBar();
    expect(screen.getByRole("button", { name: /^Commands/ })).toBeInTheDocument();
  });

  it("links Map, Runs and Settings, and marks the current section", () => {
    renderBar();
    expect(screen.getByRole("link", { name: "Map" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Runs" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });

  it("shows the run still going, with its query count, and nothing once every run has ended", () => {
    const live = {
      id: "r1",
      niche: "plumbers",
      region: "Lisbon",
      status: "searching" as const,
      estimate: {
        queries: 72,
        credits: 216,
        usd: 0.22,
        source: "serper" as const,
        label: "216 credits · $0.22",
      },
      cost: { queries: 38, credits: 114, usd: 0.11, source: "serper" as const, label: "114 credits · $0.11" },
    };
    const { unmount } = renderBar([live]);
    expect(screen.getByRole("link", { name: "Live run: plumbers in Lisbon" })).toHaveTextContent("38/72");
    unmount();
    renderBar([{ ...live, status: "done" }]);
    expect(screen.queryByRole("link", { name: /Live run/ })).not.toBeInTheDocument();
  });
});
