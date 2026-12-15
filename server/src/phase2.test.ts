import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
import { detectBureauFormat, heuristicAccountsFromText } from "./services/bureauFormats.js";
import { redactSensitive, checkAiRateLimit, resetAiRateLimits, validateAdvisorStructured } from "./services/aiSafety.js";
import { evaluateAdvanceFeeRules, canOfferPaidCheckout } from "./services/advanceFeeRules.js";
import { getAiAdapter } from "./adapters/ai.js";
import { getOcrAdapter } from "./adapters/ocr.js";
import { getMailAdapter } from "./adapters/mail.js";
import { getPaymentProcessorResearch } from "./adapters/payments.js";
import { physicalMailProviderResearch } from "./adapters/physicalMail.js";

const tmpDb = path.join(os.tmpdir(), `treydora-phase2-${Date.now()}.sqlite`);

async function loginDemo() {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "demo@treydoracredit.local", password: "DemoPass123!" });
  return { app, token: login.body.token as string };
}

test.before(() => {
  process.env.JWT_SECRET = "test-secret";
  process.env.DEMO_MODE = "true";
  process.env.LIVE_AI_SPEND = "false";
  process.env.LIVE_MAIL_SEND = "false";
  process.env.LIVE_PAYMENTS = "false";
  process.env.LIVE_OCR_SPEND = "false";
  resetDbForTests(tmpDb);
  seed();
  resetAiRateLimits();
});

test.after(() => {
  closeDb();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
});

test("bureau format detection and heuristics", () => {
  const det = detectBureauFormat("Equifax Credit Report\nAnnualCreditReport.com disclosure", "equifax-annual.pdf");
  assert.equal(det.bureau, "equifax");
  assert.ok(det.likelyAnnualCreditReport);
  assert.ok(det.confidence > 0.4);

  const accts = heuristicAccountsFromText("CAPITAL ONE\n$1,234.56\nABC Collections\nBalance 980.00");
  assert.ok(accts.length >= 1);
});

test("AI redaction, structured validation, and gated spend", async () => {
  const { text, redacted } = redactSensitive("My SSN is 123-45-6789 and card 4111-1111-1111-1111");
  assert.equal(redacted, true);
  assert.match(text, /REDACTED/);

  const ok = validateAdvisorStructured({
    insight: "Prioritize evidence",
    recommendations: [],
    disclaimer: "Not advice",
  });
  assert.equal(ok.ok, true);

  const advice = await getAiAdapter("openai").advise({
    context: "advisor",
    question: "Help with SSN 123-45-6789",
    userId: "rate-user-1",
    structured: true,
  });
  assert.equal(advice.liveSpend, false);
  assert.equal(advice.provider, "openai");
  assert.equal(advice.redacted, true);
});

test("OCR adapter stays non-live and accepts PDF buffer path", async () => {
  const adapter = getOcrAdapter("local");
  assert.equal(adapter.live, false);
  // Minimal PDF may fail parse → mock fallback still non-live
  const result = await adapter.extractCreditReport({
    filename: "experian-sample.pdf",
    mimeType: "application/pdf",
    bureauHint: "experian",
    buffer: Buffer.from("%PDF-1.4 minimal"),
  });
  assert.equal(result.liveOcr, false);
  assert.ok(result.accounts.length >= 1);
  assert.ok(result.disclaimer.length > 20);
});

test("Resend and physical mail research stay non-live", async () => {
  const resend = await getMailAdapter("resend").send({
    to: "a@example.com",
    subject: "Test",
    body: "Body",
  });
  assert.equal(resend.live, false);
  assert.equal(resend.provider, "resend");

  const research = physicalMailProviderResearch();
  assert.equal(research.liveMail, false);
  assert.ok(research.providers.some((p) => p.id === "lob"));
});

