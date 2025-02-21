import { Star, StarHalf } from "lucide-react";
import { cx } from "./class-names";

export type StarFill = "full" | "half" | "empty";

/** Five fills for a 0–5 rating, rounded to the nearest half star. */
export function starFills(rating: number): StarFill[] {
  const halves = Math.round(Math.min(5, Math.max(0, rating)) * 2);
  return Array.from({ length: 5 }, (_, index) => {
    const left = halves - index * 2;
    return left >= 2 ? "full" : left === 1 ? "half" : "empty";
  });
}

const count = new Intl.NumberFormat("en");

type StarsProps = { rating: number | null; reviews?: number | null; className?: string };

/**
 * The maps rating line: "4.6 ★★★★★ (128)". Stars are the one colour outside red and blue (D19),
 * since a grey star does not read as a rating. Screen readers get one sentence.
 */
export function Stars({ rating, reviews, className }: StarsProps) {
  if (rating === null) return <span className={cx("text-sm text-fg-3", className)}>No rating</span>;
  const reviewText =
    reviews == null ? "" : `, ${count.format(reviews)} ${reviews === 1 ? "review" : "reviews"}`;
  return (
    <span
      role="img"
      aria-label={`Rated ${rating.toFixed(1)} out of 5${reviewText}`}
      className={cx("inline-flex items-center gap-1 text-sm text-fg-2", className)}
    >
      <span aria-hidden="true">{rating.toFixed(1)}</span>
      <span aria-hidden="true" className="inline-flex">
        {starFills(rating).map((fill, index) => (
          <span key={index} data-fill={fill} className="relative size-3.5">
            <Star className="absolute inset-0 size-3.5 fill-star-empty text-star-empty" strokeWidth={0} />
            {fill === "full" && (
              <Star className="absolute inset-0 size-3.5 fill-star text-star" strokeWidth={0} />
            )}
            {fill === "half" && (
              <StarHalf className="absolute inset-0 size-3.5 fill-star text-star" strokeWidth={0} />
            )}
          </span>
        ))}
      </span>
      {reviews != null && <span aria-hidden="true">({count.format(reviews)})</span>}
    </span>
  );
}
