/**
 * Mail ops helpers: webhook ingest, dedupe, failure recovery markers.
 * Never triggers live postage.
 */

import { v4 as uuid } from "uuid";
import { createHash } from "node:crypto";
import { getDb } from "../db/connection.js";

export function mailDedupeKey(parts: {
  provider: string;
  to: string;
  subject: string;
  correspondenceId?: string | null;
}): string {
  const raw = `${parts.provider}|${parts.correspondenceId || ""}|${parts.to}|${parts.subject}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 40);
}

export function recordMailDedupe(input: {
  provider: string;
  to: string;
  subject: string;
  correspondenceId?: string | null;
  status: string;
}): { id: string; duplicate: boolean; dedupeKey: string } {
  const dedupeKey = mailDedupeKey(input);
  const db = getDb();
  const existing = db.prepare(`SELECT id FROM mail_send_dedupe WHERE dedupe_key = ?`).get(dedupeKey) as
    | { id: string }
    | undefined;
  if (existing) {
    return { id: existing.id, duplicate: true, dedupeKey };
  }
  const id = uuid();
  db.prepare(
    `INSERT INTO mail_send_dedupe (id, dedupe_key, correspondence_id, provider, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, dedupeKey, input.correspondenceId || null, input.provider, input.status, new Date().toISOString());
  return { id, duplicate: false, dedupeKey };
}

export function ingestMailWebhook(input: {
  provider: string;
  eventType: string;
  externalId?: string | null;
  payload: Record<string, unknown>;
}): { id: string; duplicate: boolean } {
  const dedupeKey = `${input.provider}:${input.eventType}:${input.externalId || JSON.stringify(input.payload).slice(0, 120)}`;
  const db = getDb();
  const existing = db.prepare(`SELECT id FROM mail_webhook_events WHERE dedupe_key = ?`).get(dedupeKey) as
    | { id: string }
    | undefined;
  if (existing) return { id: existing.id, duplicate: true };
  const id = uuid();
  db.prepare(
    `INSERT INTO mail_webhook_events (id, provider, event_type, external_id, dedupe_key, payload_json, processed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(
    id,
    input.provider,
    input.eventType,
    input.externalId || null,
    dedupeKey,
    JSON.stringify(input.payload),
    new Date().toISOString(),
  );
  return { id, duplicate: false };
}

export function markWebhookProcessed(id: string): void {
  getDb().prepare(`UPDATE mail_webhook_events SET processed = 1 WHERE id = ?`).run(id);
}

export function queueMailFailureRecovery(correspondenceId: string, reason: string): string {
  const id = uuid();
  getDb()
    .prepare(
      `INSERT INTO automation_jobs (
        id, user_id, job_type, related_type, related_id, status, run_at, payload_json, attempts, created_at, updated_at
      ) VALUES (?, 'system', 'delivery_monitor', 'correspondence', ?, 'queued', ?, ?, 0, ?, ?)`,
    )
    .run(
      id,
      correspondenceId,
      new Date().toISOString(),
      JSON.stringify({ failureRecovery: true, reason, liveMail: false }),
      new Date().toISOString(),
      new Date().toISOString(),
    );
  return id;
}
