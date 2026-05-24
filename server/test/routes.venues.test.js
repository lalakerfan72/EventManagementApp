import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authHeader, loadAppFresh, mockPool, resetPoolMocks } from "./helpers.js";

vi.mock("../db.js", () => ({ default: mockPool }));

describe("venues routes", () => {
  beforeEach(() => {
    resetPoolMocks();
  });

  it("GET /api/venues returns rows", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // get venues pk
      .mockResolvedValueOnce({ rows: [] }) // get events pk
      .mockResolvedValueOnce({ rows: [{ id: "v1", name: "Temple", event_count: 2 }] });
    const app = await loadAppFresh();
    const res = await request(app).get("/api/venues");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: "v1", name: "Temple", event_count: 2 }]);
  });

  it("POST /api/venues validates name", async () => {
    const app = await loadAppFresh();
    const res = await request(app).post("/api/venues").set(authHeader()).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Name is required/i);
  });

  it("POST /api/venues returns 500 when insert fails", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockRejectedValueOnce(new Error("insert failed"));
    const app = await loadAppFresh();
    const res = await request(app).post("/api/venues").set(authHeader()).send({ name: "Temple" });
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/Failed to create venue/i);
  });

  it("GET /api/venues/:id/events returns 404 when venue missing", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({ rows: [] }); // venue lookup
    const app = await loadAppFresh();
    const res = await request(app).get("/api/venues/abc/events");
    expect(res.status).toBe(404);
  });

  it("DELETE /api/venues/:id returns 404 when venue not found", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockResolvedValueOnce({ rows: [] }) // delete returns none
      .mockResolvedValueOnce({ rows: [] }); // exists
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/venues/missing").set(authHeader());
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Venue not found/i);
  });

  it("DELETE /api/venues/:id returns conflict for linked events", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockResolvedValueOnce({ rows: [] }) // delete returns none
      .mockResolvedValueOnce({ rows: [{ ok: 1 }] }); // exists
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/venues/v1").set(authHeader());
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/cannot be deleted/i);
  });

  it("DELETE /api/venues/:id returns 500 when delete fails", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // venues pk
      .mockRejectedValueOnce(new Error("delete failed"));
    const app = await loadAppFresh();
    const res = await request(app).delete("/api/venues/v1").set(authHeader());
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/Failed to delete venue/i);
  });
});
