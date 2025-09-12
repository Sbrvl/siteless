-- The CRM holds only the places the user added (decision D26): explicitly, or by working them.

ALTER TABLE places ADD COLUMN crm_added_at timestamptz;

-- Places worked before this release are in it: moved, noted, planned, listed, called or pitched.
UPDATE places p SET crm_added_at = coalesce(
    (SELECT min(a.created_at) FROM activity a WHERE a.place_id = p.id), now())
WHERE p.status <> 'new' OR p.note <> '' OR p.follow_up_at IS NOT NULL
   OR EXISTS (SELECT 1 FROM list_places lp WHERE lp.place_id = p.id)
   OR EXISTS (SELECT 1 FROM activity a WHERE a.place_id = p.id);

CREATE INDEX places_crm_added_at_idx ON places (crm_added_at) WHERE crm_added_at IS NOT NULL;
