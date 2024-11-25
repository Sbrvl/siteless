import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { ListActionsMenu } from "./list-actions-menu";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const list = { id: 4, name: "Laval", place_count: 2, created_at: "", updated_at: "" };

async function openMenu(withExport?: boolean) {
  renderInApp(
    <QueryClientProvider client={new QueryClient()}>
      <ListActionsMenu list={list} withExport={withExport} />
    </QueryClientProvider>,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "Actions for Laval" }));
}

describe("ListActionsMenu", () => {
  it("offers export on the lists page", async () => {
    await openMenu();
    expect(screen.getByRole("menuitem", { name: "HubSpot CSV" })).toBeVisible();
  });

  it("leaves export out where the page already has an Export button", async () => {
    await openMenu(false);
    expect(screen.getByRole("menuitem", { name: "Rename" })).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: "HubSpot CSV" })).toBeNull();
  });
});
