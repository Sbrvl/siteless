import type { Presence } from "@/components/ui/presence-label";
import type { Stage } from "@/components/ui/status-tag";

/** Invented places for the gallery: no real businesses, 555 numbers only. */
export type SamplePlace = {
  id: number;
  name: string;
  category: string;
  address: string;
  phone: string | null;
  rating: number | null;
  reviews: number | null;
  presence: Presence;
  stage: Stage;
  score: number;
};

export const SAMPLE_PLACES: SamplePlace[] = [
  {
    id: 1,
    name: "Plomberie Rosemont",
    category: "Plumber",
    address: "137 rue Principale, Rosemont",
    phone: "+1 514-555-0140",
    rating: 4.7,
    reviews: 128,
    presence: "none",
    stage: "new",
    score: 92,
  },
  {
    id: 2,
    name: "Drain Express Verdun",
    category: "Plumber",
    address: "174 boulevard Lasalle, Verdun",
    phone: "+1 514-555-0141",
    rating: 4.3,
    reviews: 57,
    presence: "social_only",
    stage: "contacted",
    score: 78,
  },
  {
    id: 3,
    name: "Chauffe-Eau Anjou",
    category: "Water heater service",
    address: "285 avenue des Ormeaux, Anjou",
    phone: null,
    rating: null,
    reviews: null,
    presence: "has_site",
    stage: "new",
    score: 0,
  },
];

export const SAMPLE_REASONS = [
  "No website on the maps profile, the strongest sign it needs one.",
  "128 reviews: real customers already look it up.",
  "A valid phone number makes it easy to call.",
];
