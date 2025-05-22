import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" };

const VARIANTS = {
  primary: "bg-accent text-accent-fg shadow-xs hover:opacity-90",
  secondary: "bg-surface text-text border border-border-control hover:bg-surface-hover",
  ghost: "text-muted hover:bg-surface-hover hover:text-text",
};

export function Button({ variant = "secondary", className = "", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex h-8 items-center justify-center gap-2 rounded-md px-3 font-medium transition-colors duration-(--dur-fast) ease-out disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
