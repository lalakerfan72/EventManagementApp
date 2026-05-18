-- 4. Event_artists: lineup rows for an event (many per event).
--
-- Each row has an auto-generated UUID primary key (`id`). The application only supplies
-- `event_id` (after the event row exists) and `artist_id`. `inserted_at` defaults at insert time
-- so lineup order matches the order rows are saved.
CREATE TABLE event_artists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    inserted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX event_artists_event_id_idx ON event_artists (event_id);
