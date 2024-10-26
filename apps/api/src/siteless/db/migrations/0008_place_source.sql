-- Where each place was last seen: Google Maps through Serper, or OpenStreetMap (decision D24).
-- Everything stored before this came from Serper.
ALTER TABLE places ADD COLUMN source text NOT NULL DEFAULT 'serper'
    CHECK (source IN ('serper', 'osm'));
