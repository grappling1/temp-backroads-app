import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requirePermission } from "../middleware/permissions.js";
import { getDb } from "../db/connection.js";
import { getPaymentsAdapter } from "../adapters/payments.js";
import { US_JURISDICTIONS } from "../data/usJurisdictions.js";
import { PERMISSIONS } from "../services/rbac.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("admin", "ops"));

function audit(actorUserId: string, action: string, targetType?: string, targetId?: string, detail: Record<string, unknown> = {}) {
  getDb()
    .prepare(
      `INSERT INTO admin_audit_log (id, actor_user_id, action, target_type, target_id, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(uuid(), actorUserId, action, targetType || null, targetId || null, JSON.stringify(detail), new Date().toISOString());
}

adminRouter.get("/me", (req, res) => {
  const role = req.user!.role;
  const permissions = (Object.keys(PERMISSIONS) as Array<keyof typeof PERMISSIONS>).filter((p) =>
    (PERMISSIONS[p] as readonly string[]).includes(role),
  );
  res.json({
    user: req.user,
    permissions,
    opsModel: "exception_based",
    notice: "Ops work queues surface exceptions requiring attention. Admin retains settings/billing/audit write access.",
  });
});

adminRouter.get("/overview", requirePermission("admin.overview"), (_req, res) => {
  const db = getDb();
  const customers = (db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'customer'`).get() as { c: number }).c;
  const disputes = (db.prepare(`SELECT COUNT(*) AS c FROM dispute_cases`).get() as { c: number }).c;
  const negotiations = (db.prepare(`SELECT COUNT(*) AS c FROM negotiations`).get() as { c: number }).c;
  const settlements = (db.prepare(`SELECT COUNT(*) AS c FROM settlements`).get() as { c: number }).c;
  const documents = (db.prepare(`SELECT COUNT(*) AS c FROM documents`).get() as { c: number }).c;
  const reports = (db.prepare(`SELECT COUNT(*) AS c FROM credit_reports`).get() as { c: number }).c;
  const accounts = (db.prepare(`SELECT COUNT(*) AS c FROM credit_accounts WHERE merged_into_id IS NULL`).get() as { c: number }).c;
  const correspondence = (db.prepare(`SELECT COUNT(*) AS c FROM correspondence`).get() as { c: number }).c;
  const aiUsage = (db.prepare(`SELECT COUNT(*) AS c FROM advisor_usage`).get() as { c: number }).c;

  const exceptions = {
    professionalReview: (
      db
        .prepare(`SELECT COUNT(*) AS c FROM negotiations WHERE requires_professional_review = 1 AND status = 'referred_professional'`)
        .get() as { c: number }
    ).c,
    inboundUnverified: (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM correspondence WHERE direction = 'inbound' AND requires_sender_verification = 1 AND sender_verified = 0`,
        )
        .get() as { c: number }
    ).c,
    mailingQueued: (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM correspondence WHERE mail_status IN ('queued_mock','queued_mock_email','stub_not_configured')`,
        )
        .get() as { c: number }
    ).c,
    paymentEligibilityPending: (
      db.prepare(`SELECT COUNT(*) AS c FROM payment_eligibility WHERE eligible = 0`).get() as { c: number }
    ).c,
    draftAgreements: (db.prepare(`SELECT COUNT(*) AS c FROM agreements WHERE status = 'draft'`).get() as { c: number }).c,
  };

  res.json({
    business: { customers, disputes, negotiations, settlements, documents, reports, accounts, correspondence, aiUsage },
    exceptions,
    paymentsLive: false,
    regulatedSubmissionsLive: false,
    commerciallyApprovedJurisdictions: (
      db.prepare(`SELECT COUNT(*) AS c FROM jurisdictions WHERE commercially_approved = 1`).get() as { c: number }
    ).c,
    notice: "Exception-based ops overview. Payments and regulated submissions remain non-live.",
  });
});

adminRouter.get("/customers", requirePermission("admin.customers"), (_req, res) => {
  const customers = getDb()
    .prepare(
      `SELECT u.id, u.email, u.email_verified AS emailVerified, u.created_at AS createdAt,
              p.first_name AS firstName, p.last_name AS lastName, p.jurisdiction_code AS jurisdictionCode,
              p.onboarding_completed AS onboardingCompleted,
              pe.eligible AS paymentEligible, pe.reason AS paymentEligibilityReason
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       LEFT JOIN payment_eligibility pe ON pe.user_id = u.id
       WHERE u.role = 'customer'
       ORDER BY u.created_at DESC`,
    )
    .all()
    .map((c: any) => ({
      ...c,
      emailVerified: Boolean(c.emailVerified),
      onboardingCompleted: Boolean(c.onboardingCompleted),
      paymentEligible: c.paymentEligible == null ? null : Boolean(c.paymentEligible),
    }));
  res.json({ customers });
});

