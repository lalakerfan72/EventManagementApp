import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authHeader, loadAppFresh, makeMockClient, mockPool, resetPoolMocks } from "./helpers.js";

vi.mock("../db.js", () => ({ default: mockPool }));

describe("events routes", () => {
  beforeEach(() => {
    resetPoolMocks();
  });

  it("GET /api/events returns filtered rows", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockResolvedValueOnce({ rows: [] }) // has flyer
      .mockResolvedValueOnce({ rows: [] }) // has fb
      .mockResolvedValueOnce({
        rows: [{ id: "e1", title: "Ritual", venue_name: "Temple", event_date: "2026-02-01" }],
      });
    const app = await loadAppFresh();
    const res = await request(app).get("/api/events?venue_ids=v1");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    const listSql = mockPool.query.mock.calls[4][0];
    expect(listSql).toMatch(/to_char\(e\.event_date::date,\s*'YYYY-MM-DD'\)/);
    expect(res.body[0].event_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("GET /api/events/:id falls back when inserted_at column missing", async () => {
    const missingColumn = Object.assign(new Error("missing"), { code: "42703" });
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockResolvedValueOnce({ rows: [] }) // has flyer
      .mockResolvedValueOnce({ rows: [] }) // has fb
      .mockResolvedValueOnce({
        rows: [{ id: "e1", title: "Ritual", event_date: "2026-02-01", venue_id: "v1", venue_name: "Temple" }],
      })
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockResolvedValueOnce({ rows: [] }) // event_artists pk
      .mockRejectedValueOnce(missingColumn) // qWithLineupOrder
      .mockResolvedValueOnce({ rows: [{ id: "a1", name: "DJ Test" }] }); // qFallbackOrder
    const app = await loadAppFresh();
    const res = await request(app).get("/api/events/e1");
    expect(res.status).toBe(200);
    expect(res.body.artists).toEqual([{ id: "a1", name: "DJ Test" }]);
  });

  it("POST /api/events validates title and event_date", async () => {
    const app = await loadAppFresh();
    const res = await request(app).post("/api/events").set(authHeader()).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Title and event_date are required/i);
  });

  it("POST /api/events rolls back on event_artists insert failure", async () => {
    const client = makeMockClient();
    client.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: "e1" }] }) // insert event
      .mockRejectedValueOnce(new Error("lineup insert failed")) // event_artists insert
      .mockResolvedValueOnce({}); // ROLLBACK
    mockPool.connect.mockResolvedValue(client);
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }) // has fb
      .mockResolvedValueOnce({ rows: [] }); // has flyer

    const app = await loadAppFresh();
    const res = await request(app).post("/api/events").set(authHeader()).send({
      title: "Ritual",
      event_date: "2026-02-01",
      venue_id: "v1",
      artist_ids: ["a1"],
    });
    expect(res.status).toBe(500);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("DELETE /api/events/:id returns 404 when event not found", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }); // delete returns none
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/events/missing").set(authHeader());
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Event not found/i);
  });

  it("DELETE /api/events/:id returns 500 when delete fails", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockRejectedValueOnce(new Error("delete failed"));
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/events/e1").set(authHeader());
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/Failed to delete event/i);
  });

  it("PUT /api/events/:id rewrites event_artists lineup", async () => {
    const client = makeMockClient();
    client.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ ok: 1 }] }) // exists
      .mockResolvedValueOnce({}) // update events
      .mockResolvedValueOnce({}) // delete old lineup
      .mockResolvedValueOnce({}) // insert new lineup
      .mockResolvedValueOnce({}); // COMMIT
    mockPool.connect.mockResolvedValue(client);
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }) // has fb
      .mockResolvedValueOnce({ rows: [] }); // has flyer

    const app = await loadAppFresh();
    const res = await request(app).put("/api/events/e1").set(authHeader()).send({
      title: "Updated Ritual",
      event_date: "2026-02-02",
      venue_id: "v2",
      artist_ids: ["a2", "a3"],
    });
    expect(res.status).toBe(200);
    expect(client.query).toHaveBeenCalledWith("DELETE FROM event_artists WHERE event_id = $1", ["e1"]);
    expect(
      client.query.mock.calls.some((args) => String(args[0]).includes("INSERT INTO event_artists")),
    ).toBe(true);
  });
});
