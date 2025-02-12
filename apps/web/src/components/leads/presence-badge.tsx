import type { ComponentType } from "react";
import {
  AtIcon,
  CheckIcon,
  ContactedIcon,
  GlobeIcon,
  MeetingIcon,
  NewIcon,
  NoSiteIcon,
  SkippedIcon,
} from "@/components/ui/icons";
import type { PlaceStatus, Presence } from "@/lib/api/client";

type Look = { label: string; Icon: ComponentType; tone: string };

export const PRESENCE: Record<Presence, Look> = {
  none: { label: "No website", Icon: NoSiteIcon, tone: "none" },
  social_only: { label: "Social only", Icon: AtIcon, tone: "social" },
  has_site: { label: "Has website", Icon: GlobeIcon, tone: "site" },
};

/** Web presence as an icon and a word, never colour alone; only the no-website icon takes the accent. */
export function PresenceBadge({ presence, source }: { presence: Presence; source?: string | null }) {
  const { label, Icon, tone } = PRESENCE[presence];
  return (
    <span className={`presence ${tone}`}>
      <Icon />
      {source ? `${label}: ${source}` : label}
    </span>
  );
}

/** The 0-100 score as a number only; 70 and up is set heavier, under 40 recedes. */
export function Score({ score }: { score: number }) {
  const tone = score >= 70 ? "hi" : score < 40 ? "lo" : "";
  return (
    <span className={`score ${tone}`} title={`Lead score ${score} of 100`}>
      {score}
      <span className="sr-only"> of 100</span>
    </span>
  );
}

export const TRIAGE: Record<PlaceStatus, { label: string; Icon: ComponentType }> = {
  new: { label: "New", Icon: NewIcon },
  contacted: { label: "Contacted", Icon: ContactedIcon },
  meeting: { label: "Meeting", Icon: MeetingIcon },
  won: { label: "Won", Icon: CheckIcon },
  lost: { label: "Lost", Icon: SkippedIcon },
};

/** A lead's triage status as an icon and a word. */
export function TriageStatus({ status }: { status: PlaceStatus }) {
  const { label, Icon } = TRIAGE[status];
  return (
    <span className={`tstatus ${status}`}>
      <Icon />
      {label}
    </span>
  );
}
