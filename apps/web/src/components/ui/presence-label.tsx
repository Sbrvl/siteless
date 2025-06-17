import { AtSign, Globe, GlobeOff, type LucideIcon } from "lucide-react";
import { cx } from "./class-names";

/** The web presence verdict (D6), named as the API names it. */
export type Presence = "none" | "social_only" | "has_site";

const PRESENCE: Record<Presence, { text: string; icon: LucideIcon; tone: string }> = {
  none: { text: "No website", icon: GlobeOff, tone: "font-semibold text-lead" },
  social_only: { text: "Social page only", icon: AtSign, tone: "font-semibold text-fg-2" },
  has_site: { text: "Has a website", icon: Globe, tone: "font-medium text-fg-3" },
};

/** "No website" is the one red text in the interface: it is what makes a place a lead (D19). */
export function PresenceLabel({ presence, className }: { presence: Presence; className?: string }) {
  const { text, icon: Icon, tone } = PRESENCE[presence];
  return (
    <span
      data-presence={presence}
      className={cx("inline-flex shrink-0 items-center gap-1 text-sm whitespace-nowrap", tone, className)}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {text}
    </span>
  );
}
