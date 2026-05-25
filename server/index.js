import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import pool from "./db.js";
import { getAdminConfig, getJwtSecret, handleLogin, requireAuth } from "./auth.js";

const app = express();
const PORT = process.env.PORT || 3001;
function parseCorsOrigins(raw) {
  if (!raw || !String(raw).trim()) return null;
  return String(raw)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const allowedOrigins = process.env.CORS_ORIGINS
  ? new Set(parseCorsOrigins(process.env.CORS_ORIGINS))
  : null;

app.use(
  cors({
    origin(origin, callback) {
      // If no CORS_ORIGINS env var is set, allow all origins (frontend is same-origin)
      if (allowedOrigins === null) {
        callback(null, true);
        return;
      }
      // Otherwise check against the configured allow-list
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("CORS origin not allowed"));
    },
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json());

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.join(__dirname, "../client/dist");

// Serve static files from the built client
app.use(express.static(clientDistPath));

// Fallback to index.html for client-side routing
app.get("/", (req, res) => {
  res.sendFile(path.join(clientDistPath, "index.html"));
});

/** Primary key column on `venues`: `id` (repo scripts) or `venue_id` (alternate DBs). */
let venuesPkColumnCache = null;

async function getVenuesPkColumn() {
  if (venuesPkColumnCache) return venuesPkColumnCache;
  try {
    await pool.query("SELECT id FROM venues LIMIT 0");
    venuesPkColumnCache = "id";
    return venuesPkColumnCache;
  } catch (e) {
    if (e.code !== "42703") throw e;
  }
  try {
    await pool.query("SELECT venue_id FROM venues LIMIT 0");
    venuesPkColumnCache = "venue_id";
    return venuesPkColumnCache;
  } catch (e2) {
    if (e2.code !== "42703") throw e2;
  }
  throw new Error('venues table must have a primary key column named "id" or "venue_id"');
}

/** Primary key on `events`: `id` or `event_id`. */
let eventsPkColumnCache = null;

async function getEventsPkColumn() {
  if (eventsPkColumnCache) return eventsPkColumnCache;
  try {
    await pool.query("SELECT id FROM events LIMIT 0");
    eventsPkColumnCache = "id";
    return eventsPkColumnCache;
  } catch (e) {
    if (e.code !== "42703") throw e;
  }
  try {
    await pool.query("SELECT event_id FROM events LIMIT 0");
    eventsPkColumnCache = "event_id";
    return eventsPkColumnCache;
  } catch (e2) {
    if (e2.code !== "42703") throw e2;
  }
  throw new Error('events table must have a primary key column named "id" or "event_id"');
}

/** Primary key on `artists`: `id` or `artist_id`. */
let artistsPkColumnCache = null;

async function getArtistsPkColumn() {
  if (artistsPkColumnCache) return artistsPkColumnCache;
  try {
    await pool.query("SELECT id FROM artists LIMIT 0");
    artistsPkColumnCache = "id";
    return artistsPkColumnCache;
  } catch (e) {
    if (e.code !== "42703") throw e;
  }
  try {
    await pool.query("SELECT artist_id FROM artists LIMIT 0");
    artistsPkColumnCache = "artist_id";
    return artistsPkColumnCache;
  } catch (e2) {
    if (e2.code !== "42703") throw e2;
  }
  throw new Error('artists table must have a primary key column named "id" or "artist_id"');
}

/** Primary key on `event_artists`: `id` or `event_artist_id`. */
let eventArtistsPkColumnCache = null;

async function getEventArtistsPkColumn() {
  if (eventArtistsPkColumnCache) return eventArtistsPkColumnCache;
  try {
    await pool.query("SELECT id FROM event_artists LIMIT 0");
    eventArtistsPkColumnCache = "id";
    return eventArtistsPkColumnCache;
  } catch (e) {
    if (e.code !== "42703") throw e;
  }
  try {
    await pool.query("SELECT event_artist_id FROM event_artists LIMIT 0");
    eventArtistsPkColumnCache = "event_artist_id";
    return eventArtistsPkColumnCache;
  } catch (e2) {
    if (e2.code !== "42703") throw e2;
  }
  throw new Error('event_artists table must have a primary key column named "id" or "event_artist_id"');
}

let eventsHasFlyerUrlCache;
async function getEventsHasFlyerUrl() {
  if (eventsHasFlyerUrlCache !== undefined) return eventsHasFlyerUrlCache;
  try {
    await pool.query("SELECT flyer_url FROM events LIMIT 0");
    eventsHasFlyerUrlCache = true;
  } catch (e) {
    if (e.code !== "42703") throw e;
    eventsHasFlyerUrlCache = false;
  }
  return eventsHasFlyerUrlCache;
}

let eventsHasFaceBookUrlCache;
async function getEventsHasFaceBookUrl() {
  if (eventsHasFaceBookUrlCache !== undefined) return eventsHasFaceBookUrlCache;
  try {
    await pool.query("SELECT faceBook_url FROM events LIMIT 0");
    eventsHasFaceBookUrlCache = true;
  } catch (e) {
    if (e.code !== "42703") throw e;
    eventsHasFaceBookUrlCache = false;
  }
  return eventsHasFaceBookUrlCache;
}

/** Plain YYYY-MM-DD in API JSON; independent of Node/pg timezone. */
const EVENT_DATE_SELECT = "to_char(e.event_date::date, 'YYYY-MM-DD') AS event_date";

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/login", handleLogin);

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ username: req.user.username });
});

