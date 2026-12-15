/**
 * Treydora AI safety helpers: redaction, rate limits, structured validation.
 * Live API spend remains gated separately.
 */

import { z } from "zod";

const SENSITIVE =
  /\b(?:\d{3}-\d{2}-\d{4}|\d{9})\b|\b(?:\d{4}[-\s]?){3}\d{4}\b|\b(?:password|ssn|social\s*security)\b/gi;

export function redactSensitive(text: string): { text: string; redacted: boolean; counts: Record<string, number> } {
  let counts = { ssnLike: 0, panLike: 0, keyword: 0 };
  const out = text.replace(SENSITIVE, (match) => {
    if (/^\d{3}-\d{2}-\d{4}$|^\d{9}$/.test(match.replace(/\s/g, ""))) {
      counts.ssnLike += 1;
      return "[REDACTED-SSN]";
    }
    if (/(?:\d{4}[-\s]?){3}\d{4}/.test(match)) {
      counts.panLike += 1;
      return "[REDACTED-PAN]";
    }
    counts.keyword += 1;
    return "[REDACTED]";
  });
  const redacted = out !== text;
  return { text: out, redacted, counts };
}

/** In-memory per-user rate limit for advisor calls (process-local). */
const buckets = new Map<string, { windowStart: number; count: number }>();

export function checkAiRateLimit(userId: string, limit = 30, windowMs = 60 * 60 * 1000): {
  allowed: boolean;
  remaining: number;
  resetAt: string;
} {
  const now = Date.now();
  const cur = buckets.get(userId);
  if (!cur || now - cur.windowStart >= windowMs) {
    buckets.set(userId, { windowStart: now, count: 1 });
    return { allowed: true, remaining: limit - 1, resetAt: new Date(now + windowMs).toISOString() };
  }
  if (cur.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(cur.windowStart + windowMs).toISOString(),
    };
  }
  cur.count += 1;
  return {
    allowed: true,
    remaining: limit - cur.count,
    resetAt: new Date(cur.windowStart + windowMs).toISOString(),
  };
}

export const advisorStructuredSchema = z.object({
  insight: z.string().min(1).max(4000),
  recommendations: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        rationale: z.string(),
        workflow: z.string(),
        href: z.string(),
      }),
    )
    .max(12)
    .default([]),
  disclaimer: z.string().min(1),
});

export type AdvisorStructured = z.infer<typeof advisorStructuredSchema>;

export function validateAdvisorStructured(input: unknown): {
  ok: boolean;
  data?: AdvisorStructured;
  error?: string;
} {
  const parsed = advisorStructuredSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.message };
  return { ok: true, data: parsed.data };
}

/** Reset helper for tests */
export function resetAiRateLimits(): void {
  buckets.clear();
}
