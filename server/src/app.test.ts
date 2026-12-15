import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { resetDbForTests, closeDb } from "./db/connection.js";
import { migrate } from "./db/migrate.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";

const tmpDb = path.join(os.tmpdir(), `treydora-test-${Date.now()}.sqlite`);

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

test("health endpoint reports non-live posture", async () => {
  const app = createApp();
  const res = await request(app).get("/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.paymentsLive, false);
  assert.equal(res.body.regulatedSubmissionsLive, false);
});

test("demo login and dashboard overview", async () => {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "demo@treydoracredit.local", password: "DemoPass123!" });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);

  const dash = await request(app)
    .get("/api/dashboard/overview")
    .set("Authorization", `Bearer ${login.body.token}`);
  assert.equal(dash.status, 200);
  assert.equal(dash.body.demonstration, true);
  assert.ok(Array.isArray(dash.body.scores));
  assert.equal(dash.body.scores.length, 3);
});

test("register rejects SSN-shaped onboarding abuse via dedicated check", async () => {
  const app = createApp();
  const register = await request(app)
    .post("/api/auth/register")
    .send({ email: `user${Date.now()}@example.com`, password: "Password123!", firstName: "Pat", lastName: "Lee" });
  assert.equal(register.status, 201);
  const token = register.body.token;

  const bad = await request(app)
    .post("/api/onboarding")
    .set("Authorization", `Bearer ${token}`)
    .send({
      firstName: "Pat",
      lastName: "Lee",
      state: "NY",
      jurisdictionCode: "NY",
      ssn: "123-45-6789",
    });
  assert.equal(bad.status, 400);
});

test("dispute create and status update stay non-live", async () => {
  const app = createApp();
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "demo@treydoracredit.local", password: "DemoPass123!" });
  const token = login.body.token;
  const created = await request(app)
    .post("/api/disputes")
    .set("Authorization", `Bearer ${token}`)
    .send({
      category: "inaccurate_balance",
      bureau: "experian",
      customerStatement: "My statement shows a different balance than the one on this report.",
      evidenceProvided: ["statement", "payment_confirmation"],
    });
  assert.equal(created.status, 201);

  const updated = await request(app)
    .patch(`/api/disputes/${created.body.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "submitted" });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.liveSubmission, false);
});

test("catalog separates technical readiness from commercial availability", async () => {
  migrate();
  const app = createApp();
  const res = await request(app).get("/api/catalog/services");
  assert.equal(res.status, 200);
  assert.ok(res.body.services.length >= 1);
  assert.ok(res.body.services.every((s: { commerciallyAvailable: boolean }) => s.commerciallyAvailable === false));
});
