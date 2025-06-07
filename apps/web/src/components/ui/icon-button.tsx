import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx, focusRing } from "./class-names";
import { Tooltip } from "./tooltip";

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  /** The accessible name and the tooltip text. */
  label: string;
  icon: LucideIcon;
  /** quiet sits on a surface; floating is the white map control with the soft shadow. */
  variant?: "quiet" | "floating" | "action";
  size?: "sm" | "md";
  shortcut?: string;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  ref?: Ref<HTMLButtonElement>;
};

const VARIANTS = {
  quiet:
    "text-fg-2 hover:bg-surface-3 hover:text-fg aria-pressed:bg-action-soft aria-pressed:text-action-strong",
  floating:
    "bg-surface text-fg-2 shadow-2 hover:bg-surface-2 hover:text-fg aria-pressed:bg-action-soft aria-pressed:text-action-strong",
  action: "text-action hover:bg-action-soft",
};

const SIZES = { sm: "size-8 [&_svg]:size-[18px]", md: "size-10 [&_svg]:size-5" };

/** A round icon-only button. The label is required: it names the button and fills the tooltip. */
export function IconButton({
  label,
  icon: Icon,
  variant = "quiet",
  size = "md",
  shortcut,
  tooltipSide,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <Tooltip content={label} shortcut={shortcut} side={tooltipSide} repeatsName>
      <button
        type={type}
        aria-label={label}
        aria-keyshortcuts={shortcut}
        className={cx(
          "inline-grid shrink-0 place-items-center rounded-full transition-colors duration-(--duration-fast) ease-out",
          "disabled:cursor-not-allowed disabled:text-fg-disabled",
          focusRing,
          VARIANTS[variant],
          SIZES[size],
          className,
        )}
        {...props}
      >
        <Icon aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
