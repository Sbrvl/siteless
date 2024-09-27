"use client";

import {
  Bookmark,
  Copy,
  Download,
  History,
  Layers,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  PenLine,
  Phone,
  Search,
  Settings,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CircleAction } from "@/components/ui/circle-action";
import { IconButton } from "@/components/ui/icon-button";
import { GallerySection, Specimen } from "./specimen";

export function ActionsSection() {
  const [density, setDensity] = useState(true);
  return (
    <GallerySection
      id="actions"
      title="Actions"
      description="Everything clickable is blue or grey. One filled primary per view; there is no red button, because red means a lead."
    >
      <Specimen label="Button" note="primary · secondary · quiet, md and sm">
        <Button variant="primary" icon={Search}>
          Search this area
        </Button>
        <Button icon={Download}>Export CSV</Button>
        <Button variant="quiet">Cancel</Button>
        <Button variant="primary" size="sm">
          Start search
        </Button>
        <Button size="sm" icon={Phone}>
          Call
        </Button>
        <Button size="sm" icon={Bookmark}>
          Save
        </Button>
        <Button size="sm" icon={Navigation}>
          Directions
        </Button>
      </Specimen>
      <Specimen label="Button states" note="disabled · loading">
        <Button variant="primary" disabled>
          Start search
        </Button>
        <Button disabled>Export CSV</Button>
        <Button variant="primary" loading>
          Searching
        </Button>
        <Button loading>Saving</Button>
      </Specimen>
      <Specimen
        label="IconButton"
        note="quiet · floating · action; the label is the tooltip"
        className="bg-surface-2"
      >
        <IconButton label="Search" icon={Search} variant="action" shortcut="/" />
        <IconButton label="Draw an area" icon={PenLine} />
        <IconButton label="Runs" icon={History} variant="floating" />
        <IconButton label="Settings" icon={Settings} variant="floating" />
        <IconButton label="Locate me" icon={LocateFixed} variant="floating" />
        <IconButton
          label="Lead density"
          icon={Layers}
          variant="floating"
          aria-pressed={density}
          onClick={() => setDensity(!density)}
        />
        <IconButton label="Copy" icon={Copy} size="sm" />
      </Specimen>
      <Specimen
        label="CircleAction"
        note="the place card's action row; Call is the filled one"
        className="justify-around"
      >
        <CircleAction label="Call" icon={Phone} primary href="tel:+15145550140" />
        <CircleAction label="Save" icon={Bookmark} />
        <CircleAction label="Directions" icon={Navigation} />
        <CircleAction label="Copy" icon={Copy} />
        <CircleAction label="Maps" icon={MapIcon} />
        <CircleAction label="Call" icon={Phone} disabled />
      </Specimen>
    </GallerySection>
  );
}
