import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, parsePrefs } from "./prefs";

describe("parsePrefs", () => {
  it("keeps valid saved choices", () =>
    expect(
      parsePrefs(
        '{"view":"table","exportFormat":"json","columns":["city"],"basemap":"dark","density":true,"showAll":true}',
      ),
    ).toEqual({
      view: "table",
      exportFormat: "json",
      columns: ["city"],
      basemap: "dark",
      density: true,
      showAll: true,
    }));

  it("falls back per field when a hand-edited entry has the wrong shape", () => {
    expect(parsePrefs('{"columns":"x","view":"table"}')).toEqual({ ...DEFAULT_PREFS, view: "table" });
    expect(parsePrefs('{"columns":{},"view":"grid","exportFormat":7}')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"columns":[1,2]}')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"basemap":"satellite","density":"yes","showAll":1}')).toEqual(DEFAULT_PREFS);
  });

  it("falls back entirely on corrupt JSON or a non-object", () => {
    expect(parsePrefs("{oops")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  });
});
