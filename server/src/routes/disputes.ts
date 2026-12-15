import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { getStorageAdapter } from "../adapters/storage.js";
import {
  LEGITIMATE_DISPUTE_CATEGORIES,
  PACKAGE_ALLOWANCES,
  getCategory,
  isLegitimateCategory,
  type PackageAllowance,
} from "../services/disputeCategories.js";
import { draftDisputeLetter } from "../services/letterDrafts.js";
import { METRO2_FIELD_CATALOG, sanitizeMetro2Fields } from "../services/metro2Fields.js";

export const disputesRouter = Router();

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function fingerprint(userId: string, accountId: string | null | undefined, category: string, bureau?: string | null) {
  return [userId, accountId || "none", category, bureau || "any"].join("|").toLowerCase();
}

disputesRouter.get("/categories", (_req, res) => {
  res.json({
    categories: LEGITIMATE_DISPUTE_CATEGORIES,
    notice:
      "Only legitimate dispute categories are available. The system will not invent errors or identity-theft claims.",
  });
});

disputesRouter.get("/metro2-fields", (_req, res) => {
  res.json({
    fields: METRO2_FIELD_CATALOG,
    notice:
      "Metro 2–oriented fields support in-platform case tracking and letter context only. Saving them does not submit to any bureau.",
  });
});

disputesRouter.get("/lifecycle", (_req, res) => {
  res.json({
    statuses: [
      "draft",
      "evidence_needed",
      "ready",
      "customer_authorized",
      "submitted",
      "awaiting_bureau",
      "in_review",
      "result_recorded",
      "closed",
      "completed",
      "cancelled",
    ],
    liveExternalSubmit: false,
    notice:
      "Full in-platform dispute lifecycle. 'submitted' / 'awaiting_bureau' are tracking states only — Treydora never auto-submits to bureaus.",
  });
});

