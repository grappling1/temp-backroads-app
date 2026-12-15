/**
 * Lob test-mode helpers — free simulated letters; no live postage.
 * LIVE_MAIL_SEND remains the live-postage gate.
 */

import { v4 as uuid } from "uuid";
import { recordMailDedupe, ingestMailWebhook } from "./mailOps.js";

export function isLobTestMode(): boolean {
  if (process.env.LOB_TEST_MODE === "true") return true;
  const key = process.env.LOB_API_KEY || "";
  return key.startsWith("test_") || key.includes("_test_");
}

export function lobTestModeStatus() {
  return {
    testMode: isLobTestMode(),
    livePostage: process.env.LIVE_MAIL_SEND === "true",
    canCallTestApi: Boolean(process.env.LOB_API_KEY) && isLobTestMode(),
    notes:
      "Lob test API keys simulate letters/PDFs/proofs without purchasing postage. LIVE_MAIL_SEND must stay false until owner authorizes live postage.",
  };
}

/** Simulated test-mode letter create (no HTTP) when no test key — still non-live. */
export function simulateLobTestLetter(input: {
  correspondenceId: string;
  channel: "physical" | "certified";
  subject: string;
}): {
  id: string;
  trackingNumber: string;
  status: string;
  pdfProofUrl: string | null;
  certifiedConfigured: boolean;
  livePostage: false;
} {
  const dedupe = recordMailDedupe({
    provider: "lob-test",
    to: input.correspondenceId,
    subject: input.subject,
    correspondenceId: input.correspondenceId,
    status: "test_mode_simulated",
  });
  const id = `lob_test_${uuid().slice(0, 8)}`;
  ingestMailWebhook({
    provider: "lob",
    eventType: "letter.created",
    externalId: id,
    payload: { testMode: true, dedupeKey: dedupe.dedupeKey, channel: input.channel },
  });
  return {
    id,
    trackingNumber: `TEST-${Date.now().toString(36).toUpperCase()}`,
    status: "test_mode_queued",
    pdfProofUrl: null,
    certifiedConfigured: input.channel === "certified",
    livePostage: false,
  };
}

export const VIRTUAL_MAILROOM_OPTIONS = [
  {
    id: "resend_inbound",
    label: "Resend inbound",
    estimatedMonthlyUsd: "Often $0–low on existing Resend plan",
    notes: "Prefer electronic inbound when counterparties accept email. Use existing Resend account where appropriate.",
    liveReady: false,
  },
  {
    id: "lob_return_envelope",
    label: "Lob return / tracking webhooks",
    estimatedMonthlyUsd: "Usage only in live; $0 in test mode",
    notes: "Track physical returns via Lob webhooks; virtual mailroom prep without buying a box yet.",
    liveReady: false,
  },
  {
    id: "affordable_virtual_mailbox",
    label: "Affordable virtual mailbox (research)",
    estimatedMonthlyUsd: "~$10–$30/mo typical SMB virtual mailbox (estimate)",
    notes: "Optional later for paper inbound scanning. Do not purchase until owner authorizes.",
    liveReady: false,
  },
];
