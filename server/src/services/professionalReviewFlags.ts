/** Flags that require professional review — never auto-negotiate around these alone. */

export const PROFESSIONAL_REVIEW_FLAGS = [
  {
    id: "lawsuit",
    label: "Lawsuit / active litigation",
    severity: "critical",
    message: "Active or threatened lawsuit indicators require professional review before negotiation outreach.",
  },
  {
    id: "judgment",
    label: "Judgment",
    severity: "critical",
    message: "A judgment may change rights and remedies — refer for professional review.",
  },
  {
    id: "garnishment",
    label: "Garnishment",
    severity: "critical",
    message: "Wage or account garnishment signals require professional review.",
  },
  {
    id: "bankruptcy",
    label: "Bankruptcy",
    severity: "critical",
    message: "Bankruptcy involvement must be reviewed by a qualified professional before debt negotiation steps.",
  },
  {
    id: "uncertain_ownership",
    label: "Uncertain debt ownership",
    severity: "high",
    message: "Creditor/collector ownership is unclear — validate ownership before negotiating.",
  },
  {
    id: "time_barred",
    label: "Possibly time-barred",
    severity: "high",
    message:
      "The obligation may be time-barred under applicable law. Do not restart the clock via acknowledgment without professional guidance.",
  },
] as const;

export type ProfessionalReviewFlagId = (typeof PROFESSIONAL_REVIEW_FLAGS)[number]["id"];

export function isProfessionalReviewFlag(id: string): id is ProfessionalReviewFlagId {
  return PROFESSIONAL_REVIEW_FLAGS.some((f) => f.id === id);
}

export function evaluateProfessionalReviewFlags(input: {
  notes?: string | null;
  accountStatus?: string | null;
  isCollection?: boolean;
  explicitFlags?: string[];
}): Array<{ id: ProfessionalReviewFlagId; label: string; severity: string; message: string }> {
  const text = `${input.notes || ""} ${input.accountStatus || ""}`.toLowerCase();
  const found = new Set<ProfessionalReviewFlagId>();

  for (const f of input.explicitFlags || []) {
    if (isProfessionalReviewFlag(f)) found.add(f);
  }

  if (/\b(lawsuit|litigation|summons|sued|complaint filed)\b/.test(text)) found.add("lawsuit");
  if (/\b(judgment|judgement)\b/.test(text)) found.add("judgment");
  if (/\b(garnish|garnishment|levy)\b/.test(text)) found.add("garnishment");
  if (/\b(bankrupt|chapter\s*7|chapter\s*13)\b/.test(text)) found.add("bankruptcy");
  if (/\b(unknown owner|uncertain ownership|sold.*debt|who owns)\b/.test(text)) found.add("uncertain_ownership");
  if (/\b(time[- ]?barred|statute of limitations|sol expired)\b/.test(text)) found.add("time_barred");

  return PROFESSIONAL_REVIEW_FLAGS.filter((f) => found.has(f.id)).map((f) => ({
    id: f.id,
    label: f.label,
    severity: f.severity,
    message: f.message,
  }));
}
