import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PALETTE } from "./palette";

const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255] as const;
};
/** How colourful a colour is: the spread between its strongest and weakest channel. */
const chroma = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex));

describe("PALETTE", () => {
  it("matches the --lead and --action tokens in tokens.css, so map and app share one red and one blue", () => {
    // Vitest runs from apps/web.
    const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
    const [light, dark] = css.split(/^\.dark \{/m);
    for (const [block, theme] of [
      [light, "light"],
      [dark, "dark"],
    ] as const) {
      expect(block).toContain(`--lead: ${PALETTE[theme].lead};`);
      expect(block).toContain(`--action: ${PALETTE[theme].action};`);
    }
    expect(css).not.toMatch(/--accent/);
    // tokens.css is the one source: globals.css must not define these colours again.
    const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(globals).not.toMatch(/--(lead|action|star):/);
  });

  for (const theme of ["light", "dark"] as const) {
    const { lead, basemap } = PALETTE[theme];

    it(`keeps every ${theme} basemap colour far calmer than the pins`, () => {
      for (const colour of [
        basemap.water,
        basemap.green,
        basemap.motorway,
        basemap.motorwayCasing,
        basemap.road,
      ])
        expect(chroma(colour), colour).toBeLessThan(chroma(lead) * 0.3);
    });

    it(`still draws ${theme} water blue and parks green`, () => {
      const [r, , b] = rgb(basemap.water);
      expect(b - r).toBeGreaterThan(10);
      const [gr, gg, gb] = rgb(basemap.green);
      expect(gg).toBeGreaterThan(gr);
      expect(gg).toBeGreaterThan(gb);
    });
  }
});