adminRouter.get("/cases", requirePermission("admin.cases"), (_req, res) => {
  const db = getDb();
  const disputes = db
    .prepare(
      `SELECT id, user_id AS userId, status, reason, bureau, is_demo AS isDemo, updated_at AS updatedAt
       FROM dispute_cases ORDER BY updated_at DESC LIMIT 100`,
    )
    .all()
    .map((d: any) => ({ ...d, isDemo: Boolean(d.isDemo) }));
  const negotiations = db
    .prepare(
      `SELECT id, user_id AS userId, status, strategy, creditor_name AS creditorName,
              requires_professional_review AS requiresProfessionalReview, updated_at AS updatedAt, is_demo AS isDemo
       FROM negotiations ORDER BY updated_at DESC LIMIT 100`,
    )
    .all()
    .map((n: any) => ({
      ...n,
      requiresProfessionalReview: Boolean(n.requiresProfessionalReview),
      isDemo: Boolean(n.isDemo),
    }));
  const settlements = db
    .prepare(
      `SELECT id, user_id AS userId, status, creditor_name AS creditorName,
              original_balance_cents AS originalBalanceCents, settled_amount_cents AS settledAmountCents,
              updated_at AS updatedAt, is_demo AS isDemo
       FROM settlements ORDER BY updated_at DESC LIMIT 100`,
    )
    .all()
    .map((s: any) => ({ ...s, isDemo: Boolean(s.isDemo) }));
  const reports = db
    .prepare(
      `SELECT id, user_id AS userId, bureau, status, original_filename AS originalFilename, uploaded_at AS createdAt, is_demo AS isDemo
       FROM credit_reports ORDER BY uploaded_at DESC LIMIT 50`,
    )
    .all()
    .map((r: any) => ({ ...r, isDemo: Boolean(r.isDemo) }));
  const accounts = db
    .prepare(
      `SELECT id, user_id AS userId, creditor_name AS creditorName, balance_cents AS balanceCents,
              account_number_last4 AS last4, is_collection AS isCollection, is_demo AS isDemo
       FROM credit_accounts WHERE merged_into_id IS NULL ORDER BY balance_cents DESC LIMIT 100`,
    )
    .all()
    .map((a: any) => ({ ...a, isCollection: Boolean(a.isCollection), isDemo: Boolean(a.isDemo) }));
  res.json({ disputes, negotiations, settlements, reports, accounts });
});

adminRouter.get("/queues", requirePermission("admin.queues"), (_req, res) => {
  const db = getDb();
  const correspondence = db
    .prepare(
      `SELECT id, user_id AS userId, direction, subject, status, channel, mail_status AS mailStatus,
              mail_provider AS mailProvider, requires_sender_verification AS requiresSenderVerification,
              sender_verified AS senderVerified, classification, created_at AS createdAt
       FROM correspondence
       WHERE status IN ('draft','edited','received_untrusted','authorized_sent')
          OR requires_sender_verification = 1
          OR mail_status IS NOT NULL
       ORDER BY COALESCE(updated_at, created_at) DESC LIMIT 100`,
    )
    .all()
    .map((c: any) => ({
      ...c,
      requiresSenderVerification: Boolean(c.requiresSenderVerification),
      senderVerified: Boolean(c.senderVerified),
    }));

  const mailingFulfillment = correspondence.filter(
    (c: any) => c.mailStatus || ["physical", "certified"].includes(String(c.channel)),
  );

  const professionalReview = db
    .prepare(
      `SELECT id, user_id AS userId, creditor_name AS creditorName, status, strategy,
              professional_review_flags_json AS flags, updated_at AS updatedAt
       FROM negotiations WHERE requires_professional_review = 1 ORDER BY updated_at DESC LIMIT 50`,
    )
    .all()
    .map((n: any) => ({ ...n, flags: JSON.parse(String(n.flags || "[]")) }));

  res.json({
    correspondence,
    mailingFulfillment,
    professionalReview,
    notice: "Queues are exception-oriented. Live mail fulfillment is not enabled.",
  });
});

