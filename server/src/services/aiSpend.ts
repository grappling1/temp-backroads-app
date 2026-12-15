/**
 * AI spend controls — $10/mo app ceiling (configurable). Off until authorized.
 */

import { getDb } from "../db/connection.js";
import { v4 as uuid } from "uuid";

export function monthlyAiCeilingCents(): number {
  const raw = Number(process.env.AI_MONTHLY_CEILING_CENTS || 1000); // $10
  return Number.isFinite(raw) && raw >= 0 ? raw : 1000;
}

export function estimateTokenCostCents(input: {
  model: string;
  promptTokens: number;
  completionTokens: number;
}): number {
  // Approximate USD micro-pricing for budgeting only (not billed invoices).
  // gpt-4.1-mini / gpt-4o-mini class defaults
  const rates: Record<string, { inPerM: number; outPerM: number }> = {
    "gpt-4o-mini": { inPerM: 0.15, outPerM: 0.6 },
    "gpt-4.1-mini": { inPerM: 0.4, outPerM: 1.6 },
    "gpt-4o": { inPerM: 2.5, outPerM: 10 },
  };
  const rate = rates[input.model] || rates["gpt-4o-mini"];
  const usd =
    (input.promptTokens / 1_000_000) * rate.inPerM + (input.completionTokens / 1_000_000) * rate.outPerM;
  return Math.max(1, Math.ceil(usd * 100)); // at least $0.01 when live
}

function monthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getMonthAiSpendCents(month = monthKey()): number {
  try {
    const row = getDb()
      .prepare(`SELECT COALESCE(SUM(cost_cents), 0) AS c FROM ai_spend_ledger WHERE month_key = ?`)
      .get(month) as { c: number };
    return Number(row.c || 0);
  } catch {
    return 0;
  }
}

export function canSpendAi(estimatedCents: number): {
  allowed: boolean;
  spentCents: number;
  ceilingCents: number;
  remainingCents: number;
  reason?: string;
} {
  const ceiling = monthlyAiCeilingCents();
  const spent = getMonthAiSpendCents();
  const remaining = Math.max(0, ceiling - spent);
  if (process.env.LIVE_AI_SPEND !== "true") {
    return {
      allowed: false,
      spentCents: spent,
      ceilingCents: ceiling,
      remainingCents: remaining,
      reason: "LIVE_AI_SPEND is false — no paid OpenAI requests.",
    };
  }
  if (estimatedCents > remaining) {
    return {
      allowed: false,
      spentCents: spent,
      ceilingCents: ceiling,
      remainingCents: remaining,
      reason: `Monthly AI ceiling reached ($${ (ceiling / 100).toFixed(2) }).`,
    };
  }
  return { allowed: true, spentCents: spent, ceilingCents: ceiling, remainingCents: remaining };
}

export function recordAiSpend(input: {
  userId?: string | null;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  costCents: number;
  live: boolean;
}): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO ai_spend_ledger (
          id, user_id, provider, model, prompt_tokens, completion_tokens, cost_cents, live, month_key, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        uuid(),
        input.userId || null,
        input.provider,
        input.model,
        input.promptTokens,
        input.completionTokens,
        input.costCents,
        input.live ? 1 : 0,
        monthKey(),
        new Date().toISOString(),
      );
  } catch {
    /* table may not exist until migrate */
  }
}

export function preferredOpenAiModel(): string {
  return process.env.OPENAI_MODEL || "gpt-4o-mini";
}
