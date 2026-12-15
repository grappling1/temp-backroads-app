import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const debtRouter = Router();

debtRouter.get("/negotiations", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, creditor_name AS creditorName, status, offered_amount_cents AS offeredAmountCents,
              notes, is_demo AS isDemo, created_at AS createdAt, updated_at AS updatedAt
       FROM negotiations WHERE user_id = ? ORDER BY updated_at DESC`,
    )
    .all(req.user!.id);
  res.json({ negotiations: rows, liveActions: false });
});

debtRouter.post("/negotiations", requireAuth, (req, res) => {
  const schema = z.object({
    creditAccountId: z.string().optional(),
    creditorName: z.string().min(1),
    offeredAmountCents: z.number().int().nonnegative().optional(),
    notes: z.string().optional(),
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
      `INSERT INTO negotiations (id, user_id, credit_account_id, creditor_name, status, offered_amount_cents, notes, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'open', ?, ?, 0, ?, ?)`,
    )
    .run(
      id,
      req.user!.id,
      parsed.data.creditAccountId || null,
      parsed.data.creditorName,
      parsed.data.offeredAmountCents ?? null,
      parsed.data.notes || null,
      ts,
      ts,
    );
  res.status(201).json({ id, status: "open", liveActions: false });
});

debtRouter.get("/settlements", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, creditor_name AS creditorName, original_balance_cents AS originalBalanceCents,
              settled_amount_cents AS settledAmountCents, status, is_demo AS isDemo,
              created_at AS createdAt
       FROM settlements WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id);
  res.json({ settlements: rows, liveActions: false });
});

debtRouter.post("/settlements", requireAuth, (req, res) => {
  const schema = z.object({
    negotiationId: z.string().optional(),
    creditorName: z.string().min(1),
    originalBalanceCents: z.number().int().nonnegative().optional(),
    settledAmountCents: z.number().int().nonnegative().optional(),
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
      `INSERT INTO settlements (id, user_id, negotiation_id, creditor_name, original_balance_cents, settled_amount_cents, status, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'proposed', 0, ?, ?)`,
    )
    .run(
      id,
      req.user!.id,
      parsed.data.negotiationId || null,
      parsed.data.creditorName,
      parsed.data.originalBalanceCents ?? null,
      parsed.data.settledAmountCents ?? null,
      ts,
      ts,
    );
  res.status(201).json({ id, status: "proposed", liveActions: false });
});

debtRouter.get("/validations", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, status, response_summary AS responseSummary, is_demo AS isDemo, created_at AS createdAt
       FROM debt_validations WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id);
  res.json({ validations: rows });
});

debtRouter.post("/validations", requireAuth, (req, res) => {
  const schema = z.object({ creditAccountId: z.string().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const id = uuid();
  const ts = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO debt_validations (id, user_id, credit_account_id, status, response_summary, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, 'requested', 'Validation request recorded in-platform only.', 0, ?, ?)`,
    )
    .run(id, req.user!.id, parsed.data.creditAccountId || null, ts, ts);
  res.status(201).json({ id, status: "requested", liveActions: false });
});

debtRouter.get("/correspondence", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, related_type AS relatedType, related_id AS relatedId, direction, subject, body,
              status, is_demo AS isDemo, created_at AS createdAt
       FROM correspondence WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id);
  res.json({ correspondence: rows });
});

debtRouter.post("/correspondence", requireAuth, (req, res) => {
  const schema = z.object({
    subject: z.string().min(1),
    body: z.string().min(1),
    relatedType: z.string().optional(),
    relatedId: z.string().optional(),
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
      `INSERT INTO correspondence (id, user_id, related_type, related_id, direction, subject, body, status, is_demo, created_at)
       VALUES (?, ?, ?, ?, 'outbound', ?, ?, 'draft', 0, ?)`,
    )
    .run(
      id,
      req.user!.id,
      parsed.data.relatedType || null,
      parsed.data.relatedId || null,
      parsed.data.subject,
      parsed.data.body,
      ts,
    );
  res.status(201).json({ id, status: "draft", liveMail: false });
});
