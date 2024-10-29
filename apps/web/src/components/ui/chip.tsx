import type { LucideIcon } from "lucide-react";
import { cx, focusRing } from "./class-names";

type ChipProps = {
  icon: LucideIcon;
  children: string;
  /** The trade being searched right now. */
  pressed?: boolean;
  onClick?: () => void;
};

/** A trade chip floating over the map: one tap searches that trade in the visible area. */
export function Chip({ icon: Icon, children, pressed = false, onClick }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        "inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full pr-3.5 pl-2.5 text-sm font-medium whitespace-nowrap shadow-2",
        "transition-colors duration-(--duration-fast) ease-out [&_svg]:size-[18px]",
        pressed
          ? "bg-action-soft text-action-strong"
          : "bg-surface text-fg hover:bg-surface-2 [&_svg]:text-fg-2",
        focusRing,
      )}
    >
      <Icon aria-hidden="true" />
      {children}
    </button>
  );
}