app.get("/api/venues", async (_req, res) => {
  try {
    const pk = await getVenuesPkColumn();
    const epk = await getEventsPkColumn();
    const { rows } = await pool.query(
      `SELECT v.${pk} AS id,
              v.name,
              COUNT(e.${epk})::int AS event_count
       FROM venues v
       LEFT JOIN events e ON e.venue_id = v.${pk}
       GROUP BY v.${pk}, v.name
       ORDER BY v.name`,
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch venues" });
  }
});

app.post("/api/venues", requireAuth, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });
  try {
    const pk = await getVenuesPkColumn();
    const { rows } = await pool.query(
      `INSERT INTO venues (name) VALUES ($1) RETURNING ${pk} AS id, name`,
      [name]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create venue" });
  }
});

app.get("/api/venues/:id/events", async (req, res) => {
  const { id } = req.params;
  try {
    const vpk = await getVenuesPkColumn();
    const epk = await getEventsPkColumn();
    const venueResult = await pool.query(
      `SELECT ${vpk} AS id, name FROM venues WHERE ${vpk} = $1`,
      [id],
    );
    if (venueResult.rows.length === 0) {
      return res.status(404).json({ error: "Venue not found" });
    }
    const venue = venueResult.rows[0];
    const { rows: eventRows } = await pool.query(
      `SELECT e.${epk} AS id,
              e.title,
              ${EVENT_DATE_SELECT}
       FROM events e
       WHERE e.venue_id = $1
       ORDER BY e.event_date DESC NULLS LAST, e.${epk} DESC`,
      [id],
    );
    res.json({
      venue,
      events: eventRows,
      eventCount: eventRows.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to fetch venue events",
      detail: err.message || String(err),
    });
  }
});

app.delete("/api/venues/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const vpk = await getVenuesPkColumn();
    const del = await pool.query(
      `DELETE FROM venues v
       WHERE v.${vpk} = $1
       AND NOT EXISTS (SELECT 1 FROM events e WHERE e.venue_id = v.${vpk})
       RETURNING v.${vpk} AS id`,
      [id],
    );
    if (del.rows.length > 0) {
      return res.status(204).end();
    }
    const exists = await pool.query(
      `SELECT 1 FROM venues WHERE ${vpk} = $1 LIMIT 1`,
      [id],
    );
    if (exists.rows.length === 0) {
      return res.status(404).json({ error: "Venue not found" });
    }
    return res.status(409).json({
      error: "Venue has linked events and cannot be deleted",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to delete venue",
      detail: err.message || String(err),
    });
  }
});

app.get("/api/artists", async (_req, res) => {
  try {
    const apk = await getArtistsPkColumn();
    const { rows } = await pool.query(
      `SELECT a.${apk} AS id,
              a.name,
              COUNT(ea.event_id)::int AS event_count
       FROM artists a
       LEFT JOIN event_artists ea ON ea.artist_id = a.${apk}
       GROUP BY a.${apk}, a.name
       ORDER BY a.name`,
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch artists" });
  }
});

app.post("/api/artists", requireAuth, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });
  try {
    const apk = await getArtistsPkColumn();
    const { rows } = await pool.query(
      `INSERT INTO artists (name) VALUES ($1) RETURNING ${apk} AS id, name`,
      [name],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create artist" });
  }
});

