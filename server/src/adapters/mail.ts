import { v4 as uuid } from "uuid";
import { getDb } from "../db/connection.js";

export interface MailMessage {
  to: string;
  subject: string;
  body: string;
}

export interface MailAdapter {
  send(message: MailMessage): Promise<{ id: string; provider: string }>;
}

export const mockMailAdapter: MailAdapter = {
  async send(message) {
    const id = uuid();
    getDb()
      .prepare(
        `INSERT INTO mail_outbox (id, to_email, subject, body, created_at) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, message.to, message.subject, message.body, new Date().toISOString());
    console.log(`[mock-mail] queued ${id} → ${message.to}: ${message.subject}`);
    return { id, provider: "mock" };
  },
};

export function getMailAdapter(): MailAdapter {
  return mockMailAdapter;
}
