import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIso } from "@/components/ui/calendar";
import { api } from "@/lib/api/client";
import { dismissToast } from "@/lib/toast";
import { makePlace } from "@/test/place";
import { renderInApp } from "@/test/render";
import { FollowUpsList } from "./follow-ups-list";

const ok = <T,>(data: T) => ({ data, error: undefined, response: new Response() });

afterEach(() => {
  vi.restoreAllMocks();
  dismissToast();
});

describe("FollowUpsList", () => {
  it("moves focus to the next row when Done takes a row away", async () => {
    const today = todayIso();
    const places = [
      makePlace({ id: 1, name: "Alpha", status: "contacted", follow_up_at: today }),
      makePlace({ id: 2, name: "Bravo", status: "contacted", follow_up_at: today }),
    ];
    vi.spyOn(api, "GET").mockImplementation(((_path: string, init: { params: { query: { due: string } } }) =>
      Promise.resolve(
        ok({
          due: init.params.query.due,
          today,
          count: init.params.query.due === "week" ? 2 : 0,
          places: init.params.query.due === "week" ? places : [],
        }),
      )) as never);
    vi.spyOn(api, "PATCH").mockResolvedValue(ok(places[0]) as never);
    renderInApp(
      <QueryClientProvider client={new QueryClient()}>
        <FollowUpsList />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();

    const done = await screen.findAllByRole("button", { name: "Done" });
    await user.click(done[0]);
    await waitFor(() => expect(screen.getByRole("link", { name: "Bravo" })).toHaveFocus());
  });
});
