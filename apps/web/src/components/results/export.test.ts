import { describe, expect, it } from "vitest";
import { exportHref } from "./export";

describe("exportHref", () => {
  it("exports selected places from their run, or from every run", () => {
    expect(exportHref("csv", [3, 4], "abc")).toBe("/api/runs/abc/export?format=csv&ids=3%2C4");
    expect(exportHref("json", [], "abc")).toBe("/api/runs/abc/export?format=json");
    expect(exportHref("hubspot", [7], null)).toBe("/api/pipeline/export?format=hubspot&ids=7&presence=any");
  });
});
