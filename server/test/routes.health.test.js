import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadAppFresh, mockPool, resetPoolMocks } from "./helpers.js";

vi.mock("../db.js", () => ({ default: mockPool }));

describe("GET /api/health", () => {
  beforeEach(() => {
    resetPoolMocks();
  });

  it("returns ok status", async () => {
    const app = await loadAppFresh();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
    expect(mockPool.query).not.toHaveBeenCalled();
  });
});
