"use client";

import { Bookmark, Filter, Navigation, PenLine, Phone, Search, Star, Wrench } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Panel } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { PresenceLabel } from "@/components/ui/presence-label";
import { Stars } from "@/components/ui/stars";
import { StatusTag } from "@/components/ui/status-tag";
import { SAMPLE_PLACES, type SamplePlace } from "./sample";

const STATS = [
  ["21", "No website"],
  ["9", "Social only"],
  ["4", "Contacted"],
  ["86", "Places seen"],
] as const;

function ResultRow({ place, selected }: { place: SamplePlace; selected: boolean }) {
  return (
    <li
      className={`relative flex gap-3 border-b border-border px-5 py-3.5 ${selected ? "bg-action-soft/50" : "hover:bg-surface-2"}`}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <span className="truncate text-lg font-semibold text-fg">{place.name}</span>
          {place.stage !== "new" && <StatusTag stage={place.stage} className="shrink-0" />}
        </p>
        <Stars rating={place.rating} reviews={place.reviews} />
        <p className="truncate text-sm text-fg-3">
          {place.category} · {place.address}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-fg-3">
          <PresenceLabel presence={place.presence} />
          {place.phone && <span>· {place.phone}</span>}
        </p>
        <div className="mt-2.5 flex gap-2">
          {place.phone && (
            <Button size="sm" icon={Phone}>
              Call
            </Button>
          )}
          <Button size="sm" icon={Bookmark}>
            Save
          </Button>
          <Button size="sm" icon={Navigation}>
            Directions
          </Button>
        </div>
      </div>
      <div className="relative grid size-[84px] shrink-0 place-items-center rounded-[10px] bg-surface-3 text-fg-3">
        <Wrench aria-hidden="true" className="size-8" />
        {place.presence !== "has_site" && (
          <span className="absolute right-1.5 bottom-1.5 rounded-md bg-surface px-1.5 text-xs font-bold text-fg tabular-nums shadow-1">
            {place.score}
          </span>
        )}
      </div>
    </li>
  );
}

/** The results panel composed from the kit: search card, run header, filter pills, rows. */
export function SampleResults() {
  const [leadsOnly, setLeadsOnly] = useState(true);
  const [rated, setRated] = useState(false);
  return (
    <Panel label="Results" className="h-[860px] overflow-hidden">
      <div className="mx-4 mt-3 mb-2 flex h-(--search-height) items-center gap-2 rounded-full bg-surface pr-1.5 pl-4 shadow-2">
        <span className="flex items-center gap-1.5 border-r border-border pr-2.5 text-[15px] font-bold tracking-tight text-fg">
          <span aria-hidden="true" className="grid size-[22px] place-items-center rounded-[7px] bg-lead">
            <span className="size-2 rounded-full bg-white" />
          </span>
          siteless
        </span>
        <input
          aria-label="Search"
          defaultValue="plumbers in Montreal"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none"
        />
        <IconButton label="Search" icon={Search} variant="action" shortcut="/" />
        <IconButton label="Draw an area" icon={PenLine} />
      </div>
      <div className="border-b border-border px-5 pt-1.5 pb-3">
        <p className="flex gap-1.5 text-sm text-fg-3">
          <span className="rounded-full bg-surface-3 px-1.5 text-xs font-semibold text-fg-2">CA</span>
          56 searches in English and French · 8 towns
        </p>
        <h3 className="mt-1 text-xl font-semibold tracking-tight text-fg">Plumbers in Montreal</h3>
        <dl className="mt-3 grid grid-cols-4 gap-1.5">
          {STATS.map(([value, label], index) => (
            <div key={label} className="rounded-[10px] border border-border px-2.5 py-2">
              <dd className={`text-lg font-semibold tabular-nums ${index === 0 ? "text-lead" : "text-fg"}`}>
                {value}
              </dd>
              <dt className="text-xs text-fg-3">{label}</dt>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex gap-2 overflow-x-auto border-b border-border px-4 py-2.5">
        <Pill icon={Filter} pressed={leadsOnly} onPressedChange={setLeadsOnly}>
          Leads only
        </Pill>
        <Pill icon={Star} pressed={rated} onPressedChange={setRated}>
          4.0+
        </Pill>
        <Pill icon={Phone} pressed={false}>
          Has phone
        </Pill>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {SAMPLE_PLACES.map((place, index) => (
          <ResultRow key={place.id} place={place} selected={index === 0} />
        ))}
      </ul>
    </Panel>
  );
}
