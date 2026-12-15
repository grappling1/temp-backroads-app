/**
 * Heuristic bureau / AnnualCreditReport format detection from extracted text.
 * Not a legal determination and not a live bureau pull.
 */

export type BureauId = "equifax" | "experian" | "transunion" | "unknown";

export type BureauFormatDetection = {
  bureau: BureauId;
  confidence: number;
  signals: string[];
  likelyAnnualCreditReport: boolean;
  formatNotes: string[];
};

export function detectBureauFormat(text: string, filenameHint?: string | null): BureauFormatDetection {
  const t = (text || "").toLowerCase();
  const fn = (filenameHint || "").toLowerCase();
  const signals: string[] = [];
  const formatNotes: string[] = [];

  let equifax = 0;
  let experian = 0;
  let transunion = 0;

  if (/\bequifax\b/.test(t) || fn.includes("equifax")) {
    equifax += 2;
    signals.push("equifax_token");
  }
  if (/\bexperian\b/.test(t) || fn.includes("experian")) {
    experian += 2;
    signals.push("experian_token");
  }
  if (/\btrans.?union\b|\btu\b/.test(t) || fn.includes("transunion") || fn.includes("trans-union")) {
    transunion += 2;
    signals.push("transunion_token");
  }

  if (/file#|confirmation\s*#|disclosure\s*score/.test(t)) {
    equifax += 1;
    formatNotes.push("Equifax-style disclosure markers");
  }
  if (/personal\s+information|account\s+information|inquiries/.test(t) && /experian/.test(t)) {
    experian += 1;
  }
  if (/credit\s+summary|public\s+records|collections/.test(t) && /trans/.test(t)) {
    transunion += 1;
  }

  const likelyAnnualCreditReport =
    /annualcreditreport\.com|annual\s+credit\s+report|federally\s+authorized/.test(t) ||
    fn.includes("annual");
  if (likelyAnnualCreditReport) {
    signals.push("annual_credit_report_markers");
    formatNotes.push("Likely AnnualCreditReport.com / free annual report packaging");
  }

  const ranked: Array<[BureauId, number]> = (
    [
      ["equifax", equifax],
      ["experian", experian],
      ["transunion", transunion],
    ] as Array<[BureauId, number]>
  ).sort((a, b) => b[1] - a[1]);

  const top = ranked[0];
  if (!top || top[1] === 0) {
    return {
      bureau: "unknown",
      confidence: 0.2,
      signals,
      likelyAnnualCreditReport,
      formatNotes: [...formatNotes, "Insufficient bureau markers — customer should select bureau"],
    };
  }

  const second = ranked[1]?.[1] || 0;
  const confidence = Math.min(0.95, 0.45 + top[1] * 0.15 + (top[1] > second ? 0.1 : 0));
  return {
    bureau: top[0],
    confidence,
    signals,
    likelyAnnualCreditReport,
    formatNotes,
  };
}

/** Pull crude account-like lines from free text for enrichment (customer must confirm). */
export function heuristicAccountsFromText(text: string): Array<{
  creditorName: string;
  balanceHint: string | null;
  sourcePage: number;
  confidence: number;
}> {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const out: Array<{ creditorName: string; balanceHint: string | null; sourcePage: number; confidence: number }> = [];
  const money = /\$?\s*([\d,]+\.\d{2})/;
  for (let i = 0; i < lines.length && out.length < 12; i++) {
    const line = lines[i];
    if (line.length < 4 || line.length > 80) continue;
    if (/^(page|equifax|experian|transunion|report|date|ssn|dob)\b/i.test(line)) continue;
    if (/^[A-Z][A-Za-z0-9 &'./-]{2,60}$/.test(line) || /^[A-Z0-9 &'./-]{4,60}$/.test(line)) {
      const next = lines[i + 1] || "";
      const m = next.match(money) || line.match(money);
      // Prefer lines that look like creditor names near balances
      if (m || /bank|card|capital|chase|amex|collection|finance|loan|credit/i.test(line)) {
        out.push({
          creditorName: line.slice(0, 80),
          balanceHint: m ? m[1] : null,
          sourcePage: Math.max(1, Math.floor(i / 45) + 1),
          confidence: m ? 0.62 : 0.48,
        });
      }
    }
  }
  return out;
}