adminRouter.get("/notifications", requirePermission("admin.notifications"), (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT n.id, n.user_id AS userId, u.email AS userEmail, n.title, n.body, n.read AS isRead, n.created_at AS createdAt
       FROM notifications n
       JOIN users u ON u.id = n.user_id
       ORDER BY n.created_at DESC LIMIT 100`,
    )
    .all()
    .map((n: any) => ({ ...n, isRead: Boolean(n.isRead) }));
  res.json({
    notifications: rows,
    notice: "Customer notification feed for ops visibility. Compliance calendar items are separate and do not invent legal deadlines.",
  });
});

adminRouter.get("/calendar", requirePermission("admin.calendar"), (_req, res) => {
  const db = getDb();
  const operational = db
    .prepare(
      `SELECT id, title, kind, due_at AS dueAt, source, related_type AS relatedType, related_id AS relatedId,
              user_id AS userId, is_legal_deadline AS isLegalDeadline, fabricated, notes, is_demo AS isDemo
       FROM compliance_calendar_items ORDER BY due_at ASC LIMIT 200`,
    )
    .all()
    .map((i: any) => ({
      ...i,
      isLegalDeadline: Boolean(i.isLegalDeadline),
      fabricated: Boolean(i.fabricated),
      isDemo: Boolean(i.isDemo),
    }));

  const workflowDeadlines = db
    .prepare(
      `SELECT id, user_id AS userId, title, kind, due_at AS dueAt, is_demo AS isDemo
       FROM deadlines ORDER BY due_at ASC LIMIT 100`,
    )
    .all()
    .map((d: any) => ({ ...d, isDemo: Boolean(d.isDemo), source: "workflow", isLegalDeadline: false }));

  res.json({
    items: operational,
    workflowDeadlines,
    notice:
      "Compliance calendar foundations only. No fabricated legal deadlines. Items marked isLegalDeadline=false are operational/workflow reminders.",
  });
});

adminRouter.get("/catalog", requirePermission("admin.catalog.read"), (_req, res) => {
  const services = getDb()
    .prepare(
      `SELECT id, slug, name, division, summary,
              commercially_available AS commerciallyAvailable,
              technically_ready AS technicallyReady,
              provisional, billing_plan_code AS billingPlanCode
       FROM services ORDER BY name ASC`,
    )
    .all()
    .map((s: any) => ({
      ...s,
      commerciallyAvailable: Boolean(s.commerciallyAvailable),
      technicallyReady: Boolean(s.technicallyReady),
      provisional: Boolean(s.provisional ?? 1),
    }));
  const plans = getDb()
    .prepare(
      `SELECT id, code, name, division, price_cents AS priceCents, interval, provisional,
              commercially_offered AS commerciallyOffered, summary
       FROM billing_plans ORDER BY name ASC`,
    )
    .all()
    .map((p: any) => ({
      ...p,
      provisional: Boolean(p.provisional),
      commerciallyOffered: Boolean(p.commerciallyOffered),
    }));
  res.json({
    services,
    plans,
    notice: "Provisional service catalog. Technical readiness ≠ commercial availability. No live Stripe products.",
  });
});

adminRouter.patch("/catalog/services/:id", requirePermission("admin.catalog.write"), (req, res) => {
  const schema = z.object({
    commerciallyAvailable: z.boolean().optional(),
    technicallyReady: z.boolean().optional(),
    provisional: z.boolean().optional(),
    summary: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db.prepare(`SELECT id FROM services WHERE id = ?`).get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Service not found" });
    return;
  }
  // Even admins cannot silently flip commercially_available without audit; keep default false in seed.
  db.prepare(
    `UPDATE services SET
      commercially_available = COALESCE(?, commercially_available),
      technically_ready = COALESCE(?, technically_ready),
      provisional = COALESCE(?, provisional),
      summary = COALESCE(?, summary)
     WHERE id = ?`,
  ).run(
    parsed.data.commerciallyAvailable == null ? null : parsed.data.commerciallyAvailable ? 1 : 0,
    parsed.data.technicallyReady == null ? null : parsed.data.technicallyReady ? 1 : 0,
    parsed.data.provisional == null ? null : parsed.data.provisional ? 1 : 0,
    parsed.data.summary ?? null,
    req.params.id,
  );
  audit(req.user!.id, "catalog.service_update", "service", req.params.id, parsed.data);
  res.json({ ok: true });
});

adminRouter.get("/billing", requirePermission("admin.billing"), async (req, res) => {
  const { getPaymentProcessorResearch } = await import("../adapters/payments.js");
  const { physicalMailProviderResearch } = await import("../adapters/physicalMail.js");
  const plans = getDb()
    .prepare(
      `SELECT id, code, name, division, price_cents AS priceCents, interval, provisional,
              commercially_offered AS commerciallyOffered, summary
       FROM billing_plans ORDER BY name ASC`,
    )
    .all()
    .map((p: any) => ({
      ...p,
      provisional: Boolean(p.provisional),
      commerciallyOffered: Boolean(p.commerciallyOffered),
    }));
  const mock = await getPaymentsAdapter("mock").createCheckoutSession({
    userId: req.user!.id,
    planId: plans[0]?.code || "foundation",
    serviceDivision: "credit_repair",
    chargeBeforeServiceDelivery: true,
    jurisdictionCommerciallyApproved: false,
  });
  const stripeStub = await getPaymentsAdapter("stripe_stub").createCheckoutSession({
    userId: req.user!.id,
    planId: plans[0]?.code || "foundation",
    serviceDivision: "platform",
    chargeBeforeServiceDelivery: false,
    jurisdictionCommerciallyApproved: false,
  });
  const { recommendCreditReportProviders } = await import("../services/creditReportProviders.js");
  const { defaultPricingConfig, FEE_POLICY_RULES } = await import("../services/feeEligibility.js");
  res.json({
    plans,
    processors: [
      { id: "mock", live: false, active: true, sample: mock },
      { id: "stripe_stub", live: false, active: false, sample: stripeStub },
      { id: "adyen_stub", live: false, active: false },
      { id: "braintree_stub", live: false, active: false },
    ],
    processorResearch: getPaymentProcessorResearch(),
    creditReportResearch: recommendCreditReportProviders(),
    feePolicyRules: FEE_POLICY_RULES,
    pricingConfig: defaultPricingConfig(),
    mailResearch: physicalMailProviderResearch(),
    livePayments: false,
    liveMail: false,
    stripeIsDefault: false,
    notice:
      "Abstract payment processor only. Do not default to Stripe. Eligibility is separate from checkout. Advance-fee / CROA gates block unsafe charges. No live collection.",
  });
});

adminRouter.get("/payment-eligibility", requirePermission("admin.payment_eligibility"), (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT pe.id, pe.user_id AS userId, u.email AS userEmail, pe.eligible, pe.reason,
              pe.jurisdiction_code AS jurisdictionCode, pe.plan_code AS planCode,
              pe.reviewed_by AS reviewedBy, pe.updated_at AS updatedAt
       FROM payment_eligibility pe
       JOIN users u ON u.id = pe.user_id
       ORDER BY pe.updated_at DESC`,
    )
    .all()
    .map((r: any) => ({ ...r, eligible: Boolean(r.eligible) }));
  res.json({
    eligibility: rows,
    notice: "Payment eligibility is an internal gate. Live checkout remains disabled regardless of eligibility flags.",
  });
});

