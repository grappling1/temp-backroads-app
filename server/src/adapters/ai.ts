export interface AiAdviceRequest {
  context: string;
  question?: string;
}

export interface AiAdviceResult {
  provider: string;
  insight: string;
  disclaimer: string;
}

export interface AiAdapter {
  advise(request: AiAdviceRequest): Promise<AiAdviceResult>;
}

export const mockAiAdapter: AiAdapter = {
  async advise(request) {
    return {
      provider: "mock",
      insight:
        request.question?.trim() ||
        "Review disputed items for duplicates, confirm account ownership documentation, and keep negotiation notes centralized. This is a mock advisor response for technical readiness only.",
      disclaimer:
        "Mock AI only. Not legal, credit, or financial advice. No live bureau or creditor actions are taken.",
    };
  },
};

export function getAiAdapter(): AiAdapter {
  return mockAiAdapter;
}
