import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORY_GLYPHS, glyphKey } from "./glyphs";
import { badgeIcon, iconId, parseIconId, placeIcon, type IconSpec } from "./icons";

describe("placeIcon", () => {
  it("gives a lead with no website a filled pin with its category glyph", () =>
    expect(placeIcon({ presence: "none", category: "plumber" }, "light")).toBe("sl:pin:none:plumber:light"));

  it("gives a social-only lead the outlined pin", () =>
    expect(placeIcon({ presence: "social_only", category: "bakery" }, "dark")).toBe(
      "sl:pin:social_only:bakery:dark",
    ));

  it("gives a place with a website the grey dot, whatever its category", () =>
    expect(placeIcon({ presence: "has_site", category: "plumber" }, "light")).toBe("sl:dot:light"));

  it("falls back to the generic glyph for a category this build does not know", () =>
    expect(placeIcon({ presence: "none", category: "astrologer" }, "light")).toBe("sl:pin:none:other:light"));
});

describe("badgeIcon", () => {
  it("badges contacted, meeting and won", () => {
    expect(badgeIcon("contacted", "light")).toBe("sl:badge:contacted:light");
    expect(badgeIcon("meeting", "dark")).toBe("sl:badge:meeting:dark");
    expect(badgeIcon("won", "light")).toBe("sl:badge:won:light");
  });
  it("leaves new, lost and skipped places unbadged", () => {
    for (const stage of ["new", "lost", "skipped"]) expect(badgeIcon(stage, "light")).toBeNull();
  });
});

describe("parseIconId", () => {
  const specs: IconSpec[] = [
    { kind: "pin", presence: "none", glyph: "cafe", theme: "light" },
    { kind: "pin", presence: "social_only", glyph: "other", theme: "dark" },
    { kind: "dot", theme: "dark" },
    { kind: "cluster", leads: true, theme: "light" },
    { kind: "cluster", leads: false, theme: "dark" },
    { kind: "badge", stage: "won", theme: "light" },
  ];

  it("reads back every id it makes", () => {
    for (const spec of specs) expect(parseIconId(iconId(spec))).toEqual(spec);
  });

  it("ignores the basemap's own sprite images and malformed ids", () => {
    for (const id of [
      "road_2",
      "sl:pin:none:plumber",
      "sl:pin:has_site:plumber:light",
      "sl:dot:sepia",
      "sl:badge:new:light",
      "sl:pin:none:nope:light",
      "xx:dot:light",
    ])
      expect(parseIconId(id)).toBeNull();
  });
});

describe("CATEGORY_GLYPHS", () => {
  it("has a glyph for every category the API can return", () => {
    // Vitest runs from apps/web.
    const source = readFileSync(join(process.cwd(), "../api/src/siteless/categories.py"), "utf8");
    const categories = [...source.matchAll(/\(\s*"([a-z_]+)",\s*\(/g)].map((match) => match[1]);
    expect(categories.length).toBeGreaterThan(20);
    for (const category of [...categories, "other"]) expect(glyphKey(category)).toBe(category);
    expect(Object.keys(CATEGORY_GLYPHS).sort()).toEqual([...categories, "other"].sort());
  });
});