disputesRouter.get("/packages", requireAuth, (req, res) => {
  const packages = getDb()
    .prepare(
      `SELECT id, allowance, capacity, label, status, created_at AS createdAt, updated_at AS updatedAt
       FROM dispute_packages WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id);
  const withCounts = packages.map((p: any) => {
    const used = (
      getDb()
        .prepare(
          `SELECT COUNT(*) AS c FROM dispute_cases WHERE package_id = ? AND status NOT IN ('closed','cancelled')`,
        )
        .get(p.id) as { c: number }
    ).c;
    return { ...p, used, remaining: Number(p.capacity) - used };
  });
  res.json({
    packages: withCounts,
    allowances: PACKAGE_ALLOWANCES,
    notice: "3/5 item allowances are caps, not quotas or promises of dispute volume.",
  });
});

disputesRouter.post("/packages", requireAuth, (req, res) => {
  const schema = z.object({
    allowance: z.enum(["standard", "extended"]).default("standard"),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const allowance = parsed.data.allowance as PackageAllowance;
  const cfg = PACKAGE_ALLOWANCES[allowance];
  const id = uuid();
  const ts = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO dispute_packages (id, user_id, allowance, capacity, label, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
    )
    .run(id, req.user!.id, allowance, cfg.size, cfg.label, ts, ts);
  res.status(201).json({ id, allowance, capacity: cfg.size, label: cfg.label });
});

disputesRouter.get("/", requireAuth, (req, res) => {
  const cases = getDb()
    .prepare(
      `SELECT d.id, d.bureau, d.reason, d.category, d.status, d.summary, d.customer_statement AS customerStatement,
              d.evidence_requested_json AS evidenceRequested, d.evidence_provided_json AS evidenceProvided,
              d.letter_subject AS letterSubject, d.package_id AS packageId,
              d.bureau_response_due_on AS bureauResponseDueOn,
              d.bureau_response_received_on AS bureauResponseReceivedOn,
              d.outcome_notes AS outcomeNotes, d.is_demo AS isDemo,
              d.created_at AS createdAt, d.updated_at AS updatedAt,
              a.creditor_name AS creditorName, a.account_number_last4 AS accountNumberLast4
       FROM dispute_cases d
       LEFT JOIN credit_accounts a ON a.id = d.credit_account_id
       WHERE d.user_id = ?
       ORDER BY d.updated_at DESC`,
    )
    .all(req.user!.id)
    .map((c: any) => ({
      ...c,
      evidenceRequested: JSON.parse(String(c.evidenceRequested || "[]")),
      evidenceProvided: JSON.parse(String(c.evidenceProvided || "[]")),
      isDemo: Boolean(c.isDemo),
      hasLetterDraft: Boolean(c.letterSubject),
    }));
  res.json({
    cases,
    liveSubmission: false,
    notice: "Dispute engine drafts and tracks cases in-platform only. No live bureau submissions.",
  });
});

disputesRouter.get("/:id", requireAuth, (req, res) => {
  const c = getDb()
    .prepare(
      `SELECT d.*, a.creditor_name AS creditorName, a.account_number_last4 AS accountNumberLast4
       FROM dispute_cases d
       LEFT JOIN credit_accounts a ON a.id = d.credit_account_id
       WHERE d.id = ? AND d.user_id = ?`,
    )
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!c) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const evidenceFiles = listEvidenceFiles(String(c.id), req.user!.id);
  res.json({
    case: {
      id: c.id,
      bureau: c.bureau,
      reason: c.reason,
      category: c.category,
      status: c.status,
      summary: c.summary,
      customerStatement: c.customer_statement,
      evidenceRequested: JSON.parse(String(c.evidence_requested_json || "[]")),
      evidenceProvided: JSON.parse(String(c.evidence_provided_json || "[]")),
      evidenceFiles,
      letterSubject: c.letter_subject,
      letterBody: c.letter_body,
      packageId: c.package_id,
      metro2Fields: JSON.parse(String(c.metro2_fields_json || "{}")),
      bureauResponseDueOn: c.bureau_response_due_on,
      bureauResponseReceivedOn: c.bureau_response_received_on,
      outcomeNotes: c.outcome_notes,
      creditorName: c.creditorName,
      accountNumberLast4: c.accountNumberLast4,
      creditAccountId: c.credit_account_id,
      isDemo: Boolean(c.is_demo),
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    },
    metro2Catalog: METRO2_FIELD_CATALOG,
    liveSubmission: false,
  });
});

disputesRouter.post("/", requireAuth, (req, res) => {
  const schema = z.object({
    creditAccountId: z.string().optional(),
    bureau: z.enum(["equifax", "experian", "transunion"]).optional(),
    category: z.string().min(2),
    summary: z.string().optional(),
    customerStatement: z.string().min(10, "Individualized customer statement required"),
    packageId: z.string().optional(),
    evidenceProvided: z.array(z.string()).optional(),
    metro2Fields: z.record(z.unknown()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const metro2 = sanitizeMetro2Fields(parsed.data.metro2Fields);
  if (!isLegitimateCategory(parsed.data.category)) {
    res.status(400).json({
      error: "Category is not a legitimate dispute reason available in this product.",
      allowed: LEGITIMATE_DISPUTE_CATEGORIES.map((c) => c.id),
    });
    return;
  }

  // Reject invented identity-theft automation keywords if forced through summary
  const banned = /\b(guaranteed removal|fabricated identity theft|invent(?:ed)? error)\b/i;
  if (banned.test(parsed.data.customerStatement) || banned.test(parsed.data.summary || "")) {
    res.status(400).json({ error: "Statements that invent errors or guarantee removals are not allowed." });
    return;
  }

  const db = getDb();
  const fp = fingerprint(
    req.user!.id,
    parsed.data.creditAccountId,
    parsed.data.category,
    parsed.data.bureau,
  );
  const dup = db
    .prepare(
      `SELECT id, status FROM dispute_cases
       WHERE user_id = ? AND duplicate_fingerprint = ? AND status NOT IN ('closed', 'cancelled', 'completed')`,
    )
    .get(req.user!.id, fp) as { id: string; status: string } | undefined;
  if (dup) {
    res.status(409).json({
      error: "An active dispute already exists for this account, category, and bureau.",
      existingCaseId: dup.id,
      existingStatus: dup.status,
    });
    return;
  }

  if (parsed.data.packageId) {
    const pkg = db
      .prepare(`SELECT id, capacity, status FROM dispute_packages WHERE id = ? AND user_id = ?`)
      .get(parsed.data.packageId, req.user!.id) as { id: string; capacity: number; status: string } | undefined;
    if (!pkg || pkg.status !== "open") {
      res.status(400).json({ error: "Invalid or closed dispute package" });
      return;
    }
    const used = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM dispute_cases WHERE package_id = ? AND status NOT IN ('closed','cancelled')`,
        )
        .get(pkg.id) as { c: number }
    ).c;
    if (used >= pkg.capacity) {
      res.status(400).json({
        error: `Package allowance cap reached (${pkg.capacity}). Caps are limits, not quotas.`,
        capacity: pkg.capacity,
        used,
      });
      return;
    }
  }

  const category = getCategory(parsed.data.category)!;
  const account = parsed.data.creditAccountId
    ? (db
        .prepare(
          `SELECT creditor_name, account_number_last4 FROM credit_accounts WHERE id = ? AND user_id = ?`,
        )
        .get(parsed.data.creditAccountId, req.user!.id) as
        | { creditor_name: string; account_number_last4: string | null }
        | undefined)
    : undefined;

  const profile = db
    .prepare(`SELECT first_name, last_name FROM profiles WHERE user_id = ?`)
    .get(req.user!.id) as { first_name: string | null; last_name: string | null } | undefined;

  const letter = draftDisputeLetter({
    firstName: profile?.first_name,
    lastName: profile?.last_name,
    category: parsed.data.category,
    bureau: parsed.data.bureau,
    creditorName: account?.creditor_name,
    accountNumberLast4: account?.account_number_last4 || undefined,
    customerStatement: parsed.data.customerStatement,
    evidenceLabels: parsed.data.evidenceProvided || [...category.requiresEvidence],
  });

  const id = uuid();
  const ts = new Date().toISOString();
  const due = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString().slice(0, 10);

  db.prepare(
    `INSERT INTO dispute_cases (
      id, user_id, credit_account_id, bureau, reason, category, status, summary, customer_statement,
      evidence_requested_json, evidence_provided_json, letter_subject, letter_body, package_id,
      duplicate_fingerprint, metro2_fields_json, bureau_response_due_on, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  ).run(
    id,
    req.user!.id,
    parsed.data.creditAccountId || null,
    parsed.data.bureau || null,
    parsed.data.category,
    parsed.data.category,
    parsed.data.summary || category.label,
    parsed.data.customerStatement,
    JSON.stringify(category.requiresEvidence),
    JSON.stringify(parsed.data.evidenceProvided || []),
    letter.subject,
    letter.body,
    parsed.data.packageId || null,
    fp,
    JSON.stringify(metro2),
    due,
    ts,
    ts,
  );

  db.prepare(
    `INSERT INTO correspondence (id, user_id, related_type, related_id, direction, subject, body, status, is_demo, created_at)
     VALUES (?, ?, 'dispute', ?, 'outbound', ?, ?, 'draft', 0, ?)`,
  ).run(uuid(), req.user!.id, id, letter.subject, letter.body, ts);

  db.prepare(
    `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'dispute', ?, 0)`,
  ).run(uuid(), req.user!.id, "Dispute letter drafted (in-platform only)", ts);

  db.prepare(
    `INSERT INTO deadlines (id, user_id, title, kind, due_at, is_demo) VALUES (?, ?, ?, 'dispute', ?, 0)`,
  ).run(uuid(), req.user!.id, "Expected bureau response window (tracking only)", due);

  const missingEvidence = category.requiresEvidence.filter(
    (e) => !(parsed.data.evidenceProvided || []).includes(e),
  );

  res.status(201).json({
    id,
    status: "draft",
    category: parsed.data.category,
    evidenceRequested: category.requiresEvidence,
    missingEvidence,
    letterDraft: letter,
    bureauResponseDueOn: due,
    liveSubmission: false,
    message: "Individualized draft created. Evidence may still be required before marking ready.",
  });
});

disputesRouter.patch("/:id", requireAuth, (req, res) => {
  const schema = z.object({
    customerStatement: z.string().min(10).optional(),
    evidenceProvided: z.array(z.string()).optional(),
    summary: z.string().optional(),
    outcomeNotes: z.string().optional(),
    bureauResponseReceivedOn: z.string().optional(),
    metro2Fields: z.record(z.unknown()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM dispute_cases WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const statement = parsed.data.customerStatement || String(existing.customer_statement || "");
  const evidence = parsed.data.evidenceProvided || JSON.parse(String(existing.evidence_provided_json || "[]"));
  const categoryId = String(existing.category || existing.reason);
  let letterSubject = existing.letter_subject;
  let letterBody = existing.letter_body;

  if (parsed.data.customerStatement || parsed.data.evidenceProvided) {
    const account = existing.credit_account_id
      ? (db
          .prepare(
            `SELECT creditor_name, account_number_last4 FROM credit_accounts WHERE id = ? AND user_id = ?`,
          )
          .get(existing.credit_account_id, req.user!.id) as
          | { creditor_name: string; account_number_last4: string | null }
          | undefined)
      : undefined;
    const profile = db
      .prepare(`SELECT first_name, last_name FROM profiles WHERE user_id = ?`)
      .get(req.user!.id) as { first_name: string | null; last_name: string | null } | undefined;
    if (isLegitimateCategory(categoryId)) {
      const letter = draftDisputeLetter({
        firstName: profile?.first_name,
        lastName: profile?.last_name,
        category: categoryId,
        bureau: existing.bureau as string | null,
        creditorName: account?.creditor_name,
        accountNumberLast4: account?.account_number_last4 || undefined,
        customerStatement: statement,
        evidenceLabels: evidence,
      });
      letterSubject = letter.subject;
      letterBody = letter.body;
    }
  }

  const metro2Json = parsed.data.metro2Fields
    ? JSON.stringify(sanitizeMetro2Fields(parsed.data.metro2Fields))
    : null;

  db.prepare(
    `UPDATE dispute_cases SET
      customer_statement = ?, evidence_provided_json = ?, summary = COALESCE(?, summary),
      outcome_notes = COALESCE(?, outcome_notes),
      bureau_response_received_on = COALESCE(?, bureau_response_received_on),
      metro2_fields_json = COALESCE(?, metro2_fields_json),
      letter_subject = ?, letter_body = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    statement,
    JSON.stringify(evidence),
    parsed.data.summary || null,
    parsed.data.outcomeNotes || null,
    parsed.data.bureauResponseReceivedOn || null,
    metro2Json,
    letterSubject,
    letterBody,
    new Date().toISOString(),
    req.params.id,
    req.user!.id,
  );
  res.json({
    ok: true,
    letterRegenerated: Boolean(parsed.data.customerStatement || parsed.data.evidenceProvided),
    metro2Updated: Boolean(metro2Json),
  });
});

