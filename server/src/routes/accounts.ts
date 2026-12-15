import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { findDuplicateCandidates } from "../services/duplicateMatcher.js";

export const accountsRouter = Router();

accountsRouter.get("/", requireAuth, (req, res) => {
  const includeMerged = String(req.query.includeMerged || "") === "true";
  const accounts = getDb()
    .prepare(
      `SELECT id, creditor_name AS creditorName, account_type AS accountType,
              account_status AS accountStatus, balance_cents AS balanceCents,
              opened_on AS openedOn, bureau, is_collection AS isCollection,
              is_demo AS isDemo, account_number_last4 AS accountNumberLast4,
              high_balance_cents AS highBalanceCents, credit_limit_cents AS creditLimitCents,
              date_reported AS dateReported, payment_history_json AS paymentHistory,
              source_report_id AS sourceReportId, merged_into_id AS mergedIntoId,
              manual_entry AS manualEntry, notes, created_at AS createdAt, updated_at AS updatedAt
       FROM credit_accounts
       WHERE user_id = ? ${includeMerged ? "" : "AND merged_into_id IS NULL"}
       ORDER BY balance_cents DESC`,
    )
    .all(req.user!.id)
    .map((a: Record<string, unknown>) => ({
      ...a,
      isCollection: Boolean(a.isCollection),
      isDemo: Boolean(a.isDemo),
      manualEntry: Boolean(a.manualEntry),
      paymentHistory: JSON.parse(String(a.paymentHistory || "[]")),
    }));
  res.json({ accounts });
});

accountsRouter.get("/tools/duplicates", requireAuth, (req, res) => {
  const accounts = getDb()
    .prepare(
      `SELECT id, creditor_name AS creditorName, account_number_last4 AS accountNumberLast4,
              balance_cents AS balanceCents, opened_on AS openedOn, bureau
       FROM credit_accounts WHERE user_id = ? AND merged_into_id IS NULL`,
    )
    .all(req.user!.id) as Array<{
    id: string;
    creditorName: string;
    accountNumberLast4: string | null;
    balanceCents: number;
    openedOn: string | null;
    bureau: string | null;
  }>;
  const candidates = findDuplicateCandidates(accounts);
  res.json({
    candidates,
    notice:
      "Duplicate matching is suggestive only. Source snapshots are preserved; merge does not destroy source rows.",
  });
});

