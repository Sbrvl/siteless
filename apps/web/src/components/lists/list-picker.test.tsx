import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { dismissToast, useToast } from "@/lib/toast";
import { renderInApp } from "@/test/render";
import { ListPicker } from "./list-picker";

const list = (id: number, name: string, place_count = 0) => ({
  id,
  name,
  place_count,
  created_at: "2026-12-19T12:00:00Z",
  updated_at: "2026-12-19T12:00:00Z",
});
const ok = <T,>(data: T, status = 200) => ({
  data,
  error: undefined,
  response: new Response(null, { status }),
});

function ToastText() {
  return <p data-testid="toast">{useToast()?.message}</p>;
}

function renderPicker(onAdded = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderInApp(
    <QueryClientProvider client={client}>
      <ListPicker placeIds={[7, 8]} onAdded={onAdded} />
      <ToastText />
    </QueryClientProvider>,
  );
  return { onAdded, user: userEvent.setup() };
}

afterEach(() => {
  vi.restoreAllMocks();
  dismissToast();
});

describe("ListPicker", () => {
  it("adds the places to a chosen list and says how many were added", async () => {
    vi.spyOn(api, "GET").mockResolvedValue(ok([list(2, "Zeta"), list(1, "Laval plumbers", 3)]) as never);
    const post = vi
      .spyOn(api, "POST")
      .mockResolvedValue(ok({ changed: [7, 8], list: list(1, "Laval plumbers", 5) }) as never);
    const { onAdded, user } = renderPicker();

    await user.click(screen.getByRole("button", { name: "Add to list" }));
    expect(screen.getByText("Add 2 places to a list")).toBeVisible();
    const buttons = await screen.findAllByRole("button", { name: /Laval plumbers|Zeta/ });
    expect(buttons.map((button) => button.textContent)).toEqual(["Laval plumbers3", "Zeta0"]);
    await user.click(buttons[0]);

    expect(post).toHaveBeenCalledWith("/lists/{list_id}/places", {
      params: { path: { list_id: 1 } },
      body: { ids: [7, 8] },
    });
    await waitFor(() => expect(onAdded).toHaveBeenCalledWith(list(1, "Laval plumbers", 3)));
    expect(screen.getByTestId("toast")).toHaveTextContent("Added 2 places to Laval plumbers");
  });

  it("creates a new list by name, then adds the places to it", async () => {
    vi.spyOn(api, "GET").mockResolvedValue(ok([]) as never);
    const post = vi
      .spyOn(api, "POST")
      .mockImplementation(((path: string) =>
        Promise.resolve(
          path === "/lists"
            ? ok(list(9, "Won 2026"), 201)
            : ok({ changed: [7, 8], list: list(9, "Won 2026", 2) }),
        )) as never);
    const { onAdded, user } = renderPicker();

    await user.click(screen.getByRole("button", { name: "Add to list" }));
    expect(await screen.findByText("No lists yet. Name one below.")).toBeVisible();
    await user.type(screen.getByRole("textbox", { name: "New list" }), "Won 2026{Enter}");

    expect(post).toHaveBeenNthCalledWith(1, "/lists", { body: { name: "Won 2026" } });
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(post).toHaveBeenLastCalledWith("/lists/{list_id}/places", {
      params: { path: { list_id: 9 } },
      body: { ids: [7, 8] },
    });
  });

  it("shows the API's reason when a name is refused", async () => {
    vi.spyOn(api, "GET").mockResolvedValue(ok([list(1, "Laval")]) as never);
    vi.spyOn(api, "POST").mockResolvedValue({
      data: undefined,
      error: { detail: 'A list named "laval" already exists; pick another name' },
      response: new Response(null, { status: 409 }),
    } as never);
    const { onAdded, user } = renderPicker();

    await user.click(screen.getByRole("button", { name: "Add to list" }));
    await user.type(screen.getByRole("textbox", { name: "New list" }), "laval{Enter}");
    expect(await screen.findByText(/already exists; pick another name/)).toBeVisible();
    expect(screen.getByRole("textbox", { name: "New list" })).toHaveAttribute("aria-invalid", "true");
    expect(onAdded).not.toHaveBeenCalled();
  });
});
