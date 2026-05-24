import { vi } from "vitest";
import { signAuthToken } from "../auth.js";

const unexpectedDbCall = () => {
  throw new Error("Unexpected DB call in unit test. Stub pool.query/pool.connect for this test.");
};

export const mockPool = {
  query: vi.fn(unexpectedDbCall),
  connect: vi.fn(unexpectedDbCall),
};

export function resetPoolMocks() {
  mockPool.query.mockReset();
  mockPool.connect.mockReset();
  mockPool.query.mockImplementation(unexpectedDbCall);
  mockPool.connect.mockImplementation(unexpectedDbCall);
}

export async function loadAppFresh() {
  process.env.VITEST = "1";
  vi.resetModules();
  const mod = await import("../index.js");
  return mod.app;
}

export function authHeader() {
  const username = process.env.ADMIN_USERNAME || "admin";
  return { Authorization: `Bearer ${signAuthToken(username)}` };
}

export function makeMockClient() {
  const query = vi.fn(unexpectedDbCall);
  return {
    query,
    release: vi.fn(),
  };
}
