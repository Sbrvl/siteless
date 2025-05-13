import { describe, expect, it } from "vitest";
import { directionsUrl, listingUrl, shortAddress, sourceLabel } from "./place-links";

const osm = { name: "Plomberie Test", address: "1 Rue Test, Laval", lat: 45.5, lng: -73.7, maps_url: null };
const google = { ...osm, maps_url: "https://maps.google.com/?cid=123" };

describe("place links", () => {
  it("sends a Google listing to Google Maps and the rest to OpenStreetMap", () => {
    expect(sourceLabel(google)).toBe("Google Maps listing");
    expect(sourceLabel(osm)).toBe("OpenStreetMap");
    expect(directionsUrl(google)).toBe("https://www.google.com/maps/dir/?api=1&destination=45.5%2C-73.7");
    expect(directionsUrl(osm)).toBe("https://www.openstreetmap.org/directions?to=45.5%2C-73.7");
    expect(listingUrl(google)).toBe(google.maps_url);
    expect(listingUrl(osm)).toBe("https://www.openstreetmap.org/?mlat=45.5&mlon=-73.7#map=18/45.5/-73.7");
  });

  it("searches by name and address when there are no coordinates", () => {
    const nowhere = { ...osm, lat: null, lng: null };
    expect(directionsUrl(nowhere)).toBe(
      "https://www.openstreetmap.org/search?query=Plomberie+Test%2C+1+Rue+Test%2C+Laval",
    );
  });

  it("shortens an address to the street and the town", () => {
    expect(shortAddress("2150 Boulevard des Laurentides, Laval, QC H7M 2R1")).toBe(
      "2150 Boulevard des Laurentides, Laval",
    );
  });
});
