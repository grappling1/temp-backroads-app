import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getAiAdapter } from "../adapters/ai.js";
import { getDb } from "../db/connection.js";

export const aiRouter = Router();

const DISCLAIMER =
  "Not legal, credit, tax, or financial advice. OpenAI path is production-capable but LIVE_AI_SPEND gated. Recommendations require customer approval before becoming workflows. No live bureau/creditor actions.";

function buildCustomerContext(userId: string) {
  const db = getDb();
  const profile = db
    .prepare(
      `SELECT monthly_income_cents AS income, monthly_expenses_cents AS expenses, employment_status AS employment
       FROM financial_profiles WHERE user_id = ?`,
    )
    .get(userId) as { income: number | null; expenses: number | null; employment: string | null } | undefined;
  const accounts = (
    db
      .prepare(
        `SELECT COUNT(*) AS c, COALESCE(SUM(balance_cents),0) AS bal FROM credit_accounts WHERE user_id = ? AND merged_into_id IS NULL`,
      )
      .get(userId) as { c: number; bal: number }
  );
  const disputes = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM dispute_cases WHERE user_id = ? AND status NOT IN ('closed','cancelled','completed')`,
      )
      .get(userId) as { c: number }
  ).c;
  const negotiations = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM negotiations WHERE user_id = ? AND status NOT IN ('resolved','declined','withdrawn','closed_unresolved')`,
      )
      .get(userId) as { c: number }
  ).c;
  return {
    employment: profile?.employment || null,
    monthlyIncomeCents: profile?.income ?? null,
    monthlyExpensesCents: profile?.expenses ?? null,
    accountCount: accounts.c,
    totalBalanceCents: accounts.bal,
    openDisputes: disputes,
    openNegotiations: negotiations,
  };
}

function recommendFromContext(ctx: ReturnType<typeof buildCustomerContext>, question?: string) {
  const recs: Array<{ id: string; title: string; rationale: string; workflow: string; href: string }> = [];
  if (ctx.openDisputes > 0) {
    recs.push({
      id: "review-disputes",
      title: "Continue open dispute evidence",
      rationale: `You have ${ctx.openDisputes} open dispute case(s).`,
      workflow: "dispute_followup",
      href: "/app/disputes",
    });
  } else {
    recs.push({
      id: "start-report-review",
      title: "Review credit report extraction",
      rationale: "Confirm report items before drafting disputes.",
      workflow: "report_review",
      href: "/app/credit-reports",
    });
  }
  if (ctx.openNegotiations > 0) {
    recs.push({
      id: "neg-followup",
      title: "Advance negotiation follow-ups",
      rationale: `You have ${ctx.openNegotiations} active negotiation(s).`,
      workflow: "negotiation_followup",
      href: "/app/negotiations",
    });
  } else if ((ctx.totalBalanceCents || 0) > 0) {
    recs.push({
      id: "consider-negotiation",
      title: "Evaluate negotiation for a high balance",
      rationale: "Capacity-aware negotiation may help — customer approval required.",
      workflow: "negotiation_create",
      href: "/app/negotiations",
    });
  }
  recs.push({
    id: "recovery-plan",
    title: "Update recovery plan milestones",
    rationale: "Keep projected vs actual progress current without bank linking.",
    workflow: "recovery_plan_update",
    href: "/app/recovery-plan",
  });
  recs.push({
    id: "correspondence",
    title: "Draft correspondence from a template",
    rationale: "Use shared letter engine for validation, dispute, or negotiation outreach.",
    workflow: "correspondence_draft",
    href: "/app/correspondence",
  });

  const q = (question || "").toLowerCase();
  let insight =
    `Based on authorized workspace context (${ctx.accountCount} accounts, $${((ctx.totalBalanceCents || 0) / 100).toLocaleString()} total balances tracked): prioritize evidence-complete disputes, capacity-safe negotiations, and documented correspondence.`;
  if (q.includes("settle") || q.includes("negotiation")) {
    insight =
      "For settlement discussions, draft options inside Negotiation/Settlement Center, require your approval, and never treat AI text as a binding acceptance or payment authorization.";
  } else if (q.includes("dispute")) {
    insight =
      "For disputes, confirm extraction accuracy, attach evidence files, and keep letters as drafts until you authorize a send (mock mail only).";
  } else if (q.includes("budget") || q.includes("recovery")) {
    insight =
      "Update your recovery plan budget and milestones from your financial profile. Bank connectivity is not required.";
  }

  return { insight, recommendations: recs };
}

