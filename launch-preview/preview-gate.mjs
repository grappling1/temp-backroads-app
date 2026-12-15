/**
 * Server-only preview password gate.
 * Password comes from ADMIN_PASSWORD (bound via app secrets) — never ship the value in public/.
 * Local fallback is for VM screenshot only; production preview requires the secret.
 */

export function getPreviewPassword() {
  return process.env.ADMIN_PASSWORD || "";
}

export function previewPasswordConfigured() {
  return Boolean(getPreviewPassword());
}

export function checkPreviewPassword(candidate) {
  const expected = getPreviewPassword();
  if (!expected) {
    // Without a bound secret, allow access in local/dev so the preview can be screenshotted;
    // published public apps should bind ADMIN_PASSWORD before sharing widely.
    return process.env.NODE_ENV !== "production";
  }
  return typeof candidate === "string" && candidate.length > 0 && candidate === expected;
}
