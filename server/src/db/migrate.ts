import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { getDb, closeDb } from "./connection.js";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function tableColumns(table: string): Set<string> {
  const rows = getDb().prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function ensureColumn(table: string, column: string, ddl: string): void {
  const cols = tableColumns(table);
  if (!cols.has(column)) {
    getDb().exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

/** Additive alters for databases created before schema expansions. */
function ensureLegacyColumns(): void {
  const db = getDb();
  const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as Array<{ name: string }>;
  const names = new Set(tables.map((t) => t.name));

  if (names.has("credit_accounts")) {
    ensureColumn("credit_accounts", "account_number_last4", "account_number_last4 TEXT");
    ensureColumn("credit_accounts", "high_balance_cents", "high_balance_cents INTEGER");
    ensureColumn("credit_accounts", "credit_limit_cents", "credit_limit_cents INTEGER");
    ensureColumn("credit_accounts", "date_reported", "date_reported TEXT");
    ensureColumn("credit_accounts", "payment_history_json", "payment_history_json TEXT NOT NULL DEFAULT '[]'");
    ensureColumn("credit_accounts", "source_report_id", "source_report_id TEXT");
    ensureColumn("credit_accounts", "merged_into_id", "merged_into_id TEXT");
    ensureColumn("credit_accounts", "manual_entry", "manual_entry INTEGER NOT NULL DEFAULT 0");
    ensureColumn("credit_accounts", "notes", "notes TEXT");
  }

  if (names.has("credit_reports")) {
    ensureColumn("credit_reports", "extraction_json", "extraction_json TEXT");
    ensureColumn("credit_reports", "extraction_provider", "extraction_provider TEXT");
    ensureColumn("credit_reports", "customer_confirmed", "customer_confirmed INTEGER NOT NULL DEFAULT 0");
    ensureColumn("credit_reports", "customer_confirmed_at", "customer_confirmed_at TEXT");
    ensureColumn(
      "credit_reports",
      "annual_credit_report_notice_ack",
      "annual_credit_report_notice_ack INTEGER NOT NULL DEFAULT 0",
    );
    ensureColumn("credit_reports", "corrections_json", "corrections_json TEXT NOT NULL DEFAULT '{}'");
  }

  if (names.has("dispute_cases")) {
    ensureColumn("dispute_cases", "category", "category TEXT");
    ensureColumn("dispute_cases", "customer_statement", "customer_statement TEXT");
    ensureColumn(
      "dispute_cases",
      "evidence_requested_json",
      "evidence_requested_json TEXT NOT NULL DEFAULT '[]'",
    );
    ensureColumn(
      "dispute_cases",
      "evidence_provided_json",
      "evidence_provided_json TEXT NOT NULL DEFAULT '[]'",
    );
    ensureColumn("dispute_cases", "letter_subject", "letter_subject TEXT");
    ensureColumn("dispute_cases", "letter_body", "letter_body TEXT");
    ensureColumn("dispute_cases", "package_id", "package_id TEXT");
    ensureColumn("dispute_cases", "duplicate_fingerprint", "duplicate_fingerprint TEXT");
    ensureColumn("dispute_cases", "metro2_fields_json", "metro2_fields_json TEXT NOT NULL DEFAULT '{}'");
    ensureColumn("dispute_cases", "bureau_response_due_on", "bureau_response_due_on TEXT");
    ensureColumn("dispute_cases", "bureau_response_received_on", "bureau_response_received_on TEXT");
    ensureColumn("dispute_cases", "outcome_notes", "outcome_notes TEXT");
  }

  if (names.has("debt_validations")) {
    ensureColumn("debt_validations", "creditor_name", "creditor_name TEXT");
    ensureColumn("debt_validations", "notice_subject", "notice_subject TEXT");
    ensureColumn("debt_validations", "notice_body", "notice_body TEXT");
    ensureColumn("debt_validations", "notice_sent_at", "notice_sent_at TEXT");
    ensureColumn("debt_validations", "validation_received_at", "validation_received_at TEXT");
    ensureColumn("debt_validations", "tracking_notes", "tracking_notes TEXT");
  }

  if (names.has("negotiations")) {
    ensureColumn("negotiations", "strategy", "strategy TEXT");
    ensureColumn("negotiations", "original_balance_cents", "original_balance_cents INTEGER");
    ensureColumn("negotiations", "account_number_last4", "account_number_last4 TEXT");
    ensureColumn("negotiations", "hardship_notes", "hardship_notes TEXT");
    ensureColumn("negotiations", "capacity_snapshot_json", "capacity_snapshot_json TEXT NOT NULL DEFAULT '{}'");
    ensureColumn(
      "negotiations",
      "professional_review_flags_json",
      "professional_review_flags_json TEXT NOT NULL DEFAULT '[]'",
    );
    ensureColumn(
      "negotiations",
      "requires_professional_review",
      "requires_professional_review INTEGER NOT NULL DEFAULT 0",
    );
    ensureColumn("negotiations", "outreach_subject", "outreach_subject TEXT");
    ensureColumn("negotiations", "outreach_body", "outreach_body TEXT");
    ensureColumn("negotiations", "alternative_outcome", "alternative_outcome TEXT");
    ensureColumn("negotiations", "customer_statement", "customer_statement TEXT");
    ensureColumn("negotiations", "deadline_on", "deadline_on TEXT");
  }

  if (names.has("settlements")) {
    ensureColumn("settlements", "projected_savings_cents", "projected_savings_cents INTEGER");
    ensureColumn("settlements", "realized_savings_cents", "realized_savings_cents INTEGER");
    ensureColumn("settlements", "settlement_percent", "settlement_percent REAL");
    ensureColumn("settlements", "fee_cents", "fee_cents INTEGER");
    ensureColumn("settlements", "fees_permitted", "fees_permitted INTEGER NOT NULL DEFAULT 0");
    ensureColumn("settlements", "deadline_on", "deadline_on TEXT");
    ensureColumn("settlements", "written_terms", "written_terms TEXT");
    ensureColumn("settlements", "customer_approved", "customer_approved INTEGER NOT NULL DEFAULT 0");
    ensureColumn("settlements", "customer_approved_at", "customer_approved_at TEXT");
    ensureColumn("settlements", "payment_confirmed", "payment_confirmed INTEGER NOT NULL DEFAULT 0");
    ensureColumn("settlements", "payment_confirmed_at", "payment_confirmed_at TEXT");
    ensureColumn("settlements", "payment_confirmation_notes", "payment_confirmation_notes TEXT");
    ensureColumn("settlements", "tax_consequence_flag", "tax_consequence_flag INTEGER NOT NULL DEFAULT 1");
    ensureColumn("settlements", "tax_flag_notice", "tax_flag_notice TEXT");
    ensureColumn("settlements", "reporting_verification_status", "reporting_verification_status TEXT");
    ensureColumn("settlements", "reporting_verification_notes", "reporting_verification_notes TEXT");
    ensureColumn("settlements", "no_escrow_notice", "no_escrow_notice TEXT");
  }

  if (names.has("correspondence")) {
    ensureColumn("correspondence", "template_id", "template_id TEXT");
    ensureColumn("correspondence", "channel", "channel TEXT NOT NULL DEFAULT 'email'");
    ensureColumn("correspondence", "recipient_name", "recipient_name TEXT");
    ensureColumn("correspondence", "recipient_address_json", "recipient_address_json TEXT NOT NULL DEFAULT '[]'");
    ensureColumn("correspondence", "recipient_email", "recipient_email TEXT");
    ensureColumn("correspondence", "attachments_json", "attachments_json TEXT NOT NULL DEFAULT '[]'");
    ensureColumn("correspondence", "pdf_path", "pdf_path TEXT");
    ensureColumn("correspondence", "pdf_generated_at", "pdf_generated_at TEXT");
    ensureColumn("correspondence", "auth_record_json", "auth_record_json TEXT NOT NULL DEFAULT '{}'");
    ensureColumn("correspondence", "esign_status", "esign_status TEXT");
    ensureColumn("correspondence", "esign_provider", "esign_provider TEXT");
    ensureColumn("correspondence", "esign_hook_url", "esign_hook_url TEXT");
    ensureColumn("correspondence", "mail_provider", "mail_provider TEXT");
    ensureColumn("correspondence", "mail_tracking_number", "mail_tracking_number TEXT");
    ensureColumn("correspondence", "mail_status", "mail_status TEXT");
    ensureColumn("correspondence", "classification", "classification TEXT");
    ensureColumn("correspondence", "analysis_json", "analysis_json TEXT");
    ensureColumn(
      "correspondence",
      "requires_sender_verification",
      "requires_sender_verification INTEGER NOT NULL DEFAULT 0",
    );
    ensureColumn("correspondence", "sender_verified", "sender_verified INTEGER NOT NULL DEFAULT 0");
    ensureColumn("correspondence", "reminder_on", "reminder_on TEXT");
    ensureColumn("correspondence", "follow_up_on", "follow_up_on TEXT");
    ensureColumn("correspondence", "authorized_send_version", "authorized_send_version INTEGER");
    ensureColumn("correspondence", "updated_at", "updated_at TEXT");
  }

  if (names.has("services")) {
    ensureColumn("services", "provisional", "provisional INTEGER NOT NULL DEFAULT 1");
    ensureColumn("services", "billing_plan_code", "billing_plan_code TEXT");
  }
  if (names.has("jurisdictions")) {
    ensureColumn("jurisdictions", "commercially_approved", "commercially_approved INTEGER NOT NULL DEFAULT 0");
    ensureColumn("jurisdictions", "authority_status", "authority_status TEXT NOT NULL DEFAULT 'foundation_unverified'");
  }

  // negotiation_offers, dispute_evidence_files, correspondence_versions/events,
  // advisor_usage, recovery_plans, billing_plans, creditors, agreements, etc.
  // via schema.sql CREATE TABLE IF NOT EXISTS
}

export function migrate(): void {
  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  const database = getDb();
  database.exec(schema);
  ensureLegacyColumns();
  console.log(`Migrated database at ${process.env.DATABASE_PATH || "./data/treydora.sqlite"}`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("migrate.ts")) {
  migrate();
  closeDb();
}
