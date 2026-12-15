import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { getDb } from "../db/connection.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { getMailAdapter } from "../adapters/mail.js";

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
});

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { email, password, firstName, lastName } = parsed.data;
  const db = getDb();
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email.toLowerCase());
  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }
  const id = uuid();
  const ts = new Date().toISOString();
  const verificationToken = uuid();
  const hash = await bcrypt.hash(password, 10);
  db.prepare(
    `INSERT INTO users (id, email, password_hash, role, email_verified, verification_token, created_at, updated_at)
     VALUES (?, ?, ?, 'customer', 0, ?, ?, ?)`,
  ).run(id, email.toLowerCase(), hash, verificationToken, ts, ts);
  db.prepare(
    `INSERT INTO profiles (user_id, first_name, last_name, goals_json, onboarding_completed, created_at, updated_at)
     VALUES (?, ?, ?, '[]', 0, ?, ?)`,
  ).run(id, firstName || null, lastName || null, ts, ts);

  await getMailAdapter().send({
    to: email,
    subject: "Verify your Treydora Credit Intelligence account",
    body: `Mock verification link token: ${verificationToken}`,
  });

  const token = signToken({ id, email: email.toLowerCase(), role: "customer" });
  res.status(201).json({
    token,
    user: { id, email: email.toLowerCase(), role: "customer", emailVerified: false },
    message: "Registered. Verification email queued via mock mail adapter.",
  });
});

authRouter.post("/login", async (req, res) => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid credentials payload" });
    return;
  }
  const user = getDb()
    .prepare(`SELECT id, email, password_hash, role, email_verified FROM users WHERE email = ?`)
    .get(parsed.data.email.toLowerCase()) as
    | { id: string; email: string; password_hash: string; role: "customer" | "admin" | "ops"; email_verified: number }
    | undefined;
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      emailVerified: Boolean(user.email_verified),
    },
  });
});

authRouter.post("/verify-email", (req, res) => {
  const token = String(req.body.token || "");
  if (!token) {
    res.status(400).json({ error: "token required" });
    return;
  }
  const db = getDb();
  const user = db
    .prepare(`SELECT id FROM users WHERE verification_token = ?`)
    .get(token) as { id: string } | undefined;
  if (!user) {
    res.status(400).json({ error: "Invalid verification token" });
    return;
  }
  db.prepare(
    `UPDATE users SET email_verified = 1, verification_token = NULL, updated_at = ? WHERE id = ?`,
  ).run(new Date().toISOString(), user.id);
  res.json({ ok: true });
});

authRouter.post("/forgot-password", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase();
  const db = getDb();
  const user = db.prepare(`SELECT id, email FROM users WHERE email = ?`).get(email) as
    | { id: string; email: string }
    | undefined;
  // Always return ok to avoid account enumeration
  if (user) {
    const resetToken = uuid();
    const expires = new Date(Date.now() + 1000 * 60 * 60).toISOString();
    db.prepare(
      `UPDATE users SET reset_token = ?, reset_token_expires = ?, updated_at = ? WHERE id = ?`,
    ).run(resetToken, expires, new Date().toISOString(), user.id);
    await getMailAdapter().send({
      to: user.email,
      subject: "Password reset — Treydora Credit Intelligence",
      body: `Mock reset token: ${resetToken}`,
    });
  }
  res.json({ ok: true, message: "If the account exists, a reset email was queued (mock)." });
});

authRouter.post("/reset-password", async (req, res) => {
  const schema = z.object({ token: z.string().min(1), password: z.string().min(8) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload" });
    return;
  }
  const db = getDb();
  const user = db
    .prepare(`SELECT id, reset_token_expires FROM users WHERE reset_token = ?`)
    .get(parsed.data.token) as { id: string; reset_token_expires: string } | undefined;
  if (!user || new Date(user.reset_token_expires).getTime() < Date.now()) {
    res.status(400).json({ error: "Invalid or expired reset token" });
    return;
  }
  const hash = await bcrypt.hash(parsed.data.password, 10);
  db.prepare(
    `UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL, updated_at = ? WHERE id = ?`,
  ).run(hash, new Date().toISOString(), user.id);
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  const db = getDb();
  const user = db
    .prepare(`SELECT id, email, role, email_verified FROM users WHERE id = ?`)
    .get(req.user!.id) as
    | { id: string; email: string; role: string; email_verified: number }
    | undefined;
  const profile = db.prepare(`SELECT * FROM profiles WHERE user_id = ?`).get(req.user!.id);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      emailVerified: Boolean(user.email_verified),
    },
    profile,
  });
});
