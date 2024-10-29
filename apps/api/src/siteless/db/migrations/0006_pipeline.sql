-- A light CRM (decision D20): five stages, follow-up dates, an activity log and saved lists.

-- "skipped" becomes "lost", and "meeting" sits between "contacted" and "won".
ALTER TABLE places DROP CONSTRAINT places_status_check;
UPDATE places SET status = 'lost' WHERE status = 'skipped';
ALTER TABLE places ADD CONSTRAINT places_status_check
    CHECK (status IN ('new', 'contacted', 'meeting', 'won', 'lost'));

ALTER TABLE places ADD COLUMN follow_up_at date;

CREATE INDEX places_status_idx ON places (status);
CREATE INDEX places_follow_up_at_idx ON places (follow_up_at) WHERE follow_up_at IS NOT NULL;

-- What happened to a place, newest first. Written in the same transaction as the change.
CREATE TABLE activity (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    place_id   bigint NOT NULL REFERENCES places (id) ON DELETE CASCADE,
    kind       text NOT NULL
                   CHECK (kind IN ('status', 'note', 'call', 'follow_up', 'list', 'pitch')),
    detail     jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX activity_place_id_idx ON activity (place_id, id DESC);

CREATE TABLE lists (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND name = btrim(name)),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- "Laval plumbers" and "laval Plumbers" are one list.
CREATE UNIQUE INDEX lists_name_idx ON lists (lower(name));

CREATE TABLE list_places (
    list_id  bigint NOT NULL REFERENCES lists (id) ON DELETE CASCADE,
    place_id bigint NOT NULL REFERENCES places (id) ON DELETE CASCADE,
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (list_id, place_id)
);

CREATE INDEX list_places_place_id_idx ON list_places (place_id);
