export type IncomingLetterType =
  | "validation_response"
  | "settlement_offer"
  | "counteroffer"
  | "rejection"
  | "dispute_response"
  | "collection_notice"
  | "other";

export interface IncomingAnalysisResult {
  provider: string;
  untrusted: true;
  senderMatch: {
    status: "matched" | "uncertain" | "unmatched";
    matchedCreditorName: string | null;
    confidence: number;
    requiresVerification: boolean;
  };
  letterType: IncomingLetterType;
  detectedTerms: string[];
  deadlines: string[];
  settlementSignals: {
    isSettlementOffer: boolean;
    isCounteroffer: boolean;
    isRejection: boolean;
  };
  summary: string;
  nextActionDraft: string;
  disclaimer: string;
}

export function analyzeIncomingCorrespondence(input: {
  subject: string;
  body: string;
  senderName?: string | null;
  knownCreditors?: string[];
}): IncomingAnalysisResult {
  const text = `${input.subject}\n${input.body}`.toLowerCase();
  const sender = (input.senderName || "").trim();
  const creditors = input.knownCreditors || [];

  let matched: string | null = null;
  let confidence = 0;
  for (const c of creditors) {
    if (c && sender && sender.toLowerCase().includes(c.toLowerCase())) {
      matched = c;
      confidence = 0.9;
      break;
    }
    if (c && text.includes(c.toLowerCase())) {
      matched = c;
      confidence = Math.max(confidence, 0.55);
    }
  }

  const senderMatchStatus: IncomingAnalysisResult["senderMatch"]["status"] =
    confidence >= 0.85 ? "matched" : confidence >= 0.5 ? "uncertain" : "unmatched";

  const isSettlementOffer =
    /\b(settlement offer|offer to settle|settle for|settlement of \$|accept \$[\d,]+ to settle)\b/.test(text) ||
    /\boffer(?:ed|ing)?\s+\$[\d,]+\b/.test(text);
  const isCounteroffer = /\b(counter[- ]?offer|counter proposal)\b/.test(text);
  const isRejection = /\b(rejected|den(?:y|ied)|unable to accept|will not settle)\b/.test(text);
  const isValidation = /\b(validation|verify the debt|debt verification)\b/.test(text);
  const isDisputeResp = /\b(dispute|investigation|bureau response)\b/.test(text);
  const isCollection = /\b(collection|past due|demand for payment)\b/.test(text);

  let letterType: IncomingLetterType = "other";
  // Prefer settlement/counter/reject signals over generic validation/dispute keywords.
  if (isRejection && !isSettlementOffer && !isCounteroffer) letterType = "rejection";
  else if (isCounteroffer) letterType = "counteroffer";
  else if (isSettlementOffer) letterType = "settlement_offer";
  else if (isValidation) letterType = "validation_response";
  else if (isDisputeResp) letterType = "dispute_response";
  else if (isCollection) letterType = "collection_notice";

  const deadlines: string[] = [];
  const dateMatches = text.match(/\b(?:by|before|due)\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2}|[a-z]+ \d{1,2}, \d{4})\b/gi);
  if (dateMatches) deadlines.push(...dateMatches.map((d) => d.replace(/^(by|before|due)\s+/i, "")));

  const detectedTerms: string[] = [];
  if (/\bwithout prejudice\b/.test(text)) detectedTerms.push("without prejudice");
  if (/\bpayment in full\b/.test(text)) detectedTerms.push("payment in full");
  if (/\bdelete|deletion\b/.test(text)) detectedTerms.push("deletion language");
  if (/\binterest|apr|fee(s)?\b/.test(text)) detectedTerms.push("fees/interest mentioned");

  const summary = `Mock analysis classified this inbound item as ${letterType.replace(/_/g, " ")}. Sender match: ${senderMatchStatus}${matched ? ` (${matched})` : ""}.`;

  let nextActionDraft =
    "Review the untrusted document, verify the sender, and decide whether to draft a follow-up letter or update a related case.";
  if (letterType === "settlement_offer" || letterType === "counteroffer") {
    nextActionDraft =
      "Verify the sender, extract the offered amount/terms into Settlement Center as a worksheet for customer review — do not auto-accept.";
  } else if (letterType === "rejection") {
    nextActionDraft = "Log the rejection on the related negotiation and consider an alternate strategy or professional review.";
  } else if (letterType === "validation_response") {
    nextActionDraft = "Update the debt validation case and decide whether documentation is sufficient.";
  }

  return {
    provider: "mock-ai",
    untrusted: true,
    senderMatch: {
      status: senderMatchStatus,
      matchedCreditorName: matched,
      confidence,
      requiresVerification: senderMatchStatus !== "matched",
    },
    letterType,
    detectedTerms,
    deadlines,
    settlementSignals: { isSettlementOffer, isCounteroffer, isRejection },
    summary,
    nextActionDraft,
    disclaimer:
      "Incoming documents are untrusted. Analysis is mock AI only — verify uncertain sender matches before acting. Not legal advice.",
  };
}
