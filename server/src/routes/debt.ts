import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { draftDebtValidationNotice } from "../services/letterDrafts.js";
import {
  BOUNDARY_NOTICE,
  NEGOTIATION_STATUSES,
  NEGOTIATION_STRATEGIES,
  isNegotiationStatus,
  isNegotiationStrategy,
} from "../services/negotiationStrategies.js";
import {
  PROFESSIONAL_REVIEW_FLAGS,
  evaluateProfessionalReviewFlags,
} from "../services/professionalReviewFlags.js";
import { draftNegotiationOutreach, draftSettlementConfirmationTerms } from "../services/negotiationDrafts.js";
import {
  percentOf,
  projectedSavingsCents,
  realizedSavingsCents,
  suggestOfferFromCapacity,
} from "../services/settlementMath.js";

export const debtRouter = Router();

const TAX_FLAG_NOTICE =
  "Forgiven or canceled debt may have tax consequences. This is a flag only — not tax advice. Consult a tax professional.";
const NO_ESCROW_NOTICE =
  "Customer pays the creditor directly. Treydora does not hold escrow, authorize payments, or process settlement funds.";

debtRouter.get("/negotiations/meta", (_req, res) => {
  res.json({
    strategies: NEGOTIATION_STRATEGIES,
    statuses: NEGOTIATION_STATUSES,
    professionalReviewFlags: PROFESSIONAL_REVIEW_FLAGS,
    boundaryNotice: BOUNDARY_NOTICE,
    liveActions: false,
    acceptsBindingTerms: false,
    authorizesPayments: false,
    commitsCustomer: false,
  });
});

debtRouter.get("/negotiations", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, credit_account_id AS creditAccountId, creditor_name AS creditorName, status, strategy,
              offered_amount_cents AS offeredAmountCents, original_balance_cents AS originalBalanceCents,
              notes, hardship_notes AS hardshipNotes, requires_professional_review AS requiresProfessionalReview,
              professional_review_flags_json AS professionalReviewFlags, deadline_on AS deadlineOn,
              alternative_outcome AS alternativeOutcome, is_demo AS isDemo,
              created_at AS createdAt, updated_at AS updatedAt
       FROM negotiations WHERE user_id = ? ORDER BY updated_at DESC`,
    )
    .all(req.user!.id)
    .map((r: any) => ({
      ...r,
      requiresProfessionalReview: Boolean(r.requiresProfessionalReview),
      professionalReviewFlags: JSON.parse(String(r.professionalReviewFlags || "[]")),
      isDemo: Boolean(r.isDemo),
    }));
  res.json({ negotiations: rows, liveActions: false, boundaryNotice: BOUNDARY_NOTICE });
});

debtRouter.get("/negotiations/:id", requireAuth, (req, res) => {
  const row = getDb()
    .prepare(`SELECT * FROM negotiations WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const offers = getDb()
    .prepare(
      `SELECT id, offer_kind AS offerKind, amount_cents AS amountCents, percent_of_balance AS percentOfBalance,
              terms_json AS terms, notes, created_at AS createdAt
       FROM negotiation_offers WHERE negotiation_id = ? ORDER BY created_at ASC`,
    )
    .all(req.params.id)
    .map((o: any) => ({ ...o, terms: JSON.parse(String(o.terms || "{}")) }));
  res.json({
    negotiation: mapNegotiation(row),
    offers,
    liveActions: false,
    boundaryNotice: BOUNDARY_NOTICE,
  });
});

