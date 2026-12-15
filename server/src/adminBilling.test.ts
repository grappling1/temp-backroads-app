import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
import { getPaymentsAdapter } from "./adapters/payments.js";
import { roleHasPermission } from "./services/rbac.js";
import { US_JURISDICTIONS } from "./data/usJurisdictions.js";

const tmpDb = path.join(os.tmpdir(), `treydora-admin-billing-${Date.now()}.sqlite`);

async function login(email: string, password: string) {
  const app = createApp();
  const login = await request(app).post("/api/auth/login").send({ email, password });
  return { app, token: login.body.token as string, role: login.body.user?.role as string };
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

test("RBAC matrix separates admin billing/settings from ops queues", () => {
  assert.equal(roleHasPermission("admin", "admin.billing"), true);
  assert.equal(roleHasPermission("ops", "admin.billing"), false);
  assert.equal(roleHasPermission("ops", "admin.queues"), true);
  assert.equal(roleHasPermission("ops", "admin.settings"), false);
  assert.equal(roleHasPermission("customer", "admin.overview"), false);
});

test("abstract payment processor never goes live", async () => {
  const mock = await getPaymentsAdapter("mock").createCheckoutSession({ userId: "u", planId: "foundation" });
  assert.equal(mock.live, false);
  assert.equal(mock.checkoutUrl, null);
  assert.match(mock.message, /no Stripe/i);

  const stripe = await getPaymentsAdapter("stripe_stub").createCheckoutSession({ userId: "u", planId: "foundation" });
  assert.equal(stripe.provider, "stripe_stub");
  assert.equal(stripe.live, false);
  assert.equal(stripe.status, "stub_not_configured");
});

test("nationwide jurisdictions seed without commercial approval", async () => {
  assert.ok(US_JURISDICTIONS.length >= 51);
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const res = await request(app).get("/api/admin/jurisdictions").set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.ok(res.body.nationwideCoverageCount >= 51);
  assert.equal(res.body.commerciallyApprovedCount, 0);
  assert.ok(res.body.jurisdictions.every((j: { commerciallyApproved: boolean }) => j.commerciallyApproved === false));
  assert.match(String(res.body.notice), /verified authority/i);
});

test("admin overview is exception-based and customer cannot access", async () => {
  const admin = await login("admin@treydoracredit.local", "AdminPass123!");
  const overview = await request(admin.app)
    .get("/api/admin/overview")
    .set("Authorization", `Bearer ${admin.token}`);
  assert.equal(overview.status, 200);
  assert.ok(overview.body.exceptions);
  assert.equal(overview.body.paymentsLive, false);
  assert.ok(overview.body.business.customers >= 1);

  const demo = await login("demo@treydoracredit.local", "DemoPass123!");
  const denied = await request(demo.app)
    .get("/api/admin/overview")
    .set("Authorization", `Bearer ${demo.token}`);
  assert.equal(denied.status, 403);
});

test("creditor directory has verified names only — no fabricated contacts", async () => {
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const res = await request(app).get("/api/admin/creditors").set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.ok(res.body.creditors.length >= 1);
  for (const c of res.body.creditors) {
    assert.ok(c.displayName);
    assert.deepEqual(c.verifiedFields.sort(), ["display_name", "normalized_name", "source"].sort());
    assert.equal(c.phone, null);
    assert.equal(c.email, null);
    assert.equal(c.mailingAddress, null);
    assert.equal(c.website, null);
    assert.equal(c.contactVerificationStatus, "unverified");
  }
});

test("compliance calendar does not fabricate legal deadlines", async () => {
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const res = await request(app).get("/api/admin/calendar").set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.match(String(res.body.notice), /No fabricated legal deadlines/i);
  for (const item of res.body.items) {
    assert.equal(item.fabricated, false);
    assert.equal(item.isLegalDeadline, false);
  }
});

test("provisional catalog and billing stay non-commercial / non-live", async () => {
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const catalog = await request(app).get("/api/admin/catalog").set("Authorization", `Bearer ${token}`);
  assert.equal(catalog.status, 200);
  assert.ok(catalog.body.services.every((s: { commerciallyAvailable: boolean }) => s.commerciallyAvailable === false));
  assert.ok(catalog.body.plans.every((p: { commerciallyOffered: boolean }) => p.commerciallyOffered === false));

  const billing = await request(app).get("/api/admin/billing").set("Authorization", `Bearer ${token}`);
  assert.equal(billing.status, 200);
  assert.equal(billing.body.livePayments, false);
  assert.ok(billing.body.processors.every((p: { live: boolean }) => p.live === false));
});

test("agreements support drafts and authorization records without live execution", async () => {
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const created = await request(app)
    .post("/api/admin/agreements")
    .set("Authorization", `Bearer ${token}`)
    .send({
      kind: "terms_of_service",
      title: "Test ToS draft",
      body: "DRAFT ONLY for testing.",
      jurisdictionCode: "CA",
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, "draft");

  const auth = await request(app)
    .post(`/api/admin/agreements/${created.body.id}/authorize-record`)
    .set("Authorization", `Bearer ${token}`)
    .send({ action: "authorization_recorded", note: "mock record" });
  assert.equal(auth.status, 200);
  assert.equal(auth.body.record.liveExecution, false);

  const detail = await request(app)
    .get(`/api/admin/agreements/${created.body.id}`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.authorizations.length >= 2);

  const audit = await request(app).get("/api/admin/audit").set("Authorization", `Bearer ${token}`);
  assert.equal(audit.status, 200);
  assert.ok(audit.body.audit.some((a: { action: string }) => a.action.startsWith("agreements.")));
});

test("commercially approving jurisdiction without verified authority is blocked", async () => {
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const blocked = await request(app)
    .patch("/api/admin/jurisdictions/NY")
    .set("Authorization", `Bearer ${token}`)
    .send({ commerciallyApproved: true, authorityStatus: "foundation_unverified" });
  assert.equal(blocked.status, 400);
});

test("queues and AI usage endpoints surface ops data", async () => {
  const { app, token } = await login("admin@treydoracredit.local", "AdminPass123!");
  const queues = await request(app).get("/api/admin/queues").set("Authorization", `Bearer ${token}`);
  assert.equal(queues.status, 200);
  assert.ok(Array.isArray(queues.body.correspondence));
  assert.ok(Array.isArray(queues.body.professionalReview));

  const ai = await request(app).get("/api/admin/ai-usage").set("Authorization", `Bearer ${token}`);
  assert.equal(ai.status, 200);
  assert.equal(ai.body.liveBilling, false);
  assert.ok(typeof ai.body.estimatedMockCostCents === "number");
});
