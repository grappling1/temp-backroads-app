import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { getStorageAdapter } from "../adapters/storage.js";
import { getOcrAdapter } from "../adapters/ocr.js";
import { detectCrossBureauInconsistencies } from "../services/crossBureau.js";

export const reportsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype === "application/pdf" ||
      file.mimetype.startsWith("image/") ||
      /\.(pdf|png|jpe?g|webp)$/i.test(file.originalname);
    if (ok) cb(null, true);
    else cb(new Error("Only PDF or image credit reports are accepted"));
  },
});

export const ANNUAL_CREDIT_REPORT_NOTICE =
  "You can obtain free annual credit reports at AnnualCreditReport.com — the only federally authorized source for free annual reports under federal law. Treydora Credit Intelligence does not scrape bureaus and never asks for bureau portal passwords. Upload only reports you already have.";

reportsRouter.get("/notice", (_req, res) => {
  res.json({
    annualCreditReportNotice: ANNUAL_CREDIT_REPORT_NOTICE,
    annualCreditReportUrl: "https://www.annualcreditreport.com",
    scrapesBureaus: false,
    collectsBureauPasswords: false,
  });
});

reportsRouter.get("/", requireAuth, (req, res) => {
  const reports = getDb()
    .prepare(
      `SELECT id, bureau, original_filename AS originalFilename, mime_type AS mimeType, status,
              scan_notes AS scanNotes, is_demo AS isDemo, uploaded_at AS uploadedAt,
              extraction_provider AS extractionProvider, customer_confirmed AS customerConfirmed,
              customer_confirmed_at AS customerConfirmedAt,
              annual_credit_report_notice_ack AS annualCreditReportNoticeAck
       FROM credit_reports WHERE user_id = ? ORDER BY uploaded_at DESC`,
    )
    .all(req.user!.id)
    .map((r: any) => ({
      ...r,
      customerConfirmed: Boolean(r.customerConfirmed),
      annualCreditReportNoticeAck: Boolean(r.annualCreditReportNoticeAck),
      isDemo: Boolean(r.isDemo),
    }));
  res.json({
    reports,
    annualCreditReportNotice: ANNUAL_CREDIT_REPORT_NOTICE,
    notice: "Uploaded files are untrusted. Extraction is mock OCR/AI until a live provider is authorized.",
  });
});

reportsRouter.post("/upload", requireAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "PDF or image file required" });
      return;
    }
    const ack = String(req.body.annualCreditReportNoticeAck || "") === "true";
    if (!ack) {
      res.status(400).json({
        error: "You must acknowledge the AnnualCreditReport.com notice before uploading.",
        annualCreditReportNotice: ANNUAL_CREDIT_REPORT_NOTICE,
      });
      return;
    }

    const bureau = req.body.bureau || null;
    const stored = await getStorageAdapter().save(req.file, "credit_report");
    const reportId = uuid();
    const docId = uuid();
    const ts = new Date().toISOString();
    const db = getDb();

    db.prepare(
      `INSERT INTO documents (id, user_id, category, original_filename, stored_path, mime_type, size_bytes, untrusted, created_at)
       VALUES (?, ?, 'credit_report', ?, ?, ?, ?, 1, ?)`,
    ).run(docId, req.user!.id, stored.originalFilename, stored.storedPath, stored.mimeType, stored.sizeBytes, ts);

    const extraction = await getOcrAdapter().extractCreditReport({
      filename: stored.originalFilename,
      mimeType: stored.mimeType,
      bureauHint: bureau,
      buffer: req.file.buffer,
    });

    const scanNotes = [
      extraction.disclaimer,
      extraction.pdfText
        ? `PDF text chars=${extraction.pdfText.charCount} pages=${extraction.pdfText.pageCount}`
        : "No PDF text layer used",
      extraction.bureauDetection
        ? `Bureau detection=${extraction.bureauDetection.bureau} conf=${extraction.bureauDetection.confidence.toFixed(2)}`
        : null,
      "Upload-without-purchase: customer-provided report only. No bureau scrape. Live OCR spend gated.",
    ]
      .filter(Boolean)
      .join(" | ");

    db.prepare(
      `INSERT INTO credit_reports (
        id, user_id, bureau, original_filename, stored_path, mime_type, status, scan_notes, is_demo,
        uploaded_at, extraction_json, extraction_provider, customer_confirmed,
        annual_credit_report_notice_ack, corrections_json
      ) VALUES (?, ?, ?, ?, ?, ?, 'extracted', ?, 0, ?, ?, ?, 0, 1, '{}')`,
    ).run(
      reportId,
      req.user!.id,
      bureau || extraction.scores[0]?.bureau || extraction.bureauDetection?.bureau || null,
      stored.originalFilename,
      stored.storedPath,
      stored.mimeType,
      scanNotes,
      ts,
      JSON.stringify(extraction),
      extraction.provider,
    );

    const insertItem = db.prepare(
      `INSERT INTO report_extracted_items (
        id, report_id, user_id, item_type, field_key, label, extracted_value, corrected_value,
        confidence, source_page, account_temp_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    );

    for (const field of extraction.personalInfo) {
      insertItem.run(
        uuid(),
        reportId,
        req.user!.id,
        "personal",
        field.fieldKey,
        field.label,
        field.value,
        field.confidence,
        field.sourcePage,
        null,
        ts,
        ts,
      );
    }
    for (const acct of extraction.accounts) {
      for (const field of acct.fields) {
        insertItem.run(
          uuid(),
          reportId,
          req.user!.id,
          "account_field",
          field.fieldKey,
          field.label,
          field.value,
          field.confidence,
          field.sourcePage,
          acct.tempId,
          ts,
          ts,
        );
      }
      insertItem.run(
        uuid(),
        reportId,
        req.user!.id,
        "account",
        "account_summary",
        acct.creditorName,
        JSON.stringify({
          creditorName: acct.creditorName,
          accountType: acct.accountType,
          accountStatus: acct.accountStatus,
          balanceCents: acct.balanceCents,
          accountNumberLast4: acct.accountNumberLast4,
          openedOn: acct.openedOn,
          highBalanceCents: acct.highBalanceCents,
          creditLimitCents: acct.creditLimitCents,
          isCollection: acct.isCollection,
        }),
        acct.confidence,
        acct.sourcePage,
        acct.tempId,
        ts,
        ts,
      );
    }

    db.prepare(
      `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'report', ?, 0)`,
    ).run(uuid(), req.user!.id, "Credit report uploaded and mock-extracted", ts);

    res.status(201).json({
      id: reportId,
      status: "extracted",
      untrusted: true,
      extraction,
      annualCreditReportNotice: ANNUAL_CREDIT_REPORT_NOTICE,
      message:
        "Extraction complete (mock). Review confidence scores and source pages, then correct and confirm before any external use.",
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Upload failed" });
  }
});

reportsRouter.get("/meta/cross-bureau-flags", requireAuth, (req, res) => {
  refreshCrossBureauFlags(req.user!.id);
  const flags = getDb()
    .prepare(
      `SELECT id, kind, severity, message, account_ids_json AS accountIds, created_at AS createdAt
       FROM cross_bureau_flags WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id)
    .map((f: any) => ({
      ...f,
      accountIds: JSON.parse(String(f.accountIds || "[]")),
    }));
  res.json({
    flags,
    notice: "Flags highlight possible inconsistencies for customer review. They are not invented errors.",
  });
});

