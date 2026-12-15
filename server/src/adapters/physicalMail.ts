/**
 * Physical / certified mail adapters.
 * Lob is production-capable and gated by LIVE_MAIL_SEND; LetterStream remains an alternate stub.
 */

import { lobAdapter, estimateLobCost } from "./lob.js";

export type MailChannel = "email" | "physical" | "certified";

export interface PhysicalMailRequest {
  toName: string;
  toAddressLines: string[];
  fromName?: string;
  subject: string;
  bodyText: string;
  pdfPath?: string | null;
  channel: "physical" | "certified";
  correspondenceId: string;
}

export interface PhysicalMailResult {
  id: string;
  provider: string;
  live: boolean;
  trackingNumber: string | null;
  status: string;
  message: string;
}

export interface PhysicalMailAdapter {
  name: string;
  send(request: PhysicalMailRequest): Promise<PhysicalMailResult>;
}

export const mockPhysicalMailAdapter: PhysicalMailAdapter = {
  name: "mock-physical",
  async send(request) {
    const id = `mock-mail-${request.correspondenceId.slice(0, 8)}`;
    const tracking =
      request.channel === "certified" ? `MOCK-CERT-${Date.now().toString(36).toUpperCase()}` : `MOCK-STD-${Date.now().toString(36).toUpperCase()}`;
    return {
      id,
      provider: "mock-physical",
      live: false,
      trackingNumber: tracking,
      status: "queued_mock",
      message: `Mock ${request.channel} mail queued. No letter was printed or mailed.`,
    };
  },
};

/** Stub — not wired for live sends. */
export const lobAdapterStub: PhysicalMailAdapter = {
  name: "lob",
  async send() {
    return {
      id: "lob-stub",
      provider: "lob",
      live: false,
      trackingNumber: null,
      status: "stub_not_configured",
      message: "Lob adapter stub only. Configure credentials and owner authorization before any live send.",
    };
  },
};

/** Stub — not wired for live sends. */
export const letterStreamAdapterStub: PhysicalMailAdapter = {
  name: "letterstream",
  async send() {
    return {
      id: "letterstream-stub",
      provider: "letterstream",
      live: false,
      trackingNumber: null,
      status: "stub_not_configured",
      message: "LetterStream adapter stub only. Configure credentials and owner authorization before any live send.",
    };
  },
};

export function getPhysicalMailAdapter(provider?: string): PhysicalMailAdapter {
  if (process.env.LIVE_MAIL_SEND === "true") {
    console.warn("[physical-mail] LIVE_MAIL_SEND=true — Lob sends only if LOB_API_KEY is configured.");
  }
  const name = (provider || process.env.PHYSICAL_MAIL_PROVIDER || "lob").toLowerCase();
  if (name === "lob" || name === "lob-stub") return lobAdapter;
  if (name === "letterstream") return letterStreamAdapterStub;
  if (name === "mock") return mockPhysicalMailAdapter;
  return lobAdapter;
}

/** Provider research notes for commercial summary (no live sends). */
export function physicalMailProviderResearch() {
  const letter = estimateLobCost("physical");
  const certified = estimateLobCost("certified");
  return {
    providers: [
      {
        id: "lob",
        label: "Lob",
        fit: "primary_candidate",
        estimatedCost: `~$${(letter.estimatedCents / 100).toFixed(2)} letter / ~$${(certified.estimatedCents / 100).toFixed(2)} certified (estimates)`,
        notes:
          "Production-capable Lob adapter with cost estimates, address verify helper, and webhook hook points. LIVE_MAIL_SEND gates postage.",
        liveReady: false,
      },
      {
        id: "letterstream",
        label: "LetterStream",
        fit: "alternative",
        estimatedCost: "Per-piece batch pricing (varies by volume/certified)",
        notes: "Batch-oriented fulfillment stub retained as alternate.",
        liveReady: false,
      },
      {
        id: "resend",
        label: "Resend (electronic)",
        fit: "primary_electronic",
        estimatedCost: "~$0.001/email after free tier",
        notes: "Preferred when recipient accepts electronic delivery; else Lob physical/certified; else admin queue.",
        liveReady: false,
      },
      {
        id: "mock",
        label: "Mock physical mail",
        fit: "dev_fallback",
        estimatedCost: "$0",
        notes: "Local tracking IDs only.",
        liveReady: false,
      },
    ],
    liveMail: false,
    routingPolicy: "electronic_if_accepted → physical/certified (Lob) → admin fulfillment queue",
  };
}
