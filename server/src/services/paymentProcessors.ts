/**
 * Payment processor research registry (not an assumption that Stripe is chosen).
 * All live collection remains disabled.
 * Final-launch preference: specialty merchant processors (see merchantProcessors.ts).
 */

import { recommendMerchantProcessors } from "./merchantProcessors.js";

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
  const merchant = recommendMerchantProcessors();
  const merchantIds = new Set(merchant.processors.map((p) => p.id));
  // Map paypal_braintree naming overlap
  merchantIds.add("paypal_braintree");
  return {
    processors: [
      ...merchant.processors.map((p) => ({
        id: p.id,
        label: p.label,
        fit: (p.fit === "not_recommended_default" ? "not_recommended_yet" : p.fit) as ProcessorRecommendation["fit"],
        estimatedMonthlyPlatformFeeUsd: p.estimatedFees,
        perTransaction: "Quote / underwriting",
        notes: p.notes,
        liveReady: false as const,
      })),
      ...PAYMENT_PROCESSOR_RESEARCH.filter((p) => !merchantIds.has(p.id)),
    ],
    recommendation: merchant.recommendation,
    defaultProvider: null,
    stripeIsDefault: false,
    braintreeIsDefault: false,
    authorizeNetIsDefault: false,
    merchantApplicationPacket: merchant.applicationPacket,
    livePayments: false,
  };
}
