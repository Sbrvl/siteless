import { afterEach, describe, expect, it, vi } from "vitest";
import { provideIcons, type IconHost } from "./draw-icons";

type Resolver = (id: string) => void;

function fakeMap(images: string[] = []) {
  let resolver: Resolver | null = null;
  const added: { id: string; pixelRatio?: number }[] = [];
  const map = {
    setMissingStyleImageResolver: (next: Resolver | null) => {
      resolver = next;
      return map;
    },
    hasImage: (id: string) => images.includes(id),
    addImage: (id: string, _image: unknown, options?: { pixelRatio?: number }) => {
      added.push({ id, pixelRatio: options?.pixelRatio });
      images.push(id);
      return map;
    },
    removeImage: (id: string) => {
      images.splice(images.indexOf(id), 1);
    },
    listImages: () => [...images],
  };
  return {
    map: map as unknown as IconHost,
    added,
    ask: (id: string) => resolver?.(id),
    resolver: () => resolver,
  };
}

/** A matchMedia whose current query can be told the screen changed. */
function fakeScreen(ratio: number) {
  let listener: (() => void) | null = null;
  vi.stubGlobal("devicePixelRatio", ratio);
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: (_: string, next: () => void) => (listener = next),
    removeEventListener: () => (listener = null),
  }));
  return {
    moveTo(next: number) {
      vi.stubGlobal("devicePixelRatio", next);
      listener?.();
    },
    watching: () => listener !== null,
  };
}

const draw = vi.fn(() => ({}) as ImageData);
afterEach(() => {
  vi.unstubAllGlobals();
  draw.mockClear();
});

describe("provideIcons", () => {
  it("draws one of our images at the screen's pixel ratio when a layer asks for it", () => {
    fakeScreen(2);
    const { map, added, ask } = fakeMap();
    provideIcons(map, draw);
    ask("sl:dot:light");
    expect(added).toEqual([{ id: "sl:dot:light", pixelRatio: 2 }]);
  });

  it("leaves the basemap's own images alone", () => {
    fakeScreen(1);
    const { map, added, ask } = fakeMap();
    provideIcons(map, draw);
    ask("road_2");
    expect(added).toEqual([]);
  });

  it("redraws only our images when the window moves to a denser screen", () => {
    const screen = fakeScreen(1);
    const { map, added } = fakeMap(["sl:dot:light", "road_2", "sl:badge:dark"]);
    provideIcons(map, draw);
    screen.moveTo(2);
    expect(added).toEqual([
      { id: "sl:dot:light", pixelRatio: 2 },
      { id: "sl:badge:dark", pixelRatio: 2 },
    ]);
    expect(map.listImages()).toContain("road_2");
  });

  it("stops watching and resolving when removed", () => {
    const screen = fakeScreen(1);
    const { map, resolver } = fakeMap();
    const stop = provideIcons(map, draw);
    stop();
    expect(resolver()).toBeNull();
    expect(screen.watching()).toBe(false);
  });
});