reportsRouter.get("/:id", requireAuth, (req, res) => {
  const report = getDb()
    .prepare(`SELECT * FROM credit_reports WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!report) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  const items = getDb()
    .prepare(
      `SELECT id, item_type AS itemType, field_key AS fieldKey, label, extracted_value AS extractedValue,
              corrected_value AS correctedValue, confidence, source_page AS sourcePage,
              account_temp_id AS accountTempId
       FROM report_extracted_items WHERE report_id = ? ORDER BY source_page ASC, field_key ASC`,
    )
    .all(req.params.id);
  res.json({
    report: {
      id: report.id,
      bureau: report.bureau,
      originalFilename: report.original_filename,
      status: report.status,
      customerConfirmed: Boolean(report.customer_confirmed),
      extraction: report.extraction_json ? JSON.parse(String(report.extraction_json)) : null,
      corrections: report.corrections_json ? JSON.parse(String(report.corrections_json)) : {},
      annualCreditReportNoticeAck: Boolean(report.annual_credit_report_notice_ack),
    },
    items,
    annualCreditReportNotice: ANNUAL_CREDIT_REPORT_NOTICE,
  });
});

reportsRouter.patch("/:id/corrections", requireAuth, (req, res) => {
  const schema = z.object({
    itemCorrections: z
      .array(
        z.object({
          itemId: z.string(),
          correctedValue: z.string(),
        }),
      )
      .default([]),
    corrections: z.record(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const report = db
    .prepare(`SELECT id FROM credit_reports WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!report) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  const ts = new Date().toISOString();
  const updateItem = db.prepare(
    `UPDATE report_extracted_items SET corrected_value = ?, updated_at = ? WHERE id = ? AND report_id = ? AND user_id = ?`,
  );
  for (const c of parsed.data.itemCorrections) {
    updateItem.run(c.correctedValue, ts, c.itemId, req.params.id, req.user!.id);
  }
  if (parsed.data.corrections) {
    db.prepare(`UPDATE credit_reports SET corrections_json = ?, status = 'corrected', scan_notes = ? WHERE id = ?`).run(
      JSON.stringify(parsed.data.corrections),
      "Customer corrections saved. Confirm before external use.",
      req.params.id,
    );
  } else {
    db.prepare(`UPDATE credit_reports SET status = 'corrected', scan_notes = ? WHERE id = ?`).run(
      "Customer corrections saved. Confirm before external use.",
      req.params.id,
    );
  }
  res.json({ ok: true, status: "corrected" });
});

