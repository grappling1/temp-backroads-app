/**
 * AI adapters — mock default; OpenAI production-capable path gated by LIVE_AI_SPEND.
 */

import {
  checkAiRateLimit,
  redactSensitive,
  validateAdvisorStructured,
  type AdvisorStructured,
} from "../services/aiSafety.js";
import { openAiAdapter } from "./openai.js";

export interface AiAdviceRequest {
  context: string;
  question?: string;
  userId?: string;
  structured?: boolean;
  workflow?: string;
}

export interface AiAdviceResult {
  provider: string;
  insight: string;
  disclaimer: string;
  redacted: boolean;
  liveSpend: boolean;
  rateLimit?: { remaining: number; resetAt: string };
  structured?: AdvisorStructured | null;
  meta?: Record<string, unknown>;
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
        " Anthropic adapter stub only. Prefer OpenAI production path when authorized.",
      liveSpend: false,
    };
  },
};

export function getAiAdapter(provider?: string): AiAdapter {
  const name = (provider || process.env.AI_ADAPTER || process.env.AI_PROVIDER || "openai").toLowerCase();
  if (name === "mock") return mockAiAdapter;
  if (name === "anthropic" || name === "anthropic-stub") return anthropicStubAdapter;
  if (name === "openai" || name === "openai-stub") return openAiAdapter;
  return openAiAdapter;
}
