/**
 * Metro 2–oriented dispute field catalog for in-platform case tracking.
 * These are consumer-facing review aids, not a live bureau submission schema.
 */
export const METRO2_FIELD_CATALOG = [
  {
    key: "accountStatusCode",
    label: "Account status code",
    description: "Reported status of the account (e.g. open, paid, collection).",
    group: "status",
  },
  {
    key: "paymentRating",
    label: "Payment rating",
    description: "Current payment rating as reported by the furnisher.",
    group: "status",
  },
  {
    key: "currentBalanceCents",
    label: "Current balance (cents)",
    description: "Balance the consumer believes should be reported.",
    group: "amounts",
  },
  {
    key: "amountPastDueCents",
    label: "Amount past due (cents)",
    description: "Past-due amount if the consumer disputes the reported figure.",
    group: "amounts",
  },
  {
    key: "creditLimitCents",
    label: "Credit limit (cents)",
    description: "Credit limit the consumer believes is accurate.",
    group: "amounts",
  },
  {
    key: "highCreditCents",
    label: "High credit / high balance (cents)",
    description: "Highest balance the consumer believes was reported incorrectly.",
    group: "amounts",
  },
  {
    key: "dateOpened",
    label: "Date opened",
    description: "Account open date if disputed.",
    group: "dates",
  },
  {
    key: "dateOfFirstDelinquency",
    label: "Date of first delinquency",
    description: "First delinquency date if relevant to the dispute.",
    group: "dates",
  },
  {
    key: "dateClosed",
    label: "Date closed",
    description: "Closed date if the account status/history is disputed.",
    group: "dates",
  },
  {
    key: "accountType",
    label: "Account type",
    description: "Revolving, installment, collection, etc.",
    group: "identity",
  },
  {
    key: "portfolioType",
    label: "Portfolio type",
    description: "Portfolio classification if the consumer believes it is wrong.",
    group: "identity",
  },
  {
    key: "specialComment",
    label: "Special comment",
    description: "Special comment code the consumer believes should apply or be removed.",
    group: "status",
  },
] as const;

export type Metro2FieldKey = (typeof METRO2_FIELD_CATALOG)[number]["key"];

export function isKnownMetro2Key(key: string): key is Metro2FieldKey {
  return METRO2_FIELD_CATALOG.some((f) => f.key === key);
}

/** Keep only catalog keys; coerce values to strings for storage. */
export function sanitizeMetro2Fields(input: Record<string, unknown> | undefined | null): Record<string, string> {
  if (!input || typeof input !== "object") return {};
  const out: Record<string, string> = {};
  for (const field of METRO2_FIELD_CATALOG) {
    if (Object.prototype.hasOwnProperty.call(input, field.key)) {
      const raw = input[field.key];
      if (raw === null || raw === undefined || raw === "") continue;
      out[field.key] = String(raw).slice(0, 120);
    }
  }
  return out;
}
