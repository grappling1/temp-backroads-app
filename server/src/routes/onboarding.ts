import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const onboardingRouter = Router();

const onboardingSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().min(2).max(2),
  postalCode: z.string().optional(),
  jurisdictionCode: z.string().min(2).max(2),
  goals: z.array(z.string()).default([]),
  preferredContact: z.enum(["email", "phone", "sms"]).optional(),
  employmentStatus: z.string().optional(),
  monthlyIncomeCents: z.number().int().nonnegative().optional(),
  housingStatus: z.string().optional(),
  // Explicitly no full SSN field is accepted.
});

onboardingRouter.post("/", requireAuth, (req, res) => {
  const parsed = onboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if ("ssn" in req.body || "fullSsn" in req.body || "socialSecurityNumber" in req.body) {
    res.status(400).json({ error: "Full SSN is not collected. Do not submit SSN fields." });
    return;
  }

  const d = parsed.data;
  const ts = new Date().toISOString();
  const db = getDb();
  const userId = req.user!.id;

  db.prepare(
    `UPDATE profiles SET
      first_name = ?, last_name = ?, phone = ?, address_line1 = ?, address_line2 = ?,
      city = ?, state = ?, postal_code = ?, jurisdiction_code = ?, goals_json = ?,
      preferred_contact = ?, onboarding_completed = 1, updated_at = ?
     WHERE user_id = ?`,
  ).run(
    d.firstName,
    d.lastName,
    d.phone || null,
    d.addressLine1 || null,
    d.addressLine2 || null,
    d.city || null,
    d.state.toUpperCase(),
    d.postalCode || null,
    d.jurisdictionCode.toUpperCase(),
    JSON.stringify(d.goals),
    d.preferredContact || null,
    ts,
    userId,
  );

  const existing = db
    .prepare(`SELECT id FROM financial_profiles WHERE user_id = ?`)
    .get(userId) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE financial_profiles SET
        employment_status = COALESCE(?, employment_status),
        monthly_income_cents = COALESCE(?, monthly_income_cents),
        housing_status = COALESCE(?, housing_status),
        updated_at = ?
       WHERE user_id = ?`,
    ).run(d.employmentStatus || null, d.monthlyIncomeCents ?? null, d.housingStatus || null, ts, userId);
  } else if (d.employmentStatus || d.monthlyIncomeCents != null || d.housingStatus) {
    db.prepare(
      `INSERT INTO financial_profiles (
        id, user_id, employment_status, monthly_income_cents, housing_status, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    ).run(
      uuid(),
      userId,
      d.employmentStatus || null,
      d.monthlyIncomeCents ?? null,
      d.housingStatus || null,
      ts,
      ts,
    );
  }

  res.json({ ok: true, onboardingCompleted: true });
});

onboardingRouter.get("/status", requireAuth, (req, res) => {
  const profile = getDb()
    .prepare(`SELECT onboarding_completed, jurisdiction_code, goals_json FROM profiles WHERE user_id = ?`)
    .get(req.user!.id) as
    | { onboarding_completed: number; jurisdiction_code: string | null; goals_json: string }
    | undefined;
  res.json({
    onboardingCompleted: Boolean(profile?.onboarding_completed),
    jurisdictionCode: profile?.jurisdiction_code || null,
    goals: profile ? JSON.parse(profile.goals_json || "[]") : [],
  });
});
