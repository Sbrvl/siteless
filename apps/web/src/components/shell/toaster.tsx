"use client";

import { useEffect, useRef, type FocusEvent } from "react";
import { dismissToast, pauseToast, resumeToast, useToast } from "@/lib/toast";
import { Toast } from "@/components/ui/toast";

const leaves = (event: FocusEvent<HTMLElement>) => !event.currentTarget.contains(event.relatedTarget);

/**
 * The live region for the one toast on screen, bottom centre over the map. The countdown pauses
 * while the pointer or focus is on the toast, and focus goes back to where it came from when the
 * toast closes under it.
 */
export function Toaster() {
  const toast = useToast();
  const hold = useRef({ hovered: false, focused: false });
  const returnTo = useRef<HTMLElement | null>(null);

  const update = (change: Partial<typeof hold.current>) => {
    hold.current = { ...hold.current, ...change };
    if (hold.current.hovered || hold.current.focused) pauseToast();
    else resumeToast();
  };

  useEffect(() => {
    if (toast) return;
    hold.current = { hovered: false, focused: false };
    const target = returnTo.current;
    returnTo.current = null;
    if (target?.isConnected && document.activeElement === document.body) target.focus();
  }, [toast]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-6 z-(--z-toast) flex justify-center *:pointer-events-auto"
      onPointerEnter={() => update({ hovered: true })}
      onPointerLeave={() => update({ hovered: false })}
      onFocus={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          event.relatedTarget instanceof HTMLElement
        ) {
          returnTo.current = event.relatedTarget;
        }
        update({ focused: true });
      }}
      onBlur={(event) => {
        if (leaves(event)) update({ focused: false });
      }}
    >
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          onDismiss={dismissToast}
          action={
            toast.action && {
              label: toast.action.label,
              onAction: () => {
                dismissToast();
                toast.action?.run();
              },
            }
          }
        />
      )}
    </div>
  );
}
