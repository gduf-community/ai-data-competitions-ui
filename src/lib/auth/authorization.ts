import type { UserRole } from "@/lib/types";

import { dedupeRoles, normalizeUserRole } from "@/lib/auth/role-utils";

export type RoleCarrier =
  | UserRole
  | UserRole[]
  | {
      role?: UserRole;
      roles?: UserRole[];
    };

function resolveRoles(input: RoleCarrier) {
  if (Array.isArray(input)) {
    return dedupeRoles(input);
  }

  if (typeof input === "string") {
    return [normalizeUserRole(input)];
  }

  const roles = input.roles?.length ? input.roles : input.role ? [input.role] : [];
  return dedupeRoles(roles);
}

export function hasRole(input: RoleCarrier, role: UserRole) {
  const normalizedRole = normalizeUserRole(role);
  return resolveRoles(input).includes(normalizedRole);
}

export function canAccessDashboard(input: RoleCarrier) {
  const roles = resolveRoles(input);
  return roles.some((role) =>
    [
      "super_admin",
      "temporary_admin",
      "business_admin",
      "competition_admin",
      "analytics_viewer",
      "security_admin",
      "supervisor",
    ].includes(role),
  );
}
