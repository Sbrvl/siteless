import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { makeLead } from "@/test/lead";
import { bulkRequests, savePlaces } from "./status";

afterEach(() => vi.restoreAllMocks());

const statusOf = (client: QueryClient, id: number) =>
  client.getQueryData<{ id: number; status: string }[]>(["leads", "r"])?.find((row) => row.id === id)?.status;

describe("bulkRequests", () => {
  it("sends places sharing a change together", () => {
    const groups = bulkRequests(
      new Map([
        [1, { status: "won" as const }],
        [2, { status: "lost" as const }],
        [3, { status: "won" as const }],
      ]),
    );
    expect(groups).toEqual([
      { change: { status: "won" }, ids: [1, 3] },
      { change: { status: "lost" }, ids: [2] },
    ]);
  });
});

describe("savePlaces", () => {
  it("shows the change, and puts the old value back when the API refuses it", async () => {
    const client = new QueryClient();
    client.setQueryData(["leads", "r"], [makeLead({ id: 1, status: "new" })]);
    let seen: string | undefined;
    const refused = {
      error: { detail: "Place 1 does not exist." },
      response: new Response(null, { status: 404 }),
    };
    // The fake answers like openapi-fetch does for a 404; its type is the client's own union.
    vi.spyOn(api, "PATCH").mockImplementation((async () => {
      seen = statusOf(client, 1);
      return refused;
    }) as unknown as typeof api.PATCH);
    const result = await savePlaces(client, new Map([[1, { status: "won" }]]));
    expect(seen).toBe("won");
    expect(result.error).toBe("Place 1 does not exist.");
    expect(statusOf(client, 1)).toBe("new");
    expect(result.before).toEqual(new Map([[1, { status: "new" }]]));
  });
});