adminRouter.put("/payment-eligibility/:userId", requirePermission("admin.payment_eligibility"), (req, res) => {
  const schema = z.object({
    eligible: z.boolean(),
    reason: z.string().optional(),
    jurisdictionCode: z.string().optional(),
    planCode: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const user = db.prepare(`SELECT id FROM users WHERE id = ? AND role = 'customer'`).get(req.params.userId);
  if (!user) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }
  const ts = new Date().toISOString();
  const existing = db
    .prepare(`SELECT id FROM payment_eligibility WHERE user_id = ?`)
    .get(req.params.userId) as { id: string } | undefined;
  if (existing) {
    db.prepare(
      `UPDATE payment_eligibility SET eligible = ?, reason = ?, jurisdiction_code = ?, plan_code = ?, reviewed_by = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      parsed.data.eligible ? 1 : 0,
      parsed.data.reason || null,
      parsed.data.jurisdictionCode || null,
      parsed.data.planCode || null,
      req.user!.id,
      ts,
      existing.id,
    );
  } else {
    db.prepare(
      `INSERT INTO payment_eligibility (id, user_id, eligible, reason, jurisdiction_code, plan_code, reviewed_by, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      uuid(),
      req.params.userId,
      parsed.data.eligible ? 1 : 0,
      parsed.data.reason || null,
      parsed.data.jurisdictionCode || null,
      parsed.data.planCode || null,
      req.user!.id,
      ts,
      ts,
    );
  }
  audit(req.user!.id, "payment_eligibility.update", "user", req.params.userId, parsed.data);
  res.json({ ok: true, livePayments: false });
});

adminRouter.get("/jurisdictions", requirePermission("admin.jurisdictions.read"), async (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT code, name, credit_repair_eligible AS creditRepairEligible,
              debt_settlement_eligible AS debtSettlementEligible,
              commercially_approved AS commerciallyApproved,
              authority_status AS authorityStatus, notes, updated_at AS updatedAt
       FROM jurisdictions ORDER BY name ASC`,
    )
    .all()
    .map((j: any) => ({
      ...j,
      creditRepairEligible: Boolean(j.creditRepairEligible),
      debtSettlementEligible: Boolean(j.debtSettlementEligible),
      commerciallyApproved: Boolean(j.commerciallyApproved),
    }));
  const { jurisdictionResearchSummary } = await import("../services/jurisdictionRequirements.js");
  const research = jurisdictionResearchSummary();
  res.json({
    jurisdictions: rows.map((j: any) => {
      const detail = research.detailed.find((d) => d.code === j.code);
      return {
        ...j,
        priorityLaunch: research.priorityLaunchStates.includes(j.code),
        requirementDetail: detail || null,
      };
    }),
    nationwideCoverageCount: rows.length,
    commerciallyApprovedCount: rows.filter((j: any) => j.commerciallyApproved).length,
    priorityLaunchStates: research.priorityLaunchStates,
    ownerLicensingMasterChecklist: research.ownerLicensingMasterChecklist,
    notice:
      "Nationwide jurisdiction eligibility foundations. Not commercially approved without verified authority. Flags are not legal determinations. No fake commercial approval.",
  });
});

adminRouter.post("/jurisdictions/ensure-nationwide", requirePermission("admin.jurisdictions.write"), (req, res) => {
  const db = getDb();
  const ts = new Date().toISOString();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO jurisdictions (code, name, credit_repair_eligible, debt_settlement_eligible, commercially_approved, authority_status, notes, updated_at)
     VALUES (?, ?, 0, 0, 0, 'foundation_unverified', 'Nationwide foundation row — not commercially approved without verified authority.', ?)`,
  );
  let inserted = 0;
  for (const j of US_JURISDICTIONS) {
    const info = insert.run(j.code, j.name, ts);
    inserted += info.changes;
  }
  audit(req.user!.id, "jurisdictions.ensure_nationwide", "jurisdictions", undefined, { inserted });
  res.json({
    ok: true,
    inserted,
    total: US_JURISDICTIONS.length,
    notice: "Ensured foundation rows for all US states + DC. commercially_approved remains false.",
  });
});

adminRouter.patch("/jurisdictions/:code", requirePermission("admin.jurisdictions.write"), (req, res) => {
  const schema = z.object({
    creditRepairEligible: z.boolean().optional(),
    debtSettlementEligible: z.boolean().optional(),
    commerciallyApproved: z.boolean().optional(),
    authorityStatus: z.string().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if (parsed.data.commerciallyApproved === true && parsed.data.authorityStatus !== "verified_authority") {
    res.status(400).json({
      error: "commerciallyApproved requires authorityStatus=verified_authority (and verified owner authorization outside this mock).",
    });
    return;
  }
  const db = getDb();
  const code = req.params.code.toUpperCase();
  const existing = db.prepare(`SELECT code FROM jurisdictions WHERE code = ?`).get(code);
  if (!existing) {
    res.status(404).json({ error: "Jurisdiction not found" });
    return;
  }
  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE jurisdictions SET
      credit_repair_eligible = COALESCE(?, credit_repair_eligible),
      debt_settlement_eligible = COALESCE(?, debt_settlement_eligible),
      commercially_approved = COALESCE(?, commercially_approved),
      authority_status = COALESCE(?, authority_status),
      notes = COALESCE(?, notes),
      updated_at = ?
     WHERE code = ?`,
  ).run(
    parsed.data.creditRepairEligible == null ? null : parsed.data.creditRepairEligible ? 1 : 0,
    parsed.data.debtSettlementEligible == null ? null : parsed.data.debtSettlementEligible ? 1 : 0,
    parsed.data.commerciallyApproved == null ? null : parsed.data.commerciallyApproved ? 1 : 0,
    parsed.data.authorityStatus ?? null,
    parsed.data.notes ?? null,
    ts,
    code,
  );
  audit(req.user!.id, "jurisdictions.update", "jurisdiction", code, parsed.data);
  res.json({ ok: true });
});

adminRouter.get("/agreements", requirePermission("admin.agreements"), (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, user_id AS userId, kind, title, status, jurisdiction_code AS jurisdictionCode,
              version, authorization_record_json AS authorizationRecord, is_demo AS isDemo,
              updated_at AS updatedAt, created_at AS createdAt
       FROM agreements ORDER BY updated_at DESC LIMIT 100`,
    )
    .all()
    .map((a: any) => ({
      ...a,
      authorizationRecord: JSON.parse(String(a.authorizationRecord || "{}")),
      isDemo: Boolean(a.isDemo),
    }));
  res.json({
    agreements: rows,
    notice: "Agreement drafts + authorization records. Not executed legal instruments unless explicitly authorized outside mock.",
  });
});

adminRouter.get("/agreements/:id", requirePermission("admin.agreements"), (req, res) => {
  const row = getDb()
    .prepare(`SELECT * FROM agreements WHERE id = ?`)
    .get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const authorizations = getDb()
    .prepare(
      `SELECT id, actor_user_id AS actorUserId, action, record_json AS record, created_at AS createdAt
       FROM agreement_authorizations WHERE agreement_id = ? ORDER BY created_at ASC`,
    )
    .all(req.params.id)
    .map((a: any) => ({ ...a, record: JSON.parse(String(a.record || "{}")) }));
  res.json({
    agreement: {
      id: row.id,
      userId: row.user_id,
      kind: row.kind,
      title: row.title,
      body: row.body,
      status: row.status,
      jurisdictionCode: row.jurisdiction_code,
      version: row.version,
      authorizationRecord: JSON.parse(String(row.authorization_record_json || "{}")),
      isDemo: Boolean(row.is_demo),
      updatedAt: row.updated_at,
      createdAt: row.created_at,
    },
    authorizations,
  });
});

adminRouter.post("/agreements", requirePermission("admin.agreements"), (req, res) => {
  const schema = z.object({
    userId: z.string().optional(),
    kind: z.enum(["terms_of_service", "credit_repair_authorization", "power_of_attorney_draft", "privacy_notice", "other"]),
    title: z.string().min(1),
    body: z.string().min(1),
    jurisdictionCode: z.string().optional(),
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
      `INSERT INTO agreements (id, user_id, kind, title, body, status, jurisdiction_code, version, authorization_record_json, is_demo, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, 1, '{}', 0, ?, ?)`,
    )
    .run(
      id,
      parsed.data.userId || null,
      parsed.data.kind,
      parsed.data.title,
      parsed.data.body,
      parsed.data.jurisdictionCode || null,
      ts,
      ts,
    );
  getDb()
    .prepare(
      `INSERT INTO agreement_authorizations (id, agreement_id, user_id, actor_user_id, action, record_json, created_at)
       VALUES (?, ?, ?, ?, 'draft_created', ?, ?)`,
    )
    .run(uuid(), id, parsed.data.userId || null, req.user!.id, JSON.stringify({ status: "draft" }), ts);
  audit(req.user!.id, "agreements.create", "agreement", id, { kind: parsed.data.kind });
  res.status(201).json({ id, status: "draft", message: "Agreement draft created. Not executed." });
});

adminRouter.post("/agreements/:id/authorize-record", requirePermission("admin.agreements"), (req, res) => {
  const schema = z.object({
    action: z.enum(["customer_acknowledged_draft", "internal_review", "authorization_recorded"]),
    note: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db.prepare(`SELECT * FROM agreements WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const ts = new Date().toISOString();
  const record = {
    action: parsed.data.action,
    note: parsed.data.note || null,
    recordedAt: ts,
    actorUserId: req.user!.id,
    liveExecution: false,
  };
  db.prepare(
    `INSERT INTO agreement_authorizations (id, agreement_id, user_id, actor_user_id, action, record_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(uuid(), req.params.id, existing.user_id, req.user!.id, parsed.data.action, JSON.stringify(record), ts);
  db.prepare(
    `UPDATE agreements SET authorization_record_json = ?, status = CASE WHEN status = 'draft' THEN 'authorization_recorded' ELSE status END, updated_at = ?
     WHERE id = ?`,
  ).run(JSON.stringify(record), ts, req.params.id);
  audit(req.user!.id, "agreements.authorize_record", "agreement", req.params.id, record);
  res.json({ ok: true, record, message: "Authorization record saved. No live legal execution performed." });
});

adminRouter.get("/creditors", requirePermission("admin.creditors"), (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, display_name AS displayName, normalized_name AS normalizedName, source,
              verified_fields_json AS verifiedFields, phone, email, mailing_address AS mailingAddress,
              website, contact_verification_status AS contactVerificationStatus, notes, is_demo AS isDemo,
              updated_at AS updatedAt
       FROM creditors ORDER BY display_name ASC`,
    )
    .all()
    .map((c: any) => ({
      ...c,
      verifiedFields: JSON.parse(String(c.verifiedFields || "[]")),
      isDemo: Boolean(c.isDemo),
      // Never invent contacts — expose nulls explicitly
      phone: c.phone || null,
      email: c.email || null,
      mailingAddress: c.mailingAddress || null,
      website: c.website || null,
    }));
  res.json({
    creditors: rows,
    notice:
      "Creditor directory lists verified fields only. Contact channels remain null/unverified unless independently verified — never fabricated.",
  });
});

adminRouter.post("/creditors/sync-from-accounts", requirePermission("admin.creditors"), (req, res) => {
  const db = getDb();
  const names = db
    .prepare(
      `SELECT DISTINCT creditor_name AS name FROM credit_accounts WHERE creditor_name IS NOT NULL AND TRIM(creditor_name) != ''`,
    )
    .all() as Array<{ name: string }>;
  const ts = new Date().toISOString();
  let upserted = 0;
  for (const { name } of names) {
    const normalized = name.trim().toLowerCase();
    const existing = db.prepare(`SELECT id FROM creditors WHERE normalized_name = ?`).get(normalized) as
      | { id: string }
      | undefined;
    if (existing) {
      db.prepare(
        `UPDATE creditors SET display_name = ?, verified_fields_json = ?, source = 'credit_account', updated_at = ? WHERE id = ?`,
      ).run(name.trim(), JSON.stringify(["display_name", "normalized_name", "source"]), ts, existing.id);
    } else {
      db.prepare(
        `INSERT INTO creditors (
          id, display_name, normalized_name, source, verified_fields_json, phone, email, mailing_address, website,
          contact_verification_status, notes, is_demo, updated_at, created_at
        ) VALUES (?, ?, ?, 'credit_account', ?, NULL, NULL, NULL, NULL, 'unverified',
          'Contacts intentionally blank — not fabricated from account name alone.', 0, ?, ?)`,
      ).run(uuid(), name.trim(), normalized, JSON.stringify(["display_name", "normalized_name", "source"]), ts, ts);
      upserted += 1;
    }
  }
  audit(req.user!.id, "creditors.sync_from_accounts", "creditors", undefined, { distinctNames: names.length, upserted });
  res.json({
    ok: true,
    distinctNames: names.length,
    inserted: upserted,
    notice: "Synced creditor names from credit accounts. Phone/email/address left null (unverified).",
  });
});

adminRouter.get("/ai-usage", requirePermission("admin.ai_usage"), async (_req, res) => {
  const db = getDb();
  const usage = db
    .prepare(
      `SELECT a.id, a.user_id AS userId, u.email AS userEmail, a.question, a.insight, a.provider,
              a.converted_workflow_json AS convertedWorkflow, a.created_at AS createdAt
       FROM advisor_usage a
       JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT 100`,
    )
    .all()
    .map((r: any) => ({
      ...r,
      convertedWorkflow: r.convertedWorkflow ? JSON.parse(String(r.convertedWorkflow)) : null,
    }));
  const byProvider = db
    .prepare(`SELECT provider, COUNT(*) AS calls FROM advisor_usage GROUP BY provider`)
    .all() as Array<{ provider: string; calls: number }>;
  const { getMonthAiSpendCents, monthlyAiCeilingCents } = await import("../services/aiSpend.js");
  const spentCents = getMonthAiSpendCents();
  const ceilingCents = monthlyAiCeilingCents();
  res.json({
    usage,
    byProvider,
    estimatedMockCostCents: usage.length * 2,
    spendLedger: {
      spentCents,
      ceilingCents,
      remainingCents: Math.max(0, ceilingCents - spentCents),
      liveAiSpend: process.env.LIVE_AI_SPEND === "true",
    },
    currency: "USD",
    liveBilling: false,
    notice:
      "OpenAI production path is gated by LIVE_AI_SPEND and a configurable $10/mo ceiling. No paid requests until authorized.",
  });
});

adminRouter.get("/integrations", requirePermission("admin.integrations"), (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, key, label, category, status, live, notes, updated_at AS updatedAt
       FROM integration_registry ORDER BY category, label`,
    )
    .all()
    .map((r: any) => ({ ...r, live: Boolean(r.live) }));
  res.json({
    integrations: rows,
    notice: "Integration registry is informational. live=false for all stubs until owner authorization.",
  });
});

adminRouter.get("/audit", requirePermission("admin.audit"), (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, actor_user_id AS actorUserId, action, target_type AS targetType, target_id AS targetId,
              detail_json AS detail, created_at AS createdAt
       FROM admin_audit_log ORDER BY created_at DESC LIMIT 200`,
    )
    .all()
    .map((r: any) => ({ ...r, detail: JSON.parse(String(r.detail || "{}")) }));
  res.json({ audit: rows });
});

adminRouter.get("/settings", requirePermission("admin.settings"), async (_req, res) => {
  const { productionPrepChecklist } = await import("../services/productionPrep.js");
  res.json({
    settings: {
      demoMode: process.env.DEMO_MODE !== "false",
      paymentsLive: false,
      regulatedSubmissionsLive: false,
      liveAiSpend: process.env.LIVE_AI_SPEND === "true",
      liveMailSend: process.env.LIVE_MAIL_SEND === "true",
      liveOcrSpend: process.env.LIVE_OCR_SPEND === "true",
      physicalMailProvider: process.env.PHYSICAL_MAIL_PROVIDER || "lob",
      mailAdapter: process.env.MAIL_ADAPTER || "resend",
      aiAdapter: process.env.AI_ADAPTER || "openai",
      ocrAdapter: process.env.OCR_ADAPTER || "tesseract",
      paymentsProvider: process.env.PAYMENTS_PROVIDER || "mock",
      opsModel: "exception_based",
    },
    productionPrep: productionPrepChecklist(),
    notice:
      "Production prep configs only. Live toggles require owner authorization. No paid infra/domain purchase in this phase.",
  });
});

adminRouter.get("/phase3-research", requirePermission("admin.settings"), async (_req, res) => {
  const { recommendCreditReportProviders } = await import("../services/creditReportProviders.js");
  const { recommendPaymentProcessors } = await import("../services/paymentProcessors.js");
  const { jurisdictionResearchSummary } = await import("../services/jurisdictionRequirements.js");
  const { productionPrepChecklist } = await import("../services/productionPrep.js");
  const { defaultPricingConfig, FEE_POLICY_RULES, evaluateFeeEligibility } = await import(
    "../services/feeEligibility.js"
  );
  const { physicalMailProviderResearch } = await import("../adapters/physicalMail.js");
  const { getArrayLaunchPrep } = await import("../services/arrayOnboarding.js");
  const { lobTestModeStatus, VIRTUAL_MAILROOM_OPTIONS } = await import("../services/lobTestMode.js");
  const { launchEligibilitySummary } = await import("../services/launchEligibility.js");
  const { preferredOpenAiModel, monthlyAiCeilingCents } = await import("../services/aiSpend.js");
  res.json({
    creditReports: recommendCreditReportProviders(),
    arrayOnboarding: getArrayLaunchPrep(),
    payments: recommendPaymentProcessors(),
    jurisdictions: jurisdictionResearchSummary(),
    launchEligibility: launchEligibilitySummary(),
    production: productionPrepChecklist(),
    openai: {
      model: preferredOpenAiModel(),
      monthlyCeilingCents: monthlyAiCeilingCents(),
      liveAiSpend: process.env.LIVE_AI_SPEND === "true",
      ownerApprovalRequiredForPaidCalls: true,
    },
    fees: {
      rules: FEE_POLICY_RULES,
      pricing: defaultPricingConfig(),
      sampleBlocked: evaluateFeeEligibility({
        division: "credit_repair",
        serviceCompleted: false,
        jurisdictionCommerciallyApproved: false,
        chargeBeforeServiceDelivery: true,
      }),
    },
    mail: physicalMailProviderResearch(),
    lobTest: lobTestModeStatus(),
    virtualMailroom: VIRTUAL_MAILROOM_OPTIONS,
    gates: {
      LIVE_AI_SPEND: process.env.LIVE_AI_SPEND === "true",
      LIVE_OCR_SPEND: process.env.LIVE_OCR_SPEND === "true",
      LIVE_MAIL_SEND: process.env.LIVE_MAIL_SEND === "true",
      LIVE_PAYMENTS: process.env.LIVE_PAYMENTS === "true",
      LOB_TEST_MODE: process.env.LOB_TEST_MODE === "true",
    },
  });
});

/** Legacy alias used by earlier thin admin UI */
adminRouter.get("/billing-status", requirePermission("admin.billing"), async (req, res) => {
  const session = await getPaymentsAdapter().createCheckoutSession({
    userId: req.user!.id,
    planId: "foundation",
  });
  res.json(session);
});
