-- Treydora Credit Intelligence schema (SQLite local; Postgres-ready naming)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin', 'ops')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_token TEXT,
  reset_token TEXT,
  reset_token_expires TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  jurisdiction_code TEXT,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  goals_json TEXT NOT NULL DEFAULT '[]',
  preferred_contact TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS financial_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  employment_status TEXT,
  monthly_income_cents INTEGER,
  monthly_expenses_cents INTEGER,
  housing_status TEXT,
  notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creditor_name TEXT NOT NULL,
  account_type TEXT,
  account_status TEXT,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  opened_on TEXT,
  bureau TEXT,
  is_collection INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  account_number_last4 TEXT,
  high_balance_cents INTEGER,
  credit_limit_cents INTEGER,
  date_reported TEXT,
  payment_history_json TEXT NOT NULL DEFAULT '[]',
  source_report_id TEXT,
  merged_into_id TEXT,
  manual_entry INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bureau TEXT,
  original_filename TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  mime_type TEXT,
  status TEXT NOT NULL DEFAULT 'uploaded',
  scan_notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  uploaded_at TEXT NOT NULL,
  extraction_json TEXT,
  extraction_provider TEXT,
  customer_confirmed INTEGER NOT NULL DEFAULT 0,
  customer_confirmed_at TEXT,
  annual_credit_report_notice_ack INTEGER NOT NULL DEFAULT 0,
  corrections_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS report_extracted_items (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES credit_reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  extracted_value TEXT,
  corrected_value TEXT,
  confidence REAL NOT NULL,
  source_page INTEGER NOT NULL,
  account_temp_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_source_snapshots (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES credit_accounts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_kind TEXT NOT NULL,
  source_ref TEXT,
  payload_json TEXT NOT NULL,
  preserved_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_history_events (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES credit_accounts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_on TEXT,
  amount_cents INTEGER,
  notes TEXT,
  source_page INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  untrusted INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispute_packages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  allowance TEXT NOT NULL CHECK (allowance IN ('standard', 'extended')),
  capacity INTEGER NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispute_cases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credit_account_id TEXT REFERENCES credit_accounts(id),
  bureau TEXT,
  reason TEXT NOT NULL,
  category TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  summary TEXT,
  customer_statement TEXT,
  evidence_requested_json TEXT NOT NULL DEFAULT '[]',
  evidence_provided_json TEXT NOT NULL DEFAULT '[]',
  letter_subject TEXT,
  letter_body TEXT,
  package_id TEXT REFERENCES dispute_packages(id),
  duplicate_fingerprint TEXT,
  metro2_fields_json TEXT NOT NULL DEFAULT '{}',
  bureau_response_due_on TEXT,
  bureau_response_received_on TEXT,
  outcome_notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispute_evidence_files (
  id TEXT PRIMARY KEY,
  dispute_id TEXT NOT NULL REFERENCES dispute_cases(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  evidence_label TEXT NOT NULL,
  notes TEXT,
  attached_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cross_bureau_flags (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  account_ids_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS negotiations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credit_account_id TEXT REFERENCES credit_accounts(id),
  creditor_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'identified',
  offered_amount_cents INTEGER,
  notes TEXT,
  strategy TEXT,
  original_balance_cents INTEGER,
  account_number_last4 TEXT,
  hardship_notes TEXT,
  capacity_snapshot_json TEXT NOT NULL DEFAULT '{}',
  professional_review_flags_json TEXT NOT NULL DEFAULT '[]',
  requires_professional_review INTEGER NOT NULL DEFAULT 0,
  outreach_subject TEXT,
  outreach_body TEXT,
  alternative_outcome TEXT,
  customer_statement TEXT,
  deadline_on TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS negotiation_offers (
  id TEXT PRIMARY KEY,
  negotiation_id TEXT NOT NULL REFERENCES negotiations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offer_kind TEXT NOT NULL,
  amount_cents INTEGER,
  percent_of_balance REAL,
  terms_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  negotiation_id TEXT REFERENCES negotiations(id),
  creditor_name TEXT NOT NULL,
  original_balance_cents INTEGER,
  settled_amount_cents INTEGER,
  status TEXT NOT NULL DEFAULT 'proposed',
  projected_savings_cents INTEGER,
  realized_savings_cents INTEGER,
  settlement_percent REAL,
  fee_cents INTEGER,
  fees_permitted INTEGER NOT NULL DEFAULT 0,
  deadline_on TEXT,
  written_terms TEXT,
  customer_approved INTEGER NOT NULL DEFAULT 0,
  customer_approved_at TEXT,
  payment_confirmed INTEGER NOT NULL DEFAULT 0,
  payment_confirmed_at TEXT,
  payment_confirmation_notes TEXT,
  tax_consequence_flag INTEGER NOT NULL DEFAULT 1,
  tax_flag_notice TEXT,
  reporting_verification_status TEXT,
  reporting_verification_notes TEXT,
  no_escrow_notice TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS correspondence (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  related_type TEXT,
  related_id TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  template_id TEXT,
  channel TEXT NOT NULL DEFAULT 'email',
  recipient_name TEXT,
  recipient_address_json TEXT NOT NULL DEFAULT '[]',
  recipient_email TEXT,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  pdf_path TEXT,
  pdf_generated_at TEXT,
  auth_record_json TEXT NOT NULL DEFAULT '{}',
  esign_status TEXT,
  esign_provider TEXT,
  esign_hook_url TEXT,
  mail_provider TEXT,
  mail_tracking_number TEXT,
  mail_status TEXT,
  classification TEXT,
  analysis_json TEXT,
  requires_sender_verification INTEGER NOT NULL DEFAULT 0,
  sender_verified INTEGER NOT NULL DEFAULT 0,
  reminder_on TEXT,
  follow_up_on TEXT,
  authorized_send_version INTEGER,
  updated_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS correspondence_versions (
  id TEXT PRIMARY KEY,
  correspondence_id TEXT NOT NULL REFERENCES correspondence(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  change_note TEXT,
  authorized_send INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS correspondence_events (
  id TEXT PRIMARY KEY,
  correspondence_id TEXT NOT NULL REFERENCES correspondence(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS advisor_usage (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question TEXT,
  insight TEXT NOT NULL,
  recommendations_json TEXT NOT NULL DEFAULT '[]',
  converted_workflow_json TEXT,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recovery_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  goals_json TEXT NOT NULL DEFAULT '[]',
  budget_json TEXT NOT NULL DEFAULT '{}',
  debt_prioritization_json TEXT NOT NULL DEFAULT '[]',
  milestones_json TEXT NOT NULL DEFAULT '[]',
  projected_progress_json TEXT NOT NULL DEFAULT '{}',
  actual_progress_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT,
  bank_connectivity_required INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debt_validations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credit_account_id TEXT REFERENCES credit_accounts(id),
  creditor_name TEXT,
  status TEXT NOT NULL DEFAULT 'draft_notice',
  response_summary TEXT,
  notice_subject TEXT,
  notice_body TEXT,
  notice_sent_at TEXT,
  validation_received_at TEXT,
  tracking_notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS score_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bureau TEXT NOT NULL,
  score INTEGER NOT NULL,
  captured_on TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS deadlines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  due_at TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_insights (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  cta_label TEXT,
  cta_href TEXT,
  dismissed INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  division TEXT NOT NULL,
  summary TEXT NOT NULL,
  commercially_available INTEGER NOT NULL DEFAULT 0,
  technically_ready INTEGER NOT NULL DEFAULT 1,
  provisional INTEGER NOT NULL DEFAULT 1,
  billing_plan_code TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jurisdictions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  credit_repair_eligible INTEGER NOT NULL DEFAULT 0,
  debt_settlement_eligible INTEGER NOT NULL DEFAULT 0,
  commercially_approved INTEGER NOT NULL DEFAULT 0,
  authority_status TEXT NOT NULL DEFAULT 'foundation_unverified',
  notes TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  division TEXT,
  price_cents INTEGER NOT NULL DEFAULT 0,
  interval TEXT NOT NULL DEFAULT 'month',
  provisional INTEGER NOT NULL DEFAULT 1,
  commercially_offered INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_eligibility (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  eligible INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  jurisdiction_code TEXT,
  plan_code TEXT,
  reviewed_by TEXT,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS creditors (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'credit_account',
  verified_fields_json TEXT NOT NULL DEFAULT '[]',
  phone TEXT,
  email TEXT,
  mailing_address TEXT,
  website TEXT,
  contact_verification_status TEXT NOT NULL DEFAULT 'unverified',
  notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agreements (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  jurisdiction_code TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  authorization_record_json TEXT NOT NULL DEFAULT '{}',
  is_demo INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agreement_authorizations (
  id TEXT PRIMARY KEY,
  agreement_id TEXT NOT NULL REFERENCES agreements(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  record_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS compliance_calendar_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  due_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'operational',
  related_type TEXT,
  related_id TEXT,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  is_legal_deadline INTEGER NOT NULL DEFAULT 0,
  fabricated INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS integration_registry (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'stub',
  live INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mail_outbox (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_spend_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  live INTEGER NOT NULL DEFAULT 0,
  month_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  job_type TEXT NOT NULL,
  related_type TEXT,
  related_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  run_at TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_result_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mail_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  external_id TEXT,
  dedupe_key TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL DEFAULT '{}',
  processed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mail_send_dedupe (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  correspondence_id TEXT,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
