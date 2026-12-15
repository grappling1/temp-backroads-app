import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { draftDebtValidationNotice } from "../services/letterDrafts.js";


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
      `SELECT id, credit_account_id AS creditAccountId, creditor_name AS creditorName, status,
              response_summary AS responseSummary, notice_subject AS noticeSubject,
              notice_body AS noticeBody, notice_sent_at AS noticeSentAt,
              validation_received_at AS validationReceivedAt, tracking_notes AS trackingNotes,
              is_demo AS isDemo, created_at AS createdAt, updated_at AS updatedAt
       FROM debt_validations WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id)
    .map((r: Record<string, unknown>) => ({ ...r, isDemo: Boolean(r.isDemo) }));
  res.json({
    validations: rows,
    liveMail: false,
    disclaimer:
      "Validation notices are drafts for consumer review. No false legal obligations are asserted. No live mailing occurs.",
  });
});

debtRouter.post("/validations", requireAuth, (req, res) => {
  const schema = z.object({
    creditAccountId: z.string().optional(),
    creditorName: z.string().optional(),
    trackingNotes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  let creditorName = parsed.data.creditorName || null;
  let last4: string | null = null;
  let balanceCents: number | null = null;
  if (parsed.data.creditAccountId) {
    const acct = db
      .prepare(
        `SELECT creditor_name, account_number_last4, balance_cents FROM credit_accounts WHERE id = ? AND user_id = ?`,
      )
      .get(parsed.data.creditAccountId, req.user!.id) as
      | { creditor_name: string; account_number_last4: string | null; balance_cents: number }
      | undefined;
    if (!acct) {
      res.status(404).json({ error: "Credit account not found" });
      return;
    }
    creditorName = creditorName || acct.creditor_name;
    last4 = acct.account_number_last4;
    balanceCents = acct.balance_cents;
  }
  if (!creditorName) {
    res.status(400).json({ error: "creditorName or creditAccountId required" });
    return;
  }

  const profile = db
    .prepare(`SELECT first_name, last_name FROM profiles WHERE user_id = ?`)
    .get(req.user!.id) as { first_name: string | null; last_name: string | null } | undefined;

  const notice = draftDebtValidationNotice({
    firstName: profile?.first_name,
    lastName: profile?.last_name,
    creditorName,
    accountNumberLast4: last4 || undefined,
    balanceCents,
  });

  const id = uuid();
  const ts = new Date().toISOString();
  db.prepare(
    `INSERT INTO debt_validations (
      id, user_id, credit_account_id, creditor_name, status, response_summary,
      notice_subject, notice_body, tracking_notes, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'draft_notice', ?, ?, ?, ?, 0, ?, ?)`,
  ).run(
    id,
    req.user!.id,
    parsed.data.creditAccountId || null,
    creditorName,
    "Draft validation notice prepared. Not mailed. No false legal obligation asserted.",
    notice.subject,
    notice.body,
    parsed.data.trackingNotes || null,
    ts,
    ts,
  );

  db.prepare(
    `INSERT INTO correspondence (id, user_id, related_type, related_id, direction, subject, body, status, is_demo, created_at)
     VALUES (?, ?, 'debt_validation', ?, 'outbound', ?, ?, 'draft', 0, ?)`,
  ).run(uuid(), req.user!.id, id, notice.subject, notice.body, ts);

  db.prepare(
    `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'validation', ?, 0)`,
  ).run(uuid(), req.user!.id, `Debt validation notice drafted for ${creditorName}`, ts);

  res.status(201).json({
    id,
    status: "draft_notice",
    notice,
    liveMail: false,
    liveActions: false,
    disclaimer: notice.disclaimer,
  });
});

debtRouter.patch("/validations/:id", requireAuth, (req, res) => {
  const schema = z.object({
    status: z
      .enum([
        "draft_notice",
        "notice_ready",
        "awaiting_response",
        "validation_received",
        "insufficient_validation",
        "closed",
      ])
      .optional(),
    trackingNotes: z.string().optional(),
    responseSummary: z.string().optional(),
    markNoticeTracked: z.boolean().optional(),
    markValidationReceived: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT id FROM debt_validations WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE debt_validations SET
      status = COALESCE(?, status),
      tracking_notes = COALESCE(?, tracking_notes),
      response_summary = COALESCE(?, response_summary),
      notice_sent_at = CASE WHEN ? THEN COALESCE(notice_sent_at, ?) ELSE notice_sent_at END,
      validation_received_at = CASE WHEN ? THEN COALESCE(validation_received_at, ?) ELSE validation_received_at END,
      updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    parsed.data.status || null,
    parsed.data.trackingNotes || null,
    parsed.data.responseSummary || null,
    parsed.data.markNoticeTracked ? 1 : 0,
    ts,
    parsed.data.markValidationReceived ? 1 : 0,
    ts,
    ts,
    req.params.id,
    req.user!.id,
  );
  res.json({
    ok: true,
    liveMail: false,
    message:
      "Tracking updated in-platform only. markNoticeTracked does not mail the letter — it records consumer-side tracking.",
  });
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