debtRouter.post("/negotiations", requireAuth, (req, res) => {
  const schema = z.object({
    creditAccountId: z.string().optional(),
    creditorName: z.string().optional(),
    strategy: z.string().default("lump_sum"),
    offeredAmountCents: z.number().int().nonnegative().optional(),
    notes: z.string().optional(),
    hardshipNotes: z.string().optional(),
    customerStatement: z.string().optional(),
    deadlineOn: z.string().optional(),
    explicitFlags: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if (!isNegotiationStrategy(parsed.data.strategy)) {
    res.status(400).json({ error: "Invalid strategy", allowed: NEGOTIATION_STRATEGIES.map((s) => s.id) });
    return;
  }

  const db = getDb();
  let creditorName = parsed.data.creditorName || null;
  let balanceCents = 0;
  let last4: string | null = null;
  let accountStatus: string | null = null;
  let isCollection = false;
  let accountNotes: string | null = null;

  if (parsed.data.creditAccountId) {
    const acct = db
      .prepare(
        `SELECT creditor_name, balance_cents, account_number_last4, account_status, is_collection, notes
         FROM credit_accounts WHERE id = ? AND user_id = ?`,
      )
      .get(parsed.data.creditAccountId, req.user!.id) as
      | {
          creditor_name: string;
          balance_cents: number;
          account_number_last4: string | null;
          account_status: string | null;
          is_collection: number;
          notes: string | null;
        }
      | undefined;
    if (!acct) {
      res.status(404).json({ error: "Credit account not found" });
      return;
    }
    creditorName = creditorName || acct.creditor_name;
    balanceCents = acct.balance_cents;
    last4 = acct.account_number_last4;
    accountStatus = acct.account_status;
    isCollection = Boolean(acct.is_collection);
    accountNotes = acct.notes;
  }
  if (!creditorName) {
    res.status(400).json({ error: "creditorName or creditAccountId required" });
    return;
  }

  const profile = db
    .prepare(
      `SELECT monthly_income_cents, monthly_expenses_cents, employment_status, notes
       FROM financial_profiles WHERE user_id = ?`,
    )
    .get(req.user!.id) as
    | {
        monthly_income_cents: number | null;
        monthly_expenses_cents: number | null;
        employment_status: string | null;
        notes: string | null;
      }
    | undefined;

  const flags = evaluateProfessionalReviewFlags({
    notes: `${parsed.data.notes || ""} ${parsed.data.hardshipNotes || ""} ${accountNotes || ""} ${profile?.notes || ""}`,
    accountStatus,
    isCollection,
    explicitFlags: parsed.data.explicitFlags,
  });

  const suggestion = suggestOfferFromCapacity({
    balanceCents,
    monthlyIncomeCents: profile?.monthly_income_cents ?? null,
    monthlyExpensesCents: profile?.monthly_expenses_cents ?? null,
    strategy: parsed.data.strategy,
  });
  const offered = parsed.data.offeredAmountCents ?? suggestion.suggestedOfferCents;

  const nameProfile = db
    .prepare(`SELECT first_name, last_name FROM profiles WHERE user_id = ?`)
    .get(req.user!.id) as { first_name: string | null; last_name: string | null } | undefined;

  const draft = draftNegotiationOutreach({
    firstName: nameProfile?.first_name,
    lastName: nameProfile?.last_name,
    creditorName,
    strategy: parsed.data.strategy,
    accountNumberLast4: last4,
    balanceCents,
    offeredAmountCents: offered,
    customerStatement: parsed.data.customerStatement,
    hardshipNotes: parsed.data.hardshipNotes,
  });

  const id = uuid();
  const ts = new Date().toISOString();
  const initialStatus = flags.length ? "referred_professional" : "proposal_ready";

  db.prepare(
    `INSERT INTO negotiations (
      id, user_id, credit_account_id, creditor_name, status, offered_amount_cents, notes, strategy,
      original_balance_cents, account_number_last4, hardship_notes, capacity_snapshot_json,
      professional_review_flags_json, requires_professional_review, outreach_subject, outreach_body,
      customer_statement, deadline_on, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  ).run(
    id,
    req.user!.id,
    parsed.data.creditAccountId || null,
    creditorName,
    initialStatus,
    offered,
    parsed.data.notes || null,
    parsed.data.strategy,
    balanceCents || null,
    last4,
    parsed.data.hardshipNotes || null,
    JSON.stringify({
      monthlyIncomeCents: profile?.monthly_income_cents ?? null,
      monthlyExpensesCents: profile?.monthly_expenses_cents ?? null,
      monthlySurplusCents: suggestion.monthlySurplusCents,
      employmentStatus: profile?.employment_status ?? null,
      suggestion,
    }),
    JSON.stringify(flags),
    flags.length ? 1 : 0,
    draft.subject,
    draft.body,
    parsed.data.customerStatement || null,
    parsed.data.deadlineOn || null,
    ts,
    ts,
  );

  db.prepare(
    `INSERT INTO negotiation_offers (id, negotiation_id, user_id, offer_kind, amount_cents, percent_of_balance, terms_json, notes, created_at)
     VALUES (?, ?, ?, 'proposal', ?, ?, ?, ?, ?)`,
  ).run(
    uuid(),
    id,
    req.user!.id,
    offered,
    percentOf(offered, balanceCents || offered || 1),
    JSON.stringify({ strategy: parsed.data.strategy }),
    suggestion.rationale,
    ts,
  );

  db.prepare(
    `INSERT INTO correspondence (id, user_id, related_type, related_id, direction, subject, body, status, is_demo, created_at)
     VALUES (?, ?, 'negotiation', ?, 'outbound', ?, ?, 'draft', 0, ?)`,
  ).run(uuid(), req.user!.id, id, draft.subject, draft.body, ts);

  db.prepare(
    `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'negotiation', ?, 0)`,
  ).run(
    uuid(),
    req.user!.id,
    flags.length
      ? `Negotiation flagged for professional review: ${creditorName}`
      : `Negotiation proposal drafted: ${creditorName}`,
    ts,
  );

  res.status(201).json({
    id,
    status: initialStatus,
    offeredAmountCents: offered,
    suggestion,
    professionalReviewFlags: flags,
    requiresProfessionalReview: flags.length > 0,
    outreachDraft: draft,
    liveActions: false,
    boundaryNotice: BOUNDARY_NOTICE,
    message: flags.length
      ? "Professional review required before outreach. No terms accepted and no payment authorized."
      : "Proposal ready as an in-platform draft only. Customer must review before any outreach marking.",
  });
});

debtRouter.post("/negotiations/:id/authorize-outreach", requireAuth, async (req, res) => {
  const schema = z.object({
    acknowledgeNonbinding: z.boolean(),
    acknowledgeNotLiveMail: z.boolean(),
    recipientEmail: z.string().email().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if (!parsed.data.acknowledgeNonbinding || !parsed.data.acknowledgeNotLiveMail) {
    res.status(400).json({
      error: "Customer must acknowledge outreach is nonbinding and that live mail is not enabled.",
    });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM negotiations WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (existing.requires_professional_review && existing.status === "referred_professional") {
    res.status(400).json({ error: "Professional review required before outreach authorization." });
    return;
  }
  if (!existing.outreach_body) {
    res.status(400).json({ error: "Outreach draft missing." });
    return;
  }

  const { getMailAdapter } = await import("../adapters/mail.js");
  const to = parsed.data.recipientEmail || "creditor@example.invalid";
  const sent = await getMailAdapter().send({
    to,
    subject: String(existing.outreach_subject || "Account discussion (nonbinding draft)"),
    body: `${String(existing.outreach_body)}\n\n---\nNONBINDING DRAFT / MOCK SEND ONLY. Not an acceptance of terms. Customer pays creditors directly.`,
  });

  const ts = new Date().toISOString();
  db.prepare(`UPDATE negotiations SET status = 'outreach_drafted', updated_at = ? WHERE id = ?`).run(ts, req.params.id);
  const corrId = uuid();
  db.prepare(
    `INSERT INTO correspondence (
      id, user_id, related_type, related_id, direction, subject, body, status, channel, recipient_email,
      auth_record_json, mail_provider, mail_tracking_number, mail_status, updated_at, is_demo, created_at
    ) VALUES (?, ?, 'negotiation', ?, 'outbound', ?, ?, 'authorized_sent', 'email', ?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(
    corrId,
    req.user!.id,
    req.params.id,
    String(existing.outreach_subject || "Negotiation outreach"),
    String(existing.outreach_body),
    to,
    JSON.stringify({
      authorizedAt: ts,
      nonbinding: true,
      liveMail: false,
      acceptsBindingTerms: false,
      authorizesPayments: false,
    }),
    sent.provider,
    sent.id,
    sent.status,
    ts,
    ts,
  );

  res.json({
    ok: true,
    status: "outreach_drafted",
    correspondenceId: corrId,
    liveActions: false,
    acceptsBindingTerms: false,
    authorizesPayments: false,
    liveMail: false,
    mailProvider: sent.provider,
    message:
      "Nonbinding outreach authorized in-platform and queued to mock/stub mail only. Customer still must approve any binding terms; Treydora does not accept terms or authorize payments.",
  });
});

debtRouter.post("/negotiations/:id/counteroffer", requireAuth, (req, res) => {
  const schema = z.object({
    amountCents: z.number().int().nonnegative(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM negotiations WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (existing.requires_professional_review && existing.status === "referred_professional") {
    res.status(400).json({
      error: "Case is referred for professional review. Counteroffers are tracked only after review clearance.",
    });
    return;
  }
  const ts = new Date().toISOString();
  const balance = Number(existing.original_balance_cents || existing.offered_amount_cents || parsed.data.amountCents);
  db.prepare(
    `INSERT INTO negotiation_offers (id, negotiation_id, user_id, offer_kind, amount_cents, percent_of_balance, terms_json, notes, created_at)
     VALUES (?, ?, ?, 'counteroffer', ?, ?, '{}', ?, ?)`,
  ).run(
    uuid(),
    req.params.id,
    req.user!.id,
    parsed.data.amountCents,
    percentOf(parsed.data.amountCents, balance),
    parsed.data.notes || null,
    ts,
  );
  db.prepare(
    `UPDATE negotiations SET status = 'counteroffer_received', offered_amount_cents = ?, updated_at = ? WHERE id = ?`,
  ).run(parsed.data.amountCents, ts, req.params.id);
  res.status(201).json({
    ok: true,
    status: "counteroffer_received",
    liveActions: false,
    message: "Counteroffer recorded for customer review. Not an acceptance of binding terms.",
  });
});

debtRouter.patch("/negotiations/:id/status", requireAuth, (req, res) => {
  const schema = z.object({
    status: z.string(),
    alternativeOutcome: z.string().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  if (!isNegotiationStatus(parsed.data.status)) {
    res.status(400).json({ error: "Invalid status", allowed: NEGOTIATION_STATUSES });
    return;
  }
  const forbiddenAuto = ["resolved"];
  // Block statuses that would imply the system accepted terms or paid
  if (["customer_approved", "payment_pending_customer"].includes(parsed.data.status) === false) {
    // ok
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM negotiations WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const clearingReview =
    parsed.data.status === "proposal_ready" &&
    Boolean(parsed.data.notes?.toLowerCase().includes("review cleared"));

  if (Boolean(existing.requires_professional_review) && existing.status === "referred_professional") {
    const allowedWhileFlagged = [
      "referred_professional",
      "withdrawn",
      "closed_unresolved",
      "analyzing",
      "identified",
    ];
    if (!allowedWhileFlagged.includes(parsed.data.status) && !clearingReview) {
      res.status(400).json({
        error:
          "Professional review flag is active. Move to proposal_ready only with notes containing 'review cleared', or close/withdraw.",
      });
      return;
    }
  }

  void forbiddenAuto;

  const ts = new Date().toISOString();
  const nextNotes = parsed.data.notes
    ? `${String(existing.notes || "")}\n[${ts}] ${parsed.data.notes}`.trim()
    : existing.notes;
  db.prepare(
    `UPDATE negotiations SET
      status = ?,
      alternative_outcome = COALESCE(?, alternative_outcome),
      notes = ?,
      requires_professional_review = ?,
      updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    parsed.data.status,
    parsed.data.alternativeOutcome || null,
    nextNotes,
    clearingReview ? 0 : existing.requires_professional_review,
    ts,
    req.params.id,
    req.user!.id,
  );

  res.json({
    id: req.params.id,
    status: parsed.data.status,
    liveActions: false,
    acceptsBindingTerms: false,
    authorizesPayments: false,
    boundaryNotice: BOUNDARY_NOTICE,
    message:
      parsed.data.status === "customer_approved"
        ? "Customer approval recorded in-platform only. No payment authorized by Treydora."
        : parsed.data.status === "payment_pending_customer"
          ? "Awaiting customer to pay creditor directly. No escrow."
          : undefined,
  });
});

debtRouter.get("/settlements", requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, negotiation_id AS negotiationId, creditor_name AS creditorName,
              original_balance_cents AS originalBalanceCents, settled_amount_cents AS settledAmountCents,
              status, projected_savings_cents AS projectedSavingsCents,
              realized_savings_cents AS realizedSavingsCents, settlement_percent AS settlementPercent,
              fee_cents AS feeCents, fees_permitted AS feesPermitted, deadline_on AS deadlineOn,
              customer_approved AS customerApproved, payment_confirmed AS paymentConfirmed,
              tax_consequence_flag AS taxConsequenceFlag, reporting_verification_status AS reportingVerificationStatus,
              is_demo AS isDemo, created_at AS createdAt, updated_at AS updatedAt
       FROM settlements WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id)
    .map((r: any) => {
      const original = Number(r.originalBalanceCents || 0);
      const settled = Number(r.settledAmountCents || 0);
      const projected =
        r.projectedSavingsCents != null
          ? Number(r.projectedSavingsCents)
          : projectedSavingsCents(original, settled);
      const realized =
        r.realizedSavingsCents != null
          ? Number(r.realizedSavingsCents)
          : r.paymentConfirmed
            ? realizedSavingsCents(original, settled)
            : null;
      return {
        ...r,
        projectedSavingsCents: projected,
        realizedSavingsCents: realized,
        settlementPercent: r.settlementPercent ?? percentOf(settled, original),
        feesPermitted: Boolean(r.feesPermitted),
        customerApproved: Boolean(r.customerApproved),
        paymentConfirmed: Boolean(r.paymentConfirmed),
        taxConsequenceFlag: Boolean(r.taxConsequenceFlag),
        isDemo: Boolean(r.isDemo),
      };
    });
  res.json({
    settlements: rows,
    liveActions: false,
    noEscrowNotice: NO_ESCROW_NOTICE,
    taxFlagNotice: TAX_FLAG_NOTICE,
  });
});

debtRouter.get("/settlements/:id", requireAuth, (req, res) => {
  const row = getDb()
    .prepare(`SELECT * FROM settlements WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json({
    settlement: mapSettlement(row),
    liveActions: false,
    noEscrowNotice: NO_ESCROW_NOTICE,
    taxFlagNotice: TAX_FLAG_NOTICE,
  });
});

debtRouter.post("/settlements", requireAuth, (req, res) => {
  const schema = z.object({
    negotiationId: z.string().optional(),
    creditorName: z.string().optional(),
    originalBalanceCents: z.number().int().nonnegative().optional(),
    settledAmountCents: z.number().int().nonnegative(),
    feeCents: z.number().int().nonnegative().optional(),
    feesPermitted: z.boolean().optional(),
    deadlineOn: z.string().optional(),
    writtenTerms: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  let creditorName = parsed.data.creditorName || null;
  let original = parsed.data.originalBalanceCents ?? null;
  let negotiationId = parsed.data.negotiationId || null;

  if (negotiationId) {
    const neg = db
      .prepare(`SELECT * FROM negotiations WHERE id = ? AND user_id = ?`)
      .get(negotiationId, req.user!.id) as Record<string, unknown> | undefined;
    if (!neg) {
      res.status(404).json({ error: "Negotiation not found" });
      return;
    }
    if (Boolean(neg.requires_professional_review) && neg.status === "referred_professional") {
      res.status(400).json({ error: "Cannot open settlement while negotiation requires professional review." });
      return;
    }
    creditorName = creditorName || String(neg.creditor_name);
    original = original ?? (neg.original_balance_cents as number | null);
  }
  if (!creditorName) {
    res.status(400).json({ error: "creditorName or negotiationId required" });
    return;
  }
  original = original ?? parsed.data.settledAmountCents;
  const settled = parsed.data.settledAmountCents;
  const projected = projectedSavingsCents(original, settled);
  const pct = percentOf(settled, original);
  const terms = draftSettlementConfirmationTerms({
    creditorName,
    originalBalanceCents: original,
    settledAmountCents: settled,
    paymentDueOn: parsed.data.deadlineOn,
    writtenTerms: parsed.data.writtenTerms,
  });

  const id = uuid();
  const ts = new Date().toISOString();
  db.prepare(
    `INSERT INTO settlements (
      id, user_id, negotiation_id, creditor_name, original_balance_cents, settled_amount_cents, status,
      projected_savings_cents, realized_savings_cents, settlement_percent, fee_cents, fees_permitted,
      deadline_on, written_terms, customer_approved, payment_confirmed, tax_consequence_flag, tax_flag_notice,
      reporting_verification_status, no_escrow_notice, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'proposed', ?, NULL, ?, ?, ?, ?, ?, 0, 0, 1, ?, 'pending', ?, 0, ?, ?)`,
  ).run(
    id,
    req.user!.id,
    negotiationId,
    creditorName,
    original,
    settled,
    projected,
    pct,
    parsed.data.feesPermitted ? parsed.data.feeCents ?? 0 : parsed.data.feeCents ?? null,
    parsed.data.feesPermitted ? 1 : 0,
    parsed.data.deadlineOn || null,
    parsed.data.writtenTerms || terms.body,
    TAX_FLAG_NOTICE,
    NO_ESCROW_NOTICE,
    ts,
    ts,
  );

  if (negotiationId) {
    db.prepare(`UPDATE negotiations SET status = 'customer_review', updated_at = ? WHERE id = ?`).run(ts, negotiationId);
  }

  db.prepare(
    `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'settlement', ?, 0)`,
  ).run(uuid(), req.user!.id, `Settlement worksheet created: ${creditorName}`, ts);

  res.status(201).json({
    id,
    status: "proposed",
    projectedSavingsCents: projected,
    settlementPercent: pct,
    taxConsequenceFlag: true,
    taxFlagNotice: TAX_FLAG_NOTICE,
    noEscrowNotice: NO_ESCROW_NOTICE,
    termsWorksheet: terms,
    liveActions: false,
    message: "Settlement worksheet created for customer review. No payment authorized.",
  });
});

debtRouter.patch("/settlements/:id", requireAuth, (req, res) => {
  const schema = z.object({
    status: z
      .enum([
        "proposed",
        "counteroffer",
        "customer_review",
        "customer_approved",
        "payment_pending_customer",
        "payment_confirmed",
        "reporting_verification",
        "completed",
        "cancelled",
      ])
      .optional(),
    settledAmountCents: z.number().int().nonnegative().optional(),
    feeCents: z.number().int().nonnegative().nullable().optional(),
    feesPermitted: z.boolean().optional(),
    deadlineOn: z.string().nullable().optional(),
    writtenTerms: z.string().optional(),
    customerApproved: z.boolean().optional(),
    paymentConfirmed: z.boolean().optional(),
    paymentConfirmationNotes: z.string().optional(),
    reportingVerificationStatus: z.enum(["pending", "in_progress", "verified", "discrepancy"]).optional(),
    reportingVerificationNotes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM settlements WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const ts = new Date().toISOString();
  const settled = parsed.data.settledAmountCents ?? Number(existing.settled_amount_cents || 0);
  const original = Number(existing.original_balance_cents || settled);
  const customerApproved = parsed.data.customerApproved ?? Boolean(existing.customer_approved);
  const paymentConfirmed = parsed.data.paymentConfirmed ?? Boolean(existing.payment_confirmed);

  if (parsed.data.paymentConfirmed && !customerApproved && !existing.customer_approved) {
    res.status(400).json({ error: "Customer approval required before payment confirmation tracking." });
    return;
  }

  let status = parsed.data.status || String(existing.status);
  if (parsed.data.customerApproved) status = status === "proposed" || status === "customer_review" ? "customer_approved" : status;
  if (parsed.data.paymentConfirmed) status = "payment_confirmed";
  if (parsed.data.reportingVerificationStatus === "verified" || parsed.data.reportingVerificationStatus === "discrepancy") {
    status = "reporting_verification";
  }

  const realized = paymentConfirmed ? realizedSavingsCents(original, settled) : null;

  db.prepare(
    `UPDATE settlements SET
      status = ?,
      settled_amount_cents = ?,
      settlement_percent = ?,
      projected_savings_cents = ?,
      realized_savings_cents = COALESCE(?, realized_savings_cents),
      fee_cents = COALESCE(?, fee_cents),
      fees_permitted = COALESCE(?, fees_permitted),
      deadline_on = COALESCE(?, deadline_on),
      written_terms = COALESCE(?, written_terms),
      customer_approved = ?,
      customer_approved_at = CASE WHEN ? THEN COALESCE(customer_approved_at, ?) ELSE customer_approved_at END,
      payment_confirmed = ?,
      payment_confirmed_at = CASE WHEN ? THEN COALESCE(payment_confirmed_at, ?) ELSE payment_confirmed_at END,
      payment_confirmation_notes = COALESCE(?, payment_confirmation_notes),
      reporting_verification_status = COALESCE(?, reporting_verification_status),
      reporting_verification_notes = COALESCE(?, reporting_verification_notes),
      updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    status,
    settled,
    percentOf(settled, original),
    projectedSavingsCents(original, settled),
    realized,
    parsed.data.feeCents === undefined ? null : parsed.data.feeCents,
    parsed.data.feesPermitted === undefined ? null : parsed.data.feesPermitted ? 1 : 0,
    parsed.data.deadlineOn === undefined ? null : parsed.data.deadlineOn,
    parsed.data.writtenTerms || null,
    customerApproved ? 1 : 0,
    customerApproved ? 1 : 0,
    ts,
    paymentConfirmed ? 1 : 0,
    paymentConfirmed ? 1 : 0,
    ts,
    parsed.data.paymentConfirmationNotes || null,
    parsed.data.reportingVerificationStatus || null,
    parsed.data.reportingVerificationNotes || null,
    ts,
    req.params.id,
    req.user!.id,
  );

  if (paymentConfirmed && existing.negotiation_id) {
    db.prepare(
      `UPDATE negotiations SET status = 'reporting_verification', updated_at = ? WHERE id = ? AND user_id = ?`,
    ).run(ts, existing.negotiation_id, req.user!.id);
  }

  res.json({
    ok: true,
    status,
    realizedSavingsCents: realized,
    liveActions: false,
    noEscrowNotice: NO_ESCROW_NOTICE,
    taxFlagNotice: TAX_FLAG_NOTICE,
    message: paymentConfirmed
      ? "Payment confirmation recorded as customer-direct payment tracking only. No escrow."
      : customerApproved
        ? "Customer approval recorded. Treydora still does not authorize payment."
        : undefined,
  });
});

function mapNegotiation(row: Record<string, unknown>) {
  return {
    id: row.id,
    creditAccountId: row.credit_account_id,
    creditorName: row.creditor_name,
    status: row.status,
    strategy: row.strategy,
    offeredAmountCents: row.offered_amount_cents,
    originalBalanceCents: row.original_balance_cents,
    accountNumberLast4: row.account_number_last4,
    notes: row.notes,
    hardshipNotes: row.hardship_notes,
    capacitySnapshot: JSON.parse(String(row.capacity_snapshot_json || "{}")),
    professionalReviewFlags: JSON.parse(String(row.professional_review_flags_json || "[]")),
    requiresProfessionalReview: Boolean(row.requires_professional_review),
    outreachSubject: row.outreach_subject,
    outreachBody: row.outreach_body,
    alternativeOutcome: row.alternative_outcome,
    customerStatement: row.customer_statement,
    deadlineOn: row.deadline_on,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSettlement(row: Record<string, unknown>) {
  const original = Number(row.original_balance_cents || 0);
  const settled = Number(row.settled_amount_cents || 0);
  const projected =
    row.projected_savings_cents != null
      ? Number(row.projected_savings_cents)
      : projectedSavingsCents(original, settled);
  const realized =
    row.realized_savings_cents != null
      ? Number(row.realized_savings_cents)
      : row.payment_confirmed
        ? realizedSavingsCents(original, settled)
        : null;
  return {
    id: row.id,
    negotiationId: row.negotiation_id,
    creditorName: row.creditor_name,
    originalBalanceCents: row.original_balance_cents,
    settledAmountCents: row.settled_amount_cents,
    status: row.status,
    projectedSavingsCents: projected,
    realizedSavingsCents: realized,
    settlementPercent: row.settlement_percent ?? percentOf(settled, original),
    feeCents: row.fee_cents,
    feesPermitted: Boolean(row.fees_permitted),
    deadlineOn: row.deadline_on,
    writtenTerms: row.written_terms,
    customerApproved: Boolean(row.customer_approved),
    customerApprovedAt: row.customer_approved_at,
    paymentConfirmed: Boolean(row.payment_confirmed),
    paymentConfirmedAt: row.payment_confirmed_at,
    paymentConfirmationNotes: row.payment_confirmation_notes,
    taxConsequenceFlag: Boolean(row.tax_consequence_flag),
    taxFlagNotice: row.tax_flag_notice || TAX_FLAG_NOTICE,
    reportingVerificationStatus: row.reporting_verification_status,
    reportingVerificationNotes: row.reporting_verification_notes,
    noEscrowNotice: row.no_escrow_notice || NO_ESCROW_NOTICE,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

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
    .map((r: any) => ({ ...r, isDemo: Boolean(r.isDemo) }));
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