app.get("/api/artists/:id/events", async (req, res) => {
  const { id } = req.params;
  try {
    const apk = await getArtistsPkColumn();
    const epk = await getEventsPkColumn();
    const vpk = await getVenuesPkColumn();
    const artistResult = await pool.query(
      `SELECT ${apk} AS id, name FROM artists WHERE ${apk} = $1`,
      [id],
    );
    if (artistResult.rows.length === 0) {
      return res.status(404).json({ error: "Artist not found" });
    }
    const artist = artistResult.rows[0];
    const { rows: eventRows } = await pool.query(
      `SELECT e.${epk} AS id,
              e.title,
              ${EVENT_DATE_SELECT},
              v.name AS venue_name
       FROM event_artists ea
       JOIN events e ON e.${epk} = ea.event_id
       LEFT JOIN venues v ON e.venue_id = v.${vpk}
       WHERE ea.artist_id = $1
       ORDER BY e.event_date DESC NULLS LAST, e.${epk} DESC`,
      [id],
    );
    res.json({
      artist,
      events: eventRows,
      eventCount: eventRows.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to fetch artist events",
      detail: err.message || String(err),
    });
  }
});

app.delete("/api/artists/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const apk = await getArtistsPkColumn();
    const del = await pool.query(
      `DELETE FROM artists a
       WHERE a.${apk} = $1
       AND NOT EXISTS (SELECT 1 FROM event_artists ea WHERE ea.artist_id = a.${apk})
       RETURNING a.${apk} AS id`,
      [id],
    );
    if (del.rows.length > 0) {
      return res.status(204).end();
    }
    const exists = await pool.query(
      `SELECT 1 FROM artists WHERE ${apk} = $1 LIMIT 1`,
      [id],
    );
    if (exists.rows.length === 0) {
      return res.status(404).json({ error: "Artist not found" });
    }
    return res.status(409).json({
      error: "Artist has linked events and cannot be deleted",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to delete artist",
      detail: err.message || String(err),
    });
  }
});

/** UUID v4 (and similar) tokens from query strings; avoids mis-parsing as NaN. */
const UUID_PARAM_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseIdListParam(raw) {
  if (raw == null || raw === "") return [];
  const s = Array.isArray(raw) ? raw.join(",") : String(raw);
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((token) => {
      if (UUID_PARAM_RE.test(token)) return token;
      const n = Number(token);
      return Number.isNaN(n) ? null : n;
    })
    .filter((v) => v != null);
}

