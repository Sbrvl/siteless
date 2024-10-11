import type { IconNode } from "lucide";
import type { Map as MapLibre } from "maplibre-gl";
import { CATEGORY_GLYPHS } from "./glyphs";
import { parseIconId, type IconSpec } from "./icons";
import { PALETTE } from "./palette";

// The pin is a 27 x 38 teardrop; its head's centre is where the glyph sits.
const PIN_PATH = "M13.5 0C6 0 0 6 0 13.4 0 23.5 13.5 38 13.5 38S27 23.5 27 13.4C27 6 21 0 13.5 0z";
const PIN = { width: 27, height: 38, headY: 13.4 };
// Room around each image for the stroke and the soft shadow.
const PAD = 2;

const num = (value: string | number | undefined) => Number(value ?? 0);

/** Strokes a Lucide icon (a 24-unit grid of outline shapes) at `size` px with its top-left at x, y. */
function strokeGlyph(ctx: CanvasRenderingContext2D, node: IconNode, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.lineWidth = 2.25;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [tag, a] of node) {
    const path = new Path2D();
    if (tag === "path") path.addPath(new Path2D(String(a.d)));
    else if (tag === "circle") path.arc(num(a.cx), num(a.cy), num(a.r), 0, 2 * Math.PI);
    else if (tag === "ellipse") path.ellipse(num(a.cx), num(a.cy), num(a.rx), num(a.ry), 0, 0, 2 * Math.PI);
    else if (tag === "rect") path.roundRect(num(a.x), num(a.y), num(a.width), num(a.height), num(a.rx));
    else if (tag === "line") {
      path.moveTo(num(a.x1), num(a.y1));
      path.lineTo(num(a.x2), num(a.y2));
    } else if (tag === "polyline") {
      const points = String(a.points)
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      for (let i = 0; i < points.length; i += 2)
        (i === 0 ? path.moveTo : path.lineTo).call(path, points[i], points[i + 1]);
    }
    ctx.stroke(path);
  }
  ctx.restore();
}

function softShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;
}

function disc(ctx: CanvasRenderingContext2D, r: number, fill: string, stroke: string, width: number) {
  ctx.beginPath();
  ctx.arc(PAD + r, PAD + r, r, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

type Drawing = { width: number; height: number; draw: (ctx: CanvasRenderingContext2D) => void };

function drawing(spec: IconSpec): Drawing {
  const ink = PALETTE[spec.theme];
  switch (spec.kind) {
    case "pin": {
      const outlined = spec.presence === "social_only";
      return {
        width: PIN.width + 2 * PAD,
        height: PIN.height + PAD,
        draw: (ctx) => {
          ctx.translate(PAD, PAD / 2);
          softShadow(ctx);
          const body = new Path2D(PIN_PATH);
          ctx.fillStyle = outlined ? ink.surface : ink.lead;
          ctx.fill(body);
          ctx.shadowColor = "transparent";
          ctx.lineWidth = outlined ? 2 : 1.5;
          ctx.strokeStyle = outlined ? ink.lead : ink.surface;
          ctx.stroke(body);
          ctx.strokeStyle = outlined ? ink.lead : ink.surface;
          strokeGlyph(ctx, CATEGORY_GLYPHS[spec.glyph], PIN.width / 2 - 7, PIN.headY - 7, 14);
        },
      };
    }
    case "dot":
      return {
        width: 9 + 2 * PAD,
        height: 9 + 2 * PAD,
        draw: (ctx) => disc(ctx, 4.5, ink.neutral, ink.surface, 1.5),
      };
    case "cluster":
      return {
        width: 36 + 2 * PAD,
        height: 36 + 2 * PAD,
        draw: (ctx) => {
          softShadow(ctx);
          disc(ctx, 18, ink.surface, spec.leads ? ink.lead : ink.neutral, 2);
        },
      };
    case "badge":
      return {
        // A plain dot reads at a glance where a 10 px glyph is a smudge.
        width: 12 + 2 * PAD,
        height: 12 + 2 * PAD,
        draw: (ctx) => {
          softShadow(ctx);
          disc(ctx, 6, ink.ink, ink.surface, 2);
        },
      };
  }
}

/** Draws one image at the screen's pixel ratio, so pins stay crisp on high-density displays. */
export function drawIcon(spec: IconSpec, pixelRatio: number): ImageData {
  const { width, height, draw } = drawing(spec);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * pixelRatio);
  canvas.height = Math.ceil(height * pixelRatio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw map pins: 2D canvas is unavailable.");
  ctx.scale(pixelRatio, pixelRatio);
  draw(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** The part of a MapLibre map the icon provider touches, so tests can pass a fake. */
export type IconHost = Pick<
  MapLibre,
  "setMissingStyleImageResolver" | "hasImage" | "addImage" | "removeImage" | "listImages"
>;

const screenRatio = () => Math.min(3, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));

/**
 * Draws our images the first time a layer asks for one, and again after a basemap change drops
 * them. When the window moves to a screen of another pixel density, every one of ours is redrawn
 * for it. Must be set before the map loads its style; returns a function that stops watching.
 */
export function provideIcons(map: IconHost, draw: typeof drawIcon = drawIcon): () => void {
  let ratio = screenRatio();
  const add = (id: string) => {
    const spec = parseIconId(id);
    if (spec) map.addImage(id, draw(spec, ratio), { pixelRatio: ratio });
  };
  map.setMissingStyleImageResolver((id) => {
    if (!map.hasImage(id)) add(id);
  });

  let query: MediaQueryList | null = null;
  const watch = () => {
    query?.removeEventListener("change", redraw);
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", redraw);
  };
  function redraw() {
    ratio = screenRatio();
    for (const id of map.listImages().filter((image) => parseIconId(image))) {
      map.removeImage(id);
      add(id);
    }
    watch();
  }
  watch();
  return () => {
    query?.removeEventListener("change", redraw);
    map.setMissingStyleImageResolver(null);
  };
}
