/**
 * High-risk-friendly merchant processor research for credit repair / debt resolution.
 * Explicitly NOT defaulting Stripe, Braintree, or Authorize.net.
 * No merchant applications submitted from this build.
 */

export type MerchantCandidate = {
  id: string;
  label: string;
  fit: "primary_candidate" | "alternative" | "not_recommended_default";
  underwritingFocus: string;
  estimatedFees: string;
  notes: string;
  liveReady: false;
  applicationSubmitted: false;
};

export const MERCHANT_PROCESSOR_CANDIDATES: MerchantCandidate[] = [
  {
    id: "paymentcloud",
    label: "PaymentCloud",
    fit: "primary_candidate",
    underwritingFocus: "Higher-risk / specialty verticals including credit-related services (confirm current appetite)",
    estimatedFees: "Merchant account + gateway residual; quote-based (estimate only)",
    notes: "Strong candidate for credit-repair / debt-resolution MCC conversations. Owner completes underwriting packet — do not misclassify business type.",
    liveReady: false,
    applicationSubmitted: false,
  },
  {
    id: "clarity_merchant",
    label: "Clarity Merchant Services",
    fit: "primary_candidate",
    underwritingFocus: "Specialty / high-risk merchant accounts",
    estimatedFees: "Quote-based; ask for credit services / debt settlement category pricing",
    notes: "Request written confirmation of allowed MCC and advance-fee restrictions before LIVE_PAYMENTS.",
    liveReady: false,
    applicationSubmitted: false,
  },
  {
    id: "paydiverse",
    label: "PayDiverse",
    fit: "alternative",
    underwritingFocus: "Diversified high-risk acquiring",
    estimatedFees: "Quote-based",
    notes: "Evaluate reserve requirements and chargeback thresholds for soft launch volume.",
    liveReady: false,
    applicationSubmitted: false,
  },
  {
    id: "briar_payments",
    label: "Briar Payments",
    fit: "alternative",
    underwritingFocus: "Specialty merchant processing",
    estimatedFees: "Quote-based",
    notes: "Obtain sample merchant application checklist for owner; no binding app from TCI.",
    liveReady: false,
    applicationSubmitted: false,
  },
  {
    id: "stripe",
    label: "Stripe",
    fit: "not_recommended_default",
    underwritingFocus: "Often restrictive for credit repair / debt settlement",
    estimatedFees: "Standard SaaS rates if approved",
    notes: "Do not default. Only revisit if underwriting explicitly clears the use case.",
    liveReady: false,
    applicationSubmitted: false,
  },
  {
    id: "braintree",
    label: "PayPal Braintree",
    fit: "not_recommended_default",
    underwritingFocus: "Consumer wallets; specialty MCC uncertain",
    estimatedFees: "Standard if approved",
    notes: "Do not default for this vertical.",
    liveReady: false,
    applicationSubmitted: false,
  },
  {
    id: "authorize_net",
    label: "Authorize.net",
    fit: "not_recommended_default",
    underwritingFocus: "Gateway only — still needs acquirer",
    estimatedFees: "Gateway + acquirer",
    notes: "Do not default; prefer specialty merchant processors above for underwriting path.",
    liveReady: false,
    applicationSubmitted: false,
  },
];

export function merchantApplicationPacketForOwner() {
  return {
    doNotSubmitFromApp: true,
    misclassificationForbidden: true,
    packet: [
      "Legal entity name, EIN, ownership (25%+), SSN/ITIN for principals as required by acquirer",
      "Business description: credit repair intelligence / debt negotiation software — accurate MCC, no false retail classification",
      "Website / preview URL, support email, refund & cancellation policy drafts",
      "Expected monthly volume, average ticket, max ticket, chargeback plan",
      "Bank voided check / account letters",
      "CROA / advance-fee posture summary (no advance fees for performance credit repair until counsel clears)",
      "Processing statements if migrating",
    ],
    recommendedFirstOutreach: ["paymentcloud", "clarity_merchant"],
    livePayments: false,
  };
}

export function recommendMerchantProcessors() {
  return {
    processors: MERCHANT_PROCESSOR_CANDIDATES,
    stripeIsDefault: false,
    braintreeIsDefault: false,
    authorizeNetIsDefault: false,
    recommendation:
      "Prefer PaymentCloud or Clarity Merchant for underwriting conversations. Do not default Stripe, Braintree, or Authorize.net. No live payments; owner submits any merchant app outside this app.",
    applicationPacket: merchantApplicationPacketForOwner(),
    livePayments: false,
  };
}
