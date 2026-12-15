import { Router } from "express";
import { getDb } from "../db/connection.js";

export const catalogRouter = Router();

catalogRouter.get("/services", (_req, res) => {
  const services = getDb()
    .prepare(
      `SELECT id, slug, name, division, summary,
              commercially_available AS commerciallyAvailable,
              technically_ready AS technicallyReady,
              provisional, billing_plan_code AS billingPlanCode
       FROM services ORDER BY name ASC`,
    )
    .all()
    .map((s: any) => ({
      ...s,
      commerciallyAvailable: Boolean(s.commerciallyAvailable),
      technicallyReady: Boolean(s.technicallyReady),
      provisional: Boolean(s.provisional ?? 1),
    }));
  res.json({
    services,
    notice:
      "Technical readiness does not equal commercial availability. Provisional catalog only — no live regulated submission or Stripe products.",
  });
});

catalogRouter.get("/jurisdictions", (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT code, name, credit_repair_eligible AS creditRepairEligible,
              debt_settlement_eligible AS debtSettlementEligible,
              commercially_approved AS commerciallyApproved,
              authority_status AS authorityStatus, notes
       FROM jurisdictions ORDER BY name ASC`,
    )
    .all()
    .map((j: any) => ({
      ...j,
      creditRepairEligible: Boolean(j.creditRepairEligible),
      debtSettlementEligible: Boolean(j.debtSettlementEligible),
      commerciallyApproved: Boolean(j.commerciallyApproved),
    }));
  res.json({
    jurisdictions: rows,
    notice:
      "Eligibility flags are nationwide foundations, not legal determinations. Not commercially approved without verified authority.",
  });
});

catalogRouter.get("/jurisdictions/:code", (req, res) => {
  const row = getDb()
    .prepare(
      `SELECT code, name, credit_repair_eligible AS creditRepairEligible,
              debt_settlement_eligible AS debtSettlementEligible,
              commercially_approved AS commerciallyApproved,
              authority_status AS authorityStatus, notes
       FROM jurisdictions WHERE code = ?`,
    )
    .get(req.params.code.toUpperCase()) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: "Jurisdiction not found" });
    return;
  }
  res.json({
    ...row,
    creditRepairEligible: Boolean(row.creditRepairEligible),
    debtSettlementEligible: Boolean(row.debtSettlementEligible),
    commerciallyApproved: Boolean(row.commerciallyApproved),
  });
});

catalogRouter.get("/billing-plans", (_req, res) => {
  const plans = getDb()
    .prepare(
      `SELECT id, code, name, division, price_cents AS priceCents, interval, provisional,
              commercially_offered AS commerciallyOffered, summary
       FROM billing_plans ORDER BY name ASC`,
    )
    .all()
    .map((p: any) => ({
      ...p,
      provisional: Boolean(p.provisional),
      commerciallyOffered: Boolean(p.commerciallyOffered),
    }));
  res.json({
    plans,
    liveCheckout: false,
    notice: "Provisional plans only. Abstract payment processor — no live Stripe checkout.",
  });
});
