"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { cx } from "./class-names";
import { IconButton } from "./icon-button";
import { useReturnFocus } from "./return-focus";

type DrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  side?: "left" | "right";
  children: ReactNode;
};

/** A modal side drawer (runs history): focus trap, Esc, scroll lock, and focus back to the opener. */
export function Drawer({ open, onOpenChange, title, description, side = "right", children }: DrawerProps) {
  const returnFocus = useReturnFocus();
  const content = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-(--z-overlay) bg-scrim data-[state=open]:animate-[ds-fade_var(--duration-base)_ease-out]" />
        <Dialog.Content
          ref={content}
          onOpenAutoFocus={(event) => {
            returnFocus.onOpenAutoFocus();
            // Focus the drawer itself, not its Close button, so no tooltip flashes open with it.
            event.preventDefault();
            content.current?.focus();
          }}
          onCloseAutoFocus={returnFocus.onCloseAutoFocus}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cx(
            "fixed inset-y-0 z-(--z-modal) flex w-[min(400px,100vw)] flex-col bg-surface shadow-3 outline-none",
            side === "right"
              ? "right-0 data-[state=open]:animate-[ds-slide-left_var(--duration-slow)_var(--ease-standard)]"
              : "left-0 data-[state=open]:animate-[ds-slide-right_var(--duration-slow)_var(--ease-standard)]",
          )}
        >
          <header className="flex items-start gap-2 border-b border-border py-3 pr-3 pl-6">
            <div className="min-w-0 flex-1 py-1.5">
              <Dialog.Title className="text-xl font-semibold text-fg">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-0.5 text-sm text-fg-3">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <IconButton label="Close" icon={X} />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
