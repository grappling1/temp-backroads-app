export interface PaymentAdapter {
  createCheckoutSession(input: {
    userId: string;
    planId: string;
  }): Promise<{ provider: string; status: string; message: string }>;
}

export const mockPaymentsAdapter: PaymentAdapter = {
  async createCheckoutSession() {
    return {
      provider: "mock",
      status: "disabled",
      message:
        "Live payments are not enabled. Billing UI is a technical shell only until owner authorization.",
    };
  },
};

export function getPaymentsAdapter(): PaymentAdapter {
  return mockPaymentsAdapter;
}
