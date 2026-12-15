import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { getMailAdapter } from "../adapters/mail.js";
import { getPhysicalMailAdapter } from "../adapters/physicalMail.js";
import { getStorageAdapter } from "../adapters/storage.js";
import { LETTER_TEMPLATES, getLetterTemplate, renderTemplate } from "../services/letterTemplates.js";
import { generateMockPdf } from "../services/pdfDraft.js";
import { analyzeIncomingCorrespondence } from "../services/incomingAnalysis.js";
import {
  processDueAutomationJobs,
  scheduleStandardCorrespondenceJobs,
} from "../services/correspondenceAutomation.js";
import { ingestMailWebhook } from "../services/mailOps.js";

export const correspondenceRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pdfDir = path.resolve(__dirname, "../../data/letter-pdfs");

function addEvent(correspondenceId: string, userId: string, eventType: string, detail: Record<string, unknown> = {}) {
  getDb()
    .prepare(
      `INSERT INTO correspondence_events (id, correspondence_id, user_id, event_type, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(uuid(), correspondenceId, userId, eventType, JSON.stringify(detail), new Date().toISOString());
}

function saveVersion(
  correspondenceId: string,
  userId: string,
  subject: string,
  body: string,
  changeNote: string | null,
  authorizedSend = false,
) {
  const db = getDb();
  const last = db
    .prepare(
      `SELECT COALESCE(MAX(version_number), 0) AS v FROM correspondence_versions WHERE correspondence_id = ?`,
    )
    .get(correspondenceId) as { v: number };
  const version = last.v + 1;
  db.prepare(
    `INSERT INTO correspondence_versions (id, correspondence_id, user_id, version_number, subject, body, change_note, authorized_send, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    uuid(),
    correspondenceId,
    userId,
    version,
    subject,
    body,
    changeNote,
    authorizedSend ? 1 : 0,
    new Date().toISOString(),
  );
  return version;
}

function mapRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    relatedType: row.related_type,
    relatedId: row.related_id,
    direction: row.direction,
    subject: row.subject,
    body: row.body,
    status: row.status,
    templateId: row.template_id,
    channel: row.channel || "email",
    recipientName: row.recipient_name,
    recipientAddress: JSON.parse(String(row.recipient_address_json || "[]")),
    recipientEmail: row.recipient_email,
    attachments: JSON.parse(String(row.attachments_json || "[]")),
    pdfPath: row.pdf_path,
    pdfGeneratedAt: row.pdf_generated_at,
    authRecord: JSON.parse(String(row.auth_record_json || "{}")),
    esignStatus: row.esign_status,
    esignProvider: row.esign_provider,
    esignHookUrl: row.esign_hook_url,
    mailProvider: row.mail_provider,
    mailTrackingNumber: row.mail_tracking_number,
    mailStatus: row.mail_status,
    classification: row.classification,
    analysis: row.analysis_json ? JSON.parse(String(row.analysis_json)) : null,
    requiresSenderVerification: Boolean(row.requires_sender_verification),
    senderVerified: Boolean(row.sender_verified),
    reminderOn: row.reminder_on,
    followUpOn: row.follow_up_on,
    authorizedSendVersion: row.authorized_send_version,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

correspondenceRouter.get("/templates", (_req, res) => {
  res.json({ templates: LETTER_TEMPLATES, liveMail: false });
});

correspondenceRouter.get("/mail-providers", (_req, res) => {
  res.json({
    providers: [
      { id: "mock", label: "Mock email / physical mail", live: false, active: true },
      { id: "resend-stub", label: "Resend (email stub)", live: false, active: false },
      { id: "lob", label: "Lob (physical stub)", live: false, active: false },
      { id: "letterstream", label: "LetterStream (physical stub)", live: false, active: false },
    ],
    liveMail: false,
    notice:
      "Mock queues only. Resend/Lob/LetterStream are adapter stubs until LIVE_MAIL_SEND is owner-authorized. No actual external sends.",
  });
});

correspondenceRouter.post("/automation/schedule", requireAuth, (req, res) => {
  const ids = scheduleStandardCorrespondenceJobs(req.user!.id);
  res.json({
    ok: true,
    enqueued: ids.length,
    jobIds: ids,
    liveMail: false,
    liveExternalSubmit: false,
    notice:
      "Autonomous correspondence jobs scheduled in-process. Binding terms, lawsuits, and live mail remain gated.",
  });
});

correspondenceRouter.post("/automation/process", requireAuth, (req, res) => {
  const result = processDueAutomationJobs(Number(req.body?.limit) || 25);
  res.json({
    ok: true,
    ...result,
    liveMail: false,
    acceptsBindingTerms: false,
  });
});

correspondenceRouter.post("/webhooks/mail", requireAuth, (req, res) => {
  const schema = z.object({
    provider: z.enum(["lob", "resend", "mock"]),
    eventType: z.string().min(1),
    externalId: z.string().optional(),
    payload: z.record(z.unknown()).default({}),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const result = ingestMailWebhook(parsed.data);
  res.status(result.duplicate ? 200 : 201).json({
    ...result,
    liveMail: false,
    notice: "Webhook recorded for tracking/dedupe only. No postage purchased.",
  });
});

correspondenceRouter.get("/", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(`SELECT * FROM correspondence WHERE user_id = ? ORDER BY COALESCE(updated_at, created_at) DESC`)
    .all(req.user!.id) as Record<string, unknown>[];
  res.json({
    correspondence: rows.map(mapRow),
    liveMail: false,
    notice: "Correspondence is drafted and tracked in-platform. Live mail requires an authorized provider.",
  });
});

correspondenceRouter.get("/:id", requireAuth, (req, res) => {
  const row = getDb()
    .prepare(`SELECT * FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const versions = getDb()
    .prepare(
      `SELECT id, version_number AS versionNumber, subject, body, change_note AS changeNote,
              authorized_send AS authorizedSend, created_at AS createdAt
       FROM correspondence_versions WHERE correspondence_id = ? ORDER BY version_number DESC`,
    )
    .all(req.params.id)
    .map((v: any) => ({ ...v, authorizedSend: Boolean(v.authorizedSend) }));
  const events = getDb()
    .prepare(
      `SELECT id, event_type AS eventType, detail_json AS detail, created_at AS createdAt
       FROM correspondence_events WHERE correspondence_id = ? ORDER BY created_at ASC`,
    )
    .all(req.params.id)
    .map((e: any) => ({ ...e, detail: JSON.parse(String(e.detail || "{}")) }));
  res.json({ item: mapRow(row), versions, timeline: events, liveMail: false });
});

correspondenceRouter.post("/draft", requireAuth, (req, res) => {
  const schema = z.object({
    templateId: z.string().optional(),
    relatedType: z.string().optional(),
    relatedId: z.string().optional(),
    subject: z.string().optional(),
    body: z.string().optional(),
    customerStatement: z.string().optional(),
    creditorName: z.string().optional(),
    accountNumberLast4: z.string().optional(),
    recipientName: z.string().optional(),
    recipientEmail: z.string().email().optional().or(z.literal("")).optional(),
    recipientAddress: z.array(z.string()).optional(),
    channel: z.enum(["email", "physical", "certified"]).default("email"),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const profile = db
    .prepare(`SELECT first_name, last_name FROM profiles WHERE user_id = ?`)
    .get(req.user!.id) as { first_name: string | null; last_name: string | null } | undefined;
  const customerName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || "Customer";
  const last4 = parsed.data.accountNumberLast4 || "";
  const vars = {
    customerName,
    creditor: parsed.data.creditorName || parsed.data.recipientName || "Creditor",
    last4,
    last4Phrase: last4 ? ` ending ${last4}` : "",
    customerStatement: parsed.data.customerStatement || "Please see my statement in this letter.",
  };

  let subject = parsed.data.subject || "Correspondence draft";
  let body = parsed.data.body || "";
  if (parsed.data.templateId) {
    const tpl = getLetterTemplate(parsed.data.templateId);
    if (!tpl) {
      res.status(400).json({ error: "Unknown template" });
      return;
    }
    const rendered = renderTemplate(tpl, vars);
    subject = parsed.data.subject || rendered.subject;
    body = parsed.data.body || rendered.body;
  }
  if (!body.trim()) {
    res.status(400).json({ error: "body or templateId required" });
    return;
  }

  const id = uuid();
  const ts = new Date().toISOString();
  db.prepare(
    `INSERT INTO correspondence (
      id, user_id, related_type, related_id, direction, subject, body, status, template_id, channel,
      recipient_name, recipient_address_json, recipient_email, attachments_json, auth_record_json,
      updated_at, is_demo, created_at
    ) VALUES (?, ?, ?, ?, 'outbound', ?, ?, 'draft', ?, ?, ?, ?, ?, '[]', '{}', ?, 0, ?)`,
  ).run(
    id,
    req.user!.id,
    parsed.data.relatedType || null,
    parsed.data.relatedId || null,
    subject,
    body,
    parsed.data.templateId || null,
    parsed.data.channel,
    parsed.data.recipientName || vars.creditor,
    JSON.stringify(parsed.data.recipientAddress || []),
    parsed.data.recipientEmail || null,
    ts,
    ts,
  );
  const version = saveVersion(id, req.user!.id, subject, body, "Initial AI/template draft");
  addEvent(id, req.user!.id, "draft_created", { templateId: parsed.data.templateId || null, version });

  res.status(201).json({
    id,
    status: "draft",
    subject,
    body,
    version,
    liveMail: false,
    message: "Draft created. Customer may edit before authorizing any send.",
  });
});

correspondenceRouter.patch("/:id", requireAuth, (req, res) => {
  const schema = z.object({
    subject: z.string().min(1).optional(),
    body: z.string().min(1).optional(),
    recipientName: z.string().optional(),
    recipientEmail: z.string().optional(),
    recipientAddress: z.array(z.string()).optional(),
    channel: z.enum(["email", "physical", "certified"]).optional(),
    reminderOn: z.string().nullable().optional(),
    followUpOn: z.string().nullable().optional(),
    changeNote: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (["sent", "mailed", "authorized_sent"].includes(String(existing.status))) {
    // edits after send create a new draft version trail but keep historical send intact via versions
  }
  const subject = parsed.data.subject || String(existing.subject);
  const body = parsed.data.body || String(existing.body);
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE correspondence SET
      subject = ?, body = ?,
      recipient_name = COALESCE(?, recipient_name),
      recipient_email = COALESCE(?, recipient_email),
      recipient_address_json = COALESCE(?, recipient_address_json),
      channel = COALESCE(?, channel),
      reminder_on = COALESCE(?, reminder_on),
      follow_up_on = COALESCE(?, follow_up_on),
      status = CASE WHEN status IN ('sent','mailed','authorized_sent') THEN status ELSE 'edited' END,
      updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    subject,
    body,
    parsed.data.recipientName ?? null,
    parsed.data.recipientEmail ?? null,
    parsed.data.recipientAddress ? JSON.stringify(parsed.data.recipientAddress) : null,
    parsed.data.channel ?? null,
    parsed.data.reminderOn === undefined ? null : parsed.data.reminderOn,
    parsed.data.followUpOn === undefined ? null : parsed.data.followUpOn,
    ts,
    req.params.id,
    req.user!.id,
  );
  const version = saveVersion(
    req.params.id,
    req.user!.id,
    subject,
    body,
    parsed.data.changeNote || "Customer edit",
  );
  addEvent(req.params.id, req.user!.id, "edited", { version });
  res.json({ ok: true, version });
});

correspondenceRouter.post("/:id/attachments", requireAuth, upload.single("file"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "file required" });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT id, attachments_json FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as { id: string; attachments_json: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const stored = await getStorageAdapter().save(req.file, "correspondence_attachment");
  const docId = uuid();
  const ts = new Date().toISOString();
  db.prepare(
    `INSERT INTO documents (id, user_id, category, original_filename, stored_path, mime_type, size_bytes, untrusted, created_at)
     VALUES (?, ?, 'correspondence_attachment', ?, ?, ?, ?, 1, ?)`,
  ).run(docId, req.user!.id, stored.originalFilename, stored.storedPath, stored.mimeType, stored.sizeBytes, ts);
  const attachments = JSON.parse(String(existing.attachments_json || "[]")) as Array<Record<string, unknown>>;
  attachments.push({
    documentId: docId,
    originalFilename: stored.originalFilename,
    mimeType: stored.mimeType,
    untrusted: true,
  });
  db.prepare(`UPDATE correspondence SET attachments_json = ?, updated_at = ? WHERE id = ?`).run(
    JSON.stringify(attachments),
    ts,
    req.params.id,
  );
  addEvent(req.params.id, req.user!.id, "attachment_added", { documentId: docId });
  res.status(201).json({ documentId: docId, attachments, untrusted: true });
});

correspondenceRouter.post("/:id/pdf", requireAuth, (req, res) => {
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const pdf = generateMockPdf({
    subject: String(existing.subject),
    body: String(existing.body),
    recipientName: String(existing.recipient_name || ""),
    storageDir: pdfDir,
  });
  const ts = new Date().toISOString();
  db.prepare(`UPDATE correspondence SET pdf_path = ?, pdf_generated_at = ?, updated_at = ? WHERE id = ?`).run(
    pdf.storedPath,
    ts,
    ts,
    req.params.id,
  );
  addEvent(req.params.id, req.user!.id, "pdf_generated", { provider: pdf.provider, filename: pdf.filename });
  res.json({
    ok: true,
    filename: pdf.filename,
    storedPath: pdf.storedPath,
    mimeType: pdf.mimeType,
    sizeBytes: pdf.sizeBytes,
    provider: pdf.provider,
    notice: "Mock PDF draft only — not a production print renderer.",
  });
});

correspondenceRouter.post("/:id/esign-hook", requireAuth, (req, res) => {
  const schema = z.object({
    enable: z.boolean().default(true),
    provider: z.enum(["mock-esign", "docusign_stub", "hellosign_stub"]).default("mock-esign"),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT id FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const hookUrl = parsed.data.enable
    ? `https://example.invalid/esign/hooks/${req.params.id}?provider=${parsed.data.provider}`
    : null;
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE correspondence SET esign_status = ?, esign_provider = ?, esign_hook_url = ?, updated_at = ? WHERE id = ?`,
  ).run(
    parsed.data.enable ? "hook_ready_mock" : "disabled",
    parsed.data.provider,
    hookUrl,
    ts,
    req.params.id,
  );
  addEvent(req.params.id, req.user!.id, "esign_hook", { provider: parsed.data.provider, enabled: parsed.data.enable });
  res.json({
    ok: true,
    esignStatus: parsed.data.enable ? "hook_ready_mock" : "disabled",
    esignHookUrl: hookUrl,
    live: false,
    message: "E-sign hook recorded as a stub only. No live signature request was sent.",
  });
});

correspondenceRouter.post("/:id/authorize-send", requireAuth, async (req, res) => {
  const schema = z.object({
    channel: z.enum(["email", "physical", "certified"]).optional(),
    mailProvider: z.enum(["mock", "lob", "letterstream"]).default("mock"),
    acknowledgeNotLive: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if (!parsed.data.acknowledgeNotLive) {
    res.status(400).json({ error: "acknowledgeNotLive required — live regulated mail is not enabled." });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (existing.direction !== "outbound") {
    res.status(400).json({ error: "Only outbound drafts can be authorized for send tracking." });
    return;
  }

  const channel = parsed.data.channel || String(existing.channel || "email");
  const ts = new Date().toISOString();
  const version = saveVersion(
    req.params.id,
    req.user!.id,
    String(existing.subject),
    String(existing.body),
    "Authorized send snapshot",
    true,
  );

  const authRecord = {
    authorizedAt: ts,
    userId: req.user!.id,
    channel,
    mailProvider: parsed.data.mailProvider,
    version,
    live: false,
  };

  let mailProvider = "mock";
  let tracking: string | null = null;
  let mailStatus = "authorized_mock";

  const { recordMailDedupe } = await import("../services/mailOps.js");
  if (channel === "email") {
    const email = String(existing.recipient_email || "recipient@example.invalid");
    const dedupe = recordMailDedupe({
      provider: "resend",
      to: email,
      subject: String(existing.subject),
      correspondenceId: req.params.id,
      status: "authorize_send",
    });
    if (dedupe.duplicate) {
      res.status(409).json({
        error: "Duplicate send blocked by dedupe key. No live mail attempted.",
        dedupeKey: dedupe.dedupeKey,
        liveMail: false,
      });
      return;
    }
    const sent = await getMailAdapter().send({
      to: email,
      subject: String(existing.subject),
      body: String(existing.body),
    });
    mailProvider = sent.provider;
    tracking = sent.id;
    mailStatus = sent.status || "queued_gated_email";
  } else {
    const physical = await getPhysicalMailAdapter(parsed.data.mailProvider).send({
      toName: String(existing.recipient_name || "Recipient"),
      toAddressLines: JSON.parse(String(existing.recipient_address_json || "[]")),
      subject: String(existing.subject),
      bodyText: String(existing.body),
      pdfPath: existing.pdf_path ? String(existing.pdf_path) : null,
      channel: channel as "physical" | "certified",
      correspondenceId: req.params.id,
    });
    mailProvider = physical.provider;
    tracking = physical.trackingNumber;
    mailStatus = physical.status;
    recordMailDedupe({
      provider: physical.provider,
      to: String(existing.recipient_name || "Recipient"),
      subject: String(existing.subject),
      correspondenceId: req.params.id,
      status: physical.status,
    });
  }

  db.prepare(
    `UPDATE correspondence SET
      status = 'authorized_sent', channel = ?, auth_record_json = ?, mail_provider = ?,
      mail_tracking_number = ?, mail_status = ?, authorized_send_version = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    channel,
    JSON.stringify(authRecord),
    mailProvider,
    tracking,
    mailStatus,
    version,
    ts,
    req.params.id,
  );
  addEvent(req.params.id, req.user!.id, "authorized_send", {
    channel,
    mailProvider,
    tracking,
    version,
    live: false,
  });

  if (existing.follow_up_on || existing.reminder_on) {
    db.prepare(
      `INSERT INTO deadlines (id, user_id, title, kind, due_at, is_demo) VALUES (?, ?, ?, 'correspondence', ?, 0)`,
    ).run(
      uuid(),
      req.user!.id,
      `Correspondence follow-up: ${String(existing.subject).slice(0, 60)}`,
      String(existing.follow_up_on || existing.reminder_on),
    );
  }

  res.json({
    ok: true,
    status: "authorized_sent",
    authorizedSendVersion: version,
    mailProvider,
    mailTrackingNumber: tracking,
    mailStatus,
    liveMail: false,
    authRecord,
    message: "Send authorized in-platform only. Mock/stub providers — no live letter was mailed.",
  });
});

correspondenceRouter.post("/incoming", requireAuth, (req, res) => {
  const schema = z.object({
    subject: z.string().min(1),
    body: z.string().min(1),
    senderName: z.string().optional(),
    relatedType: z.string().optional(),
    relatedId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const creditors = (
    db
      .prepare(`SELECT DISTINCT creditor_name AS name FROM credit_accounts WHERE user_id = ?`)
      .all(req.user!.id) as Array<{ name: string }>
  ).map((r) => r.name);

  const analysis = analyzeIncomingCorrespondence({
    subject: parsed.data.subject,
    body: parsed.data.body,
    senderName: parsed.data.senderName,
    knownCreditors: creditors,
  });

  const id = uuid();
  const ts = new Date().toISOString();
  db.prepare(
    `INSERT INTO correspondence (
      id, user_id, related_type, related_id, direction, subject, body, status, channel,
      recipient_name, classification, analysis_json, requires_sender_verification, sender_verified,
      updated_at, is_demo, created_at
    ) VALUES (?, ?, ?, ?, 'inbound', ?, ?, 'received_untrusted', 'email', ?, ?, ?, ?, 0, ?, 0, ?)`,
  ).run(
    id,
    req.user!.id,
    parsed.data.relatedType || null,
    parsed.data.relatedId || null,
    parsed.data.subject,
    parsed.data.body,
    parsed.data.senderName || null,
    analysis.letterType,
    JSON.stringify(analysis),
    analysis.senderMatch.requiresVerification ? 1 : 0,
    ts,
    ts,
  );
  addEvent(id, req.user!.id, "incoming_received", {
    letterType: analysis.letterType,
    senderMatch: analysis.senderMatch.status,
  });
  addEvent(id, req.user!.id, "incoming_analyzed", { provider: analysis.provider });

  if (analysis.deadlines[0]) {
    db.prepare(
      `INSERT INTO deadlines (id, user_id, title, kind, due_at, is_demo) VALUES (?, ?, ?, 'correspondence', ?, 0)`,
    ).run(uuid(), req.user!.id, `Inbound deadline: ${parsed.data.subject.slice(0, 50)}`, analysis.deadlines[0]);
  }

  res.status(201).json({
    id,
    analysis,
    requiresSenderVerification: analysis.senderMatch.requiresVerification,
    liveMail: false,
    untrusted: true,
  });
});

correspondenceRouter.patch("/:id/verify-sender", requireAuth, (req, res) => {
  const schema = z.object({ verified: z.boolean(), note: z.string().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT id, direction FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as { id: string; direction: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE correspondence SET sender_verified = ?, requires_sender_verification = ?, updated_at = ? WHERE id = ?`,
  ).run(parsed.data.verified ? 1 : 0, parsed.data.verified ? 0 : 1, ts, req.params.id);
  addEvent(req.params.id, req.user!.id, "sender_verification", {
    verified: parsed.data.verified,
    note: parsed.data.note || null,
  });
  res.json({ ok: true, senderVerified: parsed.data.verified });
});

correspondenceRouter.post("/:id/reminders", requireAuth, (req, res) => {
  const schema = z.object({
    reminderOn: z.string().optional(),
    followUpOn: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT id, subject FROM correspondence WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as { id: string; subject: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const ts = new Date().toISOString();
  db.prepare(`UPDATE correspondence SET reminder_on = COALESCE(?, reminder_on), follow_up_on = COALESCE(?, follow_up_on), updated_at = ? WHERE id = ?`).run(
    parsed.data.reminderOn || null,
    parsed.data.followUpOn || null,
    ts,
    req.params.id,
  );
  if (parsed.data.reminderOn) {
    db.prepare(
      `INSERT INTO deadlines (id, user_id, title, kind, due_at, is_demo) VALUES (?, ?, ?, 'correspondence', ?, 0)`,
    ).run(uuid(), req.user!.id, `Reminder: ${existing.subject.slice(0, 60)}`, parsed.data.reminderOn);
  }
  if (parsed.data.followUpOn) {
    db.prepare(
      `INSERT INTO deadlines (id, user_id, title, kind, due_at, is_demo) VALUES (?, ?, ?, 'correspondence', ?, 0)`,
    ).run(uuid(), req.user!.id, `Follow-up: ${existing.subject.slice(0, 60)}`, parsed.data.followUpOn);
  }
  addEvent(req.params.id, req.user!.id, "reminders_set", parsed.data);
  res.json({ ok: true });
});
