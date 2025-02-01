import { X } from "lucide-react";
import { cx, focusRingOnInk } from "./class-names";

type ToastProps = {
  message: string;
  /** Usually Undo: the toast is how a one-click change is taken back. */
  action?: { label: string; onAction: () => void };
  onDismiss: () => void;
};

/**
 * The ink snackbar. Its action is the one blue-on-ink control; the caller renders it inside a
 * polite live region so the message is announced.
 */
export function Toast({ message, action, onDismiss }: ToastProps) {
  return (
    <div className="flex min-h-12 max-w-[min(560px,calc(100vw-24px))] animate-rise items-center gap-2 rounded-md bg-ink py-1.5 pr-1.5 pl-4 text-base text-on-ink shadow-3">
      <span className="min-w-0 flex-1 py-1.5">{message}</span>
      {action && (
        <button
          type="button"
          onClick={action.onAction}
          className={cx(
            "h-9 shrink-0 rounded-full px-3 text-sm font-semibold text-action-on-ink hover:bg-on-ink/10",
            focusRingOnInk,
          )}
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className={cx(
          "grid size-9 shrink-0 place-items-center rounded-full text-on-ink/80 hover:bg-on-ink/10",
          focusRingOnInk,
        )}
      >
        <X aria-hidden="true" className="size-[18px]" />
      </button>
    </div>
  );
}
