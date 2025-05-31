const SOCIAL: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, "Facebook"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)linktr\.ee$/, "Linktree"],
  [/(^|\.)wa\.me$|(^|\.)whatsapp\.com$/, "WhatsApp"],
  [/(^|\.)x\.com$|(^|\.)twitter\.com$/, "X"],
  [/(^|\.)youtube\.com$/, "YouTube"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)yelp\.[a-z.]+$/, "Yelp"],
];

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

/** "Instagram" for an Instagram link, otherwise the bare host; null when the URL does not parse. */
export function linkName(url: string): string | null {
  const name = host(url);
  if (!name) return null;
  return SOCIAL.find(([pattern]) => pattern.test(name))?.[1] ?? name;
}

/** The link without its scheme and "www.", as people read it: "instagram.com/donchuy.barber". */
export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** Opens the place on Google Maps from its place ID, or null when the lead has none. */
export const googleMapsUrl = (placeId: string | null) =>
  placeId ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}` : null;
