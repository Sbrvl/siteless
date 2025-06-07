-- The GeoNames gazetteer (CC-BY 4.0) the deterministic planner resolves places with (D24).
-- Loaded by `siteless gazetteer load`; every table is replaced as a whole on each load.

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

CREATE TABLE gazetteer_countries (
    code      text PRIMARY KEY,
    iso3      text NOT NULL,
    name      text NOT NULL,
    languages text[] NOT NULL
);

CREATE TABLE gazetteer_admin1 (
    country    text NOT NULL,
    code       text NOT NULL,
    name       text NOT NULL,
    ascii_name text NOT NULL,
    PRIMARY KEY (country, code)
);

CREATE TABLE gazetteer_cities (
    geoname_id      integer PRIMARY KEY,
    name            text NOT NULL,
    ascii_name      text NOT NULL,
    alternate_names text[] NOT NULL,
    country         text NOT NULL,
    admin1          text NOT NULL,
    lat             double precision NOT NULL,
    lng             double precision NOT NULL,
    population      bigint NOT NULL,
    feature_code    text NOT NULL
);

CREATE INDEX gazetteer_cities_by_country ON gazetteer_cities (country, admin1, population DESC);
CREATE INDEX gazetteer_cities_by_lat ON gazetteer_cities (lat);

-- One row per distinct matching key (name_key in geonames.py) of each city.
CREATE TABLE gazetteer_names (
    key        text NOT NULL,
    geoname_id integer NOT NULL REFERENCES gazetteer_cities ON DELETE CASCADE,
    PRIMARY KEY (key, geoname_id)
);

CREATE INDEX gazetteer_names_trigram ON gazetteer_names USING gin (key gin_trgm_ops);

-- What was loaded, so a load runs once and the files can be traced back.
CREATE TABLE gazetteer_sources (
    file      text PRIMARY KEY,
    sha256    text NOT NULL,
    rows      integer NOT NULL,
    loaded_at timestamptz NOT NULL DEFAULT now()
);
