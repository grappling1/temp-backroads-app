import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
import { findDuplicateCandidates } from "./services/duplicateMatcher.js";
import { detectCrossBureauInconsistencies } from "./services/crossBureau.js";
import { isLegitimateCategory } from "./services/disputeCategories.js";
import { sanitizeMetro2Fields } from "./services/metro2Fields.js";

const tmpDb = path.join(os.tmpdir(), `treydora-credit-dispute-${Date.now()}.sqlite`);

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

test("duplicate matcher preserves candidate scoring", () => {
  const candidates = findDuplicateCandidates([
    { id: "a", creditorName: "Capital One", accountNumberLast4: "4412", balanceCents: 1000, openedOn: "2019-06-01" },
    { id: "b", creditorName: "CAPITAL ONE NA", accountNumberLast4: "4412", balanceCents: 1100, openedOn: "2019-06-01" },
  ]);
  assert.ok(candidates.length >= 1);
  assert.equal(candidates[0].leftId, "a");
});

test("cross-bureau flags do not invent errors for single rows", () => {
  const flags = detectCrossBureauInconsistencies([
    {
      id: "1",
      creditorName: "Chase",
      bureau: "experian",
      balanceCents: 100,
      accountStatus: "open",
      accountNumberLast4: "1",
    },
  ]);
  assert.equal(flags.length, 0);
});

test("only legitimate dispute categories accepted", () => {
  assert.equal(isLegitimateCategory("not_mine"), true);
  assert.equal(isLegitimateCategory("invented_identity_theft"), false);
});

test("report upload requires AnnualCreditReport notice ack", async () => {
  const { app, token } = await loginDemo();
  const res = await request(app)
    .post("/api/reports/upload")
    .set("Authorization", `Bearer ${token}`)
    .field("bureau", "experian")
    .field("annualCreditReportNoticeAck", "false")
    .attach("file", Buffer.from("%PDF-1.4 mock"), "experian-report.pdf");
  assert.equal(res.status, 400);
  assert.match(String(res.body.error), /AnnualCreditReport/i);
});

test("report upload extracts with confidence and source pages", async () => {
  const { app, token } = await loginDemo();
  const res = await request(app)
    .post("/api/reports/upload")
    .set("Authorization", `Bearer ${token}`)
    .field("bureau", "experian")
    .field("annualCreditReportNoticeAck", "true")
    .attach("file", Buffer.from("%PDF-1.4 mock"), "experian-report.pdf");
  assert.equal(res.status, 201);
  assert.match(String(res.body.extraction.provider), /ocr|pdf/i);
  assert.equal(res.body.extraction.liveOcr, false);
  assert.ok(res.body.extraction.accounts[0].confidence > 0);
  assert.ok(res.body.extraction.accounts[0].sourcePage >= 1);

  const detail = await request(app)
    .get(`/api/reports/${res.body.id}`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.items.length > 0);

  const itemId = detail.body.items[0].id;
  await request(app)
    .patch(`/api/reports/${res.body.id}/corrections`)
    .set("Authorization", `Bearer ${token}`)
    .send({ itemCorrections: [{ itemId, correctedValue: "Corrected Value" }] });

  const confirm = await request(app)
    .post(`/api/reports/${res.body.id}/confirm`)
    .set("Authorization", `Bearer ${token}`)
    .send({});
  assert.equal(confirm.status, 200);
  assert.equal(confirm.body.status, "confirmed");
});

test("dispute engine drafts letter, blocks duplicates, enforces package caps", async () => {
  const { app, token } = await loginDemo();
  const pkg = await request(app)
    .post("/api/disputes/packages")
    .set("Authorization", `Bearer ${token}`)
    .send({ allowance: "standard" });
  assert.equal(pkg.status, 201);
  assert.equal(pkg.body.capacity, 3);

  const created = await request(app)
    .post("/api/disputes")
    .set("Authorization", `Bearer ${token}`)
    .send({
      category: "duplicate_account",
      bureau: "experian",
      creditAccountId: "acct-1",
      packageId: pkg.body.id,
      customerStatement: "This account appears twice on my file and I request investigation of the duplicate reporting.",
      evidenceProvided: ["credit_report_pages"],
    });
  assert.equal(created.status, 201);
  assert.ok(created.body.letterDraft.body.includes("DRAFT") || created.body.letterDraft.body.includes("draft") || created.body.letterDraft.body.length > 40);
  assert.equal(created.body.liveSubmission, false);

  const dup = await request(app)
    .post("/api/disputes")
    .set("Authorization", `Bearer ${token}`)
    .send({
      category: "duplicate_account",
      bureau: "experian",
      creditAccountId: "acct-1",
      packageId: pkg.body.id,
      customerStatement: "Duplicate attempt should be blocked by fingerprint.",
      evidenceProvided: ["credit_report_pages"],
    });
  assert.equal(dup.status, 409);

  const bad = await request(app)
    .post("/api/disputes")
    .set("Authorization", `Bearer ${token}`)
    .send({
      category: "fabricated_identity_theft",
      bureau: "experian",
      customerStatement: "Invented category should fail.",
    });
  assert.equal(bad.status, 400);
});

