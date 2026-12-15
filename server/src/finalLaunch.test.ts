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
import { getPhysicalMailAdapter } from "./adapters/physicalMail.js";
import { getArrayLaunchPrep } from "./services/arrayOnboarding.js";
import { recommendMerchantProcessors } from "./services/merchantProcessors.js";
import { launchEligibilitySummary } from "./services/launchEligibility.js";
import { lobTestModeStatus, simulateLobTestLetter } from "./services/lobTestMode.js";
import { preferredOpenAiModel, monthlyAiCeilingCents, canSpendAi } from "./services/aiSpend.js";
import { buildOpenAiMessages } from "./adapters/openai.js";
import { resetAiRateLimits } from "./services/aiSafety.js";

const tmpDb = path.join(os.tmpdir(), `treydora-final-launch-${Date.now()}.sqlite`);

test.before(() => {
  process.env.JWT_SECRET = "test-secret";
  process.env.DEMO_MODE = "true";
  process.env.LIVE_AI_SPEND = "false";
  process.env.LIVE_MAIL_SEND = "false";
  process.env.LIVE_PAYMENTS = "false";
  process.env.LOB_TEST_MODE = "true";
  delete process.env.AI_ADAPTER;
  resetDbForTests(tmpDb);
  seed();
  resetAiRateLimits();
});

test.after(() => {
  closeDb();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
});

test("Array upload-first launch prep does not create paid accounts", () => {
  const prep = getArrayLaunchPrep();
  assert.equal(prep.paidAccountCreated, false);
  assert.equal(prep.uploadFirstLaunchUnblocked, true);
  assert.equal(prep.preferred, true);
  assert.ok(prep.onboardingRequestDraft.ownerMustSend);
});

test("OpenAI synthetic E2E acceptance without paid calls", async () => {
  assert.equal(preferredOpenAiModel(), "gpt-4o-mini");
  assert.equal(monthlyAiCeilingCents(), 1000);
  assert.equal(canSpendAi(1).allowed, false);

  const built = buildOpenAiMessages({
    context: "advisor",
    question: "Synthetic acceptance: summarize recovery next steps for SSN 123-45-6789",
    workflow: "recovery_plan",
  });
  assert.ok(built.messages.length >= 2);
  assert.equal(built.redacted, true);

  const advice = await getAiAdapter("openai").advise({
    context: "advisor",
    question: "Synthetic E2E — budget recovery briefing",
    userId: "final-launch-e2e",
    structured: true,
    workflow: "recovery_plan",
  });
  assert.equal(advice.provider, "openai");
  assert.equal(advice.liveSpend, false);
  assert.match(advice.disclaimer, /gated|LIVE_AI_SPEND|OpenAI/i);
});

test("Lob test-mode simulates letter without live postage", async () => {
  assert.equal(lobTestModeStatus().livePostage, false);
  const sim = simulateLobTestLetter({
    correspondenceId: "corr-final-1",
    channel: "certified",
    subject: "Test mode dispute",
  });
  assert.equal(sim.livePostage, false);
  assert.equal(sim.certifiedConfigured, true);

  const lob = await getPhysicalMailAdapter("lob").send({
    toName: "Creditor",
    toAddressLines: ["1 Main"],
    subject: "Test",
    bodyText: "Body",
    channel: "physical",
    correspondenceId: "corr-final-2",
  });
  assert.equal(lob.live, false);
  assert.ok(lob.provider === "lob-test" || lob.status.includes("test") || lob.status === "queued_gated");
});

test("merchant processors prefer PaymentCloud/Clarity — not Stripe default", () => {
  const m = recommendMerchantProcessors();
  assert.equal(m.stripeIsDefault, false);
  assert.equal(m.braintreeIsDefault, false);
  assert.equal(m.authorizeNetIsDefault, false);
  assert.ok(m.processors.some((p) => p.id === "paymentcloud"));
  assert.ok(m.processors.some((p) => p.id === "clarity_merchant"));
  assert.equal(m.applicationPacket.doNotSubmitFromApp, true);
});

test("NY launch eligibility keeps services non-purchasable and letters non-billable", () => {
  const e = launchEligibilitySummary();
  assert.equal(e.ny.homeState, "NY");
  assert.equal(e.letterDraftsAreBillable, false);
  assert.equal(e.unverifiedServicesPurchasable, false);
  assert.equal(e.commerciallyApprovedAnywhere, false);
  assert.ok(e.counselDocsForReview.length >= 5);
});

test("admin phase3-research includes final-launch payloads", async () => {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@treydoracredit.local", password: "AdminPass123!" });
  const res = await request(app)
    .get("/api/admin/phase3-research")
    .set("Authorization", `Bearer ${login.body.token}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.arrayOnboarding.paidAccountCreated, false);
  assert.equal(res.body.openai.ownerApprovalRequiredForPaidCalls, true);
  assert.equal(res.body.payments.stripeIsDefault, false);
  assert.ok(res.body.launchEligibility);
  assert.ok(res.body.lobTest);
});
