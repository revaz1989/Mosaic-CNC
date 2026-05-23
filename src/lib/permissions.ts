import { PERMISSIONS, type Permission } from "@/config/permissions";
import type { UserRole } from "@/generated/prisma";
import { ForbiddenError } from "@/lib/errors";

export type { Permission };

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly UserRole[]).includes(role);
}

/** Throws ForbiddenError if the role lacks the permission. */
export function assertPermission(role: UserRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new ForbiddenError();
  }
}

/** Returns the subset of permissions granted to a role (handy for the UI). */
export function permissionsForRole(role: UserRole): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) =>
    hasPermission(role, p),
  );
}
