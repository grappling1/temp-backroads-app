import { NEGOTIATION_STRATEGIES, type NegotiationStrategyId } from "./negotiationStrategies.js";

export function draftNegotiationOutreach(input: {
  firstName?: string | null;
  lastName?: string | null;
  creditorName: string;
  strategy: NegotiationStrategyId | string;
  accountNumberLast4?: string | null;
  balanceCents?: number | null;
  offeredAmountCents?: number | null;
  customerStatement?: string | null;
  hardshipNotes?: string | null;
}): { subject: string; body: string; provider: string; disclaimer: string } {
  const strategy = NEGOTIATION_STRATEGIES.find((s) => s.id === input.strategy);
  const name = [input.firstName, input.lastName].filter(Boolean).join(" ") || "Consumer";
  const account = input.accountNumberLast4 ? ` ending ${input.accountNumberLast4}` : "";
  const balance =
    input.balanceCents != null ? `$${(input.balanceCents / 100).toLocaleString()}` : "the reported balance";
  const offer =
    input.offeredAmountCents != null
      ? `$${(input.offeredAmountCents / 100).toLocaleString()}`
      : "an amount within my documented capacity";

  const subject = `${strategy?.label || "Negotiation"} regarding ${input.creditorName}${account}`;

  const body = `To: ${input.creditorName}

Re: ${strategy?.label || "Account negotiation"} — account${account}

Dear Creditor / Servicer,

My name is ${name}. I am writing regarding the account referenced above with a balance of approximately ${balance}.

Strategy: ${strategy?.label || input.strategy}
${strategy?.description || ""}

${input.customerStatement?.trim() || "I request that you consider the proposal below based on my current financial circumstances."}

Proposed figure for discussion (not a binding acceptance): ${offer}

${input.hardshipNotes?.trim() ? `Hardship / capacity context:\n${input.hardshipNotes.trim()}\n` : ""}
Important:
- This letter is a DRAFT prepared in-platform for my review.
- It does not authorize payment, accept settlement terms, or create a binding agreement.
- Any payment, if later approved by me, would be made by me directly to the creditor — not through escrow.
${input.strategy === "pay_for_delete" ? "- Pay-for-delete is exploratory only and is never guaranteed.\n" : ""}
Please respond in writing with any counterproposal.

Sincerely,
${name}

---
DRAFT ONLY — mock AI/mail. Not legal advice. No live creditor submission occurred.
`;

  return {
    subject,
    body,
    provider: "mock-ai",
    disclaimer:
      "Mock AI draft only. Not legal or financial advice. Treydora does not accept terms, authorize payments, or commit the customer.",
  };
}

export function draftSettlementConfirmationTerms(input: {
  creditorName: string;
  originalBalanceCents: number;
  settledAmountCents: number;
  paymentDueOn?: string | null;
  writtenTerms?: string | null;
}): { subject: string; body: string } {
  const original = `$${(input.originalBalanceCents / 100).toLocaleString()}`;
  const settled = `$${(input.settledAmountCents / 100).toLocaleString()}`;
  const pct = input.originalBalanceCents
    ? Math.round((input.settledAmountCents / input.originalBalanceCents) * 1000) / 10
    : null;

  return {
    subject: `Settlement terms worksheet — ${input.creditorName}`,
    body: `Settlement confirmation worksheet (in-platform documentation only)

Creditor: ${input.creditorName}
Original balance: ${original}
Settled amount (proposed/agreed for tracking): ${settled}${pct != null ? ` (${pct}% of original)` : ""}
Payment due (tracking): ${input.paymentDueOn || "TBD"}

Written terms / notes:
${input.writtenTerms?.trim() || "(Customer to attach or paste written creditor terms when available.)"}

Customer payment reminder:
- Customer pays the creditor directly.
- Treydora does not escrow funds or authorize payments.
- Customer approval is required before marking terms as customer-approved.
- Forgiven/canceled debt may have tax consequences — this is a flag only, not tax advice.

DRAFT / TRACKING ONLY — no live settlement processing.
`,
  };
}
