import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadAppFresh, mockPool, resetPoolMocks } from "./helpers.js";

vi.mock("../db.js", () => ({ default: mockPool }));

describe("summary routes", () => {
  beforeEach(() => {
    resetPoolMocks();
  });

  it("GET /api/summary/yearly maps counters", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockResolvedValueOnce({
        rows: [
          {
            year: 2026,
            event_count: "3",
            unique_venue_count: "2",
            artist_entry_count: "7",
            unique_artist_count: "4",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ c: "8" }] })
      .mockResolvedValueOnce({ rows: [{ c: "9" }] });
    const app = await loadAppFresh();
    const res = await request(app).get("/api/summary/yearly");
    expect(res.status).toBe(200);
    expect(res.body.rows[0]).toEqual({
      year: 2026,
      eventCount: 3,
      uniqueVenues: 2,
      artistEntries: 7,
      uniqueArtists: 4,
    });
    expect(res.body.venueTableCount).toBe(8);
    expect(res.body.artistTableCount).toBe(9);
  });

  it("GET /api/summary/yearly handles db errors", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // events pk
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce({ rows: [{ c: "0" }] })
      .mockResolvedValueOnce({ rows: [{ c: "0" }] });
    const app = await loadAppFresh();
    const res = await request(app).get("/api/summary/yearly");
    expect(res.status).toBe(500);
  });
});