test("debt validation drafts notice without false obligations or live mail", async () => {
  const { app, token } = await loginDemo();
  const res = await request(app)
    .post("/api/debt/validations")
    .set("Authorization", `Bearer ${token}`)
    .send({ creditAccountId: "acct-3" });
  assert.equal(res.status, 201);
  assert.equal(res.body.liveMail, false);
  assert.match(String(res.body.disclaimer), /false legal obligation/i);
  assert.match(String(res.body.notice.body), /validation/i);
});

test("metro2 sanitizer keeps only catalog keys", () => {
  const cleaned = sanitizeMetro2Fields({
    currentBalanceCents: 12000,
    inventHack: "nope",
    accountStatusCode: "open",
  });
  assert.equal(cleaned.currentBalanceCents, "12000");
  assert.equal(cleaned.accountStatusCode, "open");
  assert.equal((cleaned as Record<string, string>).inventHack, undefined);
});

test("dispute evidence file links and metro2 update work", async () => {
  const { app, token } = await loginDemo();
  // Use seeded draft case disp-3 (late_payment / acct-2 / transunion) to avoid fingerprint 409
  const caseId = "disp-3";

  const evidence = await request(app)
    .post(`/api/disputes/${caseId}/evidence`)
    .set("Authorization", `Bearer ${token}`)
    .field("evidenceLabel", "payment_confirmation")
    .attach("file", Buffer.from("proof of payment"), "payment-proof.pdf");
  assert.equal(evidence.status, 201);
  assert.ok(evidence.body.evidenceProvided.includes("payment_confirmation"));

  const metro = await request(app)
    .patch(`/api/disputes/${caseId}`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      metro2Fields: {
        paymentRating: "0",
        currentBalanceCents: "0",
        bogus: "drop-me",
      },
    });
  assert.equal(metro.status, 200);
  assert.equal(metro.body.metro2Updated, true);

  const detail = await request(app)
    .get(`/api/disputes/${caseId}`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.case.metro2Fields.paymentRating, "0");
  assert.equal(detail.body.case.metro2Fields.bogus, undefined);
  assert.ok(detail.body.case.evidenceFiles.length >= 1);

  const ready = await request(app)
    .patch(`/api/disputes/${caseId}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "ready" });
  // bank_record still missing from late_payment category
  assert.equal(ready.status, 400);
  assert.ok(ready.body.missingEvidence.includes("bank_record"));

  const replace = await request(app)
    .post(`/api/disputes/${caseId}/evidence`)
    .set("Authorization", `Bearer ${token}`)
    .field("evidenceLabel", "payment_confirmation")
    .attach("file", Buffer.from("replacement proof"), "payment-proof-v2.pdf");
  assert.equal(replace.status, 201);
  assert.ok(replace.body.replacedPriorLinks >= 1);

  const afterReplace = await request(app)
    .get(`/api/disputes/${caseId}`)
    .set("Authorization", `Bearer ${token}`);
  const paymentFiles = afterReplace.body.case.evidenceFiles.filter(
    (f: { evidenceLabel: string }) => f.evidenceLabel === "payment_confirmation",
  );
  assert.equal(paymentFiles.length, 1);
  assert.equal(paymentFiles[0].originalFilename, "payment-proof-v2.pdf");
});

test("account patch records history event", async () => {
  const { app, token } = await loginDemo();
  const patch = await request(app)
    .patch("/api/accounts/acct-1")
    .set("Authorization", `Bearer ${token}`)
    .send({ balanceCents: 210000, notes: "Adjusted after statement review" });
  assert.equal(patch.status, 200);

  const detail = await request(app)
    .get("/api/accounts/acct-1")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(detail.body.account.balanceCents, 210000);
  assert.ok(detail.body.history.some((h: { eventType: string }) => h.eventType === "updated"));
});

test("account duplicate merge preserves source snapshots", async () => {
  const { app, token } = await loginDemo();
  const dups = await request(app)
    .get("/api/accounts/tools/duplicates")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(dups.status, 200);
  assert.ok(dups.body.candidates.length >= 1);

  const pair = dups.body.candidates[0];
  const merged = await request(app)
    .post("/api/accounts/tools/merge-duplicates")
    .set("Authorization", `Bearer ${token}`)
    .send({ keepId: pair.leftId, mergeId: pair.rightId });
  assert.equal(merged.status, 200);
  assert.equal(merged.body.sourcePreserved, true);

  const detail = await request(app)
    .get(`/api/accounts/${pair.leftId}`)
    .set("Authorization", `Bearer ${token}`);
  assert.ok(detail.body.sources.some((s: { sourceKind: string }) => s.sourceKind === "pre_merge_preserve"));
});
