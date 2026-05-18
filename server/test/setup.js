import { beforeEach } from "vitest";

process.env.VITEST = "1";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/testdb";

beforeEach(() => {
  // Per-test mock reset is handled in each test module's harness.
});
