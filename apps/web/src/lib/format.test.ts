import { describe, expect, it } from "vitest";
import { formatCount, formatUsd, isTerminal, runTitle, timeAgo } from "./format";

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

describe("runTitle", () => {
  it("capitalises the niche", () => expect(runTitle("plumber", "Montreal")).toBe("Plumber in Montreal"));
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
