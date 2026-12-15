/**
 * Fee eligibility / CROA-oriented billing policy helpers.
 * Not legal advice — configurable pricing stays provisional until counsel + owner approve.
 */

export type FeePolicyRule = {
  code: string;
  division: string;
  allowedWhen: string;
  blockedWhen: string;
  refundPolicyHint: string;
};

export const FEE_POLICY_RULES: FeePolicyRule[] = [
  {
    code: "croa_performance",
    division: "credit_repair",
    allowedWhen:
      "Completed contracted services documented; no advance fee for credit-repair-style work until counsel authorizes a compliant model.",
    blockedWhen: "Charge before service delivery; unverified jurisdiction; LIVE_PAYMENTS without owner auth.",
    refundPolicyHint: "Cancellations/refunds must follow executed agreement language reviewed by counsel.",
  },
  {
    code: "settlement_fee",
    division: "debt_settlement",
    allowedWhen:
      "Where jurisdiction permits settlement fees after documented results; customer still pays creditors directly for settlement amounts tracked in-platform.",
    blockedWhen: "Advance settlement fees; fake commercial approval; misclassifying repair as settlement.",
    refundPolicyHint: "Settlement service fees (if ever enabled) need written cancel/refund terms per state.",
  },
  {
    code: "platform_subscription",
    division: "platform",
    allowedWhen: "Software/platform access clearly distinct from regulated credit-repair performance fees.",
    blockedWhen: "Marketing that implies regulated results for a platform-only fee without disclosures.",
    refundPolicyHint: "Configurable plan pricing; refunds per plan terms once commercially offered.",
  },
];

export type PricingConfig = {
  plansProvisional: true;
  currency: "USD";
  creditRepairMonthlyCents: number;
  debtNegotiationMonthlyCents: number;
  foundationMonthlyCents: number;
  settlementSuccessFeeBps: number | null;
  notes: string;
};

export function defaultPricingConfig(): PricingConfig {
  return {
    plansProvisional: true,
    currency: "USD",
    creditRepairMonthlyCents: Number(process.env.PRICE_CREDIT_REPAIR_CENTS || 9900),
    debtNegotiationMonthlyCents: Number(process.env.PRICE_DEBT_NEGOTIATION_CENTS || 14900),
    foundationMonthlyCents: Number(process.env.PRICE_FOUNDATION_CENTS || 0),
    settlementSuccessFeeBps: null, // null = not offered until counsel/jurisdiction clear
    notes:
      "All prices configurable via env / billing_plans. Commercially offered flags remain false until owner + counsel approve.",
  };
}

export function evaluateFeeEligibility(input: {
  division: string;
  serviceCompleted: boolean;
  jurisdictionCommerciallyApproved: boolean;
  chargeBeforeServiceDelivery: boolean;
}): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.jurisdictionCommerciallyApproved) {
    reasons.push("Jurisdiction not commercially approved.");
  }
  if (input.division === "credit_repair" && input.chargeBeforeServiceDelivery) {
    reasons.push("Advance fee for credit repair blocked (CROA-oriented gate).");
  }
  if (input.division === "debt_settlement" && input.chargeBeforeServiceDelivery) {
    reasons.push("Advance settlement fee blocked pending compliance review.");
  }
  if ((input.division === "credit_repair" || input.division === "debt_settlement") && !input.serviceCompleted) {
    reasons.push("Performance/completed-service billing preferred; service not marked completed.");
  }
  return { eligible: reasons.length === 0, reasons };
}
