"use client";

import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { useReturnFocus } from "./return-focus";

type ModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Hide the title visually when the content already explains itself, as in the command palette. */
  hideTitle?: boolean;
  className?: string;
  /** Runs after focus is back on the opener, so an action can move focus on purpose. */
  onClosed?: () => void;
  children: ReactNode;
};

/**
 * Radix dialog drawn like a menu: hairline border, 6 px radius, the menu shadow: focus trap, Esc and scroll lock come from Radix.
 * Focus returns to whatever opened it, since these dialogs open from shortcuts and have no Dialog.Trigger.
 */
export function Modal({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  className = "",
  onClosed,
  children,
}: ModalProps) {
  const returnFocus = useReturnFocus();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-(--z-overlay) bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={returnFocus.onOpenAutoFocus}
          onCloseAutoFocus={(event) => {
            returnFocus.onCloseAutoFocus(event);
            if (onClosed) window.setTimeout(onClosed, 0);
          }}
          className={`fixed top-[16vh] left-1/2 z-(--z-modal) w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-lg bg-surface shadow-3 outline-none ${className}`}
        >
          <Dialog.Title
            className={hideTitle ? "sr-only" : "border-b border-line px-4 py-3 text-4 font-semibold"}
          >
            {title}
          </Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
