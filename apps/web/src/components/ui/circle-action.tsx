import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx, focusRing } from "./class-names";

type CircleActionProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "onClick"> & {
  label: string;
  icon: LucideIcon;
  /** The one filled circle of the row, usually Call. */
  primary?: boolean;
  /** Renders a link (tel:, a maps URL) instead of a button. */
  href?: string;
  /** Opens the link in a new tab; use for links that leave siteless. */
  external?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  /** For a menu trigger (Save opens the lists): the ref and props reach the button. */
  ref?: Ref<HTMLButtonElement>;
};

const ROOT = cx(
  "group inline-flex w-16 flex-col items-center gap-1.5 rounded-md py-1 text-xs font-medium text-action no-underline",
  "aria-disabled:pointer-events-none aria-disabled:text-fg-disabled disabled:text-fg-disabled",
  focusRing,
);

/** The labelled action circles of a place card: Call, Save, Directions, Copy, Open in Maps. */
export function CircleAction({
  label,
  icon: Icon,
  primary,
  href,
  external,
  onClick,
  disabled,
  ...props
}: CircleActionProps) {
  const circle = (
    <span
      aria-hidden="true"
      className={cx(
        "grid size-10 place-items-center rounded-full border transition-colors duration-(--duration-fast) ease-out [&_svg]:size-5",
        disabled
          ? "border-border bg-surface-3 text-fg-disabled"
          : primary
            ? "border-action bg-action text-on-action group-hover:bg-action-hover"
            : "border-border-control bg-surface group-hover:bg-action-soft",
      )}
    >
      <Icon />
    </span>
  );
  if (href && !disabled) {
    return (
      <a
        href={href}
        className={ROOT}
        onClick={onClick}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {circle}
        {label}
      </a>
    );
  }
  return (
    <button type="button" className={ROOT} onClick={onClick} disabled={disabled} {...props}>
      {circle}
      {label}
    </button>
  );
}
