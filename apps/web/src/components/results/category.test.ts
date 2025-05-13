import { describe, expect, it } from "vitest";
import { categoryLabel } from "./category";

describe("categoryLabel", () => {
  it.each([
    ["plumber", "Plumber"],
    ["auto_repair", "Auto repair"],
    ["hvac", "Heating and cooling"],
    ["other", "Business"],
    ["", "Business"],
    ["pool_service", "Pool service"],
  ])("%s reads as %s", (key, label) => expect(categoryLabel(key)).toBe(label));
});
