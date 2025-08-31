import { describe, expect, it } from "vitest";
import { makePlace } from "@/test/place";
import {
  exportScope,
  leadsSearch,
  readLeadsQuery,
  tradesOf,
  visibleLeads,
  type CrmLead,
  type LeadsQuery,
} from "./leads-query";

const lead = (overrides: Partial<CrmLead>): CrmLead => ({
  ...makePlace({}),
  crm_added_at: "2026-12-01T10:00:00Z",
  last_activity_at: null,
  list_ids: [],
  ...overrides,
});

const LEADS = [
  lead({ id: 1, name: "Plomberie Été", city: "Laval", status: "contacted", rating: 4.1, list_ids: [7] }),
  lead({
    id: 2,
    name: "Toiture Nord",
    category: "roofer",
    city: "Montréal",
    rating: null,
    follow_up_at: "2026-12-20",
  }),
  lead({
    id: 3,
    name: "Chauffage Sud",
    city: "",
    status: "won",
    rating: 4.9,
    last_activity_at: "2026-12-18T09:00:00Z",
  }),
];

const query = (change: Partial<LeadsQuery>): LeadsQuery => ({
  ...readLeadsQuery(new URLSearchParams()),
  ...change,
});
const ids = (leads: CrmLead[]) => leads.map((each) => each.id);

describe("the leads query", () => {
  it("round-trips through the URL and leaves defaults out", () => {
    const full = query({ q: "laval", status: "won", list: 7, trade: "roofer", sort: "name", desc: false });
    expect(readLeadsQuery(new URLSearchParams(leadsSearch(full)))).toEqual(full);
    expect(leadsSearch(query({}))).toBe("");
  });

  it("ignores what it does not know", () => {
    const read = readLeadsQuery(new URLSearchParams("status=maybe&list=-2&sort=size&dir=desc"));
    expect(read).toMatchObject({ status: null, list: null, sort: "activity", desc: true });
  });

  it("filters by status, list, trade and words, accents and case ignored", () => {
    expect(ids(visibleLeads(LEADS, query({ status: "won" })))).toEqual([3]);
    expect(ids(visibleLeads(LEADS, query({ list: 7 })))).toEqual([1]);
    expect(ids(visibleLeads(LEADS, query({ trade: "roofer" })))).toEqual([2]);
    expect(ids(visibleLeads(LEADS, query({ q: "ete LAVAL" })))).toEqual([1]);
    expect(ids(visibleLeads(LEADS, query({ q: "montreal" })))).toEqual([2]);
  });

  it("sorts either way with empty values last", () => {
    expect(ids(visibleLeads(LEADS, query({ sort: "rating", desc: true })))).toEqual([3, 1, 2]);
    expect(ids(visibleLeads(LEADS, query({ sort: "rating", desc: false })))).toEqual([1, 3, 2]);
    expect(ids(visibleLeads(LEADS, query({ sort: "city", desc: false })))).toEqual([1, 2, 3]);
    expect(ids(visibleLeads(LEADS, query({ sort: "follow_up", desc: false })))).toEqual([2, 1, 3]);
    expect(ids(visibleLeads(LEADS, query({ sort: "status", desc: false })))).toEqual([2, 1, 3]);
  });

  it("puts the latest activity first by default, ties in the API's order", () => {
    expect(ids(visibleLeads(LEADS, query({})))).toEqual([3, 1, 2]);
  });

  it("lists each trade once", () => {
    expect(tradesOf(LEADS)).toEqual(["plumber", "roofer"]);
  });
});

describe("exportScope", () => {
  it("exports the selection, else the filtered rows, else every place", () => {
    const shown = LEADS.slice(0, 1);
    expect(exportScope(LEADS, shown, new Set([2]))).toEqual({ ids: [2], label: "Export 1" });
    expect(exportScope(LEADS, shown, new Set())).toEqual({ ids: [1], label: "Export 1 shown" });
    expect(exportScope(LEADS, LEADS, new Set())).toEqual({ ids: null, label: "Export all" });
  });
});
