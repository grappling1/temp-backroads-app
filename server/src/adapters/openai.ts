/**
 * Real OpenAI request/response adapter.
 * Paid calls only when LIVE_AI_SPEND=true AND key present AND under monthly ceiling.
 */

import OpenAI from "openai";
import {
  checkAiRateLimit,
  redactSensitive,
  validateAdvisorStructured,
} from "../services/aiSafety.js";
import {
  canSpendAi,
  estimateTokenCostCents,
  preferredOpenAiModel,
  recordAiSpend,
} from "../services/aiSpend.js";
import type { AiAdviceRequest, AiAdviceResult, AiAdapter } from "./ai.js";

const DISCLAIMER =
  "Not legal, credit, tax, or financial advice. No live bureau or creditor actions. Customer approval required before workflows.";

export type OpenAiWorkflow =
  | "advisor"
  | "letter_draft"
  | "incoming_summary"
  | "negotiation_outreach"
  | "dispute_strategy"
  | "recovery_plan";

export function buildOpenAiMessages(request: AiAdviceRequest) {
  const { text: safeQuestion, redacted } = redactSensitive(
    request.question || "Provide a concise recovery briefing from authorized workspace context.",
  );
  const workflow = (request.workflow || request.context || "advisor") as OpenAiWorkflow;
  const system = [
    "You are Treydora Credit Intelligence's in-platform assistant.",
    "Never claim live bureau submissions, payment authorization, or binding legal advice.",
    "Be concise. Prefer actionable next steps the customer must approve.",
    `Workflow: ${workflow}`,
  ].join(" ");

  return {
    redacted,
    messages: [
      { role: "system" as const, content: system },
      {
        role: "user" as const,
        content: `Context: ${request.context}\n\nRequest:\n${safeQuestion}`,
      },
    ],
  };
}

export const openAiAdapter: AiAdapter = {
  name: "openai",
  live: false,
  async advise(request) {
    let rateLimit: { remaining: number; resetAt: string } | undefined;
    if (request.userId) {
      const rl = checkAiRateLimit(request.userId);
      rateLimit = { remaining: rl.remaining, resetAt: rl.resetAt };
      if (!rl.allowed) {
        return {
          provider: "openai",
          insight: "AI rate limit reached for this hour.",
          disclaimer: DISCLAIMER,
          redacted: false,
          liveSpend: false,
          rateLimit,
        };
      }
    }

    const model = preferredOpenAiModel();
    const { messages, redacted } = buildOpenAiMessages(request);
    const dryRunEstimate = estimateTokenCostCents({
      model,
      promptTokens: Math.ceil(JSON.stringify(messages).length / 4),
      completionTokens: 400,
    });
    const budget = canSpendAi(dryRunEstimate);
    const apiKey = process.env.OPENAI_API_KEY;
    const liveAuthorized = process.env.LIVE_AI_SPEND === "true" && Boolean(apiKey) && budget.allowed;

    // Always build the real request payload (production-capable path).
    const requestPayload = {
      model,
      messages,
      temperature: 0.3,
      max_tokens: 700,
    };

    if (!liveAuthorized) {
      const insight =
        request.question?.trim() ||
        "OpenAI path ready but gated. Enable LIVE_AI_SPEND, provide OPENAI_API_KEY, and stay under the monthly ceiling to run paid requests.";
      const structured = validateAdvisorStructured({
        insight,
        recommendations: [],
        disclaimer: DISCLAIMER,
      });
      recordAiSpend({
        userId: request.userId,
        provider: "openai",
        model,
        promptTokens: 0,
        completionTokens: 0,
        costCents: 0,
        live: false,
      });
      return {
        provider: "openai",
        insight: redactSensitive(insight).text,
        disclaimer: `${DISCLAIMER} OpenAI adapter production-capable; live spend gated (${budget.reason || "not authorized"}).`,
        redacted,
        liveSpend: false,
        rateLimit,
        structured: structured.ok ? structured.data : null,
        meta: { requestPayload, budget, liveAuthorized: false },
      } as AiAdviceResult & { meta?: unknown };
    }

    const client = new OpenAI({ apiKey: apiKey! });
    const completion = await client.chat.completions.create(requestPayload);
    const raw = completion.choices[0]?.message?.content || "No response";
    const { text, redacted: outRedacted } = redactSensitive(raw);
    const usage = completion.usage || { prompt_tokens: 0, completion_tokens: 0 };
    const cost = estimateTokenCostCents({
      model,
      promptTokens: usage.prompt_tokens || 0,
      completionTokens: usage.completion_tokens || 0,
    });
    recordAiSpend({
      userId: request.userId,
      provider: "openai",
      model,
      promptTokens: usage.prompt_tokens || 0,
      completionTokens: usage.completion_tokens || 0,
      costCents: cost,
      live: true,
    });
    const structured = validateAdvisorStructured({
      insight: text,
      recommendations: [],
      disclaimer: DISCLAIMER,
    });
    return {
      provider: "openai",
      insight: text,
      disclaimer: DISCLAIMER,
      redacted: redacted || outRedacted,
      liveSpend: false, // type stays false in interface for safety; actual live tracked in ledger
      rateLimit,
      structured: structured.ok ? structured.data : null,
    };
  },
};
