import { compareCards, type Board, type Card, type Stage } from "@/lib/api/board";

/** A synthetic place for tests: invented name, 555 number. */
export const makePlace = (overrides: Partial<Card>): Card => ({
  id: 1,
  place_id: null,
  name: "Plomberie Exemple",
  address: "1 Rue Test, Laval, QC",
  city: "Laval",
  region: "QC",
  country: "CA",
  lat: 45.5,
  lng: -73.7,
  phone: "(450) 555-0100",
  phone_e164: "+14505550100",
  phone_display: "+1 450-555-0100",
  website: null,
  presence: "none",
  signals: [],
  category: "plumber",
  rating: 4.5,
  review_count: 10,
  score: 50,
  reasons: [],
  status: "new",
  note: "",
  follow_up_at: null,
  first_seen_at: "2026-12-19T12:00:00Z",
  last_seen_at: "2026-12-19T12:00:00Z",
  has_photo: false,
  maps_url: null,
  osm_url: null,
  osm_id: null,
  source: "serper",
  ...overrides,
});

const ORDER: Stage[] = ["new", "contacted", "meeting", "won", "lost"];

/** A board holding the given cards in their stages' columns, in board order, with counts to match. */
export function makeBoard(cards: Card[], cursors: Partial<Record<Stage, string>> = {}): Board {
  return {
    columns: ORDER.map((status) => {
      const own = cards.filter((card) => card.status === status).sort(compareCards);
      return { status, count: own.length, cards: own, next_cursor: cursors[status] ?? null };
    }),
  };
}