aiRouter.get("/usage", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, question, insight, recommendations_json AS recommendations, converted_workflow_json AS convertedWorkflow,
              provider, created_at AS createdAt
       FROM advisor_usage WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(req.user!.id)
    .map((r: any) => ({
      ...r,
      recommendations: JSON.parse(String(r.recommendations || "[]")),
      convertedWorkflow: r.convertedWorkflow ? JSON.parse(String(r.convertedWorkflow)) : null,
    }));
  res.json({
    usage: rows,
    provider: process.env.AI_ADAPTER || process.env.AI_PROVIDER || "openai",
    liveSpend: false,
  });
});

aiRouter.get("/manual-playbook", requireAuth, (req, res) => {
  const ctx = buildCustomerContext(req.user!.id);
  const { recommendations } = recommendFromContext(ctx);
  res.json({
    context: ctx,
    recommendations,
    notice: "Manual path — no chat required. Approve a recommendation to convert into a workflow.",
    disclaimer: DISCLAIMER,
  });
});

aiRouter.post("/advise", requireAuth, async (req, res) => {
  const schema = z.object({
    context: z.string().default("advisor"),
    question: z.string().optional(),
    useCustomerContext: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const ctx = parsed.data.useCustomerContext ? buildCustomerContext(req.user!.id) : null;
  const derived = recommendFromContext(
    ctx || {
      employment: null,
      monthlyIncomeCents: null,
      monthlyExpensesCents: null,
      accountCount: 0,
      totalBalanceCents: 0,
      openDisputes: 0,
      openNegotiations: 0,
    },
    parsed.data.question,
  );

  // Keep mock adapter call for usage/provider tracking; prefer context-aware copy for the customer.
  const adapter = await getAiAdapter().advise({
    context: parsed.data.context,
    question: parsed.data.question || derived.insight,
    userId: req.user!.id,
    structured: true,
  });

  if (adapter.rateLimit && adapter.rateLimit.remaining < 0) {
    res.status(429).json({ error: "AI rate limit exceeded", rateLimit: adapter.rateLimit, liveSpend: false });
    return;
  }
  if (adapter.insight.includes("rate limit reached")) {
    res.status(429).json({ error: adapter.insight, rateLimit: adapter.rateLimit, liveSpend: false });
    return;
  }

  const insight = parsed.data.question
    ? `${derived.insight} (Response to: “${parsed.data.question.slice(0, 160)}”)`
    : derived.insight;
  const id = uuid();
  getDb()
    .prepare(
      `INSERT INTO advisor_usage (id, user_id, question, insight, recommendations_json, provider, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      req.user!.id,
      parsed.data.question || null,
      insight,
      JSON.stringify(derived.recommendations),
      adapter.provider,
      new Date().toISOString(),
    );

  res.json({
    id,
    provider: adapter.provider,
    insight,
    recommendations: derived.recommendations,
    context: ctx,
    disclaimer: DISCLAIMER,
    redacted: adapter.redacted,
    liveSpend: false,
    rateLimit: adapter.rateLimit || null,
    structured: adapter.structured || null,
  });
});

aiRouter.post("/convert-recommendation", requireAuth, (req, res) => {
  const schema = z.object({
    usageId: z.string().optional(),
    recommendationId: z.string(),
    workflow: z.string(),
    href: z.string(),
    title: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const conversion = {
    recommendationId: parsed.data.recommendationId,
    workflow: parsed.data.workflow,
    href: parsed.data.href,
    title: parsed.data.title || parsed.data.workflow,
    approvedAt: new Date().toISOString(),
    status: "approved_for_workflow",
  };

  const db = getDb();
  if (parsed.data.usageId) {
    db.prepare(`UPDATE advisor_usage SET converted_workflow_json = ? WHERE id = ? AND user_id = ?`).run(
      JSON.stringify(conversion),
      parsed.data.usageId,
      req.user!.id,
    );
  } else {
    db.prepare(
      `INSERT INTO advisor_usage (id, user_id, question, insight, recommendations_json, converted_workflow_json, provider, created_at)
       VALUES (?, ?, NULL, ?, '[]', ?, 'mock', ?)`,
    ).run(
      uuid(),
      req.user!.id,
      `Manual conversion: ${conversion.title}`,
      JSON.stringify(conversion),
      conversion.approvedAt,
    );
  }

  db.prepare(
    `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'advisor', ?, 0)`,
  ).run(
    uuid(),
    req.user!.id,
    `Advisor recommendation approved: ${conversion.title}`,
    conversion.approvedAt,
  );

  res.status(201).json({
    ok: true,
    conversion,
    message: "Recommendation approved and recorded as a workflow handoff. Navigate to the target tool to continue.",
  });
});
