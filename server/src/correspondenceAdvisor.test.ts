import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
import { analyzeIncomingCorrespondence } from "./services/incomingAnalysis.js";
import { getLetterTemplate, renderTemplate } from "./services/letterTemplates.js";
import { getPhysicalMailAdapter } from "./adapters/physicalMail.js";

const tmpDb = path.join(os.tmpdir(), `treydora-corr-advisor-${Date.now()}.sqlite`);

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
  delete process.env.AI_ADAPTER;
  delete process.env.AI_PROVIDER;
  delete process.env.LOB_TEST_MODE;
  resetDbForTests(tmpDb);
  seed();
});

test.after(() => {
  closeDb();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
});

test("letter templates render editable drafts", () => {
  const tpl = getLetterTemplate("dispute_general");
  assert.ok(tpl);
  const rendered = renderTemplate(tpl!, {
    customerName: "Demo Customer",
    creditor: "ABC Collections",
    last4: "4412",
    last4Phrase: " ending 4412",
    customerStatement: "Please investigate.",
  });
  assert.match(rendered.subject, /ABC Collections/);
  assert.match(rendered.body, /Demo Customer/);
  assert.match(rendered.body, /Please investigate/);
});

test("incoming analysis requires verification for uncertain sender", () => {
  const analysis = analyzeIncomingCorrespondence({
    subject: "Settlement offer — respond by 2026-01-15",
    body: "We offer to settle for payment in full of $2500 without prejudice. Respond by 2026-01-15.",
    senderName: "Collections Dept",
    knownCreditors: ["ABC Collections"],
  });
  assert.equal(analysis.letterType, "settlement_offer");
  assert.equal(analysis.settlementSignals.isSettlementOffer, true);
  assert.equal(analysis.untrusted, true);
  assert.ok(analysis.senderMatch.requiresVerification);
  assert.ok(analysis.nextActionDraft.length > 10);
});

test("physical mail mock works; lob is gated-ready; letterstream stays stub", async () => {
  const mock = await getPhysicalMailAdapter("mock").send({
    toName: "Creditor",
    toAddressLines: ["1 Main St"],
    subject: "Test",
    bodyText: "Body",
    channel: "certified",
    correspondenceId: "corr-test",
  });
  assert.equal(mock.live, false);
  assert.ok(mock.trackingNumber);

  const lob = await getPhysicalMailAdapter("lob").send({
    toName: "X",
    toAddressLines: [],
    subject: "Y",
    bodyText: "Z",
    channel: "physical",
    correspondenceId: "corr-test",
  });
  assert.equal(lob.status, "queued_gated");
  assert.equal(lob.live, false);
  assert.equal(lob.provider, "lob");

  const ls = await getPhysicalMailAdapter("letterstream").send({
    toName: "X",
    toAddressLines: [],
    subject: "Y",
    bodyText: "Z",
    channel: "physical",
    correspondenceId: "corr-test",
  });
  assert.equal(ls.status, "stub_not_configured");
});

