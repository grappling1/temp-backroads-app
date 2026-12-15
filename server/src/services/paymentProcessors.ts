/**
 * Payment processor research registry (not an assumption that Stripe is chosen).
 * All live collection remains disabled.
 */

export type ProcessorRecommendation = {
  id: string;
  label: string;
  fit: "primary_candidate" | "alternative" | "not_recommended_yet";
  estimatedMonthlyPlatformFeeUsd: string;
  perTransaction: string;
  notes: string;
  liveReady: false;
};

export const PAYMENT_PROCESSOR_RESEARCH: ProcessorRecommendation[] = [
  {
    id: "authorize_net",
    label: "Authorize.net",
    fit: "primary_candidate",
    estimatedMonthlyPlatformFeeUsd: "~$25 gateway + processor residual (varies by reseller)",
    perTransaction: "Processor-dependent; often interchange+ or tiered via merchant account",
    notes:
      "Often more flexible for higher-risk / regulated-adjacent verticals when paired with an underwriting-friendly merchant acquirer. Still requires advance-fee / CROA gating and owner underwriting — not enabled.",
    liveReady: false,
  },
  {
    id: "paypal_braintree",
    label: "PayPal Braintree",
    fit: "primary_candidate",
    estimatedMonthlyPlatformFeeUsd: "$0 platform + usage",
    perTransaction: "Card rates + optional PayPal wallet",
    notes:
      "Useful when customers prefer PayPal. Underwriting still required for credit-repair / debt-resolution MCC. Abstract adapter stub only.",
    liveReady: false,
  },
  {
    id: "adyen",
    label: "Adyen",
    fit: "alternative",
    estimatedMonthlyPlatformFeeUsd: "Enterprise / contracted",
    perTransaction: "Interchange++ / contracted",
    notes: "Enterprise-oriented; heavier onboarding. Consider if multi-geo acquiring is required later.",
    liveReady: false,
  },
  {
    id: "stripe",
    label: "Stripe",
    fit: "alternative",
    estimatedMonthlyPlatformFeeUsd: "$0 platform + usage",
    perTransaction: "~2.9% + $0.30 (US cards; varies)",
    notes:
      "Excellent APIs but frequently restrictive for credit-repair / debt-settlement MCC. Do NOT default to Stripe — evaluate after underwriting conversation; keep as alternate stub only.",
    liveReady: false,
  },
  {
    id: "square",
    label: "Square",
    fit: "not_recommended_yet",
    estimatedMonthlyPlatformFeeUsd: "$0–$low",
    perTransaction: "~2.6%–3.3% typical",
    notes: "Simpler SMB tooling; weaker fit for subscription + eligibility-gated regulated services.",
    liveReady: false,
  },
];

export function recommendPaymentProcessors() {
  return {
    processors: PAYMENT_PROCESSOR_RESEARCH,
    recommendation:
      "Do not default to Stripe. Primary candidates for credit-repair / debt-resolution underwriting conversations: Authorize.net (merchant account) and PayPal Braintree. Keep abstract processor + advance-fee / jurisdiction gates. No live Checkout until owner authorizes LIVE_PAYMENTS and counsel clears fee model.",
    defaultProvider: null,
    stripeIsDefault: false,
    livePayments: false,
  };
}
