/**
 * Abstract payment processor.
 * Live Stripe products/checkout are not enabled — mock / stub only.
 */

export type PaymentProviderId = "mock" | "stripe_stub";

export interface CheckoutSessionInput {
  userId: string;
  planId: string;
  amountCents?: number;
}

export interface CheckoutSessionResult {
  provider: PaymentProviderId;
  status: "disabled" | "stub_not_configured" | "mock_preview";
  live: false;
  checkoutUrl: string | null;
  message: string;
  planId: string;
}

export interface PaymentAdapter {
  name: PaymentProviderId;
  live: boolean;
  createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSessionResult>;
  listPlans?(): Promise<Array<{ code: string; name: string; provisional: boolean }>>;
}

export const mockPaymentsAdapter: PaymentAdapter = {
  name: "mock",
  live: false,
  async createCheckoutSession(input) {
    return {
      provider: "mock",
      status: "disabled",
      live: false,
      checkoutUrl: null,
      planId: input.planId,
      message:
        "Live payments are not enabled. Abstract mock processor only — no Stripe products or checkout sessions are created.",
    };
  },
};

/** Stripe stub — never creates live products or Checkout Sessions. */
export const stripeStubAdapter: PaymentAdapter = {
  name: "stripe_stub",
  live: false,
  async createCheckoutSession(input) {
    return {
      provider: "stripe_stub",
      status: "stub_not_configured",
      live: false,
      checkoutUrl: null,
      planId: input.planId,
      message:
        "Stripe adapter stub only. No API keys, products, prices, or Checkout Sessions are configured. Owner authorization required before any live billing.",
    };
  },
};

export function getPaymentsAdapter(provider?: string): PaymentAdapter {
  const name = (provider || process.env.PAYMENTS_PROVIDER || "mock").toLowerCase();
  if (name === "stripe" || name === "stripe_stub") return stripeStubAdapter;
  return mockPaymentsAdapter;
}
