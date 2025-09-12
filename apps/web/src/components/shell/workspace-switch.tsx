"use client";

import { Map as MapIcon, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx, focusRing } from "@/components/ui/class-names";
import { CRM } from "@/lib/routes";

// The g m and g c sequences are listed in the palette and the shortcut sheet: aria-keyshortcuts
// has no syntax for a sequence, only for keys pressed together.
const WORKSPACES = [
  { href: "/", label: "Find", icon: MapIcon },
  { href: CRM.leads, label: "CRM", icon: Users },
] as const;

export const inCrm = (pathname: string) => pathname.startsWith("/crm");

/** Find (the map) or the CRM: two workspaces, two links, the current one marked (D26). */
export function WorkspaceSwitch({ floating = false }: { floating?: boolean }) {
  const crm = inCrm(usePathname());
  return (
    <nav
      aria-label="Workspace"
      className={cx(
        "pointer-events-auto inline-flex rounded-full p-[3px]",
        floating ? "bg-surface shadow-2" : "bg-surface-3",
      )}
    >
      {WORKSPACES.map(({ href, label, icon: Icon }) => {
        const current = (href === "/") !== crm;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cx(
              "inline-flex h-[30px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold no-underline",
              "transition-colors duration-(--duration-fast) ease-out [&_svg]:size-4",
              current
                ? cx("text-fg", floating ? "bg-action-soft text-action-strong" : "bg-surface shadow-1")
                : "text-fg-2 hover:text-fg",
              focusRing,
            )}
          >
            <Icon aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
