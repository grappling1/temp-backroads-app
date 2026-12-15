import { v4 as uuid } from "uuid";
import { getDb } from "../db/connection.js";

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

/**
 * Resend adapter stub — Treydora email pattern.
 * LIVE_MAIL_SEND must stay false; no Resend API calls.
 */
export const resendStubAdapter: MailAdapter = {
  name: "resend-stub",
  live: false,
  async send(message) {
    const id = `resend-stub-${uuid().slice(0, 8)}`;
    getDb()
      .prepare(
        `INSERT INTO mail_outbox (id, to_email, subject, body, created_at) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, message.to, `[RESEND-STUB] ${message.subject}`, message.body, new Date().toISOString());
    return {
      id,
      provider: "resend-stub",
      live: false,
      status: "stub_not_configured",
      message:
        "Resend stub only. LIVE_MAIL_SEND disabled — no Resend API key used and no email delivered externally.",
    };
  },
};

export function getMailAdapter(provider?: string): MailAdapter {
  if (process.env.LIVE_MAIL_SEND === "true") {
    console.warn("[mail] LIVE_MAIL_SEND=true but live providers are not authorized — using stub/mock.");
  }
  const name = (provider || process.env.MAIL_ADAPTER || process.env.MAIL_PROVIDER || "mock").toLowerCase();
  if (name === "resend" || name === "resend-stub") return resendStubAdapter;
  return mockMailAdapter;
}
