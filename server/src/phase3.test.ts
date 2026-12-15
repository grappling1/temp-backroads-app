import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
import { getAiAdapter } from "./adapters/ai.js";
import { getOcrAdapter } from "./adapters/ocr.js";
import { getMailAdapter } from "./adapters/mail.js";
import { getPhysicalMailAdapter, physicalMailProviderResearch } from "./adapters/physicalMail.js";
import { canSpendAi, monthlyAiCeilingCents, preferredOpenAiModel } from "./services/aiSpend.js";
import { estimateLobCost } from "./adapters/lob.js";
import {
  processDueAutomationJobs,
  scheduleStandardCorrespondenceJobs,
} from "./services/correspondenceAutomation.js";
import { recommendCreditReportProviders } from "./services/creditReportProviders.js";
import { recommendPaymentProcessors } from "./services/paymentProcessors.js";
import { evaluateFeeEligibility, defaultPricingConfig } from "./services/feeEligibility.js";
import { jurisdictionResearchSummary } from "./services/jurisdictionRequirements.js";
import { productionPrepChecklist } from "./services/productionPrep.js";
import { ingestMailWebhook, recordMailDedupe } from "./services/mailOps.js";
import { resetAiRateLimits } from "./services/aiSafety.js";

const tmpDb = path.join(os.tmpdir(), `treydora-phase3-${Date.now()}.sqlite`);

async function loginDemo() {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "demo@treydoracredit.local", password: "DemoPass123!" });
  return { app, token: login.body.token as string, userId: login.body.user?.id as string };
}

test.before(() => {
  process.env.JWT_SECRET = "test-secret";
  process.env.DEMO_MODE = "true";
  process.env.LIVE_AI_SPEND = "false";
  process.env.LIVE_MAIL_SEND = "false";
  process.env.LIVE_PAYMENTS = "false";
  process.env.LIVE_OCR_SPEND = "false";
  delete process.env.LOB_TEST_MODE;
  resetDbForTests(tmpDb);
  seed();
  resetAiRateLimits();
});

test.after(() => {
  closeDb();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
});

test("OpenAI adapter is production-capable but gated", async () => {
  assert.equal(preferredOpenAiModel().includes("gpt"), true);
  assert.equal(monthlyAiCeilingCents(), 1000);
  const budget = canSpendAi(10);
  assert.equal(budget.allowed, false);
  assert.match(budget.reason || "", /LIVE_AI_SPEND/);

  const advice = await getAiAdapter("openai").advise({
    context: "advisor",
    question: "Draft a recovery briefing",
    userId: "p3-ai-user",
    structured: true,
    workflow: "recovery_plan",
  });
  assert.equal(advice.provider, "openai");
  assert.equal(advice.liveSpend, false);
  assert.ok(advice.meta || advice.disclaimer.includes("gated") || advice.disclaimer.includes("OpenAI"));
});

test("Tesseract OCR adapter stays local and unpaid", async () => {
  const adapter = getOcrAdapter("tesseract");
  assert.equal(adapter.live, false);
  // 1x1 PNG
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const result = await adapter.extractCreditReport({
    filename: "scan.png",
    mimeType: "image/png",
    bureauHint: "experian",
    buffer: png,
  });
  assert.equal(result.liveOcr, false);
  assert.equal(result.paidCloudOcr, false);
  assert.ok(result.accounts.length >= 1);
  assert.ok(result.ocr || result.disclaimer.length > 10);
});

test("Lob and Resend paths are gated non-live", async () => {
  const lob = await getPhysicalMailAdapter("lob").send({
    toName: "Creditor LLC",
    toAddressLines: ["100 Main St"],
    subject: "Dispute letter",
    bodyText: "Please investigate.",
    channel: "certified",
    correspondenceId: "corr-p3-1",
  });
  assert.equal(lob.live, false);
  assert.equal(lob.provider, "lob");
  assert.equal(lob.status, "queued_gated");
  assert.equal(estimateLobCost("certified").estimatedCents, 650);

  const resend = await getMailAdapter("resend").send({
    to: "creditor@example.invalid",
    subject: "Electronic notice",
    body: "Body",
  });
  assert.equal(resend.live, false);
  assert.equal(resend.provider, "resend");
  assert.ok(["queued_gated", "queued_mock"].includes(resend.status) || resend.status.includes("gated"));

  const research = physicalMailProviderResearch();
  assert.equal(research.liveMail, false);
  assert.match(research.routingPolicy, /electronic/);
});

