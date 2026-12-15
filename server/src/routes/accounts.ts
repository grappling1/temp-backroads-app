import { Router } from "express";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const accountsRouter = Router();

accountsRouter.get("/", requireAuth, (req, res) => {
  const accounts = getDb()
    .prepare(
      `SELECT id, creditor_name AS creditorName, account_type AS accountType,
              account_status AS accountStatus, balance_cents AS balanceCents,
              opened_on AS openedOn, bureau, is_collection AS isCollection,
              is_demo AS isDemo
       FROM credit_accounts WHERE user_id = ? ORDER BY balance_cents DESC`,
    )
    .all(req.user!.id);
  res.json({ accounts });
});

accountsRouter.post("/", requireAuth, (req, res) => {
  const schema = z.object({
    creditorName: z.string().min(1),
    accountType: z.string().optional(),
    accountStatus: z.string().optional(),
    balanceCents: z.number().int().nonnegative().default(0),
    bureau: z.string().optional(),
    isCollection: z.boolean().optional(),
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
      `INSERT INTO credit_accounts (
        id, user_id, creditor_name, account_type, account_status, balance_cents,
        bureau, is_collection, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    )
    .run(
      id,
      req.user!.id,
      parsed.data.creditorName,
      parsed.data.accountType || null,
      parsed.data.accountStatus || "open",
      parsed.data.balanceCents,
      parsed.data.bureau || null,
      parsed.data.isCollection ? 1 : 0,
      ts,
      ts,
    );
  res.status(201).json({ id });
});
