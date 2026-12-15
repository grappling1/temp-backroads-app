import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { v4 as uuid } from "uuid";
import { getDb, closeDb } from "./connection.js";
import { migrate } from "./migrate.js";
import { US_JURISDICTIONS } from "../data/usJurisdictions.js";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });

function now(): string {
  return new Date().toISOString();
}

export function seed(): void {
  migrate();
  const db = getDb();
  const ts = now();

  const demoUserId = "user-demo-001";
  const adminUserId = "user-admin-001";

  const demoHash = bcrypt.hashSync("DemoPass123!", 10);
  const adminHash = bcrypt.hashSync("AdminPass123!", 10);

  db.prepare(`DELETE FROM mail_outbox`).run();
  db.prepare(`DELETE FROM ai_insights`).run();
  db.prepare(`DELETE FROM notifications`).run();
  db.prepare(`DELETE FROM deadlines`).run();
  db.prepare(`DELETE FROM activities`).run();
  db.prepare(`DELETE FROM score_snapshots`).run();
  db.prepare(`DELETE FROM debt_validations`).run();
  try {
    db.prepare(`DELETE FROM correspondence_events`).run();
    db.prepare(`DELETE FROM correspondence_versions`).run();
    db.prepare(`DELETE FROM advisor_usage`).run();
    db.prepare(`DELETE FROM recovery_plans`).run();
    db.prepare(`DELETE FROM agreement_authorizations`).run();
    db.prepare(`DELETE FROM agreements`).run();
    db.prepare(`DELETE FROM creditors`).run();
    db.prepare(`DELETE FROM payment_eligibility`).run();
    db.prepare(`DELETE FROM billing_plans`).run();
    db.prepare(`DELETE FROM compliance_calendar_items`).run();
    db.prepare(`DELETE FROM admin_audit_log`).run();
    db.prepare(`DELETE FROM integration_registry`).run();
  } catch {
    /* tables may not exist before migrate */
  }
  db.prepare(`DELETE FROM correspondence`).run();
  db.prepare(`DELETE FROM settlements`).run();
  db.prepare(`DELETE FROM negotiation_offers`).run();
  db.prepare(`DELETE FROM negotiations`).run();
  try {
    db.prepare(`DELETE FROM dispute_evidence_files`).run();
  } catch {
    /* table may not exist on very old DBs before migrate */
  }
  db.prepare(`DELETE FROM dispute_cases`).run();
  db.prepare(`DELETE FROM dispute_packages`).run();
  db.prepare(`DELETE FROM cross_bureau_flags`).run();
  db.prepare(`DELETE FROM report_extracted_items`).run();
  db.prepare(`DELETE FROM account_history_events`).run();
  db.prepare(`DELETE FROM account_source_snapshots`).run();
  db.prepare(`DELETE FROM documents`).run();
  db.prepare(`DELETE FROM credit_reports`).run();
  db.prepare(`DELETE FROM credit_accounts`).run();
  db.prepare(`DELETE FROM financial_profiles`).run();
  db.prepare(`DELETE FROM profiles`).run();
  db.prepare(`DELETE FROM users`).run();
  db.prepare(`DELETE FROM services`).run();
  db.prepare(`DELETE FROM jurisdictions`).run();

  db.prepare(
    `INSERT INTO users (id, email, password_hash, role, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, 'customer', 1, ?, ?)`,
  ).run(demoUserId, "demo@treydoracredit.local", demoHash, ts, ts);

  db.prepare(
    `INSERT INTO users (id, email, password_hash, role, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, 'admin', 1, ?, ?)`,
  ).run(adminUserId, "admin@treydoracredit.local", adminHash, ts, ts);

  db.prepare(
    `INSERT INTO profiles (
      user_id, first_name, last_name, phone, city, state, postal_code,
      jurisdiction_code, onboarding_completed, goals_json, preferred_contact, created_at, updated_at
    ) VALUES (?, 'Alex', 'Demo', '555-0100', 'New York', 'NY', '10005', 'NY', 1, ?, 'email', ?, ?)`,
  ).run(demoUserId, JSON.stringify(["credit_repair", "debt_negotiation", "financial_recovery"]), ts, ts);

  db.prepare(
    `INSERT INTO financial_profiles (
      id, user_id, employment_status, monthly_income_cents, monthly_expenses_cents,
      housing_status, notes, is_demo, created_at, updated_at
    ) VALUES (?, ?, 'employed', 520000, 410000, 'rent', 'Synthetic demo profile', 1, ?, ?)`,
  ).run(uuid(), demoUserId, ts, ts);

  const accounts = [
    { id: "acct-1", name: "Capital One", type: "revolving", status: "open", balance: 820000, collection: 0, last4: "4412", bureau: "experian" },
    { id: "acct-1b", name: "CAPITAL ONE NA", type: "revolving", status: "open", balance: 818500, collection: 0, last4: "4412", bureau: "equifax" },
    { id: "acct-2", name: "Synchrony Bank", type: "revolving", status: "delinquent", balance: 385000, collection: 0, last4: "2290", bureau: "experian" },
    { id: "acct-3", name: "ABC Collections", type: "collection", status: "collection", balance: 248000, collection: 1, last4: "0091", bureau: "experian" },
    { id: "acct-4", name: "Chase", type: "revolving", status: "open", balance: 710000, collection: 0, last4: "7781", bureau: "transunion" },
    { id: "acct-5", name: "Medical Center Billing", type: "medical", status: "collection", balance: 322000, collection: 1, last4: "5510", bureau: "equifax" },
  ];

  const insertAcct = db.prepare(
    `INSERT INTO credit_accounts (
      id, user_id, creditor_name, account_type, account_status, balance_cents,
      opened_on, bureau, is_collection, is_demo, account_number_last4, high_balance_cents,
      credit_limit_cents, payment_history_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '2019-06-01', ?, ?, 1, ?, ?, ?, '[]', ?, ?)`,
  );
  for (const a of accounts) {
    insertAcct.run(
      a.id,
      demoUserId,
      a.name,
      a.type,
      a.status,
      a.balance,
      a.bureau,
      a.collection,
      a.last4,
      a.balance + 50000,
      a.collection ? null : a.balance + 100000,
      ts,
      ts,
    );
    db.prepare(
      `INSERT INTO account_source_snapshots (id, account_id, user_id, source_kind, source_ref, payload_json, preserved_at)
       VALUES (?, ?, ?, 'seed_demo', NULL, ?, ?)`,
    ).run(uuid(), a.id, demoUserId, JSON.stringify(a), ts);
    db.prepare(
      `INSERT INTO account_history_events (id, account_id, user_id, event_type, event_on, amount_cents, notes, created_at)
       VALUES (?, ?, ?, 'opened', '2019-06-01', ?, 'Seed history', ?)`,
    ).run(uuid(), a.id, demoUserId, a.balance, ts);
  }

  const scoreHistory = [
    ["2025-07-01", 560, 555, 575],
    ["2025-08-01", 572, 568, 586],
    ["2025-09-01", 585, 580, 598],
    ["2025-10-01", 596, 590, 610],
    ["2025-11-01", 605, 598, 620],
    ["2025-12-01", 612, 605, 628],
  ] as const;

  const insertScore = db.prepare(
    `INSERT INTO score_snapshots (id, user_id, bureau, score, captured_on, is_demo) VALUES (?, ?, ?, ?, ?, 1)`,
  );
  for (const [date, eq, ex, tu] of scoreHistory) {
    insertScore.run(uuid(), demoUserId, "equifax", eq, date);
    insertScore.run(uuid(), demoUserId, "experian", ex, date);
    insertScore.run(uuid(), demoUserId, "transunion", tu, date);
  }

  db.prepare(
    `INSERT INTO dispute_packages (id, user_id, allowance, capacity, label, status, created_at, updated_at)
     VALUES ('pkg-demo-1', ?, 'standard', 3, 'Standard (up to 3 items)', 'open', ?, ?)`,
  ).run(demoUserId, ts, ts);

  const demoDisputes = [
    {
      id: "disp-1",
      accountId: "acct-3",
      bureau: "experian",
      category: "not_mine",
      status: "submitted",
      summary: "Potential duplicate collection",
      statement: "I do not recognize this collection account and request investigation.",
      evidenceReq: '["government_id","proof_of_address"]',
      evidenceProv: '["government_id","proof_of_address"]',
      due: "2026-01-14",
      creditor: "ABC Collections",
      last4: "0091",
    },
    {
      id: "disp-2",
      accountId: "acct-5",
      bureau: "equifax",
      category: "inaccurate_balance",
      status: "in_review",
      summary: "Balance may be inaccurate",
      statement: "My records show a different balance than reported.",
      evidenceReq: '["statement","payment_confirmation"]',
      evidenceProv: '["statement"]',
      due: "2026-01-20",
      creditor: "Medical Center Billing",
      last4: "5510",
    },
    {
      id: "disp-3",
      accountId: "acct-2",
      bureau: "transunion",
      category: "late_payment",
      status: "draft",
      summary: "Late payment review",
      statement: "I believe a late payment mark is inaccurate based on my payment confirmations.",
      evidenceReq: '["payment_confirmation","bank_record"]',
      evidenceProv: "[]",
      due: "2026-01-28",
      creditor: "Synchrony Bank",
      last4: "2290",
    },
  ] as const;

  const insertDispute = db.prepare(
    `INSERT INTO dispute_cases (
      id, user_id, credit_account_id, bureau, reason, category, status, summary, customer_statement,
      evidence_requested_json, evidence_provided_json, letter_subject, letter_body, package_id,
      duplicate_fingerprint, bureau_response_due_on, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pkg-demo-1', ?, ?, 1, ?, ?)`,
  );

  for (const d of demoDisputes) {
    const letter = {
      subject: `Dispute regarding ${d.creditor} ending ${d.last4} — ${d.category}`,
      body: `To: ${d.bureau.toUpperCase()}\n\nRe: Consumer dispute — ${d.category}\n\nDear disputes department,\n\nMy name is Alex Demo. ${d.statement}\n\nThis letter was drafted in-platform as a draft only. No live regulated submission has occurred.\n\nSincerely,\nAlex Demo\n`,
    };
    insertDispute.run(
      d.id,
      demoUserId,
      d.accountId,
      d.bureau,
      d.category,
      d.category,
      d.status,
      d.summary,
      d.statement,
      d.evidenceReq,
      d.evidenceProv,
      letter.subject,
      letter.body,
      `${demoUserId}|${d.accountId}|${d.category}|${d.bureau}`,
      d.due,
      ts,
      ts,
    );
  }

  db.prepare(
    `INSERT INTO debt_validations (
      id, user_id, credit_account_id, creditor_name, status, response_summary,
      notice_subject, notice_body, tracking_notes, is_demo, created_at, updated_at
    ) VALUES (
      'val-1', ?, 'acct-3', 'ABC Collections', 'draft_notice',
      'Demo validation draft — not mailed.',
      'Request for debt validation — ABC Collections',
      'Draft validation notice (demo). No false legal obligation asserted.',
      'Awaiting consumer review of draft', 1, ?, ?
    )`,
  ).run(demoUserId, ts, ts);

  db.prepare(
    `INSERT INTO negotiations (
      id, user_id, credit_account_id, creditor_name, status, offered_amount_cents, notes, strategy,
      original_balance_cents, account_number_last4, hardship_notes, capacity_snapshot_json,
      professional_review_flags_json, requires_professional_review, outreach_subject, outreach_body,
      customer_statement, deadline_on, is_demo, created_at, updated_at
    ) VALUES
     ('neg-1', ?, 'acct-1', 'Capital One', 'proposal_ready', 280000, 'Demo negotiation', 'lump_sum',
      820000, '4412', 'Demo hardship capacity notes', '{"monthlyIncomeCents":520000,"monthlyExpensesCents":410000}',
      '[]', 0, 'Lump-sum settlement offer regarding Capital One ending 4412',
      'Demo outreach draft only. Not binding.', 'Demo customer statement for negotiation.', '2026-01-15', 1, ?, ?),
     ('neg-2', ?, 'acct-4', 'Chase', 'awaiting_creditor', 450000, 'Demo negotiation', 'payment_plan',
      710000, '7781', NULL, '{}', '[]', 0, 'Payment plan regarding Chase',
      'Demo payment plan draft for Chase ending 7781. DRAFT ONLY.', NULL, '2026-01-20', 1, ?, ?)`,
  ).run(demoUserId, ts, ts, demoUserId, ts, ts);

  db.prepare(
    `INSERT INTO negotiation_offers (id, negotiation_id, user_id, offer_kind, amount_cents, percent_of_balance, terms_json, notes, created_at)
     VALUES
     ('negoff-1', 'neg-1', ?, 'proposal', 280000, 34.1, '{"strategy":"lump_sum"}', 'Demo proposal', ?),
     ('negoff-2', 'neg-2', ?, 'proposal', 450000, 40.2, '{"strategy":"payment_plan"}', 'Demo proposal', ?)`,
  ).run(demoUserId, ts, demoUserId, ts);

  db.prepare(
    `INSERT INTO settlements (
      id, user_id, negotiation_id, creditor_name, original_balance_cents, settled_amount_cents, status,
      projected_savings_cents, realized_savings_cents, settlement_percent, fee_cents, fees_permitted,
      deadline_on, written_terms, customer_approved, payment_confirmed, tax_consequence_flag, tax_flag_notice,
      reporting_verification_status, no_escrow_notice, is_demo, created_at, updated_at
    ) VALUES (
      'set-1', ?, NULL, 'Legacy Retail Card', 675000, 450000, 'completed',
      225000, 225000, 66.7, NULL, 0,
      '2025-11-01', 'Demo completed settlement terms worksheet.', 1, 1, 1,
      'Forgiven or canceled debt may have tax consequences. This is a flag only — not tax advice.',
      'verified', 'Customer pays the creditor directly. Treydora does not hold escrow.', 1, ?, ?
    )`,
  ).run(demoUserId, ts, ts);

  const inboundAnalysis = JSON.stringify({
    provider: "mock-ai",
    untrusted: true,
    senderMatch: {
      status: "uncertain",
      matchedCreditorName: "ABC Collections",
      confidence: 0.55,
      requiresVerification: true,
    },
    letterType: "settlement_offer",
    detectedTerms: ["payment in full"],
    deadlines: ["2026-01-15"],
    settlementSignals: { isSettlementOffer: true, isCounteroffer: false, isRejection: false },
    summary: "Mock analysis classified this inbound item as settlement offer. Sender match: uncertain (ABC Collections).",
    nextActionDraft:
      "Verify the sender, extract the offered amount/terms into Settlement Center as a worksheet for customer review — do not auto-accept.",
    disclaimer: "Incoming documents are untrusted. Analysis is mock AI only.",
  });

  db.prepare(
    `INSERT INTO correspondence (
      id, user_id, related_type, related_id, direction, subject, body, status, template_id, channel,
      recipient_name, recipient_email, attachments_json, auth_record_json, classification, analysis_json,
      requires_sender_verification, sender_verified, reminder_on, follow_up_on, updated_at, is_demo, created_at
    ) VALUES
     ('corr-1', ?, 'dispute', 'disp-1', 'outbound', 'Dispute letter — ABC Collections',
      'Dear Disputes Department,\n\nI dispute inaccurate reporting on account ending 4412.\n\nSincerely,\nDemo Customer',
      'draft', 'dispute_general', 'email', 'ABC Collections', 'disputes@example.invalid', '[]', '{}',
      NULL, NULL, 0, 0, NULL, '2026-01-10', ?, 1, ?),
     ('corr-2', ?, 'negotiation', 'neg-1', 'outbound', 'Goodwill / hardship inquiry',
      'Demo correspondence body for hardship outreach.',
      'authorized_sent', 'negotiation_outreach', 'certified', 'Legacy Retail Card', NULL, '[]',
      '{"authorizedAt":"2025-12-10T16:00:00.000Z","channel":"certified","mailProvider":"mock","version":1,"live":false}',
      NULL, NULL, 0, 0, '2025-12-20', '2026-01-05', ?, 1, ?),
     ('corr-3', ?, 'negotiation', 'neg-1', 'inbound', 'Settlement offer — please respond by 2026-01-15',
      'We offer to settle for payment in full of $2,500 without prejudice. Respond by 2026-01-15.',
      'received_untrusted', NULL, 'email', 'ABC Collections', NULL, '[]', '{}',
      'settlement_offer', ?, 1, 0, NULL, NULL, ?, 1, ?)`,
  ).run(
    demoUserId,
    ts,
    ts,
    demoUserId,
    ts,
    ts,
    demoUserId,
    inboundAnalysis,
    ts,
    ts,
  );

  db.prepare(
    `UPDATE correspondence SET mail_provider = 'mock-physical', mail_tracking_number = 'MOCK-CERT-DEMO1', mail_status = 'queued_mock', authorized_send_version = 1 WHERE id = 'corr-2'`,
  ).run();

  db.prepare(
    `INSERT INTO correspondence_versions (id, correspondence_id, user_id, version_number, subject, body, change_note, authorized_send, created_at)
     VALUES
     ('corrv-1', 'corr-1', ?, 1, 'Dispute letter — ABC Collections', 'Initial template draft (demo).', 'Initial AI/template draft', 0, ?),
     ('corrv-2', 'corr-2', ?, 1, 'Goodwill / hardship inquiry', 'Demo correspondence body for hardship outreach.', 'Authorized send snapshot', 1, ?)`,
  ).run(demoUserId, ts, demoUserId, ts);

  db.prepare(
    `INSERT INTO correspondence_events (id, correspondence_id, user_id, event_type, detail_json, created_at)
     VALUES
     ('corre-1', 'corr-1', ?, 'draft_created', '{"templateId":"dispute_general"}', ?),
     ('corre-2', 'corr-2', ?, 'authorized_send', '{"channel":"certified","mailProvider":"mock","live":false}', ?),
     ('corre-3', 'corr-3', ?, 'incoming_analyzed', '{"provider":"mock-ai"}', ?)`,
  ).run(demoUserId, ts, demoUserId, ts, demoUserId, ts);

  db.prepare(
    `INSERT INTO advisor_usage (id, user_id, question, insight, recommendations_json, converted_workflow_json, provider, created_at)
     VALUES (?, ?, 'How should I prioritize recovery?',
       'Based on authorized workspace context: prioritize evidence-complete disputes, capacity-safe negotiations, and documented correspondence.',
       '[{"id":"recovery-plan","title":"Update recovery plan milestones","workflow":"recovery_plan_update","href":"/app/recovery-plan"}]',
       NULL, 'mock', ?)`,
  ).run(uuid(), demoUserId, ts);

  db.prepare(
    `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES
     (?, ?, 'Dispute letter generated', 'dispute', '2025-12-18T14:00:00.000Z', 1),
     (?, ?, 'Credit report uploaded', 'report', '2025-12-14T10:00:00.000Z', 1),
     (?, ?, 'Negotiation follow-up scheduled', 'negotiation', '2025-12-10T16:00:00.000Z', 1)`,
  ).run(uuid(), demoUserId, uuid(), demoUserId, uuid(), demoUserId);

  db.prepare(
    `INSERT INTO deadlines (id, user_id, title, kind, due_at, is_demo) VALUES
     (?, ?, 'Dispute response expected', 'dispute', '2025-12-28', 1),
     (?, ?, 'Negotiation follow-up', 'negotiation', '2026-01-04', 1),
     (?, ?, 'Document upload reminder', 'document', '2026-01-08', 1)`,
  ).run(uuid(), demoUserId, uuid(), demoUserId, uuid(), demoUserId);

  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, read, created_at) VALUES
     (?, ?, 'Demonstration data loaded', 'Your workspace uses synthetic example data.', 0, ?),
     (?, ?, 'Dispute submitted', 'A demo dispute case is marked submitted.', 0, ?),
     (?, ?, 'Upload reminder', 'You can upload credit reports in Documents.', 0, ?)`,
  ).run(uuid(), demoUserId, ts, uuid(), demoUserId, ts, uuid(), demoUserId, ts);

  db.prepare(
    `INSERT INTO ai_insights (id, user_id, message, cta_label, cta_href, is_demo, created_at)
     VALUES (?, ?, 'Your uploaded reports contain a potential duplicate collection account.', 'Review Now', '/app/disputes', 1, ?)`,
  ).run(uuid(), demoUserId, ts);

  const plans = [
    ["foundation", "Foundation Workspace", "platform", 0, "Provisional — technical shell only"],
    ["credit-repair-provisional", "Credit Repair Intelligence (provisional)", "credit_repair", 9900, "Not commercially offered"],
    ["debt-negotiation-provisional", "Debt Negotiation Intelligence (provisional)", "debt_negotiation", 14900, "Not commercially offered"],
  ] as const;
  const insertPlan = db.prepare(
    `INSERT INTO billing_plans (id, code, name, division, price_cents, interval, provisional, commercially_offered, summary, created_at)
     VALUES (?, ?, ?, ?, ?, 'month', 1, 0, ?, ?)`,
  );
  for (const [code, name, division, price, summary] of plans) {
    insertPlan.run(uuid(), code, name, division, price, summary, ts);
  }

  const services = [
    ["credit-repair", "Credit Repair Intelligence", "credit_repair", "Analyze reports and organize disputes for potential inaccuracies.", "credit-repair-provisional"],
    ["debt-negotiation", "Debt Negotiation Intelligence", "debt_negotiation", "Structure creditor outreach and track negotiation workflows.", "debt-negotiation-provisional"],
    ["debt-settlement", "Debt Settlement Intelligence", "debt_settlement", "Document settlement proposals and outcomes without live submissions.", null],
    ["financial-recovery", "Financial Recovery Intelligence", "financial_recovery", "Build a structured recovery plan across credit and debt workstreams.", "foundation"],
  ] as const;

  const insertService = db.prepare(
    `INSERT INTO services (id, slug, name, division, summary, commercially_available, technically_ready, provisional, billing_plan_code, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, 1, ?, ?)`,
  );
  for (const [slug, name, division, summary, planCode] of services) {
    insertService.run(uuid(), slug, name, division, summary, planCode, ts);
  }

  const insertJ = db.prepare(
    `INSERT INTO jurisdictions (code, name, credit_repair_eligible, debt_settlement_eligible, commercially_approved, authority_status, notes, updated_at)
     VALUES (?, ?, 0, 0, 0, 'foundation_unverified', ?, ?)`,
  );
  for (const j of US_JURISDICTIONS) {
    insertJ.run(
      j.code,
      j.name,
      "Nationwide foundation row — not commercially approved without verified authority.",
      ts,
    );
  }

  db.prepare(
    `INSERT INTO payment_eligibility (id, user_id, eligible, reason, jurisdiction_code, plan_code, reviewed_by, updated_at, created_at)
     VALUES (?, ?, 0, 'Demo customer — live checkout disabled regardless of eligibility.', 'NY', 'foundation', ?, ?, ?)`,
  ).run(uuid(), demoUserId, adminUserId, ts, ts);

  // Creditor directory: verified name fields only from accounts — no fabricated contacts
  const creditorNames = db
    .prepare(`SELECT DISTINCT creditor_name AS name FROM credit_accounts`)
    .all() as Array<{ name: string }>;
  const insertCreditor = db.prepare(
    `INSERT INTO creditors (
      id, display_name, normalized_name, source, verified_fields_json, phone, email, mailing_address, website,
      contact_verification_status, notes, is_demo, updated_at, created_at
    ) VALUES (?, ?, ?, 'credit_account', ?, NULL, NULL, NULL, NULL, 'unverified',
      'Contacts intentionally blank — not fabricated.', 1, ?, ?)`,
  );
  for (const { name } of creditorNames) {
    insertCreditor.run(
      uuid(),
      name,
      name.trim().toLowerCase(),
      JSON.stringify(["display_name", "normalized_name", "source"]),
      ts,
      ts,
    );
  }

  const agreementId = "agr-demo-1";
  db.prepare(
    `INSERT INTO agreements (id, user_id, kind, title, body, status, jurisdiction_code, version, authorization_record_json, is_demo, updated_at, created_at)
     VALUES (?, ?, 'credit_repair_authorization', 'Credit Repair Authorization (draft)',
       'DRAFT ONLY. This authorization draft is for in-platform review. It is not executed and does not grant live agency until separately authorized.',
       'draft', 'NY', 1, '{}', 1, ?, ?)`,
  ).run(agreementId, demoUserId, ts, ts);
  db.prepare(
    `INSERT INTO agreement_authorizations (id, agreement_id, user_id, actor_user_id, action, record_json, created_at)
     VALUES (?, ?, ?, ?, 'draft_created', ?, ?)`,
  ).run(uuid(), agreementId, demoUserId, adminUserId, JSON.stringify({ status: "draft", liveExecution: false }), ts);

  // Operational calendar only — explicitly not fabricated legal deadlines
  db.prepare(
    `INSERT INTO compliance_calendar_items (id, title, kind, due_at, source, related_type, related_id, user_id, is_legal_deadline, fabricated, notes, is_demo, created_at)
     VALUES
     (?, 'Ops: review professional-review negotiation queue', 'ops_reminder', '2026-01-05', 'operational', 'queue', 'professional_review', NULL, 0, 0,
      'Operational reminder only — not a legal deadline.', 1, ?),
     (?, 'Ops: verify inbound correspondence senders', 'ops_reminder', '2026-01-08', 'operational', 'queue', 'inbound_verification', NULL, 0, 0,
      'Operational reminder only — not a legal deadline.', 1, ?)`,
  ).run(uuid(), ts, uuid(), ts);

  const integrations = [
    ["resend", "Resend email (production-capable, gated)", "mail", "gated_ready"],
    ["mock_mail", "Mock email adapter", "mail", "active_mock"],
    ["lob", "Lob physical/certified (production-capable, gated)", "mail", "gated_ready"],
    ["letterstream", "LetterStream", "mail", "stub"],
    ["mock_physical_mail", "Mock physical/certified mail", "mail", "active_mock"],
    ["openai", "OpenAI advisor (production-capable, gated)", "ai", "gated_ready"],
    ["mock_ai", "Mock AI advisor", "ai", "active_mock"],
    ["tesseract", "Tesseract local OCR", "ocr", "active_local"],
    ["mock_payments", "Abstract mock payments", "billing", "disabled"],
    ["authorize_net", "Authorize.net (research candidate)", "billing", "research"],
    ["braintree", "PayPal Braintree (research candidate)", "billing", "research"],
    ["stripe", "Stripe (alternate — not default)", "billing", "stub"],
    ["mock_esign", "Mock e-sign hooks", "esign", "stub"],
  ] as const;
  const insertInt = db.prepare(
    `INSERT INTO integration_registry (id, key, label, category, status, live, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 'Not live. Owner authorization required before enabling.', ?)`,
  );
  for (const [key, label, category, status] of integrations) {
    insertInt.run(uuid(), key, label, category, status, ts);
  }

  console.log("Seeded demo customer + admin + synthetic dashboard data.");
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("seed.ts")) {
  seed();
  closeDb();
}
