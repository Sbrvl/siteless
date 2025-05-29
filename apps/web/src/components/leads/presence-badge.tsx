import type { ComponentType, SVGProps } from "react";
import type { Presence } from "@/lib/api/client";
import { AtIcon, CheckCircleIcon, GlobeIcon } from "@/components/ui/icons";

type Look = { label: string; Icon: ComponentType<SVGProps<SVGSVGElement>>; className: string };

export const PRESENCE: Record<Presence, Look> = {
  none: { label: "No website", Icon: CheckCircleIcon, className: "text-success" },
  social_only: { label: "Social only", Icon: AtIcon, className: "text-warning" },
  has_site: { label: "Has website", Icon: GlobeIcon, className: "text-subtle" },
};

/** Web presence as an icon and a word, never colour alone. */
export function PresenceBadge({ presence }: { presence: Presence }) {
  const { label, Icon, className } = PRESENCE[presence];
  return (
    <span
      className={`inline-flex items-center gap-1 text-caption font-medium whitespace-nowrap ${className}`}
    >
      <Icon width={14} height={14} />
      {label}
    </span>
  );
}

/** 0-100 lead score; strong leads get the accent tint, weak ones recede. */
export function ScorePill({ score }: { score: number }) {
  const tone =
    score >= 70 ? "bg-accent-soft text-accent" : score >= 40 ? "bg-surface-active text-text" : "text-subtle";
  return (
    <span
      title={`Lead score ${score} of 100`}
      className={`inline-flex h-5 min-w-8 items-center justify-center rounded-full px-1.5 font-mono text-caption tabular-nums ${tone}`}
    >
      {score}
      <span className="sr-only"> of 100</span>
    </span>
  );
}
