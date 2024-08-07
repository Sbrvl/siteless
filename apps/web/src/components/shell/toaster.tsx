"use client";

import { dismissToast, useToast } from "@/lib/toast";
import { CloseIcon } from "@/components/ui/icons";

/** The ink toast; it sits beside the pane on desktop and above the sheet on mobile. */
export function Toaster() {
  const toast = useToast();
  return (
    <div role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className="toast">
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="linkbtn"
              onClick={() => {
                dismissToast();
                toast.action?.run();
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            className="btn btn-inv ghost btn-sm btn-icon"
            aria-label="Dismiss"
            onClick={dismissToast}
          >
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  );
}
