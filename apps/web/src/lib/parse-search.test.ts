import { describe, expect, it } from "vitest";
import { parseSearch } from "./parse-search";

describe("parseSearch", () => {
  it.each([
    ["plumbers in Laval", "plumbers", "Laval"],
    ["plombiers à Laval", "plombiers", "Laval"],
    ["dentists near Quebec City", "dentists", "Quebec City"],
    ["coiffeurs à Sherbrooke", "coiffeurs", "Sherbrooke"],
    ["bakeries, Halifax", "bakeries", "Halifax"],
    ["Plumbers IN Laval", "Plumbers", "Laval"],
    ["garagistes près de Lévis", "garagistes", "Lévis"],
    ["boulangeries au Québec", "boulangeries", "Québec"],
    ["  roofers   in   Austin  ", "roofers", "Austin"],
    ["built in wardrobes in Laval", "built in wardrobes", "Laval"],
    ["plumbers in Laval, QC", "plumbers", "Laval, QC"],
    ["dentists near Austin, TX", "dentists", "Austin, TX"],
    ["bakeries, Halifax, NS", "bakeries", "Halifax, NS"],
  ])("splits %j", (input, niche, where) => {
    expect(parseSearch(input)).toEqual({ niche, where });
  });

  it.each(["plumbers", "plumbers in", "in Laval", "", "   ", "interior designers"])(
    "keeps %j as a niche with no place",
    (input) => {
      expect(parseSearch(input)).toEqual({ niche: input.trim().replace(/\s+/g, " "), where: "" });
    },
  );
});