disputesRouter.get("/:id/evidence", requireAuth, (req, res) => {
  const existing = getDb()
    .prepare(`SELECT id FROM dispute_cases WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json({
    files: listEvidenceFiles(req.params.id, req.user!.id),
    notice: "Evidence files are stored as untrusted uploads and linked to the dispute case only.",
  });
});

disputesRouter.post("/:id/evidence", requireAuth, evidenceUpload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "Evidence file required" });
      return;
    }
    const evidenceLabel = String(req.body.evidenceLabel || "").trim();
    if (!evidenceLabel) {
      res.status(400).json({ error: "evidenceLabel required (matches a requested evidence checklist item)" });
      return;
    }
    const db = getDb();
    const existing = db
      .prepare(`SELECT id, evidence_provided_json, evidence_requested_json FROM dispute_cases WHERE id = ? AND user_id = ?`)
      .get(req.params.id, req.user!.id) as
      | { id: string; evidence_provided_json: string; evidence_requested_json: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const replace = String(req.body.replace || "true") !== "false";
    let replaced = 0;
    if (replace) {
      const prior = db
        .prepare(
          `SELECT id FROM dispute_evidence_files WHERE dispute_id = ? AND user_id = ? AND evidence_label = ?`,
        )
        .all(req.params.id, req.user!.id, evidenceLabel) as Array<{ id: string }>;
      const del = db.prepare(`DELETE FROM dispute_evidence_files WHERE id = ?`);
      for (const row of prior) {
        del.run(row.id);
        replaced += 1;
      }
    }

    const stored = await getStorageAdapter().save(req.file, "dispute_evidence");
    const docId = uuid();
    const linkId = uuid();
    const ts = new Date().toISOString();

    db.prepare(
      `INSERT INTO documents (id, user_id, category, original_filename, stored_path, mime_type, size_bytes, untrusted, created_at)
       VALUES (?, ?, 'dispute_evidence', ?, ?, ?, ?, 1, ?)`,
    ).run(docId, req.user!.id, stored.originalFilename, stored.storedPath, stored.mimeType, stored.sizeBytes, ts);

    db.prepare(
      `INSERT INTO dispute_evidence_files (id, dispute_id, document_id, user_id, evidence_label, notes, attached_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(linkId, req.params.id, docId, req.user!.id, evidenceLabel, String(req.body.notes || "") || null, ts);

    const provided = new Set(JSON.parse(String(existing.evidence_provided_json || "[]")) as string[]);
    provided.add(evidenceLabel);
    db.prepare(
      `UPDATE dispute_cases SET evidence_provided_json = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    ).run(JSON.stringify([...provided]), ts, req.params.id, req.user!.id);

    res.status(201).json({
      id: linkId,
      documentId: docId,
      evidenceLabel,
      originalFilename: stored.originalFilename,
      untrusted: true,
      replacedPriorLinks: replaced,
      evidenceProvided: [...provided],
      message:
        replaced > 0
          ? `Evidence file linked (replaced ${replaced} prior file(s) for this label). Still not a live bureau submission.`
          : "Evidence file linked to dispute case. Still not a live bureau submission.",
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Evidence upload failed" });
  }
});

disputesRouter.delete("/:id/evidence/:linkId", requireAuth, (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, document_id AS documentId, evidence_label AS evidenceLabel
       FROM dispute_evidence_files WHERE id = ? AND dispute_id = ? AND user_id = ?`,
    )
    .get(req.params.linkId, req.params.id, req.user!.id) as
    | { id: string; documentId: string; evidenceLabel: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: "Evidence link not found" });
    return;
  }
  db.prepare(`DELETE FROM dispute_evidence_files WHERE id = ?`).run(row.id);
  // Keep the underlying document row for audit; only unlink from dispute.
  res.json({ ok: true, unlinked: row.id, documentPreserved: true });
});

