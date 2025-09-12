"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { setWorkerUrl } from "maplibre-gl";
import Map, { Marker } from "react-map-gl/maplibre";
import { useBasemapStyle } from "@/components/map/use-basemap";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/** A still map of the place: no panning or zooming, one red pin. The interactive map is Find's. */
export default function StaticMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const { style } = useBasemapStyle("default");
  if (!style.data)
    return <div className="size-full bg-surface-3" role="status" aria-label="Loading the map" />;
  return (
    <div role="img" aria-label={`Map around ${name}`} className="size-full">
      <Map
        initialViewState={{ latitude: lat, longitude: lng, zoom: 14 }}
        mapStyle={style.data}
        interactive={false}
        attributionControl={{ compact: true }}
      >
        <Marker latitude={lat} longitude={lng} anchor="bottom">
          <svg aria-hidden="true" width="24" height="32" viewBox="0 0 24 32">
            <path
              d="M12 0C5.4 0 0 5.2 0 11.7 0 20.5 12 32 12 32s12-11.5 12-20.3C24 5.2 18.6 0 12 0z"
              fill="var(--lead)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <circle cx="12" cy="11.5" r="4" fill="var(--surface)" />
          </svg>
        </Marker>
      </Map>
    </div>
  );
}
