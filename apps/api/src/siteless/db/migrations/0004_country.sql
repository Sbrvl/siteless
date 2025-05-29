-- Searches run in any country (decision D17). Everything stored before this was Canadian.
ALTER TABLE plans ADD COLUMN country text NOT NULL DEFAULT 'CA' CHECK (country ~ '^[A-Z]{2}$');
ALTER TABLE plans ALTER COLUMN country DROP DEFAULT;
UPDATE plans SET plan = plan || '{"country": "CA"}' WHERE NOT plan ? 'country';

ALTER TABLE runs ADD COLUMN country text NOT NULL DEFAULT 'CA' CHECK (country ~ '^[A-Z]{2}$');
ALTER TABLE runs ALTER COLUMN country DROP DEFAULT;
UPDATE runs SET plan = plan || '{"country": "CA"}' WHERE NOT plan ? 'country';

ALTER TABLE places ADD COLUMN country text NOT NULL DEFAULT 'CA' CHECK (country ~ '^[A-Z]{2}$');
ALTER TABLE places ALTER COLUMN country DROP DEFAULT;

-- Dedupe matches within one country: "Richmond, BC" and "Richmond" in England are not one place.
DROP INDEX places_city_phone_idx;
CREATE INDEX places_city_phone_idx ON places (country, lower(city), region, phone_e164)
    WHERE phone_e164 IS NOT NULL;
DROP INDEX places_city_address_idx;
CREATE INDEX places_city_address_idx ON places (country, lower(city), region, address_key);
