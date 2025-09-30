import { describe, expect, it } from "vitest";
import { runExportHref } from "./export";

describe("runExportHref", () => {
  it("exports selected places from their run, or the whole run", () => {
    expect(runExportHref("csv", [3, 4], "abc")).toBe("/api/runs/abc/export?format=csv&ids=3%2C4");
    expect(runExportHref("json", [], "abc")).toBe("/api/runs/abc/export?format=json");
  });
});
