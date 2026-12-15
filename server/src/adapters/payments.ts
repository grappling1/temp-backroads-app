/**
 * Abstract payment processor.
 * Live Stripe/Adyen/etc. products/checkout are not enabled — mock / stub only.
 */

import { evaluateAdvanceFeeRules, canOfferPaidCheckout } from "../services/advanceFeeRules.js";
import { recommendPaymentProcessors } from "../services/paymentProcessors.js";

export type PaymentProviderId = "mock" | "stripe_stub" | "adyen_stub" | "braintree_stub";

export interface CheckoutSessionInput {
  userId: string;
  planId: string;
  amountCents?: number;
  serviceDivision?: string;
  jurisdictionCommerciallyApproved?: boolean;
  chargeBeforeServiceDelivery?: boolean;
}

export interface CheckoutSessionResult {
  provider: PaymentProviderId;
  status: "disabled" | "stub_not_configured" | "blocked_advance_fee" | "mock_preview";
  live: false;
  checkoutUrl: string | null;
  message: string;
  planId: string;
  advanceFeeChecks?: ReturnType<typeof evaluateAdvanceFeeRules>;
}

export interface PaymentAdapter {
  name: PaymentProviderId;
  live: boolean;
  createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSessionResult>;
}

function gateCheckout(input: CheckoutSessionInput, provider: PaymentProviderId, baseMessage: string): CheckoutSessionResult {
  if (process.env.LIVE_PAYMENTS === "true") {
    console.warn("[payments] LIVE_PAYMENTS=true but live collection is not authorized in this build.");
  }
  const division = input.serviceDivision || "platform";
  const enforce =
    input.chargeBeforeServiceDelivery === true ||
    division === "credit_repair" ||
    division === "debt_settlement" ||
    process.env.LIVE_PAYMENTS === "true";

  const checks = evaluateAdvanceFeeRules({
    serviceDivision: division,
    chargeBeforeServiceDelivery: input.chargeBeforeServiceDelivery ?? division !== "platform",
    jurisdictionCommerciallyApproved: Boolean(input.jurisdictionCommerciallyApproved),
    livePaymentsEnabled: process.env.LIVE_PAYMENTS === "true",
  });

  if (enforce && !canOfferPaidCheckout(checks)) {
    return {
      provider,
      status: "blocked_advance_fee",
      live: false,
      checkoutUrl: null,
      planId: input.planId,
      advanceFeeChecks: checks,
      message: `Checkout blocked by compliance gates. ${checks
        .filter((c) => !c.allowed)
        .map((c) => c.message)
        .join(" ")}`,
    };
  }
  return {
    provider,
    status: provider === "mock" ? "disabled" : "stub_not_configured",
    live: false,
    checkoutUrl: null,
    planId: input.planId,
    advanceFeeChecks: checks,
    message: baseMessage,
  };
}

export const mockPaymentsAdapter: PaymentAdapter = {
  name: "mock",
  live: false,
  async createCheckoutSession(input) {
    return gateCheckout(
      input,
      "mock",
      "Live payments are not enabled. Abstract mock processor only — no Stripe/Adyen/Braintree products or checkout sessions are created.",
    );
  },
};

export const stripeStubAdapter: PaymentAdapter = {
  name: "stripe_stub",
  live: false,
  async createCheckoutSession(input) {
    return gateCheckout(
      input,
      "stripe_stub",
      "Stripe adapter stub only. No API keys, products, prices, or Checkout Sessions are configured.",
    );
  },
};

export const adyenStubAdapter: PaymentAdapter = {
  name: "adyen_stub",
  live: false,
  async createCheckoutSession(input) {
    return gateCheckout(input, "adyen_stub", "Adyen adapter stub only. Not configured for live collection.");
  },
};

export const braintreeStubAdapter: PaymentAdapter = {
  name: "braintree_stub",
  live: false,
  async createCheckoutSession(input) {
    return gateCheckout(input, "braintree_stub", "Braintree adapter stub only. Not configured for live collection.");
  },
};

export function getPaymentsAdapter(provider?: string): PaymentAdapter {
  const name = (provider || process.env.PAYMENTS_PROVIDER || process.env.PAYMENTS_ADAPTER || "mock").toLowerCase();
  if (name === "stripe" || name === "stripe_stub") return stripeStubAdapter;
  if (name === "adyen" || name === "adyen_stub") return adyenStubAdapter;
  if (name === "braintree" || name === "braintree_stub") return braintreeStubAdapter;
  return mockPaymentsAdapter;
}

export function getPaymentProcessorResearch() {
  return recommendPaymentProcessors();
}
