/** Negotiation strategy catalog — proposals only; never auto-accept or authorize payment. */

export const NEGOTIATION_STRATEGIES = [
  {
    id: "lump_sum",
    label: "Lump-sum settlement offer",
    description: "Propose a one-time payment for less than the full balance, within capacity.",
  },
  {
    id: "payment_plan",
    label: "Payment plan",
    description: "Propose installment payments aligned to monthly surplus capacity.",
  },
  {
    id: "hardship",
    label: "Hardship request",
    description: "Request temporary relief, reduced payments, or hardship consideration.",
  },
  {
    id: "fee_rate",
    label: "Fee / rate reduction request",
    description: "Ask the creditor to reduce fees, APR, or related charges.",
  },
  {
    id: "goodwill",
    label: "Goodwill adjustment",
    description: "Request goodwill consideration based on payment history or circumstances.",
  },
  {
    id: "pay_for_delete",
    label: "Eligible pay-for-delete inquiry",
    description:
      "Explore whether the creditor/collector will consider deletion upon payment — only when eligibility cues exist; never guarantee deletion.",
  },
] as const;

export type NegotiationStrategyId = (typeof NEGOTIATION_STRATEGIES)[number]["id"];

export function isNegotiationStrategy(id: string): id is NegotiationStrategyId {
  return NEGOTIATION_STRATEGIES.some((s) => s.id === id);
}

export const NEGOTIATION_STATUSES = [
  "identified",
  "analyzing",
  "proposal_ready",
  "outreach_drafted",
  "awaiting_creditor",
  "counteroffer_received",
  "customer_review",
  "customer_approved",
  "payment_pending_customer",
  "reporting_verification",
  "resolved",
  "declined",
  "withdrawn",
  "referred_professional",
  "closed_unresolved",
] as const;

export type NegotiationStatus = (typeof NEGOTIATION_STATUSES)[number];

export function isNegotiationStatus(s: string): s is NegotiationStatus {
  return (NEGOTIATION_STATUSES as readonly string[]).includes(s);
}

/** Statuses that mean the case is still active for capacity / duplicate checks. */
export const ACTIVE_NEGOTIATION_STATUSES: NegotiationStatus[] = [
  "identified",
  "analyzing",
  "proposal_ready",
  "outreach_drafted",
  "awaiting_creditor",
  "counteroffer_received",
  "customer_review",
  "customer_approved",
  "payment_pending_customer",
  "reporting_verification",
];

export const BOUNDARY_NOTICE =
  "Treydora drafts and tracks negotiation options only. The system never independently accepts binding terms, authorizes payments, or commits the customer. Customer pays the creditor directly — no escrow.";
