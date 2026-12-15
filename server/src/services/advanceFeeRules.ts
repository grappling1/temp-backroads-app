/**
 * Advance-fee / CROA-oriented billing gates (foundation).
 * Not legal advice — blocks unsafe commercial patterns until counsel authorizes.
 */

export type AdvanceFeeCheck = {
  allowed: boolean;
  code: string;
  message: string;
};

export function evaluateAdvanceFeeRules(input: {
  serviceDivision: string;
  chargeBeforeServiceDelivery: boolean;
  jurisdictionCommerciallyApproved: boolean;
  livePaymentsEnabled: boolean;
}): AdvanceFeeCheck[] {
  const checks: AdvanceFeeCheck[] = [];

  if (input.livePaymentsEnabled) {
    checks.push({
      allowed: false,
      code: "live_payments_gated",
      message: "Live payments remain gated pending owner authorization.",
    });
  } else {
    checks.push({
      allowed: true,
      code: "live_payments_off",
      message: "Live payments disabled — checkout cannot collect funds.",
    });
  }

  if (!input.jurisdictionCommerciallyApproved) {
    checks.push({
      allowed: false,
      code: "jurisdiction_not_approved",
      message: "Jurisdiction is not commercially approved; paid service offers must stay provisional.",
    });
  }

  if (input.serviceDivision === "credit_repair" && input.chargeBeforeServiceDelivery) {
    checks.push({
      allowed: false,
      code: "advance_fee_credit_repair",
      message:
        "Advance fees for credit-repair-style services are blocked pending verified CROA/compliance authorization. Do not charge before contracted services are delivered.",
    });
  }

  if (input.serviceDivision === "debt_settlement" && input.chargeBeforeServiceDelivery) {
    checks.push({
      allowed: false,
      code: "advance_fee_debt_settlement",
      message:
        "Advance settlement fees are blocked pending jurisdiction-specific compliance review. Customer pays creditors directly for settlements tracked in-platform.",
    });
  }

  return checks;
}

export function canOfferPaidCheckout(checks: AdvanceFeeCheck[]): boolean {
  return checks.every((c) => c.allowed);
}
