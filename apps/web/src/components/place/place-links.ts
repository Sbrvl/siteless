import type { Place } from "@/lib/api/client";

type Located = Pick<Place, "name" | "address" | "lat" | "lng" | "maps_url">;

/** Whether the place came from a Google Maps listing (it has a maps link) or from OpenStreetMap. */
export const fromGoogle = (place: Pick<Place, "maps_url">) => place.maps_url !== null;

export const sourceLabel = (place: Pick<Place, "maps_url">) =>
  fromGoogle(place) ? "Google Maps listing" : "OpenStreetMap";

const at = (place: Located) =>
  place.lat !== null && place.lng !== null ? `${place.lat},${place.lng}` : `${place.name}, ${place.address}`;

/** Directions in the user's maps app: Google Maps for a Google listing, OpenStreetMap otherwise. */
export function directionsUrl(place: Located): string {
  if (fromGoogle(place))
    return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: at(place) })}`;
  if (place.lat === null || place.lng === null)
    return `https://www.openstreetmap.org/search?${new URLSearchParams({ query: at(place) })}`;
  return `https://www.openstreetmap.org/directions?${new URLSearchParams({ to: at(place) })}`;
}

/** The listing itself: the Google Maps profile, or the place on OpenStreetMap. */
export function listingUrl(place: Located): string {
  if (place.maps_url) return place.maps_url;
  if (place.lat === null || place.lng === null) return directionsUrl(place);
  const { lat, lng } = place;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}

/** "Rue Principale 12, Laval" from "Rue Principale 12, Laval, QC H7M 2R1": the street and the town. */
export const shortAddress = (address: string) => address.split(",").slice(0, 2).join(",").trim();
