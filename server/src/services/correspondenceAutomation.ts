/**
 * Autonomous correspondence job runner (in-process).
 * Schedules authorized dispute tracking, nonbinding negotiation follow-ups,
 * delivery monitoring, inbound processing hooks, and escalation drafts.
 * Never sends live mail or accepts binding terms.
 */

import { v4 as uuid } from "uuid";
import { getDb } from "../db/connection.js";

export type AutomationJobType =
  | "dispute_followup"
  | "negotiation_followup"
  | "delivery_monitor"
  | "inbound_process"
  | "deadline_reminder"
  | "settlement_verify"
  | "escalation_draft";

export function enqueueAutomationJob(input: {
  userId: string;
  jobType: AutomationJobType;
  relatedType?: string;
  relatedId?: string;
  runAt?: string;
  payload?: Record<string, unknown>;
}): string {
  const id = uuid();
  const ts = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO automation_jobs (
        id, user_id, job_type, related_type, related_id, status, run_at, payload_json, attempts, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, 0, ?, ?)`,
    )
    .run(
      id,
      input.userId,
      input.jobType,
      input.relatedType || null,
      input.relatedId || null,
      input.runAt || ts,
      JSON.stringify(input.payload || {}),
      ts,
      ts,
    );
  return id;
}

export function scheduleStandardCorrespondenceJobs(userId: string): string[] {
  const ids: string[] = [];
  const db = getDb();
  const disputes = db
    .prepare(
      `SELECT id FROM dispute_cases WHERE user_id = ? AND status IN ('customer_authorized','submitted','awaiting_bureau')`,
    )
    .all(userId) as Array<{ id: string }>;
  for (const d of disputes) {
    ids.push(
      enqueueAutomationJob({
        userId,
        jobType: "dispute_followup",
        relatedType: "dispute",
        relatedId: d.id,
        payload: { liveExternalSubmit: false },
      }),
    );
  }

  const negs = db
    .prepare(
      `SELECT id, requires_professional_review AS flagged, status FROM negotiations
       WHERE user_id = ? AND status IN ('outreach_drafted','awaiting_creditor','counteroffer_received','customer_review')`,
    )
    .all(userId) as Array<{ id: string; flagged: number; status: string }>;
  for (const n of negs) {
    ids.push(
      enqueueAutomationJob({
        userId,
        jobType: n.flagged ? "escalation_draft" : "negotiation_followup",
        relatedType: "negotiation",
        relatedId: n.id,
        payload: {
          nonbinding: true,
          requiresReview: Boolean(n.flagged),
          acceptsBindingTerms: false,
        },
      }),
    );
  }

  const mailed = db
    .prepare(
      `SELECT id FROM correspondence WHERE user_id = ? AND mail_tracking_number IS NOT NULL AND status = 'authorized_sent'`,
    )
    .all(userId) as Array<{ id: string }>;
  for (const c of mailed) {
    ids.push(
      enqueueAutomationJob({
        userId,
        jobType: "delivery_monitor",
        relatedType: "correspondence",
        relatedId: c.id,
        payload: { liveMail: false },
      }),
    );
  }

  const inbound = db
    .prepare(
      `SELECT id FROM correspondence WHERE user_id = ? AND direction = 'inbound' AND sender_verified = 0`,
    )
    .all(userId) as Array<{ id: string }>;
  for (const c of inbound) {
    ids.push(
      enqueueAutomationJob({
        userId,
        jobType: "inbound_process",
        relatedType: "correspondence",
        relatedId: c.id,
        payload: { requiresSenderVerification: true },
      }),
    );
  }

  return ids;
}

export function processDueAutomationJobs(limit = 25): {
  processed: number;
  results: Array<{ id: string; jobType: string; status: string; note: string }>;
} {
  const db = getDb();
  const now = new Date().toISOString();
  const due = db
    .prepare(
      `SELECT * FROM automation_jobs WHERE status = 'queued' AND run_at <= ? ORDER BY run_at ASC LIMIT ?`,
    )
    .all(now, limit) as Array<Record<string, unknown>>;

  const results: Array<{ id: string; jobType: string; status: string; note: string }> = [];
  for (const job of due) {
    const id = String(job.id);
    const jobType = String(job.job_type);
    let note = "Processed in-platform only.";
    if (jobType === "escalation_draft") {
      note = "Escalation draft flagged for professional review — no outreach sent.";
    } else if (jobType === "inbound_process") {
      note = "Inbound item queued for sender verification before action.";
    } else if (jobType === "delivery_monitor") {
      note = "Delivery monitor tick recorded (mock/gated tracking).";
    } else if (jobType === "dispute_followup") {
      note = "Dispute follow-up reminder recorded — no bureau submit.";
    } else if (jobType === "negotiation_followup") {
      note = "Nonbinding negotiation follow-up draft reminder — customer approval still required for binding terms.";
    }

    db.prepare(
      `UPDATE automation_jobs SET status = 'completed', attempts = attempts + 1, last_result_json = ?, updated_at = ? WHERE id = ?`,
    ).run(JSON.stringify({ note, liveMail: false, liveExternalSubmit: false }), now, id);
    results.push({ id, jobType, status: "completed", note });
  }
  return { processed: results.length, results };
}
