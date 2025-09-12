"use client";

import {
  Bookmark,
  Car,
  Coffee,
  Filter,
  Map as MapIcon,
  Phone,
  Scissors,
  SquareKanban,
  Star,
  Utensils,
  Wrench,
  Zap,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Chip } from "@/components/ui/chip";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";
import { Pill } from "@/components/ui/pill";
import { Segmented } from "@/components/ui/segmented";
import { STAGES, type Stage } from "@/components/ui/status-tag";
import { Stepper } from "@/components/ui/stepper";
import { Tab, TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import { GallerySection, Specimen } from "./specimen";

const FILTERS = [
  { id: "leads", label: "Leads only", icon: Filter },
  { id: "rating", label: "4.0+", icon: Star },
  { id: "phone", label: "Has phone", icon: Phone },
  { id: "fresh", label: "Not contacted", icon: Sparkles },
] as const;

const SORTS = { score: "Best match", rating: "Rating", reviews: "Reviews", distance: "Distance" } as const;
type Sort = keyof typeof SORTS;
const isSort = (value: string): value is Sort => value in SORTS;

const TRADES = [
  { label: "Plumbers", icon: Wrench },
  { label: "Electricians", icon: Zap },
  { label: "Restaurants", icon: Utensils },
  { label: "Hair salons", icon: Scissors },
  { label: "Cafés", icon: Coffee },
  { label: "Auto repair", icon: Car },
];

const VIEWS = [
  { value: "map", label: "Map", icon: MapIcon },
  { value: "pipeline", label: "Pipeline", icon: SquareKanban },
  { value: "lists", label: "Lists", icon: Bookmark },
] as const;

export function SelectionSection() {
  const [filters, setFilters] = useState<Set<string>>(new Set(["leads"]));
  const [sort, setSort] = useState<Sort>("score");
  const [trade, setTrade] = useState("Plumbers");
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("map");
  const [stage, setStage] = useState<Stage>("contacted");

  const toggle = (id: string, on: boolean) => {
    const next = new Set(filters);
    if (on) next.add(id);
    else next.delete(id);
    setFilters(next);
  };

  return (
    <GallerySection
      id="selection"
      title="Selection"
      description="What is on turns action-blue: an active filter, the trade being searched, the current view, the selected tab. A stage is filled in ink, never a colour."
    >
      <Specimen label="Pill" note="filter toggles and the sort menu">
        {FILTERS.map(({ id, label, icon }) => (
          <Pill key={id} icon={icon} pressed={filters.has(id)} onPressedChange={(on) => toggle(id, on)}>
            {label}
          </Pill>
        ))}
        <Menu>
          <MenuTrigger asChild>
            <Pill menu>{SORTS[sort]}</Pill>
          </MenuTrigger>
          <MenuContent>
            <MenuLabel>Sort by</MenuLabel>
            <MenuRadioGroup value={sort} onValueChange={(value) => isSort(value) && setSort(value)}>
              {Object.entries(SORTS).map(([value, label]) => (
                <MenuRadioItem key={value} value={value}>
                  {label}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </Specimen>
      <Specimen label="Chip" note="trade chips floating over the map" className="bg-surface-3">
        {TRADES.map(({ label, icon }) => (
          <Chip key={label} icon={icon} pressed={trade === label} onClick={() => setTrade(label)}>
            {label}
          </Chip>
        ))}
      </Specimen>
      <div className="grid gap-6 md:grid-cols-2">
        <Specimen label="Segmented" note="a segmented switch" className="bg-surface-3">
          <Segmented label="View" options={VIEWS} value={view} onValueChange={setView} />
        </Specimen>
        <Specimen label="Stepper" note="pipeline stage, keys 1–5" stack>
          <Stepper label="Stage" steps={STAGES} value={stage} onValueChange={setStage} />
        </Specimen>
      </div>
      <Specimen label="Tabs" note="the place card's three tabs" stack className="p-0">
        <Tabs defaultValue="overview">
          <TabList aria-label="Place">
            <Tab value="overview">Overview</Tab>
            <Tab value="pitch">Pitch</Tab>
            <Tab value="activity">Activity</Tab>
          </TabList>
          <TabPanel value="overview" className="px-6 py-4 text-base text-fg-2">
            Address, phone, hours, why it is a lead, the web presence check and the pipeline.
          </TabPanel>
          <TabPanel value="pitch" className="px-6 py-4 text-base text-fg-2">
            A drafted email or call opener from the place&apos;s facts only.
          </TabPanel>
          <TabPanel value="activity" className="px-6 py-4 text-base text-fg-2">
            Stage changes, calls, notes and follow-ups, newest first.
          </TabPanel>
        </Tabs>
      </Specimen>
    </GallerySection>
  );
}
