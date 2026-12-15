import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
import { evaluateProfessionalReviewFlags } from "./services/professionalReviewFlags.js";
import { suggestOfferFromCapacity, projectedSavingsCents } from "./services/settlementMath.js";
import { isNegotiationStrategy } from "./services/negotiationStrategies.js";

const tmpDb = path.join(os.tmpdir(), `treydora-neg-settle-${Date.now()}.sqlite`);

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
  resetDbForTests(tmpDb);
  seed();
});

test.after(() => {
  closeDb();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
});

test("professional review flags catch lawsuit and time-barred cues", () => {
  const flags = evaluateProfessionalReviewFlags({
    notes: "Collector mentioned a lawsuit and the debt may be time-barred",
    explicitFlags: ["garnishment"],
  });
  const ids = flags.map((f) => f.id);
  assert.ok(ids.includes("lawsuit"));
  assert.ok(ids.includes("time_barred"));
  assert.ok(ids.includes("garnishment"));
});

test("capacity suggestion stays within balance", () => {
  const suggestion = suggestOfferFromCapacity({
    balanceCents: 100000,
    monthlyIncomeCents: 500000,
    monthlyExpensesCents: 400000,
    strategy: "lump_sum",
  });
  assert.ok(suggestion.suggestedOfferCents <= 100000);
  assert.ok(suggestion.monthlySurplusCents === 100000);
  assert.equal(projectedSavingsCents(100000, 40000), 60000);
});

test("only known negotiation strategies accepted", () => {
  assert.equal(isNegotiationStrategy("lump_sum"), true);
  assert.equal(isNegotiationStrategy("invented_strategy"), false);
});

test("negotiation drafts proposal, never live, flags professional review", async () => {
  const { app, token } = await loginDemo();
  const created = await request(app)
    .post("/api/debt/negotiations")
    .set("Authorization", `Bearer ${token}`)
    .send({
      creditAccountId: "acct-3",
      strategy: "hardship",
      customerStatement: "I need hardship consideration based on reduced income.",
      hardshipNotes: "Income drop documented",
      explicitFlags: ["bankruptcy"],
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.liveActions, false);
  assert.equal(created.body.acceptsBindingTerms, undefined);
  assert.equal(created.body.requiresProfessionalReview, true);
  assert.equal(created.body.status, "referred_professional");
  assert.ok(created.body.outreachDraft.body.includes("DRAFT"));
  assert.match(String(created.body.boundaryNotice), /never independently accepts/i);

  const blocked = await request(app)
    .patch(`/api/debt/negotiations/${created.body.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "outreach_drafted" });
  assert.equal(blocked.status, 400);

  const cleared = await request(app)
    .patch(`/api/debt/negotiations/${created.body.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "proposal_ready", notes: "review cleared by counsel" });
  assert.equal(cleared.status, 200);
});

test("counteroffer and settlement center enforce customer-direct payment rules", async () => {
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
  assert.equal(neg.body.requiresProfessionalReview, false);

  const counter = await request(app)
    .post(`/api/debt/negotiations/${neg.body.id}/counteroffer`)
    .set("Authorization", `Bearer ${token}`)
    .send({ amountCents: 300000, notes: "Creditor counter" });
  assert.equal(counter.status, 201);
  assert.equal(counter.body.status, "counteroffer_received");

  const settlement = await request(app)
    .post("/api/debt/settlements")
    .set("Authorization", `Bearer ${token}`)
    .send({
      negotiationId: neg.body.id,
      settledAmountCents: 300000,
      feesPermitted: false,
      deadlineOn: "2026-02-01",
      writtenTerms: "Pay 3000 by deadline for account resolution tracking.",
    });
  assert.equal(settlement.status, 201);
  assert.equal(settlement.body.taxConsequenceFlag, true);
  assert.match(String(settlement.body.noEscrowNotice), /directly/i);

  const payBeforeApprove = await request(app)
    .patch(`/api/debt/settlements/${settlement.body.id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({ paymentConfirmed: true });
  assert.equal(payBeforeApprove.status, 400);

  const approve = await request(app)
    .patch(`/api/debt/settlements/${settlement.body.id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({ customerApproved: true });
  assert.equal(approve.status, 200);

  const pay = await request(app)
    .patch(`/api/debt/settlements/${settlement.body.id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      paymentConfirmed: true,
      paymentConfirmationNotes: "Paid creditor directly",
      reportingVerificationStatus: "verified",
    });
  assert.equal(pay.status, 200);
  assert.ok(pay.body.realizedSavingsCents >= 0);
  assert.equal(pay.body.liveActions, false);
});

test("pay-for-delete strategy drafts without guaranteeing deletion", async () => {
  const { app, token } = await loginDemo();
  const created = await request(app)
    .post("/api/debt/negotiations")
    .set("Authorization", `Bearer ${token}`)
    .send({
      creditAccountId: "acct-2",
      strategy: "pay_for_delete",
      customerStatement: "Exploring whether deletion upon payment is available.",
    });
  assert.equal(created.status, 201);
  assert.match(String(created.body.outreachDraft.body), /never guaranteed|not guaranteed|exploratory/i);
});
