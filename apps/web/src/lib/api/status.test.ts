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

describe("bulkRequests in chunks", () => {
  it("splits a change over more than 500 places into requests the API accepts", () => {
    const changes = new Map(Array.from({ length: 1201 }, (_, i) => [i + 1, { status: "won" as const }]));
    expect(bulkRequests(changes).map(({ ids }) => ids.length)).toEqual([500, 500, 201]);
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

describe("savePlaces in order", () => {
  it("sends a change only after the previous one answered, and refreshes the board and follow-ups", async () => {
    const client = new QueryClient();
    client.setQueryData(["leads", "r"], [makeLead({ id: 1, status: "new" })]);
    client.setQueryData(["pipeline", { presence: "lead" }], { columns: [] });
    client.setQueryData(["follow-ups", "today"], []);
    const sent: string[] = [];
    const answers: (() => void)[] = [];
    vi.spyOn(api, "PATCH").mockImplementation(
      (_path, init) =>
        new Promise((resolve) => {
          sent.push((init as { body: { status: string } }).body.status);
          answers.push(() => resolve({ data: {}, response: new Response(null, { status: 200 }) } as never));
        }),
    );
    const first = savePlaces(client, new Map([[1, { status: "contacted" as const }]]));
    const second = savePlaces(client, new Map([[1, { status: "meeting" as const }]]));
    await vi.waitFor(() => expect(sent).toEqual(["contacted"]));
    answers[0]();
    await first;
    await vi.waitFor(() => expect(sent).toEqual(["contacted", "meeting"]));
    answers[1]();
    await second;
    expect(statusOf(client, 1)).toBe("meeting");
    expect(client.getQueryState(["pipeline", { presence: "lead" }])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["follow-ups", "today"])?.isInvalidated).toBe(true);
  });
});
