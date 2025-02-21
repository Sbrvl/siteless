import { Kbd } from "@/components/ui/kbd";
import { PresenceLabel } from "@/components/ui/presence-label";
import { ScoreRing } from "@/components/ui/score-ring";
import { Stars } from "@/components/ui/stars";
import { STAGES, StatusTag } from "@/components/ui/status-tag";
import { GallerySection, Specimen } from "./specimen";

export function DataSection() {
  return (
    <GallerySection
      id="data"
      title="Place data"
      description="How a place reads at a glance: its rating, its web presence, its stage and its score. Only a missing website is red."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Specimen label="PresenceLabel" note="none · social only · has a website" className="gap-6">
          <PresenceLabel presence="none" />
          <PresenceLabel presence="social_only" />
          <PresenceLabel presence="has_site" />
        </Specimen>
        <Specimen label="StatusTag" note="neutral; word and glyph, no colour">
          {STAGES.map((stage) => (
            <StatusTag key={stage.value} stage={stage.value} />
          ))}
        </Specimen>
        <Specimen
          label="Stars"
          note="nearest half star; one sentence for screen readers"
          stack
          className="gap-2"
        >
          <Stars rating={4.7} reviews={128} />
          <Stars rating={4.3} reviews={57} />
          <Stars rating={3.0} reviews={1} />
          <Stars rating={null} />
        </Specimen>
        <Specimen label="ScoreRing" note="ink on a grey track" className="gap-6">
          <ScoreRing score={92} />
          <ScoreRing score={64} />
          <ScoreRing score={31} />
          <ScoreRing score={78} size="sm" />
        </Specimen>
      </div>
      <Specimen label="Kbd" note="key caps take the text colour around them">
        <Kbd>/</Kbd>
        <Kbd>⌘K</Kbd>
        <Kbd>j</Kbd>
        <Kbd>k</Kbd>
        <Kbd>g m</Kbd>
        <span className="inline-flex h-8 items-center gap-2 rounded-full bg-action px-3 text-sm font-medium text-on-action">
          Start search <Kbd>⌘↵</Kbd>
        </span>
      </Specimen>
    </GallerySection>
  );
}
