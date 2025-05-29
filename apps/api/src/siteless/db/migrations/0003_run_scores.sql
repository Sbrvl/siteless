-- The score depends on the run's niche (the off-niche penalty), so each run keeps its own;
-- places.score/reasons hold the latest sighting's.
ALTER TABLE run_places
    ADD COLUMN score integer CHECK (score BETWEEN 0 AND 100),
    ADD COLUMN reasons text[] NOT NULL DEFAULT '{}';

UPDATE run_places rp SET score = p.score, reasons = p.reasons FROM places p WHERE p.id = rp.place_id;

ALTER TABLE run_places ALTER COLUMN score SET NOT NULL;
