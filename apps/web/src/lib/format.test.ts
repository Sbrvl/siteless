import { describe, expect, it } from "vitest";
import {
  formatCount,
  formatDuration,
  formatUsd,
  formatWhen,
  isTerminal,
  runLabel,
  searchText,
  timeAgo,
} from "./format";

describe("formatUsd", () => {
  it("shows cents", () => expect(formatUsd(0.17)).toBe("$0.17"));
  it("keeps sub-cent spend visible", () => expect(formatUsd(0.003)).toBe("$0.003"));
  it("shows zero as $0.00", () => expect(formatUsd(0)).toBe("$0.00"));
  it("groups thousands", () => expect(formatUsd(1234.5)).toBe("$1,234.50"));
});

describe("formatCount", () => {
  it("uses the singular for one", () => expect(formatCount(1, "lead")).toBe("1 lead"));
  it("uses the plural otherwise", () => expect(formatCount(1200, "query", "queries")).toBe("1,200 queries"));
});

describe("runLabel", () => {
  it("reads like the search, in sentence case wherever a search is named", () => {
    expect(runLabel({ niche: "plumbers", region: "Lisbon" })).toBe("Plumbers in Lisbon");
    expect(runLabel({ niche: "Klempner", region: "Berlin" })).toBe("Klempner in Berlin");
  });

  it("names an area run after its main town", () => {
    const city = { name: "Laval", region: "QC" };
    const area = { lat: 45.6, lng: -73.7, radius_km: 5 };
    expect(runLabel({ niche: "roofers", region: "Laval", plan: { area, cities: [city] } })).toBe(
      "Roofers near Laval",
    );
    const recorded = { area: null, cities: [city, { name: "Longueuil", region: "QC" }] };
    expect(runLabel({ niche: "roofers", region: "Laval, Longueuil", plan: recorded }, true)).toBe(
      "Roofers near Laval",
    );
    expect(searchText({ niche: "roofers", region: "Laval, Longueuil", plan: recorded }, true)).toBe(
      "roofers near Laval",
    );
  });
});

describe("formatWhen", () => {
  const now = new Date(2026, 11, 19, 15, 0);
  it("names today and yesterday", () => {
    expect(formatWhen(new Date(2026, 11, 19, 13, 38).toISOString(), now)).toBe("Today 13:38");
    expect(formatWhen(new Date(2026, 11, 18, 17, 20).toISOString(), now)).toBe("Yesterday 17:20");
  });
  it("dates anything older", () =>
    expect(formatWhen(new Date(2026, 11, 17, 9, 12).toISOString(), now)).toBe("17 Dec 09:12"));
});

describe("formatDuration", () => {
  it("shows minutes and seconds", () =>
    expect(formatDuration("2026-12-19T12:00:00Z", "2026-12-19T12:02:41Z")).toBe("2:41"));
  it("is null under a second rather than took 0:00", () =>
    expect(formatDuration("2026-12-19T12:00:00Z", "2026-12-19T12:00:00.400Z")).toBeNull());
  it("is null until the run has ended", () =>
    expect(formatDuration("2026-12-19T12:00:00Z", null)).toBeNull());
});

describe("timeAgo", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  it("says just now under a minute", () => expect(timeAgo("2026-12-19T11:59:30Z", now)).toBe("just now"));
  it("counts minutes", () => expect(timeAgo("2026-12-19T11:57:00Z", now)).toBe("3 minutes ago"));
  it("says yesterday", () => expect(timeAgo("2026-12-18T12:00:00Z", now)).toBe("yesterday"));
});

describe("isTerminal", () => {
  it("ends on done, failed, cancelled and capped", () => {
    expect(["done", "failed", "cancelled", "capped"].every((s) => isTerminal(s as never))).toBe(true);
    expect(isTerminal("searching")).toBe(false);
  });
});
