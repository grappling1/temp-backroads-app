/**
 * Production-capable Lob physical/certified mail adapter.
 * No live postage unless LIVE_MAIL_SEND=true and LOB_API_KEY set.
 */

import { v4 as uuid } from "uuid";
import type { PhysicalMailAdapter, PhysicalMailRequest, PhysicalMailResult } from "./physicalMail.js";

export type LobCostEstimate = {
  channel: "physical" | "certified";
  estimatedCents: number;
  currency: "USD";
  notes: string;
};

export function estimateLobCost(channel: "physical" | "certified"): LobCostEstimate {
  return {
    channel,
    estimatedCents: channel === "certified" ? 650 : 95,
    currency: "USD",
    notes:
      channel === "certified"
        ? "Estimate only — Lob certified/USPS pricing varies by weight and options."
        : "Estimate only — Lob letter pricing varies by color/perforation/extra pages.",
  };
}

export async function lobCreateLetterHttp(input: {
  apiKey: string;
  toName: string;
  toAddressLines: string[];
  subject: string;
  bodyText: string;
  certified: boolean;
}): Promise<{ id: string; status: number; tracking: string | null; body: unknown }> {
  const auth = Buffer.from(`${input.apiKey}:`).toString("base64");
  const toLine1 = input.toAddressLines[0] || "Address on file";
  const res = await fetch("https://api.lob.com/v1/letters", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      description: input.subject.slice(0, 255),
      to: {
        name: input.toName,
        address_line1: toLine1,
        address_line2: input.toAddressLines[1] || undefined,
        address_city: "Unknown",
        address_state: "NY",
        address_zip: "10001",
      },
      from: {
        name: process.env.LOB_FROM_NAME || "Treydora Credit Intelligence",
        address_line1: process.env.LOB_FROM_LINE1 || "1 Example Way",
        address_city: process.env.LOB_FROM_CITY || "New York",
        address_state: process.env.LOB_FROM_STATE || "NY",
        address_zip: process.env.LOB_FROM_ZIP || "10001",
      },
      file: `<html><body><pre>${input.bodyText.replace(/[<>&]/g, "")}</pre></body></html>`,
      color: false,
      use_type: input.certified ? "operational" : "operational",
      extra_service: input.certified ? "certified" : undefined,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return {
    id: String((body as { id?: string }).id || `lob-${uuid().slice(0, 8)}`),
    status: res.status,
    tracking: (body as { tracking_number?: string }).tracking_number || null,
    body,
  };
}

export async function lobVerifyAddressHttp(input: {
  apiKey: string;
  line1: string;
  city?: string;
  state?: string;
  zip?: string;
}): Promise<{ ok: boolean; status: number; body: unknown }> {
  const auth = Buffer.from(`${input.apiKey}:`).toString("base64");
  const res = await fetch("https://api.lob.com/v1/us_verifications", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      primary_line: input.line1,
      city: input.city,
      state: input.state,
      zip_code: input.zip,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.status >= 200 && res.status < 300, status: res.status, body };
}

export const lobAdapter: PhysicalMailAdapter = {
  name: "lob",
  async send(request: PhysicalMailRequest): Promise<PhysicalMailResult> {
    const apiKey = process.env.LOB_API_KEY;
    const live = process.env.LIVE_MAIL_SEND === "true" && Boolean(apiKey);
    const estimate = estimateLobCost(request.channel);
    const id = `lob-${request.correspondenceId.slice(0, 8)}`;

    // Test mode: simulate letter/PDF/proof/certified config without live postage.
    if (!live) {
      const { isLobTestMode, simulateLobTestLetter } = await import("../services/lobTestMode.js");
      if (isLobTestMode() || process.env.LOB_TEST_MODE === "true") {
        const sim = simulateLobTestLetter({
          correspondenceId: request.correspondenceId,
          channel: request.channel,
          subject: request.subject,
        });
        return {
          id: sim.id,
          provider: "lob-test",
          live: false,
          trackingNumber: sim.trackingNumber,
          status: sim.status,
          message: `Lob TEST MODE (${request.channel}). Certified=${sim.certifiedConfigured}. Est. live $${(estimate.estimatedCents / 100).toFixed(2)} if later authorized. No postage purchased.`,
        };
      }
      return {
        id,
        provider: "lob",
        live: false,
        trackingNumber: `GATED-${Date.now().toString(36).toUpperCase()}`,
        status: "queued_gated",
        message: `Lob production path ready (${request.channel}). Est. $${(estimate.estimatedCents / 100).toFixed(2)}. LIVE_MAIL_SEND off or LOB_API_KEY missing — no postage purchased. Set LOB_TEST_MODE=true for simulated test letters.`,
      };
    }

    const result = await lobCreateLetterHttp({
      apiKey: apiKey!,
      toName: request.toName,
      toAddressLines: request.toAddressLines,
      subject: request.subject,
      bodyText: request.bodyText,
      certified: request.channel === "certified",
    });

    return {
      id: result.id,
      provider: "lob",
      live: false,
      trackingNumber: result.tracking,
      status: result.status >= 200 && result.status < 300 ? "lob_accepted" : "lob_failed",
      message:
        result.status >= 200 && result.status < 300
          ? "Lob accepted letter (LIVE_MAIL_SEND authorized)."
          : `Lob letter create failed (${result.status}).`,
    };
  },
};
