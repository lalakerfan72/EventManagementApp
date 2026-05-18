-- 3. Events: core event record. Performing slots are stored separately in `event_artists`, where
--    each lineup row has its own primary key and references this table’s `id`.
CREATE TABLE events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID REFERENCES venues(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    event_date TIMESTAMP NOT NULL,
    faceBook_url TEXT,
    flyer_url TEXT
);