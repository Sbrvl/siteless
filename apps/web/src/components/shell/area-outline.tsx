import type { Shape } from "@/lib/shell-url";

const SIZE = 32;
const PAD = 4;

/**
 * A drawn shape's corners as an SVG path in a SIZE box, north up, scaled to fit and centred, with
 * longitude narrowed by latitude so a square on the ground stays square.
 */
export function outlinePath(shape: Shape): string {
  const squeeze = Math.cos((shape[0].lat * Math.PI) / 180);
  const points = shape.map(({ lat, lng }) => ({ x: lng * squeeze, y: -lat }));
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - left, Math.max(...ys) - top) || 1;
  const scale = (SIZE - 2 * PAD) / span;
  const offset = (extent: number) => PAD + (SIZE - 2 * PAD - extent * scale) / 2;
  const [dx, dy] = [offset(Math.max(...xs) - left), offset(Math.max(...ys) - top)];
  const at = ({ x, y }: { x: number; y: number }) =>
    `${(dx + (x - left) * scale).toFixed(1)} ${(dy + (y - top) * scale).toFixed(1)}`;
  return `M${points.map(at).join("L")}Z`;
}

/** A small outline of a run's area, dashed like the map's: the shape drawn, or a circle. */
export function AreaOutline({ shape }: { shape: Shape | null }) {
  return (
    <svg
      data-area-outline
      aria-hidden="true"
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="shrink-0 rounded-md bg-surface-3 text-fg-3"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeDasharray="2.5 2"
    >
      {shape ? (
        <path d={outlinePath(shape)} strokeLinejoin="round" />
      ) : (
        <circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - PAD} />
      )}
    </svg>
  );
}
