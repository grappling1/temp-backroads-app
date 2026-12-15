import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { getPaymentsAdapter } from "../adapters/payments.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("admin", "ops"));

adminRouter.get("/overview", (_req, res) => {
  const db = getDb();
  const customers = (db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'customer'`).get() as { c: number }).c;
  const disputes = (db.prepare(`SELECT COUNT(*) AS c FROM dispute_cases`).get() as { c: number }).c;
  const negotiations = (db.prepare(`SELECT COUNT(*) AS c FROM negotiations`).get() as { c: number }).c;
  const documents = (db.prepare(`SELECT COUNT(*) AS c FROM documents`).get() as { c: number }).c;
  res.json({
    customers,
    disputes,
    negotiations,
    documents,
    paymentsLive: false,
    regulatedSubmissionsLive: false,
  });
});

adminRouter.get("/customers", (_req, res) => {
  const customers = getDb()
    .prepare(
      `SELECT u.id, u.email, u.email_verified AS emailVerified, u.created_at AS createdAt,
              p.first_name AS firstName, p.last_name AS lastName, p.jurisdiction_code AS jurisdictionCode,
              p.onboarding_completed AS onboardingCompleted
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.role = 'customer'
       ORDER BY u.created_at DESC`,
    )
    .all();
  res.json({ customers });
});

adminRouter.get("/cases", (_req, res) => {
  const disputes = getDb()
    .prepare(
      `SELECT id, user_id AS userId, status, reason, bureau, is_demo AS isDemo, updated_at AS updatedAt
       FROM dispute_cases ORDER BY updated_at DESC LIMIT 100`,
    )
    .all();
  res.json({ disputes });
});

adminRouter.get("/billing-status", async (req, res) => {
  const session = await getPaymentsAdapter().createCheckoutSession({
    userId: req.user!.id,
    planId: "foundation",
  });
  res.json(session);
});
