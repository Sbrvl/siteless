"use client";

import { dismissToast, useToast } from "@/lib/toast";
import { Toast } from "@/components/ui/toast";

/** The live region for the one toast on screen, bottom centre over the map. */
export function Toaster() {
  const toast = useToast();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-6 z-(--z-toast) flex justify-center *:pointer-events-auto"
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
