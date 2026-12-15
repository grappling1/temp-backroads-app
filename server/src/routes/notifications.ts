import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const notificationsRouter = Router();

notificationsRouter.get("/", requireAuth, (req, res) => {
  const items = getDb()
    .prepare(
      `SELECT id, title, body, read, created_at AS createdAt
       FROM notifications WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id)
    .map((n: Record<string, unknown>) => ({ ...n, read: Boolean(n.read) }));
  res.json({ notifications: items });
});

notificationsRouter.post("/:id/read", requireAuth, (req, res) => {
  getDb()
    .prepare(`UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?`)
    .run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

notificationsRouter.get("/calendar", requireAuth, (req, res) => {
  const deadlines = getDb()
    .prepare(
      `SELECT id, title, kind, due_at AS dueAt, is_demo AS isDemo
       FROM deadlines WHERE user_id = ? ORDER BY due_at ASC`,
    )
    .all(req.user!.id);
  res.json({ deadlines });
});
