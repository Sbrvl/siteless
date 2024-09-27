"use client";

import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Globe,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  Tag,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Panel, PanelSection } from "@/components/ui/card";
import { CircleAction } from "@/components/ui/circle-action";
import { DatePicker } from "@/components/ui/date-picker";
import { IconButton } from "@/components/ui/icon-button";
import { PresenceLabel } from "@/components/ui/presence-label";
import { ScoreRing } from "@/components/ui/score-ring";
import { Stars } from "@/components/ui/stars";
import { STAGES, type Stage } from "@/components/ui/status-tag";
import { Stepper } from "@/components/ui/stepper";
import { Tab, TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import { SAMPLE_PLACES, SAMPLE_REASONS } from "./sample";

const place = SAMPLE_PLACES[0];
const ROWS: { icon: LucideIcon; text: string | null }[] = [
  { icon: MapPin, text: place.address },
  { icon: Phone, text: place.phone },
  { icon: Globe, text: null },
  { icon: Tag, text: place.category },
];
const HERO =
  "radial-gradient(var(--border-control) 1.2px, transparent 1.3px) 0 0 / 18px 18px, var(--surface-3)";

/** The place card composed from the kit, as the panel shows it after a pin is clicked. */
export function SamplePlaceCard() {
  const [stage, setStage] = useState<Stage>("new");
  const [followUp, setFollowUp] = useState<string | null>(null);
  return (
    <Panel label="Place" className="h-[860px] overflow-y-auto">
      <div className="relative grid h-44 shrink-0 place-items-center" style={{ background: HERO }}>
        <Wrench aria-hidden="true" className="size-16 text-fg-3" />
        <IconButton
          label="Back to results"
          icon={ArrowLeft}
          variant="floating"
          className="absolute top-3 left-3"
        />
      </div>
      <div className="px-6 pt-4 pb-2">
        <h3 className="text-2xl font-semibold tracking-tight text-fg">{place.name}</h3>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-fg-3">
          <Stars rating={place.rating} reviews={place.reviews} /> · {place.category}
        </p>
        <PresenceLabel presence={place.presence} className="mt-1.5" />
      </div>
      <Tabs defaultValue="overview">
        <TabList aria-label="Place details">
          <Tab value="overview">Overview</Tab>
          <Tab value="pitch">Pitch</Tab>
          <Tab value="activity">Activity</Tab>
        </TabList>
        <TabPanel value="overview">
          <div className="flex justify-around border-b border-border px-3 py-4">
            <CircleAction label="Call" icon={Phone} primary href="tel:+15145550140" />
            <CircleAction label="Save" icon={Bookmark} />
            <CircleAction label="Directions" icon={Navigation} />
            <CircleAction label="Copy" icon={Copy} />
            <CircleAction label="Maps" icon={MapIcon} />
          </div>
          <ul className="border-b border-border py-1.5 text-base text-fg">
            {ROWS.map(({ icon: Icon, text }, index) => (
              <li key={index} className="flex items-center gap-5 px-6 py-2.5 hover:bg-surface-2">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-action" />
                {text ?? <span className="font-semibold text-lead">No website listed</span>}
              </li>
            ))}
          </ul>
          <PanelSection title="Why it's a lead">
            <div className="flex items-center gap-4">
              <ScoreRing score={place.score} />
              <ul className="grid gap-1 text-sm text-fg-2">
                {SAMPLE_REASONS.map((reason) => (
                  <li key={reason} className="flex gap-1.5">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-3" />
                    {reason}
                  </li>
                ))}
              </ul>
            </div>
          </PanelSection>
          <PanelSection title="Pipeline">
            <Stepper label="Stage" steps={STAGES.slice(0, 4)} value={stage} onValueChange={setStage} />
            <textarea
              aria-label="Note"
              placeholder="Add a note"
              className="mt-3 min-h-[72px] w-full resize-y rounded-[10px] border border-border-control bg-surface px-3 py-2.5 text-base text-fg outline-none placeholder:text-fg-3 focus:border-action focus:ring-3 focus:ring-action-soft"
            />
            <div className="mt-2.5 flex items-center gap-2 text-sm text-fg-2">
              Follow up{" "}
              <DatePicker label="Follow-up" value={followUp} onChange={setFollowUp} today="2026-12-19" />
            </div>
          </PanelSection>
        </TabPanel>
        <TabPanel value="pitch" className="px-6 py-4 text-base text-fg-2">
          Hi, I found {place.name} on the map: {place.reviews} reviews and no website yet.
        </TabPanel>
        <TabPanel value="activity" className="px-6 py-4 text-base text-fg-2">
          Found by the search &ldquo;plumbers in Montreal&rdquo;.
        </TabPanel>
      </Tabs>
    </Panel>
  );
}