app.get("/api/events", async (req, res) => {
  try {
    const epk = await getEventsPkColumn();
    const vpk = await getVenuesPkColumn();
    const hasFlyer = await getEventsHasFlyerUrl();
    const hasFb = await getEventsHasFaceBookUrl();
    const startDate = req.query.start_date;
    const endDate = req.query.end_date;
    const venueIds = parseIdListParam(req.query.venue_ids);

    const conditions = [];
    const params = [];

    if (startDate) {
      params.push(startDate);
      conditions.push(`e.event_date IS NOT NULL AND e.event_date::date >= $${params.length}::date`);
    }
    if (endDate) {
      params.push(endDate);
      conditions.push(`e.event_date IS NOT NULL AND e.event_date::date <= $${params.length}::date`);
    }
    if (venueIds.length > 0) {
      const placeholders = venueIds.map((id) => {
        params.push(id);
        return `$${params.length}`;
      });
      conditions.push(`e.venue_id IS NOT NULL AND e.venue_id IN (${placeholders.join(", ")})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const graphicSelect = hasFlyer ? "e.flyer_url AS graphic_url" : "NULL::text AS graphic_url";
    const fbSelect = hasFb ? "e.faceBook_url AS facebook_url" : "NULL::text AS facebook_url";

    const { rows: eventRows } = await pool.query(
      `SELECT e.${epk} AS id,
              e.title,
              ${EVENT_DATE_SELECT},
              e.venue_id,
              ${graphicSelect},
              ${fbSelect},
              v.name AS venue_name
       FROM events e
       LEFT JOIN venues v ON e.venue_id = v.${vpk}
       ${whereClause}
       ORDER BY e.event_date DESC NULLS LAST, e.${epk} DESC`,
      params,
    );

    res.json(eventRows);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to fetch events",
      detail: err.message || String(err),
    });
  }
});

async function fetchArtistsForEvent(eventId) {
  const apk = await getArtistsPkColumn();
  const eapk = await getEventArtistsPkColumn();
  const qWithLineupOrder = `SELECT a.${apk} AS id, a.name
       FROM event_artists ea
       JOIN artists a ON ea.artist_id = a.${apk}
       WHERE ea.event_id = $1
       ORDER BY ea.inserted_at ASC NULLS LAST, ea.${eapk}`;
  const qFallbackOrder = `SELECT a.${apk} AS id, a.name
       FROM event_artists ea
       JOIN artists a ON ea.artist_id = a.${apk}
       WHERE ea.event_id = $1
       ORDER BY ea.${eapk}`;
  try {
    const { rows } = await pool.query(qWithLineupOrder, [eventId]);
    return rows;
  } catch (err) {
    // Older DBs may not have `inserted_at` on `event_artists`; fall back to the actual
    // table primary key (`id` or `event_artist_id`) and then to a no-order query.
    if (err.code === "42703") {
      try {
        const { rows } = await pool.query(qFallbackOrder, [eventId]);
        return rows;
      } catch (err2) {
        if (err2.code === "42703") {
          try {
            const { rows } = await pool.query(
              `SELECT a.${apk} AS id, a.name
               FROM event_artists ea
               JOIN artists a ON ea.artist_id = a.${apk}
               WHERE ea.event_id = $1`,
              [eventId],
            );
            return rows;
          } catch (err3) {
            console.warn("event artists query (fallback2):", err3.message);
            return [];
          }
        }
        console.warn("event artists query (fallback):", err2.message);
        return [];
      }
    }
    console.warn("event artists query:", err.message);
    return [];
  }
}

app.get("/api/events/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const epk = await getEventsPkColumn();
    const vpk = await getVenuesPkColumn();
    const hasFlyer = await getEventsHasFlyerUrl();
    const hasFb = await getEventsHasFaceBookUrl();
    const joinVenues = `LEFT JOIN venues v ON e.venue_id = v.${vpk}`;
    const graphicSelect = hasFlyer ? "e.flyer_url AS graphic_url" : "NULL::text AS graphic_url";
    const fbSelect = hasFb ? "e.faceBook_url AS facebook_url" : "NULL::text AS facebook_url";

    const eventDetailSql = `SELECT e.${epk} AS id,
              e.title,
              ${EVENT_DATE_SELECT},
              ${graphicSelect},
              ${fbSelect},
              e.venue_id,
              v.name AS venue_name
       FROM events e
       ${joinVenues}
       WHERE e.${epk} = $1`;

    const eventResult = await pool.query(eventDetailSql, [id]);

    if (eventResult.rows.length === 0) {
      return res.status(404).json({ error: "Event not found" });
    }

    const eventRow = eventResult.rows[0];
    const artistsRows = await fetchArtistsForEvent(id);

    const venueId = eventRow.venue_id ?? null;
    res.json({
      id: eventRow.id,
      title: eventRow.title,
      event_date: eventRow.event_date,
      graphic_url: eventRow.graphic_url,
      facebook_url: eventRow.facebook_url,
      venue: venueId ? { id: venueId, name: eventRow.venue_name } : null,
      artists: artistsRows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to fetch event",
      detail: err.message || String(err),
    });
  }
});

app.post("/api/events", requireAuth, async (req, res) => {
  const { title, event_date, venue_id, artist_ids, facebook_url, flyer_url } = req.body;
  if (!title || !event_date) {
    return res.status(400).json({ error: "Title and event_date are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const epk = await getEventsPkColumn();
    const hasFb = await getEventsHasFaceBookUrl();
    const hasFlyer = await getEventsHasFlyerUrl();

    const columns = ["title"];
    const values = [title];
    const push = (col, val) => {
      columns.push(col);
      values.push(val);
    };

    push("event_date", event_date);
    push("venue_id", venue_id || null);
    if (hasFb) {
      const fb = typeof facebook_url === "string" ? facebook_url.trim() : "";
      push("faceBook_url", fb || null);
    }
    if (hasFlyer) {
      const fu = typeof flyer_url === "string" ? flyer_url.trim() : "";
      push("flyer_url", fu || null);
    }

    const placeholders = values.map((_, i) => `$${i + 1}`).join(", ");
    // 1) Insert into `events`, 2) insert lineup rows into `event_artists` (PK `id` is DB-generated).
    const insertEvent = await client.query(
      `INSERT INTO events (${columns.join(", ")}) VALUES (${placeholders}) RETURNING ${epk} AS id`,
      values,
    );

    const eventId = insertEvent.rows[0].id;

    if (Array.isArray(artist_ids) && artist_ids.length > 0) {
      await client.query(
        `INSERT INTO event_artists (event_id, artist_id)
         SELECT $1, x FROM unnest($2::uuid[]) AS q(x)`,
        [eventId, artist_ids],
      );
    }

    await client.query("COMMIT");
    res.status(201).json({ id: eventId });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Failed to create event" });
  } finally {
    client.release();
  }
});

app.put("/api/events/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { title, event_date, venue_id, artist_ids, facebook_url, flyer_url } = req.body;
  if (!title || !event_date) {
    return res.status(400).json({ error: "Title and event_date are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const epk = await getEventsPkColumn();
    const exists = await client.query(`SELECT 1 FROM events WHERE ${epk} = $1`, [id]);
    if (exists.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Event not found" });
    }

    const hasFb = await getEventsHasFaceBookUrl();
    const hasFlyer = await getEventsHasFlyerUrl();

    const sets = [];
    const vals = [];
    let pi = 1;
    sets.push(`title = $${pi++}`);
    vals.push(title);
    sets.push(`event_date = $${pi++}`);
    vals.push(event_date);
    sets.push(`venue_id = $${pi++}`);
    vals.push(venue_id || null);
    if (hasFb) {
      const fb = typeof facebook_url === "string" ? facebook_url.trim() : "";
      sets.push(`faceBook_url = $${pi++}`);
      vals.push(fb || null);
    }
    if (hasFlyer) {
      const fu = typeof flyer_url === "string" ? flyer_url.trim() : "";
      sets.push(`flyer_url = $${pi++}`);
      vals.push(fu || null);
    }
    vals.push(id);
    await client.query(`UPDATE events SET ${sets.join(", ")} WHERE ${epk} = $${pi}`, vals);

    await client.query("DELETE FROM event_artists WHERE event_id = $1", [id]);

    if (Array.isArray(artist_ids) && artist_ids.length > 0) {
      await client.query(
        `INSERT INTO event_artists (event_id, artist_id)
         SELECT $1, x FROM unnest($2::uuid[]) AS q(x)`,
        [id, artist_ids],
      );
    }

    await client.query("COMMIT");
    res.json({ id });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({
      error: "Failed to update event",
      detail: err.message || String(err),
    });
  } finally {
    client.release();
  }
});

app.delete("/api/events/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const epk = await getEventsPkColumn();
    const del = await pool.query(
      `DELETE FROM events WHERE ${epk} = $1 RETURNING ${epk} AS id`,
      [id],
    );
    if (del.rows.length > 0) {
      return res.status(204).end();
    }
    return res.status(404).json({ error: "Event not found" });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to delete event",
      detail: err.message || String(err),
    });
  }
});

app.get("/api/summary/yearly", async (_req, res) => {
  try {
    const epk = await getEventsPkColumn();
    const [yearResult, venueCountResult, artistCountResult] = await Promise.all([
      pool.query(
        `SELECT
           EXTRACT(YEAR FROM e.event_date)::int AS year,
           COUNT(DISTINCT e.${epk})::int AS event_count,
           COUNT(DISTINCT e.venue_id) FILTER (WHERE e.venue_id IS NOT NULL)::int AS unique_venue_count,
           COUNT(ea.artist_id)::int AS artist_entry_count,
           COUNT(DISTINCT ea.artist_id) FILTER (WHERE ea.artist_id IS NOT NULL)::int AS unique_artist_count
         FROM events e
         LEFT JOIN event_artists ea ON ea.event_id = e.${epk}
         WHERE e.event_date IS NOT NULL
         GROUP BY EXTRACT(YEAR FROM e.event_date)
         ORDER BY year DESC`,
      ),
      pool.query("SELECT COUNT(*)::int AS c FROM venues"),
      pool.query("SELECT COUNT(*)::int AS c FROM artists"),
    ]);
    const mapped = yearResult.rows.map((r) => ({
      year: r.year,
      eventCount: Number(r.event_count),
      uniqueVenues: Number(r.unique_venue_count),
      artistEntries: Number(r.artist_entry_count),
      uniqueArtists: Number(r.unique_artist_count),
    }));
    res.json({
      rows: mapped,
      venueTableCount: Number(venueCountResult.rows[0]?.c) || 0,
      artistTableCount: Number(artistCountResult.rows[0]?.c) || 0,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to fetch yearly summary",
      detail: err.message || String(err),
    });
  }
});

// Catch-all: serve index.html for any unmatched route (client-side routing)
app.get("*", (req, res) => {
  res.sendFile(path.join(clientDistPath, "index.html"));
});

function validateAuthConfig() {
  getJwtSecret();
  getAdminConfig();
}

function startServer() {
  validateAuthConfig();
  return app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

if (!process.env.VITEST) {
  startServer();
}

export { app, startServer };