reportsRouter.post("/:id/confirm", requireAuth, (req, res) => {
  const db = getDb();
  const report = db
    .prepare(`SELECT id, customer_confirmed FROM credit_reports WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as { id: string; customer_confirmed: number } | undefined;
  if (!report) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  if (report.customer_confirmed) {
    const existingCount = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM credit_accounts WHERE user_id = ? AND source_report_id = ?`)
        .get(req.user!.id, req.params.id) as { c: number }
    ).c;
    res.json({
      ok: true,
      status: "confirmed",
      importedAccounts: existingCount,
      alreadyConfirmed: true,
      message: "Report was already confirmed. No duplicate account import performed.",
    });
    return;
  }
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE credit_reports SET customer_confirmed = 1, customer_confirmed_at = ?, status = 'confirmed', scan_notes = ? WHERE id = ?`,
  ).run(ts, "Customer confirmed extraction for internal use only. Still not a live bureau submission.", req.params.id);

  // Import confirmed account summaries into credit_accounts when not already present
  const accounts = db
    .prepare(
      `SELECT extracted_value, corrected_value, confidence, source_page, account_temp_id
       FROM report_extracted_items WHERE report_id = ? AND item_type = 'account'`,
    )
    .all(req.params.id) as Array<{
    extracted_value: string;
    corrected_value: string | null;
    confidence: number;
    source_page: number;
    account_temp_id: string;
  }>;

  const bureauRow = db
    .prepare(`SELECT bureau FROM credit_reports WHERE id = ?`)
    .get(req.params.id) as { bureau: string | null };

  for (const row of accounts) {
    let raw: {
      creditorName: string;
      accountType?: string;
      accountStatus?: string;
      balanceCents?: number;
      accountNumberLast4?: string;
      openedOn?: string;
      highBalanceCents?: number;
      creditLimitCents?: number;
      isCollection?: boolean;
    };
    try {
      const candidate = row.corrected_value || row.extracted_value;
      raw = JSON.parse(candidate) as typeof raw;
      if (!raw || typeof raw.creditorName !== "string") {
        raw = JSON.parse(row.extracted_value) as typeof raw;
      }
    } catch {
      try {
        raw = JSON.parse(row.extracted_value) as typeof raw;
      } catch {
        continue;
      }
    }
    const accountId = uuid();
    db.prepare(
      `INSERT INTO credit_accounts (
        id, user_id, creditor_name, account_type, account_status, balance_cents, opened_on, bureau,
        is_collection, is_demo, account_number_last4, high_balance_cents, credit_limit_cents,
        source_report_id, manual_entry, payment_history_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0, '[]', ?, ?)`,
    ).run(
      accountId,
      req.user!.id,
      raw.creditorName,
      raw.accountType || null,
      raw.accountStatus || null,
      raw.balanceCents || 0,
      raw.openedOn || null,
      bureauRow.bureau,
      raw.isCollection ? 1 : 0,
      raw.accountNumberLast4 || null,
      raw.highBalanceCents ?? null,
      raw.creditLimitCents ?? null,
      req.params.id,
      ts,
      ts,
    );
    db.prepare(
      `INSERT INTO account_source_snapshots (id, account_id, user_id, source_kind, source_ref, payload_json, preserved_at)
       VALUES (?, ?, ?, 'credit_report', ?, ?, ?)`,
    ).run(
      uuid(),
      accountId,
      req.user!.id,
      req.params.id,
      JSON.stringify({ ...raw, confidence: row.confidence, sourcePage: row.source_page, tempId: row.account_temp_id }),
      ts,
    );
    if (raw.openedOn) {
      db.prepare(
        `INSERT INTO account_history_events (id, account_id, user_id, event_type, event_on, notes, source_page, created_at)
         VALUES (?, ?, ?, 'opened', ?, 'Imported from confirmed report extraction', ?, ?)`,
      ).run(uuid(), accountId, req.user!.id, raw.openedOn, row.source_page, ts);
    }
  }

  refreshCrossBureauFlags(req.user!.id);
  res.json({
    ok: true,
    status: "confirmed",
    importedAccounts: accounts.length,
    message: "Confirmed for internal workspace use only. No external bureau submission occurred.",
  });
});

function refreshCrossBureauFlags(userId: string): void {
  const db = getDb();
  const accounts = db
    .prepare(
      `SELECT id, creditor_name AS creditorName, bureau, balance_cents AS balanceCents,
              account_status AS accountStatus, account_number_last4 AS accountNumberLast4
       FROM credit_accounts WHERE user_id = ? AND merged_into_id IS NULL`,
    )
    .all(userId) as Array<{
    id: string;
    creditorName: string;
    bureau: string | null;
    balanceCents: number;
    accountStatus: string | null;
    accountNumberLast4: string | null;
  }>;
  const flags = detectCrossBureauInconsistencies(accounts);
  db.prepare(`DELETE FROM cross_bureau_flags WHERE user_id = ?`).run(userId);
  const insert = db.prepare(
    `INSERT INTO cross_bureau_flags (id, user_id, kind, severity, message, account_ids_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const ts = new Date().toISOString();
  for (const f of flags) {
    insert.run(uuid(), userId, f.kind, f.severity, f.message, JSON.stringify(f.accountIds), ts);
  }
}
