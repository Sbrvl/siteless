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
 * Radix dialog dressed in the design tokens: focus trap, Esc and scroll lock come from Radix.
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
          className={`fixed top-[20vh] left-1/2 z-50 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-lg bg-surface shadow-lg outline-none ${className}`}
        >
          <Dialog.Title
            className={hideTitle ? "sr-only" : "border-b border-border px-5 py-3 text-h2 font-semibold"}
          >
            {title}
          </Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
