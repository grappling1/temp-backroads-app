/**
 * Physical / certified mail adapters.
 * Live Lob / LetterStream are stubs — mock provider is the only active path.
 */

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
    console.warn("[physical-mail] LIVE_MAIL_SEND=true but live Lob/LetterStream are not authorized — using stub/mock.");
  }
  const name = (provider || process.env.PHYSICAL_MAIL_PROVIDER || "mock").toLowerCase();
  if (name === "lob") return lobAdapterStub;
  if (name === "letterstream") return letterStreamAdapterStub;
  return mockPhysicalMailAdapter;
}

/** Provider research notes for commercial summary (no live sends). */
export function physicalMailProviderResearch() {
  return {
    providers: [
      {
        id: "lob",
        label: "Lob",
        fit: "primary_candidate",
        estimatedCost: "~$0.50–$1.50+/letter tiered; certified higher",
        notes: "Strong API for PDF→print/mail + tracking. Adapter stubbed; requires owner auth before LIVE_MAIL_SEND.",
        liveReady: false,
      },
      {
        id: "letterstream",
        label: "LetterStream",
        fit: "alternative",
        estimatedCost: "Per-piece batch pricing (varies by volume/certified)",
        notes: "Batch-oriented fulfillment. Adapter stubbed; good for certified mail workflows once authorized.",
        liveReady: false,
      },
      {
        id: "mock",
        label: "Mock physical mail",
        fit: "active_dev",
        estimatedCost: "$0",
        notes: "Default — queues tracking IDs only.",
        liveReady: false,
      },
    ],
    liveMail: false,
  };
}
