import type { AuthUser } from "../middleware/auth.js";

/** Coarse permission matrix for admin/ops exception-based operations. */
export const PERMISSIONS = {
  "admin.overview": ["admin", "ops"],
  "admin.customers": ["admin", "ops"],
  "admin.cases": ["admin", "ops"],
  "admin.queues": ["admin", "ops"],
  "admin.notifications": ["admin", "ops"],
  "admin.calendar": ["admin", "ops"],
  "admin.catalog.read": ["admin", "ops"],
  "admin.catalog.write": ["admin"],
  "admin.billing": ["admin"],
  "admin.payment_eligibility": ["admin", "ops"],
  "admin.jurisdictions.read": ["admin", "ops"],
  "admin.jurisdictions.write": ["admin"],
  "admin.agreements": ["admin", "ops"],
  "admin.creditors": ["admin", "ops"],
  "admin.ai_usage": ["admin", "ops"],
  "admin.integrations": ["admin"],
  "admin.audit": ["admin"],
  "admin.settings": ["admin"],
} as const;

export type Permission = keyof typeof PERMISSIONS;

export function roleHasPermission(role: AuthUser["role"], permission: Permission): boolean {
  const allowed = PERMISSIONS[permission] as readonly string[];
  return allowed.includes(role);
}

export function assertPermission(user: AuthUser | undefined, permission: Permission): boolean {
  if (!user) return false;
  return roleHasPermission(user.role, permission);
}
