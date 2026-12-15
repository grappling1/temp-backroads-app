import { v4 as uuid } from "uuid";
import { getDb } from "../db/connection.js";
import { resendAdapter } from "./resend.js";

export interface MailMessage {
  to: string;
  subject: string;
  body: string;
}

export interface MailSendResult {
  id: string;
  provider: string;
  live: false;
  status: string;
  message: string;
}

export interface MailAdapter {
  name: string;
  live: boolean;
  send(message: MailMessage): Promise<MailSendResult>;
}

export const mockMailAdapter: MailAdapter = {
  name: "mock",
  live: false,
  async send(message) {
    const id = uuid();
    getDb()
      .prepare(
        `INSERT INTO mail_outbox (id, to_email, subject, body, created_at) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, message.to, message.subject, message.body, new Date().toISOString());
    console.log(`[mock-mail] queued ${id} → ${message.to}: ${message.subject}`);
    return {
      id,
      provider: "mock",
      live: false,
      status: "queued_mock",
      message: "Queued to local mail_outbox. No external email provider was contacted.",
    };
  },
};

export function getMailAdapter(provider?: string): MailAdapter {
  if (process.env.LIVE_MAIL_SEND === "true") {
    console.warn("[mail] LIVE_MAIL_SEND=true — Resend will send only if RESEND_API_KEY is configured.");
  }
  const name = (provider || process.env.MAIL_ADAPTER || process.env.MAIL_PROVIDER || "resend").toLowerCase();
  if (name === "mock") return mockMailAdapter;
  if (name === "resend" || name === "resend-stub") return resendAdapter;
  return resendAdapter;
}
