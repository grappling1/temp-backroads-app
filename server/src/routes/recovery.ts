import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const recoveryRouter = Router();

function defaultPlanFromProfile(userId: string) {
  const db = getDb();
  const profile = db
    .prepare(
      `SELECT monthly_income_cents, monthly_expenses_cents, employment_status, notes
       FROM financial_profiles WHERE user_id = ?`,
    )
    .get(userId) as
    | {
        monthly_income_cents: number | null;
        monthly_expenses_cents: number | null;
        employment_status: string | null;
        notes: string | null;
      }
    | undefined;
  const accounts = db
    .prepare(
      `SELECT id, creditor_name AS creditorName, balance_cents AS balanceCents, is_collection AS isCollection
       FROM credit_accounts WHERE user_id = ? AND merged_into_id IS NULL ORDER BY balance_cents DESC`,
    )
    .all(userId) as Array<{
    id: string;
    creditorName: string;
    balanceCents: number;
    isCollection: number;
  }>;

  const income = profile?.monthly_income_cents ?? 0;
  const expenses = profile?.monthly_expenses_cents ?? 0;
  const surplus = Math.max(0, income - expenses);
  const prioritization = accounts.map((a, idx) => ({
    accountId: a.id,
    creditorName: a.creditorName,
    balanceCents: a.balanceCents,
    priority: idx + 1,
    reason: a.isCollection ? "Collection — validate then negotiate if appropriate" : "Balance-ranked prioritization",
  }));

  return {
    goals: [
      { id: "g1", label: "Organize credit report accuracy work", status: "active" },
      { id: "g2", label: "Reduce high-cost balances within capacity", status: "active" },
      { id: "g3", label: "Build emergency buffer", status: "planned" },
    ],
    budget: {
      monthlyIncomeCents: income,
      monthlyExpensesCents: expenses,
      monthlySurplusCents: surplus,
      categories: [
        { name: "Housing", cents: Math.round(expenses * 0.4) },
        { name: "Essentials", cents: Math.round(expenses * 0.35) },
        { name: "Debt payments (planned)", cents: Math.min(surplus, Math.round(surplus * 0.7)) },
        { name: "Buffer / goals", cents: Math.max(0, surplus - Math.round(surplus * 0.7)) },
      ],
      bankConnectivityRequired: false,
    },
    debtPrioritization: prioritization,
    milestones: [
      { id: "m1", label: "Upload/confirm credit reports", targetOn: null, status: "pending" },
      { id: "m2", label: "Open priority dispute or negotiation", targetOn: null, status: "pending" },
      { id: "m3", label: "Document first settlement/validation outcome", targetOn: null, status: "pending" },
    ],
    projectedProgress: {
      months: 6,
      projectedDebtPaydownCents: Math.min(
        surplus * 6,
        prioritization.reduce((s, a) => s + a.balanceCents, 0),
      ),
    },
    actualProgress: {
      monthsElapsed: 0,
      debtPaydownCents: 0,
      milestonesCompleted: 0,
    },
  };
}

recoveryRouter.get("/plan", requireAuth, (req, res) => {
  const db = getDb();
  let row = db
    .prepare(`SELECT * FROM recovery_plans WHERE user_id = ?`)
    .get(req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    const seeded = defaultPlanFromProfile(req.user!.id);
    const id = uuid();
    const ts = new Date().toISOString();
    db.prepare(
      `INSERT INTO recovery_plans (
        id, user_id, goals_json, budget_json, debt_prioritization_json, milestones_json,
        projected_progress_json, actual_progress_json, notes, bank_connectivity_required, updated_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    ).run(
      id,
      req.user!.id,
      JSON.stringify(seeded.goals),
      JSON.stringify(seeded.budget),
      JSON.stringify(seeded.debtPrioritization),
      JSON.stringify(seeded.milestones),
      JSON.stringify(seeded.projectedProgress),
      JSON.stringify(seeded.actualProgress),
      "Auto-generated outline from financial profile + accounts. No bank connectivity required.",
      ts,
      ts,
    );
    row = db.prepare(`SELECT * FROM recovery_plans WHERE id = ?`).get(id) as Record<string, unknown>;
  }
  res.json({
    plan: {
      id: row.id,
      goals: JSON.parse(String(row.goals_json || "[]")),
      budget: JSON.parse(String(row.budget_json || "{}")),
      debtPrioritization: JSON.parse(String(row.debt_prioritization_json || "[]")),
      milestones: JSON.parse(String(row.milestones_json || "[]")),
      projectedProgress: JSON.parse(String(row.projected_progress_json || "{}")),
      actualProgress: JSON.parse(String(row.actual_progress_json || "{}")),
      notes: row.notes,
      bankConnectivityRequired: Boolean(row.bank_connectivity_required),
      updatedAt: row.updated_at,
    },
    notice: "Recovery planning is in-platform guidance only. Not financial advice. Bank linking not required.",
  });
});

recoveryRouter.put("/plan", requireAuth, (req, res) => {
  const schema = z.object({
    goals: z.array(z.record(z.unknown())).optional(),
    budget: z.record(z.unknown()).optional(),
    debtPrioritization: z.array(z.record(z.unknown())).optional(),
    milestones: z.array(z.record(z.unknown())).optional(),
    projectedProgress: z.record(z.unknown()).optional(),
    actualProgress: z.record(z.unknown()).optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT id FROM recovery_plans WHERE user_id = ?`)
    .get(req.user!.id) as { id: string } | undefined;
  const ts = new Date().toISOString();
  if (!existing) {
    res.status(404).json({ error: "Plan not found — GET /api/recovery/plan first" });
    return;
  }
  const current = db.prepare(`SELECT * FROM recovery_plans WHERE id = ?`).get(existing.id) as Record<string, unknown>;
  db.prepare(
    `UPDATE recovery_plans SET
      goals_json = ?, budget_json = ?, debt_prioritization_json = ?, milestones_json = ?,
      projected_progress_json = ?, actual_progress_json = ?, notes = COALESCE(?, notes), updated_at = ?
     WHERE id = ?`,
  ).run(
    JSON.stringify(parsed.data.goals ?? JSON.parse(String(current.goals_json))),
    JSON.stringify(parsed.data.budget ?? JSON.parse(String(current.budget_json))),
    JSON.stringify(parsed.data.debtPrioritization ?? JSON.parse(String(current.debt_prioritization_json))),
    JSON.stringify(parsed.data.milestones ?? JSON.parse(String(current.milestones_json))),
    JSON.stringify(parsed.data.projectedProgress ?? JSON.parse(String(current.projected_progress_json))),
    JSON.stringify(parsed.data.actualProgress ?? JSON.parse(String(current.actual_progress_json))),
    parsed.data.notes ?? null,
    ts,
    existing.id,
  );
  res.json({ ok: true, updatedAt: ts });
});
