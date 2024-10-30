-- Where each place was seen: Google Maps through Serper, or OpenStreetMap (decision D24).
-- Everything stored before this came from Serper. A place seen by both keeps both ids.
ALTER TABLE places ADD COLUMN source text NOT NULL DEFAULT 'serper'
    CHECK (source IN ('serper', 'osm'));
ALTER TABLE places ADD COLUMN osm_id text CHECK (osm_id ~ '^(node|way|relation)/[0-9]+$');
CREATE INDEX places_osm_id_idx ON places (osm_id) WHERE osm_id IS NOT NULL;
