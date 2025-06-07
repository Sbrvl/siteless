import { describe, expect, it } from "vitest";
import { appKey } from "./app-keys";

const press = (key: string, mods: Partial<KeyboardEventInit> = {}) =>
  new KeyboardEvent("keydown", { key, ...mods });

describe("appKey", () => {
  it("reads the global keys", () => {
    expect(appKey(press("k", { metaKey: true }), true)).toBe("palette");
    expect(appKey(press("/"), true)).toBe("search");
    expect(appKey(press("?"), true)).toBe("shortcuts");
  });

  it("drops / and ? when single-key shortcuts are off, and keeps ⌘K (WCAG 2.1.4)", () => {
    expect(appKey(press("/"), false)).toBeNull();
    expect(appKey(press("?"), false)).toBeNull();
    expect(appKey(press("k", { ctrlKey: true }), false)).toBe("palette");
  });
});