test("correspondence draft, edit, pdf, authorize-send with version history", async () => {
  const { app, token } = await loginDemo();

  const templates = await request(app)
    .get("/api/correspondence/templates")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(templates.status, 200);
  assert.equal(templates.body.liveMail, false);
  assert.ok(templates.body.templates.length >= 3);

  const draft = await request(app)
    .post("/api/correspondence/draft")
    .set("Authorization", `Bearer ${token}`)
    .send({
      templateId: "debt_validation",
      creditorName: "ABC Collections",
      accountNumberLast4: "4412",
      customerStatement: "Please validate this debt in writing.",
      recipientEmail: "creditor@example.invalid",
      channel: "email",
    });
  assert.equal(draft.status, 201);
  assert.equal(draft.body.liveMail, false);
  assert.ok(draft.body.body.includes("validate"));

  const edited = await request(app)
    .patch(`/api/correspondence/${draft.body.id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({ body: draft.body.body + "\n\nCustomer edit note.", changeNote: "Customer edit" });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.version, 2);

  const pdf = await request(app)
    .post(`/api/correspondence/${draft.body.id}/pdf`)
    .set("Authorization", `Bearer ${token}`)
    .send({});
  assert.equal(pdf.status, 200);
  assert.match(String(pdf.body.notice), /Mock PDF/i);

  const blocked = await request(app)
    .post(`/api/correspondence/${draft.body.id}/authorize-send`)
    .set("Authorization", `Bearer ${token}`)
    .send({ channel: "email", mailProvider: "mock", acknowledgeNotLive: false });
  assert.equal(blocked.status, 400);

  const sent = await request(app)
    .post(`/api/correspondence/${draft.body.id}/authorize-send`)
    .set("Authorization", `Bearer ${token}`)
    .send({ channel: "email", mailProvider: "mock", acknowledgeNotLive: true });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.liveMail, false);
  assert.equal(sent.body.status, "authorized_sent");
  assert.ok(sent.body.authorizedSendVersion >= 3);

  const detail = await request(app)
    .get(`/api/correspondence/${draft.body.id}`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.versions.length >= 3);
  assert.ok(detail.body.versions.some((v: { authorizedSend: boolean }) => v.authorizedSend));
  assert.ok(detail.body.timeline.some((e: { eventType: string }) => e.eventType === "authorized_send"));
});

test("incoming correspondence analysis and sender verification", async () => {
  const { app, token } = await loginDemo();
  const incoming = await request(app)
    .post("/api/correspondence/incoming")
    .set("Authorization", `Bearer ${token}`)
    .send({
      subject: "Counter-offer on your account",
      body: "This is a counter offer. We reject your prior proposal and offer to settle for $1,800 by 01/20/2026.",
      senderName: "Unknown Agency LLC",
    });
  assert.equal(incoming.status, 201);
  assert.equal(incoming.body.untrusted, true);
  assert.equal(incoming.body.requiresSenderVerification, true);
  assert.ok(["counteroffer", "settlement_offer", "rejection"].includes(incoming.body.analysis.letterType));

  const verified = await request(app)
    .patch(`/api/correspondence/${incoming.body.id}/verify-sender`)
    .set("Authorization", `Bearer ${token}`)
    .send({ verified: true, note: "Customer verified" });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.senderVerified, true);
});

test("AI advisor with context, usage tracking, convert recommendation", async () => {
  const { app, token } = await loginDemo();

  const playbook = await request(app)
    .get("/api/ai/manual-playbook")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(playbook.status, 200);
  assert.ok(playbook.body.recommendations.length >= 1);
  assert.match(String(playbook.body.disclaimer), /LIVE_AI_SPEND|not legal/i);

  const advise = await request(app)
    .post("/api/ai/advise")
    .set("Authorization", `Bearer ${token}`)
    .send({ context: "advisor", question: "Help with budget recovery", useCustomerContext: true });
  assert.equal(advise.status, 200);
  assert.equal(advise.body.provider, "openai");
  assert.equal(advise.body.liveSpend, false);
  assert.ok(advise.body.id);
  assert.ok(advise.body.context.accountCount >= 1);

  const convert = await request(app)
    .post("/api/ai/convert-recommendation")
    .set("Authorization", `Bearer ${token}`)
    .send({
      usageId: advise.body.id,
      recommendationId: "recovery-plan",
      workflow: "recovery_plan_update",
      href: "/app/recovery-plan",
      title: "Update recovery plan milestones",
    });
  assert.equal(convert.status, 201);
  assert.equal(convert.body.conversion.status, "approved_for_workflow");

  const usage = await request(app).get("/api/ai/usage").set("Authorization", `Bearer ${token}`);
  assert.equal(usage.status, 200);
  assert.ok(usage.body.usage.some((u: { id: string }) => u.id === advise.body.id));
});

test("recovery plan income/budget/debt/milestones without bank connectivity", async () => {
  const { app, token } = await loginDemo();
  const plan = await request(app).get("/api/recovery/plan").set("Authorization", `Bearer ${token}`);
  assert.equal(plan.status, 200);
  assert.equal(plan.body.plan.bankConnectivityRequired, false);
  assert.ok(plan.body.plan.budget.monthlyIncomeCents >= 0);
  assert.ok(Array.isArray(plan.body.plan.debtPrioritization));
  assert.ok(Array.isArray(plan.body.plan.milestones));
  assert.ok(plan.body.plan.projectedProgress.months >= 1);

  const milestones = (plan.body.plan.milestones as Array<Record<string, unknown>>).map((m, i) =>
    i === 0 ? { ...m, status: "done" } : m,
  );
  const updated = await request(app)
    .put("/api/recovery/plan")
    .set("Authorization", `Bearer ${token}`)
    .send({
      milestones,
      actualProgress: { ...plan.body.plan.actualProgress, milestonesCompleted: 1 },
    });
  assert.equal(updated.status, 200);

  const again = await request(app).get("/api/recovery/plan").set("Authorization", `Bearer ${token}`);
  assert.equal(again.body.plan.actualProgress.milestonesCompleted, 1);
  assert.equal(again.body.plan.milestones[0].status, "done");
});
