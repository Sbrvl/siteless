CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE runs (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    niche            text NOT NULL CHECK (niche <> ''),
    region           text NOT NULL CHECK (region <> ''),
    status           text NOT NULL DEFAULT 'queued' CHECK (status IN (
                         'queued', 'planning', 'searching', 'enriching',
                         'done', 'failed', 'cancelled', 'capped')),
    plan             jsonb NOT NULL,
    estimate         jsonb NOT NULL,
    cost             jsonb,
    attempts         integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    worker_id        text,
    lease_until      timestamptz,
    cancel_requested boolean NOT NULL DEFAULT false,
    error            text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    started_at       timestamptz,
    finished_at      timestamptz
);

-- The claim query scans only runs a worker could pick up.
CREATE INDEX runs_claimable_idx ON runs (created_at)
    WHERE status IN ('queued', 'planning', 'searching', 'enriching');
CREATE INDEX runs_created_at_idx ON runs (created_at DESC);

CREATE TABLE run_events (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id     uuid NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind <> ''),
    payload    jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX run_events_run_id_idx ON run_events (run_id, id);

CREATE TABLE places (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    place_id      text UNIQUE,
    cid           text,
    name          text NOT NULL,
    address       text NOT NULL,
    city          text NOT NULL,
    region        text NOT NULL,
    lat           double precision,
    lng           double precision,
    phone         text,
    phone_e164    text,
    website       text,
    types         text[] NOT NULL DEFAULT '{}',
    presence      text NOT NULL CHECK (presence IN ('none', 'social_only', 'has_site')),
    signals       text[] NOT NULL DEFAULT '{}',
    category      text NOT NULL,
    rating        real CHECK (rating BETWEEN 0 AND 5),
    review_count  integer NOT NULL DEFAULT 0 CHECK (review_count >= 0),
    score         integer NOT NULL CHECK (score BETWEEN 0 AND 100),
    reasons       text[] NOT NULL DEFAULT '{}',
    name_key      text GENERATED ALWAYS AS (lower(name)) STORED,
    address_key   text GENERATED ALWAYS AS (lower(address)) STORED,
    first_seen_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX places_cid_idx ON places (cid) WHERE cid IS NOT NULL;
CREATE INDEX places_city_phone_idx ON places (lower(city), region, phone_e164)
    WHERE phone_e164 IS NOT NULL;
CREATE INDEX places_city_address_idx ON places (lower(city), region, address_key);

CREATE TABLE run_places (
    run_id   uuid NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    place_id bigint NOT NULL REFERENCES places (id) ON DELETE CASCADE,
    is_new   boolean NOT NULL,
    PRIMARY KEY (run_id, place_id)
);

CREATE INDEX run_places_place_id_idx ON run_places (place_id);

CREATE TABLE serper_cache (
    key        text PRIMARY KEY,
    body       jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
