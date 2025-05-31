"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, type ReactNode } from "react";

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
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus();
            }
            if (onClosed) window.setTimeout(onClosed, 0);
          }}
          className={`fixed top-[16vh] left-1/2 z-50 w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-3 border border-line-strong bg-bg shadow-menu outline-none ${className}`}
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
