"use client";

import { Bookmark, CalendarClock, KanbanSquare, Settings, Table2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useDueNow } from "@/components/followups/due-strip";
import { LogoMark } from "@/components/shell/search-card";
import { WorkspaceSwitch } from "@/components/shell/workspace-switch";
import { cx, focusRing } from "@/components/ui/class-names";
import { useCrmLeads } from "@/lib/api/crm";
import { isPlainKey } from "@/lib/keyboard";
import { usePrefs } from "@/lib/prefs";
import { CRM } from "@/lib/routes";
import { keyAction } from "@/lib/shortcut-keys";

/** `g m`, `g c`, `g p`, `g l` and `g f` in the CRM; Find handles its own with the rest of its keys. */
function useGoKeys() {
  const router = useRouter();
  const { singleKeys } = usePrefs();
  const afterG = useRef(false);
  useEffect(() => {
    if (!singleKeys) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isPlainKey(event)) return;
      const next = keyAction(event.key, afterG.current);
      afterG.current = next.afterG;
      if (next.action?.type === "go") {
        event.preventDefault();
        router.push(next.action.to);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, singleKeys]);
}

type NavItem = { href: string; label: string; icon: LucideIcon; keys: string; count?: number; due?: boolean };

function NavLink({ item, current, compact }: { item: NavItem; current: boolean; compact?: boolean }) {
  const { href, label, icon: Icon, keys, count, due } = item;
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      aria-keyshortcuts={keys}
      className={cx(
        "flex shrink-0 items-center gap-2.5 rounded-md text-sm font-medium no-underline [&_svg]:size-4",
        compact ? "h-9 px-3" : "h-8 px-2.5",
        current ? "bg-surface-3 text-fg" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
        focusRing,
        "focus-visible:-outline-offset-2",
      )}
    >
      <Icon aria-hidden="true" className={current ? "text-fg" : "text-fg-3"} />
      {label}
      {count !== undefined && count > 0 && (
        <span
          className={cx(
            "ml-auto min-w-5 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums",
            due ? "bg-action-soft text-action-strong" : "text-fg-3",
            compact && "ml-0",
          )}
        >
          {count}
          {due && <span className="sr-only"> due</span>}
        </span>
      )}
    </Link>
  );
}

/**
 * The CRM's own layout: a sidebar with its pages beside the content, no map (D26). On a phone the
 * sidebar folds into a top bar with the pages in a row.
 */
export function CrmShell({ children }: { children: ReactNode }) {
  useGoKeys();
  const pathname = usePathname();
  const leads = useCrmLeads().data?.length;
  const due = useDueNow().count;
  const items: NavItem[] = [
    { href: CRM.leads, label: "Leads", icon: Table2, keys: "g+c", count: leads },
    { href: CRM.pipeline, label: "Pipeline", icon: KanbanSquare, keys: "g+p" },
    { href: CRM.lists, label: "Lists", icon: Bookmark, keys: "g+l" },
    { href: CRM.followUps, label: "Follow-ups", icon: CalendarClock, keys: "g+f", count: due, due: true },
  ];
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const logo = (
    <Link
      href="/"
      className={cx(
        "flex items-center gap-1.5 rounded-sm text-[15px] font-bold tracking-tight text-fg no-underline",
        focusRing,
      )}
    >
      <LogoMark />
      <span>siteless</span>
    </Link>
  );
  const settings = (
    <Link
      href="/settings"
      aria-label="Settings"
      className={cx(
        "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-fg-2 no-underline hover:bg-surface-2 hover:text-fg [&_svg]:size-4",
        focusRing,
      )}
    >
      <Settings aria-hidden="true" className="text-fg-3" />
      <span className="max-md:sr-only">Settings</span>
    </Link>
  );

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] bg-bg md:grid-cols-[224px_minmax(0,1fr)] md:grid-rows-1">
      <header className="flex flex-col border-b border-border bg-surface md:border-r md:border-b-0">
        <div className="flex items-center gap-3 px-3 pt-3 pb-2 md:flex-col md:items-start md:px-4 md:pt-4 md:pb-3">
          {logo}
          <div className="ml-auto md:ml-0">
            <WorkspaceSwitch />
          </div>
          <div className="md:hidden">{settings}</div>
        </div>
        <nav aria-label="CRM" className="min-h-0 flex-1">
          <ul className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:gap-0.5 md:px-3 md:pt-2">
            {items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} current={isCurrent(item.href)} />
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden border-t border-border p-3 md:block">{settings}</div>
      </header>
      <main id="main" tabIndex={-1} className="relative min-h-0 overflow-hidden outline-none">
        {children}
      </main>
    </div>
  );
}
