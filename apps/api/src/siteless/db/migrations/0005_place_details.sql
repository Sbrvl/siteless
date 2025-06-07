-- What a place card shows beyond the lead facts, from the latest sighting that had it.
ALTER TABLE places
    ADD COLUMN thumbnail_url text CHECK (thumbnail_url ~ '^https?://'),
    ADD COLUMN opening_hours jsonb CHECK (jsonb_typeof(opening_hours) = 'object'),
    ADD COLUMN price_level text CHECK (length(price_level) <= 40),
    ADD COLUMN description text CHECK (length(description) <= 1000);

-- The explorer (GET /places): name and address search, viewport filter, best-first pages.
CREATE INDEX places_name_trgm_idx ON places USING gin (name_key gin_trgm_ops);
CREATE INDEX places_address_trgm_idx ON places USING gin (address_key gin_trgm_ops);
CREATE INDEX places_lat_lng_idx ON places (lat, lng) WHERE lat IS NOT NULL AND lng IS NOT NULL;
CREATE INDEX places_score_id_idx ON places (score DESC, id DESC);

-- Thumbnails fetched by the API so the browser never contacts the image host; kept 7 days.
-- A failed fetch is a row with no image, kept for a short while so it is not retried each view.
CREATE TABLE place_photos (
    place_id     bigint PRIMARY KEY REFERENCES places (id) ON DELETE CASCADE,
    source_url   text NOT NULL,
    content_type text CHECK (content_type LIKE 'image/%'),
    body         bytea,
    fetched_at   timestamptz NOT NULL DEFAULT now(),
    CHECK ((content_type IS NULL) = (body IS NULL))
);