test("advance-fee rules block unsafe credit-repair charges", () => {
  const checks = evaluateAdvanceFeeRules({
    serviceDivision: "credit_repair",
    chargeBeforeServiceDelivery: true,
    jurisdictionCommerciallyApproved: false,
    livePaymentsEnabled: false,
  });
  assert.equal(canOfferPaidCheckout(checks), false);
  assert.ok(checks.some((c) => c.code === "advance_fee_credit_repair"));

  const research = getPaymentProcessorResearch();
  assert.equal(research.livePayments, false);
  assert.equal(research.stripeIsDefault, false);
  assert.ok(research.processors.some((p) => p.id === "authorize_net"));
});

test("dispute lifecycle includes authorization and awaiting_bureau without external submit", async () => {
  const { app, token } = await loginDemo();
  const life = await request(app).get("/api/disputes/lifecycle").set("Authorization", `Bearer ${token}`);
  assert.equal(life.status, 200);
  assert.ok(life.body.statuses.includes("customer_authorized"));
  assert.equal(life.body.liveExternalSubmit, false);

  const created = await request(app)
    .post("/api/disputes")
    .set("Authorization", `Bearer ${token}`)
    .send({
      creditAccountId: "acct-2",
      category: "not_mine",
      bureau: "experian",
      customerStatement: "This collection account is not mine and should be investigated.",
      evidenceProvided: ["government_id", "proof_of_address"],
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.liveSubmission, false);

  const auth = await request(app)
    .patch(`/api/disputes/${created.body.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "customer_authorized" });
  assert.equal(auth.status, 200);
  assert.equal(auth.body.externalSubmitAuthorized, false);

  const submitted = await request(app)
    .patch(`/api/disputes/${created.body.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "submitted" });
  assert.equal(submitted.status, 200);
  assert.equal(submitted.body.liveSubmission, false);
});

test("negotiation authorize-outreach is nonbinding and mock-mail only", async () => {
  const { app, token } = await loginDemo();
  const neg = await request(app)
    .post("/api/debt/negotiations")
    .set("Authorization", `Bearer ${token}`)
    .send({
      creditAccountId: "acct-1",
      strategy: "lump_sum",
      customerStatement: "Please consider a lump-sum resolution within my capacity.",
    });
  assert.equal(neg.status, 201);

  const blocked = await request(app)
    .post(`/api/debt/negotiations/${neg.body.id}/authorize-outreach`)
    .set("Authorization", `Bearer ${token}`)
    .send({ acknowledgeNonbinding: false, acknowledgeNotLiveMail: true });
  assert.equal(blocked.status, 400);

  const sent = await request(app)
    .post(`/api/debt/negotiations/${neg.body.id}/authorize-outreach`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      acknowledgeNonbinding: true,
      acknowledgeNotLiveMail: true,
      recipientEmail: "creditor@example.invalid",
    });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.liveMail, false);
  assert.equal(sent.body.acceptsBindingTerms, false);
  assert.equal(sent.body.authorizesPayments, false);
});

test("AI advise endpoint reports liveSpend false", async () => {
  resetAiRateLimits();
  const { app, token } = await loginDemo();
  const res = await request(app)
    .post("/api/ai/advise")
    .set("Authorization", `Bearer ${token}`)
    .send({ context: "advisor", question: "budget recovery", useCustomerContext: true });
  assert.equal(res.status, 200);
  assert.equal(res.body.liveSpend, false);
});

test("admin billing exposes processor research and advance-fee sample", async () => {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@treydoracredit.local", password: "AdminPass123!" });
  const billing = await request(app)
    .get("/api/admin/billing")
    .set("Authorization", `Bearer ${login.body.token}`);
  assert.equal(billing.status, 200);
  assert.equal(billing.body.livePayments, false);
  assert.ok(billing.body.processorResearch);
  assert.ok(billing.body.mailResearch);
  assert.equal(billing.body.processors[0].sample.live, false);
});

test("rate limit helper eventually blocks", () => {
  resetAiRateLimits();
  for (let i = 0; i < 30; i++) {
    assert.equal(checkAiRateLimit("burst-user", 30).allowed, true);
  }
  assert.equal(checkAiRateLimit("burst-user", 30).allowed, false);
});
