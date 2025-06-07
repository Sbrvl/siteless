"use client";

import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./class-names";
import { Kbd } from "./kbd";

/** Radix dropdown menu (typeahead, arrow keys, focus return) with the maps surface look. */
export const Menu = MenuPrimitive.Root;
export const MenuTrigger = MenuPrimitive.Trigger;
export const MenuRadioGroup = MenuPrimitive.RadioGroup;

const ITEM = cx(
  "relative flex h-9 cursor-default items-center gap-3 px-4 text-base text-fg outline-none select-none",
  "data-highlighted:bg-surface-3 data-disabled:text-fg-disabled [&_svg]:size-[18px] [&_svg]:text-fg-2",
);

export function MenuContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cx(
          "z-(--z-popover) min-w-52 animate-enter rounded-lg bg-surface py-2 shadow-3 outline-none",
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

type MenuItemProps = ComponentProps<typeof MenuPrimitive.Item> & { icon?: LucideIcon; shortcut?: string };

export function MenuItem({ icon: Icon, shortcut, className, children, ...props }: MenuItemProps) {
  return (
    <MenuPrimitive.Item className={cx(ITEM, className)} {...props}>
      {Icon && <Icon aria-hidden="true" />}
      <span className="flex-1 truncate">{children}</span>
      {shortcut && <Kbd className="text-fg-3">{shortcut}</Kbd>}
    </MenuPrimitive.Item>
  );
}

export function MenuRadioItem({
  className,
  children,
  ...props
}: ComponentProps<typeof MenuPrimitive.RadioItem>) {
  return (
    <MenuPrimitive.RadioItem className={cx(ITEM, "pl-11", className)} {...props}>
      <MenuPrimitive.ItemIndicator className="absolute left-4 inline-flex">
        <Check aria-hidden="true" className="text-action!" />
      </MenuPrimitive.ItemIndicator>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export function MenuSeparator() {
  return <MenuPrimitive.Separator className="my-2 h-px bg-border" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <MenuPrimitive.Label className="px-4 pt-1 pb-1.5 text-xs font-medium text-fg-3">
      {children}
    </MenuPrimitive.Label>
  );
}