function listEvidenceFiles(disputeId: string, userId: string) {
  return getDb()
    .prepare(
      `SELECT e.id, e.evidence_label AS evidenceLabel, e.notes, e.attached_at AS attachedAt,
              e.document_id AS documentId, d.original_filename AS originalFilename,
              d.mime_type AS mimeType, d.size_bytes AS sizeBytes, d.untrusted
       FROM dispute_evidence_files e
       JOIN documents d ON d.id = e.document_id
       WHERE e.dispute_id = ? AND e.user_id = ?
       ORDER BY e.attached_at DESC`,
    )
    .all(disputeId, userId)
    .map((f: any) => ({
      ...f,
      untrusted: Boolean(f.untrusted),
    }));
}

const DISPUTE_LIFECYCLE = [
  "draft",
  "evidence_needed",
  "ready",
  "customer_authorized",
  "submitted",
  "awaiting_bureau",
  "in_review",
  "result_recorded",
  "closed",
  "completed",
  "cancelled",
] as const;

disputesRouter.patch("/:id/status", requireAuth, (req, res) => {
  const status = String(req.body.status || "");
  if (!(DISPUTE_LIFECYCLE as readonly string[]).includes(status)) {
    res.status(400).json({ error: "Invalid status", allowed: DISPUTE_LIFECYCLE });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM dispute_cases WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  if (["ready", "customer_authorized", "submitted", "awaiting_bureau"].includes(status)) {
    const requested = JSON.parse(String(existing.evidence_requested_json || "[]")) as string[];
    const provided = JSON.parse(String(existing.evidence_provided_json || "[]")) as string[];
    const missing = requested.filter((e) => !provided.includes(e));
    if (missing.length) {
      res.status(400).json({
        error: "Evidence still requested before this status.",
        missingEvidence: missing,
        suggestedStatus: "evidence_needed",
      });
      return;
    }
    if (!existing.customer_statement || String(existing.customer_statement).trim().length < 10) {
      res.status(400).json({ error: "Individualized customer statement required." });
      return;
    }
  }

  if (status === "submitted" || status === "awaiting_bureau") {
    if (existing.status !== "customer_authorized" && existing.status !== "ready" && existing.status !== "submitted") {
      // Allow ready → customer_authorized → submitted path; also tolerate ready → submitted with notice
      if (existing.status !== "customer_authorized" && status === "awaiting_bureau") {
        res.status(400).json({
          error: "Move through customer_authorized / submitted before awaiting_bureau tracking.",
        });
        return;
      }
    }
  }

  const ts = new Date().toISOString();
  const due =
    status === "awaiting_bureau" && !existing.bureau_response_due_on
      ? new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10)
      : existing.bureau_response_due_on;

  db.prepare(
    `UPDATE dispute_cases SET status = ?, bureau_response_due_on = COALESCE(?, bureau_response_due_on), updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(status, due ?? null, ts, req.params.id, req.user!.id);

  if (status === "result_recorded" && req.body.outcomeNotes) {
    db.prepare(`UPDATE dispute_cases SET outcome_notes = ?, bureau_response_received_on = ?, updated_at = ? WHERE id = ?`).run(
      String(req.body.outcomeNotes).slice(0, 4000),
      ts.slice(0, 10),
      ts,
      req.params.id,
    );
  }

  res.json({
    id: req.params.id,
    status,
    liveSubmission: false,
    externalSubmitAuthorized: false,
    message:
      status === "submitted" || status === "awaiting_bureau"
        ? "In-platform tracking only. No live bureau or regulator submission occurred."
        : status === "customer_authorized"
          ? "Customer authorized the dispute package for in-platform tracking. Still not an external submit."
          : undefined,
  });
});
