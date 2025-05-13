"use client";

import { LocateFixed, Minus, Navigation2, Plus } from "lucide";
import { useEffect, useState } from "react";
import { Layer, Source, useMap } from "react-map-gl/maplibre";
import { showToast } from "@/lib/toast";
import { metresPerPixel, scaleBar, type LatLng } from "./geo";
import { Glyph } from "./glyph";
import { PALETTE, type MapTheme } from "./palette";
import { USER_MOVE } from "./camera";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const duration = (ms: number) => (reducedMotion() ? 0 : ms);

type MapView = NonNullable<ReturnType<typeof useMap>["current"]>;
const cameraOf = (map: MapView) => ({
  bearing: map.getBearing(),
  pitch: map.getPitch(),
  zoom: map.getZoom(),
  lat: map.getCenter().lat,
});

/** The camera values the controls show, updated as the map moves. */
function useCamera() {
  const { current: map } = useMap();
  const [camera, setCamera] = useState(() => (map ? cameraOf(map) : null));
  useEffect(() => {
    if (!map) return;
    const update = () => setCamera(cameraOf(map));
    map.on("move", update);
    return () => {
      map.off("move", update);
    };
  }, [map]);
  return camera;
}

const GEO_ERRORS: Record<number, string> = {
  1: "Location is blocked for this site. Allow it in the browser's site settings, then try again.",
  2: "Your location is unavailable right now. Try again in a moment.",
  3: "Finding your location took too long. Try again.",
};

/** Locate me: flies to the browser's position and marks it with a neutral dot. */
function LocateButton({ theme }: { theme: MapTheme }) {
  const { current: map } = useMap();
  const [here, setHere] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const locate = () => {
    if (!("geolocation" in navigator)) {
      showToast({ message: "This browser cannot share its location." });
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        const point = { lat: coords.latitude, lng: coords.longitude };
        setHere(point);
        map?.flyTo({ center: point, zoom: Math.max(map.getZoom(), 13), duration: duration(800) }, USER_MOVE);
      },
      (error) => {
        setBusy(false);
        showToast({ message: GEO_ERRORS[error.code] ?? "Could not find your location." });
      },
      { timeout: 10_000, maximumAge: 60_000 },
    );
  };
  const ink = PALETTE[theme];
  return (
    <>
      <button
        type="button"
        className="map-btn"
        aria-label="Show my location"
        aria-busy={busy}
        onClick={locate}
      >
        <Glyph node={LocateFixed} />
      </button>
      {here && (
        <Source id="me" type="geojson" data={{ type: "Point", coordinates: [here.lng, here.lat] }}>
          <Layer
            id="me-dot"
            type="circle"
            paint={{
              "circle-radius": 6,
              "circle-color": ink.ink,
              "circle-stroke-color": ink.surface,
              "circle-stroke-width": 2.5,
            }}
          />
        </Source>
      )}
    </>
  );
}

/** Zoom, locate, compass and scale, bottom right (spec: Map). */
export function MapControls({ theme }: { theme: MapTheme }) {
  const { current: map } = useMap();
  const camera = useCamera();
  if (!map || !camera) return null;
  const scale = scaleBar(metresPerPixel(camera.lat, camera.zoom), 96);
  const rotated = Math.abs(camera.bearing) > 0.5 || camera.pitch > 0.5;
  return (
    <div className="map-controls">
      <div className="map-btns">
        <button
          type="button"
          className="map-btn"
          aria-label="Reset the map to north"
          title="Reset to north"
          aria-disabled={!rotated}
          onClick={() => map.resetNorthPitch({ duration: duration(300) })}
        >
          <span className="compass" style={{ transform: `rotate(${-camera.bearing}deg)` }}>
            <Glyph node={Navigation2} />
          </span>
        </button>
        <LocateButton theme={theme} />
      </div>
      <div className="map-btns map-zoom">
        <button
          type="button"
          className="map-btn"
          aria-label="Zoom in"
          onClick={() => map.zoomIn({ duration: duration(200) }, USER_MOVE)}
        >
          <Glyph node={Plus} />
        </button>
        <button
          type="button"
          className="map-btn"
          aria-label="Zoom out"
          onClick={() => map.zoomOut({ duration: duration(200) }, USER_MOVE)}
        >
          <Glyph node={Minus} />
        </button>
      </div>
      <div className="map-scale" aria-label={`Scale: ${scale.label}`} role="img">
        <span>{scale.label}</span>
        <i style={{ width: scale.width }} />
      </div>
    </div>
  );
}
