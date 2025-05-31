import { describe, expect, it } from "vitest";
import { googleMapsUrl, linkName, shortUrl } from "./links";

describe("linkName", () => {
  it.each([
    ["https://www.instagram.com/donchuy.barber", "Instagram"],
    ["https://m.facebook.com/plomberiesterose", "Facebook"],
    ["https://linktr.ee/someone", "Linktree"],
    ["https://wa.me/15555550100", "WhatsApp"],
    ["https://plomberiefabrevillepro.ca", "plomberiefabrevillepro.ca"],
  ])("names %s", (url, name) => expect(linkName(url)).toBe(name));

  it("does not match a host that merely ends in a social name", () =>
    expect(linkName("https://notinstagram.com/x")).toBe("notinstagram.com"));

  it("is null for something that is not a URL", () => expect(linkName("call us")).toBeNull());
});

describe("shortUrl", () => {
  it("drops the scheme, www and a trailing slash", () =>
    expect(shortUrl("https://www.instagram.com/donchuy.barber/")).toBe("instagram.com/donchuy.barber"));
});

describe("googleMapsUrl", () => {
  it("opens the place by its ID", () =>
    expect(googleMapsUrl("ChIJ123")).toBe("https://www.google.com/maps/place/?q=place_id:ChIJ123"));
  it("is null without a place ID", () => expect(googleMapsUrl(null)).toBeNull());
});
