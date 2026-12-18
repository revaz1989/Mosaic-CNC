import { describe, expect, it, vi } from "vitest";
import type { User } from "@/generated/prisma";
import { canUseProtectedApp } from "@/lib/auth/current-user";

vi.mock("@/lib/auth/cookies", () => ({ readSessionCookie: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ validateSessionToken: vi.fn() }));

function user(overrides: Partial<User> = {}): User {
  return {
    id: "user_1",
    customerId: null,
    email: "qa@example.com",
    name: "QA",
    passwordHash: "hash",
    passwordAlgo: "argon2id",
    role: "ADMIN",
    isActive: true,
    mustChangePassword: false,
    locale: "ka",
    lastLoginAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("canUseProtectedApp", () => {
  it("rejects missing and forced-password-change users", () => {
    expect(canUseProtectedApp(null)).toBe(false);
    expect(canUseProtectedApp(user({ mustChangePassword: true }))).toBe(false);
  });

  it("allows active users after password change", () => {
    expect(canUseProtectedApp(user())).toBe(true);
  });
});
