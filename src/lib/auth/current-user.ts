import { cache } from "react";
import type { Permission } from "@/config/permissions";
import type { User } from "@/generated/prisma";
import { UnauthorizedError } from "@/lib/errors";
import { assertPermission, hasPermission } from "@/lib/permissions";
import { readSessionCookie } from "./cookies";
import { validateSessionToken } from "./session";

/**
 * Resolve the current user from the session cookie. Cached per-request so
 * multiple server components in one render share a single DB lookup.
 * Returns null when there is no valid, active session.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = await readSessionCookie();
  if (!token) return null;

  const session = await validateSessionToken(token);
  if (!session || !session.user.isActive) return null;

  return session.user;
});

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requirePermission(permission: Permission): Promise<User> {
  const user = await requireUser();
  assertPermission(user.role, permission);
  return user;
}

export async function currentUserHasPermission(
  permission: Permission,
): Promise<boolean> {
  const user = await getCurrentUser();
  return user ? hasPermission(user.role, permission) : false;
}
