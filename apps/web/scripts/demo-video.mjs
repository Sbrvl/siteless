// Records the README demo against a running demo-mode stack (DEMO_MODE=true) on a fresh database:
// a search, its leads on the map, a lead's card, a drafted pitch, then the lead moved on the board.
// Usage: node scripts/demo-video.mjs <out-dir> ; BASE_URL defaults to http://localhost:3000.
// Playwright writes a .webm into <out-dir>; ffmpeg turns it into the README's files:
//   ffmpeg -i <webm> -c:v libx264 -pix_fmt yuv420p -crf 26 -preset slow -movflags +faststart -an docs/demo.mp4
//   ffmpeg -i <webm> -vf "fps=6,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" docs/demo.gif
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const [out = "demo-video"] = process.argv.slice(2);
const SIZE = { width: 1280, height: 800 };

// Video has no pointer, so a small dot follows the mouse to show where each click lands.
const POINTER = `
  addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.style.cssText = "position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;" +
      "border-radius:50%;background:rgba(32,33,36,.35);border:2px solid #fff;pointer-events:none;" +
      "box-shadow:0 1px 4px rgba(0,0,0,.3);left:-40px;top:-40px;transition:transform .12s";
    document.body.append(dot);
    addEventListener("mousemove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => { dot.style.transform = "scale(.7)"; }, true);
    addEventListener("mouseup", () => { dot.style.transform = ""; }, true);
  });
`;

const pause = (page, ms) => page.waitForTimeout(ms);

/** Moves the mouse to the middle of a locator in steps, so the pointer glides, then clicks. */
async function glideClick(page, locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("nothing to click on screen");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 14 });
  await pause(page, 250);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
const context = await browser.newContext({
  baseURL: BASE,
  viewport: SIZE,
  colorScheme: "light",
  recordVideo: { dir: out, size: SIZE },
});
await context.addInitScript(POINTER);
const page = await context.newPage();
await page.mouse.move(640, 400);

// 1. Search: a trade in a place, typed like a person would.
await page.goto("/");
await page.waitForLoadState("networkidle");
await pause(page, 1200);
const search = page.getByRole("searchbox", { name: "Search a trade in a place" });
await glideClick(page, search);
await search.pressSequentially("plumber in Montreal", { delay: 70 });
await pause(page, 500);
await search.press("Enter");

// 2. The plan: terms in English and French, towns drawn on the map, nothing spent yet.
const start = page.getByRole("button", { name: /^Start run · free/ });
await start.waitFor();
await page.locator(".maplibregl-map:not([aria-busy])").waitFor();
await pause(page, 2600);
await glideClick(page, start);

// 3. The run: leads stream onto the list and the map.
await page.waitForURL(/\?run=/);
await page
  .getByRole("progressbar", { name: "Search progress" })
  .waitFor({ state: "hidden", timeout: 60_000 });
const first = page.getByRole("list", { name: "Results" }).getByRole("listitem").first();
await first.waitFor();
await pause(page, 2400);

// 4. Open the best lead: why it is a lead, and how to reach it.
await glideClick(page, first.getByRole("heading").getByRole("button"));
await page.getByRole("tab", { name: "Overview" }).waitFor();
await pause(page, 2400);

// 5. Draft a pitch from the place's facts (a free template in demo mode).
await glideClick(page, page.getByRole("tab", { name: "Pitch" }));
const draft = page.getByRole("button", { name: "Draft pitch" });
const email = page.getByRole("article", { name: "Email" });
await draft.or(email).waitFor();
if (await draft.isVisible()) await glideClick(page, draft);
await email.waitFor();
await pause(page, 1200);
await page.mouse.move(200, 520, { steps: 10 });
await page.mouse.wheel(0, 260);
await pause(page, 2200);
const name = (await page.getByRole("heading", { level: 2 }).first().textContent())?.trim();
if (!name) throw new Error("The place card has no name heading to find the lead on the board by");

// 6. The pipeline: drag the lead from New to Contacted.
await glideClick(page, page.getByRole("radio", { name: "Pipeline" }));
await page.waitForURL(/\/pipeline/);
const card = page.getByRole("article", { name, exact: true });
await card.waitFor();
await pause(page, 1600);
const from = await card.boundingBox();
const to = await page.getByRole("region", { name: /^Contacted/ }).boundingBox();
if (!from || !to) throw new Error("the card and the Contacted column should be on screen");
await page.mouse.move(from.x + from.width / 2, from.y + 14, { steps: 12 });
await pause(page, 300);
await page.mouse.down();
await page.mouse.move(from.x + from.width / 2 + 20, from.y + 24, { steps: 4 });
await page.mouse.move(to.x + to.width / 2, to.y + 90, { steps: 30 });
await pause(page, 300);
await page.mouse.up();
await page
  .getByRole("region", { name: /^Contacted/ })
  .getByRole("link", { name, exact: true })
  .waitFor();
await pause(page, 2600);

await context.close();
await browser.close();
console.log(`recorded ${name} into ${out}`);
