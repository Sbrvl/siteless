-- A plan is made (and priced) before any run spends credits; runs are started from a plan.
CREATE TABLE plans (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    niche      text NOT NULL CHECK (niche <> ''),
    region     text NOT NULL CHECK (region <> ''),
    plan       jsonb NOT NULL,
    estimate   jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE runs ADD COLUMN plan_id uuid REFERENCES plans (id) ON DELETE SET NULL;

-- Lead triage (decision D14).
ALTER TABLE places
    ADD COLUMN status text NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'contacted', 'skipped', 'won')),
    ADD COLUMN note text NOT NULL DEFAULT '' CHECK (length(note) <= 2000);
