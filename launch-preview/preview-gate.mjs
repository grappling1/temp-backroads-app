/**
 * Server-only preview password gate.
 * Password comes from ADMIN_PASSWORD (bound via app secrets) — never ship the value in public/.
 * Fail closed when ADMIN_PASSWORD is unset — never unlock without a configured secret.
 */

export function getPreviewPassword() {
  return process.env.ADMIN_PASSWORD || "";
}

export function previewPasswordConfigured() {
  return Boolean(getPreviewPassword());
}

export function checkPreviewPassword(candidate) {
  const expected = getPreviewPassword();
  if (!expected) return false;
  return typeof candidate === "string" && candidate.length > 0 && candidate === expected;
}
