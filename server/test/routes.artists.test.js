import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authHeader, loadAppFresh, mockPool, resetPoolMocks } from "./helpers.js";

vi.mock("../db.js", () => ({ default: mockPool }));

describe("artists routes", () => {
  beforeEach(() => {
    resetPoolMocks();
  });

  it("GET /api/artists returns rows", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockResolvedValueOnce({ rows: [{ id: "a1", name: "DJ Test", event_count: 1 }] });
    const app = await loadAppFresh();
    const res = await request(app).get("/api/artists");
    expect(res.status).toBe(200);
    expect(res.body[0].name).toBe("DJ Test");
  });

  it("POST /api/artists validates name", async () => {
    const app = await loadAppFresh();
    const res = await request(app).post("/api/artists").set(authHeader()).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Name is required/i);
  });

  it("POST /api/artists returns 500 when insert fails", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockRejectedValueOnce(new Error("insert failed"));
    const app = await loadAppFresh();
    const res = await request(app).post("/api/artists").set(authHeader()).send({ name: "DJ Test" });
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/Failed to create artist/i);
  });

  it("GET /api/artists/:id/events reads from event_artists join", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockResolvedValueOnce({ rows: [{ id: "a1", name: "DJ Test" }] }) // artist lookup
      .mockResolvedValueOnce({
        rows: [{ id: "e1", title: "Set", event_date: "2026-01-01", venue_name: "Temple" }],
      });
    const app = await loadAppFresh();
    const res = await request(app).get("/api/artists/a1/events");
    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(mockPool.query.mock.calls[4][0]).toContain("FROM event_artists ea");
  });

  it("DELETE /api/artists/:id returns 404 when artist not found", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockResolvedValueOnce({ rows: [] }) // delete returns none
      .mockResolvedValueOnce({ rows: [] }); // exists
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/artists/missing").set(authHeader());
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Artist not found/i);
  });

  it("DELETE /api/artists/:id returns 409 when linked via event_artists", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockResolvedValueOnce({ rows: [] }) // delete blocked by join links
      .mockResolvedValueOnce({ rows: [{ ok: 1 }] }); // exists
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/artists/a1").set(authHeader());
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/cannot be deleted/i);
  });

  it("DELETE /api/artists/:id returns 500 when delete fails", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // artists pk
      .mockRejectedValueOnce(new Error("delete failed"));
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/artists/a1").set(authHeader());
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/Failed to delete artist/i);
  });
});