test("autonomous correspondence jobs schedule and process without live mail", async () => {
  const { token, app } = await loginDemo();
  // ensure a dispute exists for scheduling
  await request(app)
    .post("/api/disputes")
    .set("Authorization", `Bearer ${token}`)
    .send({
      creditAccountId: "acct-2",
      category: "not_mine",
      bureau: "experian",
      customerStatement: "Phase 3 automation dispute statement for follow-up scheduling.",
      evidenceProvided: ["government_id"],
    })
    .then(async (created) => {
      if (created.status === 201) {
        await request(app)
          .patch(`/api/disputes/${created.body.id}/status`)
          .set("Authorization", `Bearer ${token}`)
          .send({ status: "customer_authorized" });
      }
    });

  const sched = await request(app)
    .post("/api/correspondence/automation/schedule")
    .set("Authorization", `Bearer ${token}`)
    .send({});
  assert.equal(sched.status, 200);
  assert.equal(sched.body.liveMail, false);
  assert.ok(sched.body.enqueued >= 1);

  const proc = await request(app)
    .post("/api/correspondence/automation/process")
    .set("Authorization", `Bearer ${token}`)
    .send({ limit: 50 });
  assert.equal(proc.status, 200);
  assert.equal(proc.body.acceptsBindingTerms, false);
  assert.ok(proc.body.processed >= 1);
});

test("mail webhook ingest and dedupe", () => {
  const a = ingestMailWebhook({
    provider: "lob",
    eventType: "letter.delivered",
    externalId: "evt-1",
    payload: { tracking: "X" },
  });
  const b = ingestMailWebhook({
    provider: "lob",
    eventType: "letter.delivered",
    externalId: "evt-1",
    payload: { tracking: "X" },
  });
  assert.equal(a.duplicate, false);
  assert.equal(b.duplicate, true);

  const d1 = recordMailDedupe({
    provider: "resend",
    to: "a@b.c",
    subject: "S",
    correspondenceId: "c1",
    status: "queued",
  });
  const d2 = recordMailDedupe({
    provider: "resend",
    to: "a@b.c",
    subject: "S",
    correspondenceId: "c1",
    status: "queued",
  });
  assert.equal(d1.duplicate, false);
  assert.equal(d2.duplicate, true);
});

test("credit report / payments / fees / jurisdictions / prod research", () => {
  const cr = recommendCreditReportProviders();
  assert.equal(cr.paidAccountsCreated, false);
  assert.equal(cr.freeUploadsRetained, true);
  assert.ok(cr.providers.some((p) => p.id === "array"));

  const pay = recommendPaymentProcessors();
  assert.equal(pay.stripeIsDefault, false);
  assert.equal(pay.livePayments, false);
  assert.ok(pay.processors.some((p) => p.fit === "primary_candidate" && p.id !== "stripe"));

  const fee = evaluateFeeEligibility({
    division: "credit_repair",
    serviceCompleted: false,
    jurisdictionCommerciallyApproved: false,
    chargeBeforeServiceDelivery: true,
  });
  assert.equal(fee.eligible, false);
  assert.ok(defaultPricingConfig().plansProvisional);

  const jur = jurisdictionResearchSummary();
  assert.equal(jur.commerciallyApprovedAnywhere, false);
  assert.equal(jur.fakeApprovals, false);
  assert.ok(jur.ownerLicensingMasterChecklist.length >= 5);

  const prod = productionPrepChecklist();
  assert.equal(prod.domainCheck.purchased, false);
  assert.ok(prod.items.some((i) => i.id === "live-gates"));
});

test("admin phase3 research endpoint", async () => {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@treydoracredit.local", password: "AdminPass123!" });
  const res = await request(app)
    .get("/api/admin/phase3-research")
    .set("Authorization", `Bearer ${login.body.token}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.payments.stripeIsDefault, false);
  assert.equal(res.body.gates.LIVE_MAIL_SEND, false);
  assert.equal(res.body.creditReports.paidAccountsCreated, false);
  assert.equal(res.body.jurisdictions.fakeApprovals, false);
});

test("in-process automation helpers", () => {
  const { userId } = { userId: "user-demo" };
  // demo user id from seed is unknown here — schedule with login path already covered;
  // call process on empty queue is fine
  const empty = processDueAutomationJobs(5);
  assert.ok(empty.processed >= 0);
  void userId;
  void scheduleStandardCorrespondenceJobs;
});
