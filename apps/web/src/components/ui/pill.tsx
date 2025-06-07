import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx, focusRing } from "./class-names";

type PillProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  icon?: LucideIcon;
  /** Set for a filter toggle; leave undefined for a plain pill such as a menu trigger. */
  pressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  /** Adds a chevron: the pill opens a menu. */
  menu?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

/** A filter pill in the results panel. On, it turns action-blue and its icon becomes a check. */
export function Pill({
  icon: Icon,
  pressed,
  onPressedChange,
  menu,
  className,
  onClick,
  children,
  type = "button",
  ...props
}: PillProps) {
  const LeadIcon = pressed ? Check : Icon;
  return (
    <button
      type={type}
      aria-pressed={pressed}
      onClick={(event) => {
        onClick?.(event);
        if (pressed !== undefined) onPressedChange?.(!pressed);
      }}
      className={cx(
        "inline-flex h-(--pill-height) shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium whitespace-nowrap",
        "transition-colors duration-(--duration-fast) ease-out [&_svg]:size-4",
        pressed
          ? "border-transparent bg-action-soft text-action-strong hover:bg-action-soft-hover"
          : "border-border-control bg-surface text-fg-2 hover:bg-surface-2 hover:text-fg",
        focusRing,
        className,
      )}
      {...props}
    >
      {LeadIcon && <LeadIcon aria-hidden="true" />}
      {children}
      {menu && <ChevronDown aria-hidden="true" className="-mr-1" />}
    </button>
  );
}
