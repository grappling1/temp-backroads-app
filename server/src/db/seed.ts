import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { v4 as uuid } from "uuid";
import { getDb, closeDb } from "./connection.js";
import { migrate } from "./migrate.js";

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
  db.prepare(`DELETE FROM correspondence`).run();
  db.prepare(`DELETE FROM settlements`).run();
  db.prepare(`DELETE FROM negotiations`).run();
  db.prepare(`DELETE FROM dispute_cases`).run();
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
    { id: "acct-1", name: "Capital One", type: "revolving", status: "open", balance: 820000, collection: 0 },
    { id: "acct-2", name: "Synchrony Bank", type: "revolving", status: "delinquent", balance: 385000, collection: 0 },
    { id: "acct-3", name: "ABC Collections", type: "collection", status: "collection", balance: 248000, collection: 1 },
    { id: "acct-4", name: "Chase", type: "revolving", status: "open", balance: 710000, collection: 0 },
    { id: "acct-5", name: "Medical Center Billing", type: "medical", status: "collection", balance: 322000, collection: 1 },
  ];

  const insertAcct = db.prepare(
    `INSERT INTO credit_accounts (
      id, user_id, creditor_name, account_type, account_status, balance_cents,
      opened_on, bureau, is_collection, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '2019-06-01', 'experian', ?, 1, ?, ?)`,
  );
  for (const a of accounts) {
    insertAcct.run(a.id, demoUserId, a.name, a.type, a.status, a.balance, a.collection, ts, ts);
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
    `INSERT INTO dispute_cases (id, user_id, credit_account_id, bureau, reason, status, summary, is_demo, created_at, updated_at)
     VALUES
     ('disp-1', ?, 'acct-3', 'experian', 'not_mine', 'submitted', 'Potential duplicate collection', 1, ?, ?),
     ('disp-2', ?, 'acct-5', 'equifax', 'inaccurate_balance', 'in_review', 'Balance may be inaccurate', 1, ?, ?),
     ('disp-3', ?, 'acct-2', 'transunion', 'late_payment', 'draft', 'Late payment review', 1, ?, ?)`,
  ).run(demoUserId, ts, ts, demoUserId, ts, ts, demoUserId, ts, ts);

  db.prepare(
    `INSERT INTO negotiations (id, user_id, credit_account_id, creditor_name, status, offered_amount_cents, notes, is_demo, created_at, updated_at)
     VALUES
     ('neg-1', ?, 'acct-1', 'Capital One', 'open', 280000, 'Demo negotiation', 1, ?, ?),
     ('neg-2', ?, 'acct-4', 'Chase', 'awaiting_response', 450000, 'Demo negotiation', 1, ?, ?)`,
  ).run(demoUserId, ts, ts, demoUserId, ts, ts);

  db.prepare(
    `INSERT INTO settlements (id, user_id, negotiation_id, creditor_name, original_balance_cents, settled_amount_cents, status, is_demo, created_at, updated_at)
     VALUES ('set-1', ?, NULL, 'Legacy Retail Card', 675000, 450000, 'completed', 1, ?, ?)`,
  ).run(demoUserId, ts, ts);

  db.prepare(
    `INSERT INTO correspondence (id, user_id, related_type, related_id, direction, subject, body, status, is_demo, created_at)
     VALUES
     ('corr-1', ?, 'dispute', 'disp-1', 'outbound', 'Dispute letter — ABC Collections', 'Draft dispute letter (demo).', 'generated', 1, ?),
     ('corr-2', ?, 'negotiation', 'neg-1', 'outbound', 'Goodwill / hardship inquiry', 'Demo correspondence body.', 'sent', 1, ?)`,
  ).run(demoUserId, ts, demoUserId, ts);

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

  const services = [
    ["credit-repair", "Credit Repair Intelligence", "credit_repair", "Analyze reports and organize disputes for potential inaccuracies."],
    ["debt-negotiation", "Debt Negotiation Intelligence", "debt_negotiation", "Structure creditor outreach and track negotiation workflows."],
    ["debt-settlement", "Debt Settlement Intelligence", "debt_settlement", "Document settlement proposals and outcomes without live submissions."],
    ["financial-recovery", "Financial Recovery Intelligence", "financial_recovery", "Build a structured recovery plan across credit and debt workstreams."],
  ] as const;

  const insertService = db.prepare(
    `INSERT INTO services (id, slug, name, division, summary, commercially_available, technically_ready, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, ?)`,
  );
  for (const [slug, name, division, summary] of services) {
    insertService.run(uuid(), slug, name, division, summary, ts);
  }

  const jurisdictions = [
    ["NY", "New York", 1, 1, "Foundation eligibility placeholder"],
    ["CA", "California", 1, 1, "Foundation eligibility placeholder"],
    ["TX", "Texas", 1, 1, "Foundation eligibility placeholder"],
    ["FL", "Florida", 1, 1, "Foundation eligibility placeholder"],
  ] as const;
  const insertJ = db.prepare(
    `INSERT INTO jurisdictions (code, name, credit_repair_eligible, debt_settlement_eligible, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const [code, name, cr, ds, notes] of jurisdictions) {
    insertJ.run(code, name, cr, ds, notes, ts);
  }

  console.log("Seeded demo customer + admin + synthetic dashboard data.");
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("seed.ts")) {
  seed();
  closeDb();
}
