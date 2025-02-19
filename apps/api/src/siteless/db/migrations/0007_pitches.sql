-- Outreach pitches (decision D23): the latest draft per place and channel, copied by the user and
-- never sent by siteless. Drafting one also writes an activity row of kind 'pitch'.
CREATE TABLE pitches (
    place_id       bigint NOT NULL REFERENCES places (id) ON DELETE CASCADE,
    channel        text NOT NULL CHECK (channel IN ('email', 'call')),
    language       text NOT NULL CHECK (language ~ '^[a-z]{2,3}$'),
    subject        text NOT NULL DEFAULT '',
    body           text NOT NULL CHECK (body <> ''),
    talking_points text[] NOT NULL DEFAULT '{}',
    drafter        text NOT NULL CHECK (drafter IN ('template', 'llm')),
    notes          text[] NOT NULL DEFAULT '{}',
    -- LLM tokens the draft cost, kept like a run's cost (decision D5); zero for a template.
    input_tokens   integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
    output_tokens  integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
    created_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (place_id, channel)
);
