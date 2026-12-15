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
    id: "stripe",
    label: "Stripe",
    fit: "primary_candidate",
    estimatedMonthlyPlatformFeeUsd: "$0 platform + usage",
    perTransaction: "~2.9% + $0.30 (US cards; varies)",
    notes:
      "Strong Checkout/Billing APIs and webhook model. Requires owner-authorized account, products/prices, and compliance review before LIVE_PAYMENTS.",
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
    id: "braintree",
    label: "PayPal Braintree",
    fit: "alternative",
    estimatedMonthlyPlatformFeeUsd: "$0 platform + usage",
    perTransaction: "Similar card rates; PayPal wallet optional",
    notes: "Useful if PayPal wallet demand is high. Still requires advance-fee / CROA gating.",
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
      "Keep abstract processor + eligibility gates. Prefer Stripe as first integration candidate after owner auth — do not enable live Checkout until advance-fee rules and jurisdiction commercial approval are cleared.",
    livePayments: false,
  };
}
