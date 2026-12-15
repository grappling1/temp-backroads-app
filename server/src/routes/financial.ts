import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const financialRouter = Router();

financialRouter.get("/", requireAuth, (req, res) => {
  const profile = getDb()
    .prepare(
      `SELECT id, employment_status AS employmentStatus, monthly_income_cents AS monthlyIncomeCents,
              monthly_expenses_cents AS monthlyExpensesCents, housing_status AS housingStatus,
              notes, is_demo AS isDemo, updated_at AS updatedAt
       FROM financial_profiles WHERE user_id = ?`,
    )
    .get(req.user!.id);
  res.json({ profile: profile || null });
});

financialRouter.put("/", requireAuth, (req, res) => {
  const schema = z.object({
    employmentStatus: z.string().optional(),
    monthlyIncomeCents: z.number().int().nonnegative().optional(),
    monthlyExpensesCents: z.number().int().nonnegative().optional(),
    housingStatus: z.string().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const ts = new Date().toISOString();
  const existing = db
    .prepare(`SELECT id FROM financial_profiles WHERE user_id = ?`)
    .get(req.user!.id) as { id: string } | undefined;
  if (existing) {
    db.prepare(
      `UPDATE financial_profiles SET
        employment_status = COALESCE(?, employment_status),
        monthly_income_cents = COALESCE(?, monthly_income_cents),
        monthly_expenses_cents = COALESCE(?, monthly_expenses_cents),
        housing_status = COALESCE(?, housing_status),
        notes = COALESCE(?, notes),
        updated_at = ?
       WHERE user_id = ?`,
    ).run(
      parsed.data.employmentStatus || null,
      parsed.data.monthlyIncomeCents ?? null,
      parsed.data.monthlyExpensesCents ?? null,
      parsed.data.housingStatus || null,
      parsed.data.notes || null,
      ts,
      req.user!.id,
    );
  } else {
    db.prepare(
      `INSERT INTO financial_profiles (
        id, user_id, employment_status, monthly_income_cents, monthly_expenses_cents,
        housing_status, notes, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    ).run(
      uuid(),
      req.user!.id,
      parsed.data.employmentStatus || null,
      parsed.data.monthlyIncomeCents ?? null,
      parsed.data.monthlyExpensesCents ?? null,
      parsed.data.housingStatus || null,
      parsed.data.notes || null,
      ts,
      ts,
    );
  }
  res.json({ ok: true });
});
