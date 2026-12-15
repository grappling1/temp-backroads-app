/**
 * Production-capable AI adapter with Treydora safety patterns.
 * Live API spend is GATED — default mock; OpenAI/Anthropic stubs never bill.
 */

import {
  checkAiRateLimit,
  redactSensitive,
  validateAdvisorStructured,
  type AdvisorStructured,
} from "../services/aiSafety.js";

export interface AiAdviceRequest {
  context: string;
  question?: string;
  userId?: string;
  structured?: boolean;
}

export interface AiAdviceResult {
  provider: string;
  insight: string;
  disclaimer: string;
  redacted: boolean;
  liveSpend: false;
  rateLimit?: { remaining: number; resetAt: string };
  structured?: AdvisorStructured | null;
}

export interface AiAdapter {
  name: string;
  live: boolean;
  advise(request: AiAdviceRequest): Promise<AiAdviceResult>;
}

const DISCLAIMER =
  "Not legal, credit, tax, or financial advice. No live bureau or creditor actions. Customer approval required before workflows.";

function buildInsight(question?: string): string {
  return (
    question?.trim() ||
    "Review disputed items for duplicates, confirm account ownership documentation, and keep negotiation notes centralized."
  );
}

export const mockAiAdapter: AiAdapter = {
  name: "mock",
  live: false,
  async advise(request) {
    let rateLimit: { remaining: number; resetAt: string } | undefined;
    if (request.userId) {
      const rl = checkAiRateLimit(request.userId);
      rateLimit = { remaining: rl.remaining, resetAt: rl.resetAt };
      if (!rl.allowed) {
        return {
          provider: "mock",
          insight: "AI rate limit reached for this hour. Try again after the window resets.",
          disclaimer: DISCLAIMER,
          redacted: false,
          liveSpend: false,
          rateLimit,
        };
      }
    }

    const rawInsight = buildInsight(request.question);
    const { text, redacted } = redactSensitive(rawInsight);
    const structuredCandidate = {
      insight: text,
      recommendations: [],
      disclaimer: DISCLAIMER,
    };
    const validated = request.structured ? validateAdvisorStructured(structuredCandidate) : null;

    return {
      provider: "mock",
      insight: text,
      disclaimer: DISCLAIMER + " Mock AI only — LIVE_AI_SPEND disabled.",
      redacted,
      liveSpend: false,
      rateLimit,
      structured: validated?.ok ? validated.data : null,
    };
  },
};

/** OpenAI-compatible stub — never calls the network. */
export const openAiStubAdapter: AiAdapter = {
  name: "openai-stub",
  live: false,
  async advise(request) {
    const base = await mockAiAdapter.advise(request);
    return {
      ...base,
      provider: "openai-stub",
      disclaimer:
        DISCLAIMER +
        " OpenAI adapter stub only. LIVE_AI_SPEND is disabled — no API keys used and no tokens billed.",
      liveSpend: false,
    };
  },
};

/** Anthropic stub — never calls the network. */
export const anthropicStubAdapter: AiAdapter = {
  name: "anthropic-stub",
  live: false,
  async advise(request) {
    const base = await mockAiAdapter.advise(request);
    return {
      ...base,
      provider: "anthropic-stub",
      disclaimer:
        DISCLAIMER +
        " Anthropic adapter stub only. LIVE_AI_SPEND is disabled — no API keys used and no tokens billed.",
      liveSpend: false,
    };
  },
};

export function getAiAdapter(provider?: string): AiAdapter {
  if (process.env.LIVE_AI_SPEND === "true") {
    console.warn("[ai] LIVE_AI_SPEND=true but live providers are not authorized in this build — using stub/mock.");
  }
  const name = (provider || process.env.AI_ADAPTER || process.env.AI_PROVIDER || "mock").toLowerCase();
  if (name === "openai" || name === "openai-stub") return openAiStubAdapter;
  if (name === "anthropic" || name === "anthropic-stub") return anthropicStubAdapter;
  return mockAiAdapter;
}
