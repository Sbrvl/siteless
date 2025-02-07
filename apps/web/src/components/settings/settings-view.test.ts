import { describe, expect, it } from "vitest";
import { gazetteerText } from "./settings-view";

describe("gazetteerText", () => {
  it("reads the city database state in one line", () => {
    expect(gazetteerText({ state: "loaded", cities: 34298 })).toBe("Loaded · 34,298 cities");
    expect(gazetteerText({ state: "loading", cities: 0 })).toBe("Loading…");
    expect(gazetteerText({ state: "missing", cities: 0 })).toBe("Not loaded · run siteless gazetteer load");
    expect(gazetteerText(undefined)).toBe("…");
  });
});
