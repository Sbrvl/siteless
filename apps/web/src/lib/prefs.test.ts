import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, parsePrefs } from "./prefs";

describe("parsePrefs", () => {
  it("keeps valid saved choices", () =>
    expect(
      parsePrefs('{"exportFormat":"json","basemap":"dark","density":true,"showAll":true,"singleKeys":false}'),
    ).toEqual({ exportFormat: "json", basemap: "dark", density: true, showAll: true, singleKeys: false }));

  it("falls back per field when a hand-edited entry has the wrong shape", () => {
    expect(parsePrefs('{"exportFormat":7,"singleKeys":"no"}')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"basemap":"satellite","density":"yes","showAll":1}')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"exportFormat":"hubspot","view":"table"}')).toEqual({
      ...DEFAULT_PREFS,
      exportFormat: "hubspot",
    });
  });

  it("falls back entirely on corrupt JSON or a non-object", () => {
    expect(parsePrefs("{oops")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  });
});
