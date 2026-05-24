import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authHeader, loadAppFresh, mockPool, resetPoolMocks } from "./helpers.js";

vi.mock("../db.js", () => ({ default: mockPool }));

describe("auth routes", () => {
  beforeEach(() => {
    resetPoolMocks();
  });

  it("POST /api/auth/login rejects missing credentials", async () => {
    const app = await loadAppFresh();
    const res = await request(app).post("/api/auth/login").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Username and password are required/i);
  });

  it("POST /api/auth/login rejects invalid password", async () => {
    const app = await loadAppFresh();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ username: "admin", password: "wrong" });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Invalid username or password/i);
  });

  it("POST /api/auth/login returns token for valid credentials", async () => {
    const app = await loadAppFresh();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ username: "admin", password: "testpassword" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.username).toBe("admin");
  });

  it("GET /api/auth/me requires a valid token", async () => {
    const app = await loadAppFresh();
    const unauth = await request(app).get("/api/auth/me");
    expect(unauth.status).toBe(401);

    const authed = await request(app).get("/api/auth/me").set(authHeader());
    expect(authed.status).toBe(200);
    expect(authed.body.username).toBe("admin");
  });

  it("POST /api/venues returns 401 without a token", async () => {
    const app = await loadAppFresh();
    const res = await request(app).post("/api/venues").send({ name: "Temple" });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Unauthorized/i);
  });
});
