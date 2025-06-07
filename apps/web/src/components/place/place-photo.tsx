"use client";

import { useState } from "react";
import { Glyph } from "@/components/map/glyph";
import { CATEGORY_GLYPHS, glyphKey } from "@/components/map/glyphs";
import { cx } from "@/components/ui/class-names";

type PlacePhotoProps = {
  place: { id: number; category: string; has_photo: boolean };
  /** Glyph size when there is no photo. */
  glyph: number;
  className?: string;
};

/**
 * The place's photo through the API's proxy (the browser never contacts the image host), or the
 * category glyph on a neutral tile when there is none or it fails to load.
 */
export function PlacePhoto({ place, glyph, className }: PlacePhotoProps) {
  const [failed, setFailed] = useState(false);
  const photo = place.has_photo && !failed;
  return (
    <div className={cx("relative grid place-items-center overflow-hidden bg-surface-3 text-fg-3", className)}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- the API serves and caches the photo; next/image would fetch it a second time
        <img
          src={`/api/places/${place.id}/photo`}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <Glyph node={CATEGORY_GLYPHS[glyphKey(place.category)]} size={glyph} />
      )}
    </div>
  );
}
