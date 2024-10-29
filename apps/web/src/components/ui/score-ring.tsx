import { cx } from "./class-names";

const SIZES = { sm: { box: 36, stroke: 3.5, text: "text-xs" }, md: { box: 64, stroke: 6, text: "text-xl" } };

/** The visible share of the ring for a 0–100 score, as an SVG dash array. */
export function ringDash(score: number, circumference: number): string {
  const share = Math.min(100, Math.max(0, score)) / 100;
  return `${(share * circumference).toFixed(2)} ${circumference.toFixed(2)}`;
}

type ScoreRingProps = { score: number; size?: keyof typeof SIZES; className?: string };

/** The lead score as a neutral ring: ink on a grey track. The number is the point, not the colour. */
export function ScoreRing({ score, size = "md", className }: ScoreRingProps) {
  const { box, stroke, text } = SIZES[size];
  const radius = (box - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = Math.round(Math.min(100, Math.max(0, score)));
  return (
    <span
      role="img"
      aria-label={`Lead score ${value} out of 100`}
      className={cx("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: box, height: box }}
    >
      <svg aria-hidden="true" width={box} height={box} className="absolute inset-0 -rotate-90">
        <circle
          cx={box / 2}
          cy={box / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-surface-4"
        />
        <circle
          cx={box / 2}
          cy={box / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={ringDash(value, circumference)}
          className="stroke-fg"
        />
      </svg>
      <span aria-hidden="true" className={cx("font-bold text-fg tabular-nums", text)}>
        {value}
      </span>
    </span>
  );
}
