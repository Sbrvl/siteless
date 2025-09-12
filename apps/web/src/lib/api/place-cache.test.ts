import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { makeLead } from "@/test/lead";
import { cachedPlace, patchPlaceCaches, previousValues } from "./place-cache";

function seeded() {
  const client = new QueryClient();
  client.setQueryData(["leads", "run-1"], [makeLead({ id: 1 }), makeLead({ id: 2 })]);
  client.setQueryData(["places", null], {
    places: [makeLead({ id: 2, note: "old" })],
    next_cursor: null,
    counts: { total: 1, presence: {}, status: {} },
  });
  client.setQueryData(["place", 2], { ...makeLead({ id: 2, note: "old" }), runs: [] });
  return client;
}

describe("patchPlaceCaches", () => {
  it("writes a change into the run's leads, the explorer page and the card", () => {
    const client = seeded();
    patchPlaceCaches(client, new Map([[2, { status: "won" }]]));
    const leads = client.getQueryData<{ id: number; status: string }[]>(["leads", "run-1"]);
    expect(leads?.map((lead) => lead.status)).toEqual(["new", "won"]);
    const page = client.getQueryData<{ places: { status: string }[] }>(["places", null]);
    expect(page?.places[0].status).toBe("won");
    expect(client.getQueryData<{ status: string }>(["place", 2])?.status).toBe("won");
  });

  it("writes into the CRM's leads, and finds a place there by its id", () => {
    const client = new QueryClient();
    client.setQueryData(["crm-leads"], [{ ...makeLead({ id: 9, name: "Toiture Exemple" }), list_ids: [] }]);
    patchPlaceCaches(client, new Map([[9, { status: "meeting" }]]));
    expect(cachedPlace(client, 9)).toMatchObject({ name: "Toiture Exemple", status: "meeting" });
  });

  it("leaves caches without the place alone", () => {
    const client = seeded();
    patchPlaceCaches(client, new Map([[1, { note: "called" }]]));
    expect(client.getQueryData<{ note: string }>(["place", 2])?.note).toBe("old");
  });
});

describe("previousValues", () => {
  it("reads only the changed fields, from wherever the place is cached", () => {
    const client = seeded();
    expect(
      previousValues(
        client,
        new Map([
          [2, { note: "new" }],
          [1, { status: "lost" }],
          [99, { status: "won" }],
        ]),
      ),
    ).toEqual(
      new Map([
        [2, { note: "old" }],
        [1, { status: "new" }],
      ]),
    );
    expect(cachedPlace(client, 99)).toBeUndefined();
  });
});
