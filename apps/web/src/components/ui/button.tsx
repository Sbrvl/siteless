import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx, focusRing } from "./class-names";

export type ButtonVariant = "primary" | "secondary" | "quiet";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary: one filled blue action per view; secondary: hairline with blue text; quiet: grey text. */
  variant?: ButtonVariant;
  size?: "sm" | "md";
  icon?: LucideIcon;
  /** Disables the button and shows a spinner in place of the icon while the action runs. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

const VARIANTS: Record<ButtonVariant, string> = {
  // A loading button is disabled but keeps its colours, so it reads as working, not unavailable.
  primary:
    "bg-action text-on-action hover:bg-action-hover disabled:bg-surface-4 disabled:text-fg-disabled aria-busy:bg-action! aria-busy:text-on-action!",
  secondary:
    "border border-border-control bg-surface text-action hover:bg-action-soft disabled:bg-surface disabled:text-fg-disabled aria-busy:text-action!",
  quiet: "text-fg-2 hover:bg-surface-3 hover:text-fg disabled:bg-transparent disabled:text-fg-disabled",
};

const SIZES = {
  sm: "h-8 gap-1.5 px-3 text-sm [&_svg]:size-4",
  md: "h-9 gap-2 px-4 text-base [&_svg]:size-[18px]",
};

/** The button look for a link (a tel: or a maps link), so links and buttons sit side by side. */
export const buttonClasses = (variant: ButtonVariant = "secondary", size: "sm" | "md" = "md") =>
  cx(
    "inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap select-none no-underline",
    "transition-colors duration-(--duration-fast) ease-out",
    focusRing,
    VARIANTS[variant],
    SIZES[size],
  );

/** Pill-shaped like a maps app. There is no red button: red means a lead, never an action. */
export function Button({
  variant = "secondary",
  size = "md",
  icon: Icon,
  loading = false,
  className,
  type = "button",
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap select-none",
        "transition-colors duration-(--duration-fast) ease-out disabled:cursor-not-allowed aria-busy:cursor-wait",
        focusRing,
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <LoaderCircle aria-hidden="true" className="animate-spin" />
      ) : (
        Icon && <Icon aria-hidden="true" />
      )}
      {children}
    </button>
  );
}