accountsRouter.post("/tools/merge-duplicates", requireAuth, (req, res) => {
  const schema = z.object({
    keepId: z.string(),
    mergeId: z.string(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if (parsed.data.keepId === parsed.data.mergeId) {
    res.status(400).json({ error: "keepId and mergeId must differ" });
    return;
  }
  const db = getDb();
  const keep = db
    .prepare(`SELECT * FROM credit_accounts WHERE id = ? AND user_id = ?`)
    .get(parsed.data.keepId, req.user!.id) as Record<string, unknown> | undefined;
  const merge = db
    .prepare(`SELECT * FROM credit_accounts WHERE id = ? AND user_id = ?`)
    .get(parsed.data.mergeId, req.user!.id) as Record<string, unknown> | undefined;
  if (!keep || !merge) {
    res.status(404).json({ error: "One or both accounts not found" });
    return;
  }

  const ts = new Date().toISOString();
  db.prepare(
    `INSERT INTO account_source_snapshots (id, account_id, user_id, source_kind, source_ref, payload_json, preserved_at)
     VALUES (?, ?, ?, 'pre_merge_preserve', ?, ?, ?)`,
  ).run(uuid(), parsed.data.keepId, req.user!.id, parsed.data.mergeId, JSON.stringify(merge), ts);

  db.prepare(
    `UPDATE credit_accounts SET merged_into_id = ?, updated_at = ?, notes = COALESCE(notes, '') || ? WHERE id = ? AND user_id = ?`,
  ).run(
    parsed.data.keepId,
    ts,
    `\n[Merged into ${parsed.data.keepId} at ${ts}; source row preserved]`,
    parsed.data.mergeId,
    req.user!.id,
  );

  db.prepare(
    `INSERT INTO account_history_events (id, account_id, user_id, event_type, event_on, notes, created_at)
     VALUES (?, ?, ?, 'duplicate_merge', ?, ?, ?)`,
  ).run(
    uuid(),
    parsed.data.keepId,
    req.user!.id,
    ts.slice(0, 10),
    `Linked duplicate account ${parsed.data.mergeId}; source data preserved`,
    ts,
  );

  res.json({
    ok: true,
    keepId: parsed.data.keepId,
    mergedId: parsed.data.mergeId,
    sourcePreserved: true,
  });
});

accountsRouter.get("/:id", requireAuth, (req, res) => {
  const account = getDb()
    .prepare(
      `SELECT id, creditor_name AS creditorName, account_type AS accountType,
              account_status AS accountStatus, balance_cents AS balanceCents,
              opened_on AS openedOn, bureau, is_collection AS isCollection,
              is_demo AS isDemo, account_number_last4 AS accountNumberLast4,
              high_balance_cents AS highBalanceCents, credit_limit_cents AS creditLimitCents,
              date_reported AS dateReported, payment_history_json AS paymentHistory,
              source_report_id AS sourceReportId, merged_into_id AS mergedIntoId,
              manual_entry AS manualEntry, notes, created_at AS createdAt, updated_at AS updatedAt
       FROM credit_accounts WHERE id = ? AND user_id = ?`,
    )
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  const history = getDb()
    .prepare(
      `SELECT id, event_type AS eventType, event_on AS eventOn, amount_cents AS amountCents,
              notes, source_page AS sourcePage, created_at AS createdAt
       FROM account_history_events WHERE account_id = ? ORDER BY event_on DESC, created_at DESC`,
    )
    .all(req.params.id);
  const sources = getDb()
    .prepare(
      `SELECT id, source_kind AS sourceKind, source_ref AS sourceRef, payload_json AS payload,
              preserved_at AS preservedAt
       FROM account_source_snapshots WHERE account_id = ? ORDER BY preserved_at DESC`,
    )
    .all(req.params.id)
    .map((s: Record<string, unknown>) => ({
      ...s,
      payload: JSON.parse(String(s.payload || "{}")),
    }));
  res.json({
    account: {
      ...account,
      isCollection: Boolean(account.isCollection),
      isDemo: Boolean(account.isDemo),
      manualEntry: Boolean(account.manualEntry),
      paymentHistory: JSON.parse(String(account.paymentHistory || "[]")),
    },
    history,
    sources,
  });
});

accountsRouter.post("/", requireAuth, (req, res) => {
  const schema = z.object({
    creditorName: z.string().min(1),
    accountType: z.string().optional(),
    accountStatus: z.string().optional(),
    balanceCents: z.number().int().nonnegative().default(0),
    bureau: z.string().optional(),
    isCollection: z.boolean().optional(),
    accountNumberLast4: z.string().max(4).optional(),
    highBalanceCents: z.number().int().nonnegative().optional(),
    creditLimitCents: z.number().int().nonnegative().optional(),
    openedOn: z.string().optional(),
    dateReported: z.string().optional(),
    notes: z.string().optional(),
    paymentHistory: z.array(z.record(z.unknown())).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const id = uuid();
  const ts = new Date().toISOString();
  const d = parsed.data;
  getDb()
    .prepare(
      `INSERT INTO credit_accounts (
        id, user_id, creditor_name, account_type, account_status, balance_cents,
        bureau, is_collection, is_demo, account_number_last4, high_balance_cents,
        credit_limit_cents, opened_on, date_reported, payment_history_json,
        manual_entry, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    )
    .run(
      id,
      req.user!.id,
      d.creditorName,
      d.accountType || "manual_debt",
      d.accountStatus || "open",
      d.balanceCents,
      d.bureau || null,
      d.isCollection ? 1 : 0,
      d.accountNumberLast4 || null,
      d.highBalanceCents ?? null,
      d.creditLimitCents ?? null,
      d.openedOn || null,
      d.dateReported || null,
      JSON.stringify(d.paymentHistory || []),
      d.notes || null,
      ts,
      ts,
    );
  getDb()
    .prepare(
      `INSERT INTO account_source_snapshots (id, account_id, user_id, source_kind, source_ref, payload_json, preserved_at)
       VALUES (?, ?, ?, 'manual_entry', NULL, ?, ?)`,
    )
    .run(uuid(), id, req.user!.id, JSON.stringify(d), ts);
  if (d.openedOn) {
    getDb()
      .prepare(
        `INSERT INTO account_history_events (id, account_id, user_id, event_type, event_on, amount_cents, notes, created_at)
         VALUES (?, ?, ?, 'opened', ?, ?, 'Manual debt add', ?)`,
      )
      .run(uuid(), id, req.user!.id, d.openedOn, d.balanceCents, ts);
  }
  getDb()
    .prepare(
      `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'account', ?, 0)`,
    )
    .run(uuid(), req.user!.id, `Manual debt added: ${d.creditorName}`, ts);
  res.status(201).json({ id, manualEntry: true });
});

accountsRouter.patch("/:id", requireAuth, (req, res) => {
  const schema = z.object({
    creditorName: z.string().min(1).optional(),
    accountType: z.string().optional(),
    accountStatus: z.string().optional(),
    balanceCents: z.number().int().nonnegative().optional(),
    bureau: z.string().optional(),
    isCollection: z.boolean().optional(),
    accountNumberLast4: z.string().max(4).optional(),
    highBalanceCents: z.number().int().nonnegative().nullable().optional(),
    creditLimitCents: z.number().int().nonnegative().nullable().optional(),
    openedOn: z.string().nullable().optional(),
    dateReported: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    paymentHistory: z.array(z.record(z.unknown())).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM credit_accounts WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  const d = parsed.data;
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE credit_accounts SET
      creditor_name = COALESCE(?, creditor_name),
      account_type = COALESCE(?, account_type),
      account_status = COALESCE(?, account_status),
      balance_cents = COALESCE(?, balance_cents),
      bureau = COALESCE(?, bureau),
      is_collection = COALESCE(?, is_collection),
      account_number_last4 = COALESCE(?, account_number_last4),
      high_balance_cents = COALESCE(?, high_balance_cents),
      credit_limit_cents = COALESCE(?, credit_limit_cents),
      opened_on = COALESCE(?, opened_on),
      date_reported = COALESCE(?, date_reported),
      notes = COALESCE(?, notes),
      payment_history_json = COALESCE(?, payment_history_json),
      updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    d.creditorName ?? null,
    d.accountType ?? null,
    d.accountStatus ?? null,
    d.balanceCents ?? null,
    d.bureau ?? null,
    d.isCollection === undefined ? null : d.isCollection ? 1 : 0,
    d.accountNumberLast4 ?? null,
    d.highBalanceCents === undefined ? null : d.highBalanceCents,
    d.creditLimitCents === undefined ? null : d.creditLimitCents,
    d.openedOn === undefined ? null : d.openedOn,
    d.dateReported === undefined ? null : d.dateReported,
    d.notes === undefined ? null : d.notes,
    d.paymentHistory ? JSON.stringify(d.paymentHistory) : null,
    ts,
    req.params.id,
    req.user!.id,
  );
  db.prepare(
    `INSERT INTO account_history_events (id, account_id, user_id, event_type, event_on, notes, created_at)
     VALUES (?, ?, ?, 'updated', ?, 'Account fields updated in workspace', ?)`,
  ).run(uuid(), req.params.id, req.user!.id, ts.slice(0, 10), ts);
  res.json({ ok: true, updatedAt: ts });
});

accountsRouter.post("/:id/history", requireAuth, (req, res) => {
  const schema = z.object({
    eventType: z.string().min(1),
    eventOn: z.string().optional(),
    amountCents: z.number().int().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const account = getDb()
    .prepare(`SELECT id FROM credit_accounts WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  const id = uuid();
  getDb()
    .prepare(
      `INSERT INTO account_history_events (id, account_id, user_id, event_type, event_on, amount_cents, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      req.params.id,
      req.user!.id,
      parsed.data.eventType,
      parsed.data.eventOn || null,
      parsed.data.amountCents ?? null,
      parsed.data.notes || null,
      new Date().toISOString(),
    );
  res.status(201).json({ id });
});
