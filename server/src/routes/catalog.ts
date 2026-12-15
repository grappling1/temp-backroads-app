import { Router } from "express";
import { getDb } from "../db/connection.js";

export const catalogRouter = Router();

catalogRouter.get("/services", (_req, res) => {
  const services = getDb()
    .prepare(
      `SELECT id, slug, name, division, summary,
              commercially_available AS commerciallyAvailable,
              technically_ready AS technicallyReady
       FROM services ORDER BY name ASC`,
    )
    .all()
    .map((s: Record<string, unknown>) => ({
      ...s,
      commerciallyAvailable: Boolean(s.commerciallyAvailable),
      technicallyReady: Boolean(s.technicallyReady),
    }));
  res.json({
    services,
    notice:
      "Technical readiness does not equal commercial availability. No service is offered as live regulated submission.",
  });
});

catalogRouter.get("/jurisdictions", (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT code, name, credit_repair_eligible AS creditRepairEligible,
              debt_settlement_eligible AS debtSettlementEligible, notes
       FROM jurisdictions ORDER BY name ASC`,
    )
    .all()
    .map((j: Record<string, unknown>) => ({
      ...j,
      creditRepairEligible: Boolean(j.creditRepairEligible),
      debtSettlementEligible: Boolean(j.debtSettlementEligible),
    }));
  res.json({ jurisdictions: rows, notice: "Eligibility flags are foundation placeholders, not legal determinations." });
});

catalogRouter.get("/jurisdictions/:code", (req, res) => {
  const row = getDb()
    .prepare(
      `SELECT code, name, credit_repair_eligible AS creditRepairEligible,
              debt_settlement_eligible AS debtSettlementEligible, notes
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
  });
});
