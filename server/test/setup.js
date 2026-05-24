import { beforeEach } from "vitest";

process.env.VITEST = "1";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/testdb";
process.env.JWT_SECRET = "test-jwt-secret-for-vitest-only";
process.env.ADMIN_USERNAME = "admin";
process.env.ADMIN_PASSWORD_HASH =
  "$2b$10$DdUjg3ZfH04kW.8.8pz4rOHL141aEnmyN6bUDRlJBjbRmei5E8kuq";

beforeEach(() => {
  // Per-test mock reset is handled in each test module's harness.
});
