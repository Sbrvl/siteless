"use client";

import { ListPicker } from "@/components/lists/list-picker";
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  Database,
  Globe,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  Tag,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { PanelSection } from "@/components/ui/card";
import { CircleAction } from "@/components/ui/circle-action";
import { ScoreRing } from "@/components/ui/score-ring";
import type { Place } from "@/lib/api/client";
import { linkName, shortUrl } from "@/lib/links";
import { showToast } from "@/lib/toast";
import { categoryLabel } from "@/components/results/category";
import { directionsUrl, fromGoogle, listingUrl, sourceLabel } from "./place-links";

function Row({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-5 px-6 py-2.5 hover:bg-surface-2">
      <Icon aria-label={label} className="mt-0.5 size-5 shrink-0 text-action" />
      <div className="min-w-0 flex-1 text-base break-words text-fg">{children}</div>
    </li>
  );
}

function Hours({ hours }: { hours: Record<string, string> }) {
  const days = Object.entries(hours);
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm">
      {days.map(([day, text]) => (
        <div key={day} className="contents">
          <dt className="text-fg-2">{day}</dt>
          <dd className="text-fg">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

async function copyPhone(phone: string) {
  try {
    await navigator.clipboard.writeText(phone);
    showToast({ message: `Copied ${phone}` });
  } catch {
    showToast({ message: "Could not copy: the browser blocked the clipboard. Select the number instead." });
  }
}

function PresenceCheck({ ok, title, detail }: { ok: boolean; title: string; detail: string }) {
  const Icon = ok ? Check : X;
  return (
    <li className="flex items-center gap-2.5">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-border-control text-fg-2">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-base font-medium text-fg">
          {title}
          <span className="sr-only">: {ok ? "found" : "not found"}</span>
        </span>
        <span className="block truncate text-sm text-fg-3">{detail}</span>
      </span>
    </li>
  );
}

/** The card's first tab: actions, the facts, why it is a lead, and what the web check found. */
export function PlaceOverview({ place }: { place: Place }) {
  const phone = place.phone_display ?? place.phone;
  const site = place.website;
  const social = place.presence === "social_only" && site;
  return (
    <>
      <div className="flex justify-around border-b border-border px-3 py-4">
        <CircleAction
          label="Call"
          icon={Phone}
          primary
          href={place.phone_e164 ? `tel:${place.phone_e164}` : undefined}
          disabled={!place.phone_e164}
        />
        <ListPicker placeIds={[place.id]} align="center">
          <CircleAction label="Save" icon={Bookmark} data-save aria-keyshortcuts="s" />
        </ListPicker>
        <CircleAction label="Directions" icon={Navigation} href={directionsUrl(place)} external />
        <CircleAction
          label="Copy"
          icon={Copy}
          disabled={!phone}
          onClick={() => phone && void copyPhone(phone)}
        />
        <CircleAction
          label={fromGoogle(place) ? "Maps" : "OSM"}
          icon={MapIcon}
          href={listingUrl(place)}
          external
        />
      </div>
      <ul className="border-b border-border py-1.5" aria-label="Details">
        <Row icon={MapPin} label="Address">
          {place.address || "No address listed"}
        </Row>
        <Row icon={Phone} label="Phone">
          {phone ?? <span className="text-fg-3">No phone listed</span>}
        </Row>
        <Row icon={Globe} label="Website">
          {site ? (
            <a href={site} target="_blank" rel="noopener noreferrer" className="text-action">
              {shortUrl(site)}
            </a>
          ) : (
            <span className="font-semibold text-lead">No website listed</span>
          )}
        </Row>
        {place.opening_hours && Object.keys(place.opening_hours).length > 0 && (
          <Row icon={Clock} label="Opening hours">
            <Hours hours={place.opening_hours} />
          </Row>
        )}
        <Row icon={Tag} label="Category">
          {categoryLabel(place.category)}
        </Row>
        <Row icon={Database} label="Source">
          {sourceLabel(place)}
        </Row>
      </ul>
      {place.presence !== "has_site" && (
        <PanelSection title="Why it's a lead">
          <div className="flex items-center gap-4">
            <ScoreRing score={place.score} />
            <ul className="grid gap-1 text-sm text-fg-2">
              {place.reasons.map((reason) => (
                <li key={reason} className="flex gap-1.5">
                  <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-3" />
                  {reason}
                </li>
              ))}
            </ul>
          </div>
        </PanelSection>
      )}
      <PanelSection title="Web presence check">
        <ul className="grid gap-2">
          <PresenceCheck
            ok={place.presence === "has_site"}
            title="Website"
            detail={place.presence === "has_site" && site ? shortUrl(site) : "None the business owns"}
          />
          <PresenceCheck
            ok={Boolean(social)}
            title="Social page"
            detail={social ? `${linkName(social) ?? "Page"}: ${shortUrl(social)}` : "Not found"}
          />
          <PresenceCheck
            ok
            title={fromGoogle(place) ? "Maps profile" : "OpenStreetMap entry"}
            detail={
              fromGoogle(place) ? `Listed, with ${place.review_count} reviews` : "Mapped by the community"
            }
          />
        </ul>
        {place.signals.length > 0 && (
          <ul className="mt-2.5 grid gap-1 text-sm text-fg-3">
            {place.signals.map((signal) => (
              <li key={signal}>{signal}</li>
            ))}
          </ul>
        )}
      </PanelSection>
    </>
  );
}
