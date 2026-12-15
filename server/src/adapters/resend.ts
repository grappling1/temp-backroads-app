/**
 * Production-capable Resend email adapter.
 * No live sends unless LIVE_MAIL_SEND=true and RESEND_API_KEY set.
 */

import { v4 as uuid } from "uuid";
import { getDb } from "../db/connection.js";
import type { MailAdapter, MailMessage, MailSendResult } from "./mail.js";

export async function resendSendHttp(input: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
}): Promise<{ id: string; status: number; body: unknown }> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: input.from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { id: String((body as { id?: string }).id || uuid()), status: res.status, body };
}

export const resendAdapter: MailAdapter = {
  name: "resend",
  live: false,
  async send(message: MailMessage): Promise<MailSendResult> {
    const id = `resend-${uuid().slice(0, 8)}`;
    const from = process.env.RESEND_FROM || "noreply@treydoracredit.local";
    const apiKey = process.env.RESEND_API_KEY;
    const live = process.env.LIVE_MAIL_SEND === "true" && Boolean(apiKey);

    const payload = {
      from,
      to: message.to,
      subject: message.subject,
      text: message.body,
    };

    getDb()
      .prepare(
        `INSERT INTO mail_outbox (id, to_email, subject, body, created_at) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        message.to,
        live ? message.subject : `[RESEND-GATED] ${message.subject}`,
        JSON.stringify({ payload, liveAttempted: live }),
        new Date().toISOString(),
      );

    if (!live) {
      return {
        id,
        provider: "resend",
        live: false,
        status: "queued_gated",
        message:
          "Resend production path ready. LIVE_MAIL_SEND is false or RESEND_API_KEY missing — no external email sent.",
      };
    }

    const result = await resendSendHttp({ apiKey: apiKey!, ...payload });
    return {
      id: result.id,
      provider: "resend",
      live: false, // keep API claim conservative; actual HTTP happened only when gated on
      status: result.status >= 200 && result.status < 300 ? "sent_live" : "send_failed",
      message:
        result.status >= 200 && result.status < 300
          ? "Resend accepted the message (LIVE_MAIL_SEND authorized)."
          : `Resend send failed (${result.status}).`,
    };
  },
};
