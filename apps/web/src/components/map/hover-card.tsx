"use client";

import { useEffect, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { formatNumber } from "@/lib/format";
import { STAGE_TEXT } from "./glyphs";
import type { MapPlace } from "./places";

const PRESENCE_TEXT: Record<MapPlace["presence"], string> = {
  none: "No website",
  social_only: "Social page only",
  has_site: "Has a website",
};

/** Where a place sits on screen, kept in step with the camera. */
function useScreenPoint(place: MapPlace) {
  const { current: map } = useMap();
  const project = () => (map ? map.project([place.lng, place.lat]) : null);
  const [point, setPoint] = useState(project);
  useEffect(() => {
    if (!map) return;
    const update = () => setPoint(map.project([place.lng, place.lat]));
    update();
    map.on("move", update);
    return () => {
      map.off("move", update);
    };
  }, [map, place.lng, place.lat]);
  return point;
}

/** The mini card over a hovered pin: name, rating, presence. The map owns hover; this only shows it. */
export function HoverCard({ place }: { place: MapPlace }) {
  const point = useScreenPoint(place);
  if (!point) return null;
  const lead = place.presence !== "has_site";
  return (
    <div
      className={`map-hover ${lead ? "" : "site"}`}
      style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
      aria-hidden="true"
    >
      <b>{place.name}</b>
      <span className="map-hover-meta">
        {place.rating !== null && (
          <>
            {place.rating.toFixed(1)} <span className="star">★</span> ({formatNumber(place.reviewCount)})
            ·{" "}
          </>
        )}
        <span className={lead && place.presence === "none" ? "lead-text" : undefined}>
          {PRESENCE_TEXT[place.presence]}
        </span>
        {Object.hasOwn(STAGE_TEXT, place.stage) && <> · {STAGE_TEXT[place.stage]}</>}
      </span>
    </div>
  );
}
