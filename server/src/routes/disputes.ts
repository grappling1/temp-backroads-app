import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const disputesRouter = Router();

disputesRouter.get("/", requireAuth, (req, res) => {
  const cases = getDb()
    .prepare(
      `SELECT d.id, d.bureau, d.reason, d.status, d.summary, d.is_demo AS isDemo,
              d.created_at AS createdAt, d.updated_at AS updatedAt,
              a.creditor_name AS creditorName
       FROM dispute_cases d
       LEFT JOIN credit_accounts a ON a.id = d.credit_account_id
       WHERE d.user_id = ?
       ORDER BY d.updated_at DESC`,
    )
    .all(req.user!.id);
  res.json({
    cases,
    notice: "Dispute engine skeleton — no live bureau submissions.",
  });
});

disputesRouter.post("/", requireAuth, (req, res) => {
  const schema = z.object({
    creditAccountId: z.string().optional(),
    bureau: z.enum(["equifax", "experian", "transunion"]).optional(),
    reason: z.string().min(2),
    summary: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const id = uuid();
  const ts = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO dispute_cases (id, user_id, credit_account_id, bureau, reason, status, summary, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, 0, ?, ?)`,
    )
    .run(
      id,
      req.user!.id,
      parsed.data.creditAccountId || null,
      parsed.data.bureau || null,
      parsed.data.reason,
      parsed.data.summary || null,
      ts,
      ts,
    );
  getDb()
    .prepare(
      `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'dispute', ?, 0)`,
    )
    .run(uuid(), req.user!.id, "Dispute case drafted", ts);
  res.status(201).json({ id, status: "draft" });
});

disputesRouter.patch("/:id/status", requireAuth, (req, res) => {
  const status = String(req.body.status || "");
  const allowed = ["draft", "ready", "submitted", "in_review", "closed", "completed"];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }
  if (status === "submitted") {
    // Technical readiness only — do not claim live regulated submission
  }
  const result = getDb()
    .prepare(
      `UPDATE dispute_cases SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    )
    .run(status, new Date().toISOString(), req.params.id, req.user!.id);
  if (!result.changes) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json({
    id: req.params.id,
    status,
    liveSubmission: false,
    message:
      status === "submitted"
        ? "Marked submitted in-platform only. No live bureau or regulator submission occurred."
        : undefined,
  });
});
