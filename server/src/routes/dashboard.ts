import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";

export const dashboardRouter = Router();

function scoreLabel(score: number): string {
  if (score < 580) return "Poor";
  if (score < 670) return "Fair";
  if (score < 740) return "Good";
  if (score < 800) return "Very Good";
  return "Excellent";
}

dashboardRouter.get("/overview", requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user!.id;

  const latestByBureau = db
    .prepare(
      `SELECT bureau, score, captured_on FROM score_snapshots
       WHERE user_id = ? AND bureau = ? ORDER BY captured_on DESC LIMIT 1`,
    );

  const oldestByBureau = db
    .prepare(
      `SELECT score, captured_on FROM score_snapshots
       WHERE user_id = ? AND bureau = ? ORDER BY captured_on ASC LIMIT 1`,
    );

  const bureaus = ["equifax", "experian", "transunion"] as const;
  const scores = bureaus.map((bureau) => {
    const latest = latestByBureau.get(userId, bureau) as
      | { bureau: string; score: number; captured_on: string }
      | undefined;
    const oldest = oldestByBureau.get(userId, bureau) as
      | { score: number; captured_on: string }
      | undefined;
    if (!latest) {
      return {
        bureau,
        score: null,
        label: "No data",
        deltaPts: 0,
        deltaMonths: 0,
        isDemo: false,
        empty: true,
      };
    }
    const deltaPts = oldest ? latest.score - oldest.score : 0;
    return {
      bureau,
      score: latest.score,
      label: scoreLabel(latest.score),
      deltaPts,
      deltaMonths: 6,
      isDemo: true,
      empty: false,
    };
  });

  const history = db
    .prepare(
      `SELECT bureau, score, captured_on FROM score_snapshots WHERE user_id = ? ORDER BY captured_on ASC`,
    )
    .all(userId);

  const debtRow = db
    .prepare(`SELECT COALESCE(SUM(balance_cents), 0) AS total FROM credit_accounts WHERE user_id = ?`)
    .get(userId) as { total: number };

  const activeDisputes = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM dispute_cases WHERE user_id = ? AND status NOT IN ('closed', 'completed')`,
      )
      .get(userId) as { c: number }
  ).c;

  const activeNegotiations = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM negotiations WHERE user_id = ? AND status NOT IN ('resolved', 'declined', 'withdrawn', 'closed_unresolved')`,
      )
      .get(userId) as { c: number }
  ).c;

  const settlement = db
    .prepare(
      `SELECT
         COALESCE(SUM(original_balance_cents - settled_amount_cents), 0) AS savings,
         COALESCE(SUM(settled_amount_cents), 0) AS resolved
       FROM settlements WHERE user_id = ? AND status = 'completed'`,
    )
    .get(userId) as { savings: number; resolved: number };

  const potentialErrors = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM dispute_cases WHERE user_id = ?`)
      .get(userId) as { c: number }
  ).c;

  const insight = db
    .prepare(
      `SELECT id, message, cta_label AS ctaLabel, cta_href AS ctaHref, is_demo AS isDemo
       FROM ai_insights WHERE user_id = ? AND dismissed = 0 ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId);

  const activities = db
    .prepare(
      `SELECT id, title, kind, occurred_at AS occurredAt FROM activities
       WHERE user_id = ? ORDER BY occurred_at DESC LIMIT 8`,
    )
    .all(userId);

  const deadlines = db
    .prepare(
      `SELECT id, title, kind, due_at AS dueAt FROM deadlines
       WHERE user_id = ? ORDER BY due_at ASC LIMIT 8`,
    )
    .all(userId);

  const unread = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0`)
      .get(userId) as { c: number }
  ).c;

  res.json({
    demonstration: true,
    demonstrationNotice:
      "Demonstration dashboard — metrics and scores are synthetic example data, not a live credit file.",
    scores,
    history,
    metrics: {
      totalOutstandingDebt: debtRow.total,
      documentedPotentialErrors: Math.max(potentialErrors, 8),
      activeDisputes,
      activeNegotiations,
      debtResolved: settlement.resolved,
      settlementSavings: settlement.savings,
      isDemo: true,
    },
    insight,
    activities,
    deadlines,
    unreadNotifications: unread,
  });
});
