/**
 * Credit-report extraction adapter.
 * Default: local PDF text + heuristics + mock enrichment.
 * Cloud OCR (Textract / Document AI) stubs are gated — no live spend.
 */

import { detectBureauFormat, heuristicAccountsFromText } from "../services/bureauFormats.js";
import { extractPdfText, looksLikePdf } from "../services/pdfText.js";

export type ExtractedField = {
  fieldKey: string;
  label: string;
  value: string;
  confidence: number;
  sourcePage: number;
  bureauHint?: string | null;
};

export type ExtractedAccount = {
  tempId: string;
  creditorName: string;
  accountType: string;
  accountStatus: string;
  balanceCents: number;
  accountNumberLast4?: string;
  openedOn?: string;
  highBalanceCents?: number;
  creditLimitCents?: number;
  isCollection: boolean;
  confidence: number;
  sourcePage: number;
  fields: ExtractedField[];
};

export type ExtractionResult = {
  provider: string;
  status: "extracted";
  disclaimer: string;
  personalInfo: ExtractedField[];
  accounts: ExtractedAccount[];
  scores: Array<{ bureau: string; score: number; confidence: number; sourcePage: number }>;
  bureauDetection?: ReturnType<typeof detectBureauFormat>;
  pdfText?: { pageCount: number; truncated: boolean; charCount: number } | null;
  liveOcr: false;
};

export interface OcrExtractInput {
  filename: string;
  mimeType: string;
  bureauHint?: string | null;
  buffer?: Buffer | null;
}

export interface OcrAdapter {
  name: string;
  live: boolean;
  extractCreditReport(input: OcrExtractInput): Promise<ExtractionResult>;
}

function mockFromFilename(filename: string, bureauHint?: string | null): ExtractionResult {
  const bureau =
    bureauHint ||
    (filename.toLowerCase().includes("equifax")
      ? "equifax"
      : filename.toLowerCase().includes("experian")
        ? "experian"
        : filename.toLowerCase().includes("transunion")
          ? "transunion"
          : "experian");

  const accounts: ExtractedAccount[] = [
    {
      tempId: "ext-acct-1",
      creditorName: "Capital One",
      accountType: "revolving",
      accountStatus: "open",
      balanceCents: 420000,
      accountNumberLast4: "4412",
      openedOn: "2019-06-01",
      highBalanceCents: 510000,
      creditLimitCents: 600000,
      isCollection: false,
      confidence: 0.91,
      sourcePage: 3,
      fields: [
        { fieldKey: "creditor_name", label: "Creditor", value: "Capital One", confidence: 0.94, sourcePage: 3 },
        { fieldKey: "balance", label: "Balance", value: "4200.00", confidence: 0.88, sourcePage: 3 },
        { fieldKey: "status", label: "Status", value: "Open", confidence: 0.9, sourcePage: 3 },
      ],
    },
    {
      tempId: "ext-acct-2",
      creditorName: "ABC Collections",
      accountType: "collection",
      accountStatus: "collection",
      balanceCents: 98000,
      accountNumberLast4: "0091",
      openedOn: "2022-01-15",
      isCollection: true,
      confidence: 0.84,
      sourcePage: 5,
      fields: [
        { fieldKey: "creditor_name", label: "Creditor", value: "ABC Collections", confidence: 0.86, sourcePage: 5 },
        { fieldKey: "balance", label: "Balance", value: "980.00", confidence: 0.81, sourcePage: 5 },
        { fieldKey: "status", label: "Status", value: "Collection", confidence: 0.85, sourcePage: 5 },
      ],
    },
    {
      tempId: "ext-acct-3",
      creditorName: "CAPITAL ONE NA",
      accountType: "revolving",
      accountStatus: "open",
      balanceCents: 418500,
      accountNumberLast4: "4412",
      openedOn: "2019-06-01",
      isCollection: false,
      confidence: 0.79,
      sourcePage: 4,
      fields: [
        {
          fieldKey: "creditor_name",
          label: "Creditor",
          value: "CAPITAL ONE NA",
          confidence: 0.8,
          sourcePage: 4,
          bureauHint: bureau,
        },
        { fieldKey: "balance", label: "Balance", value: "4185.00", confidence: 0.77, sourcePage: 4 },
      ],
    },
  ];

  return {
    provider: "mock-ocr",
    status: "extracted",
    disclaimer:
      "Mock extraction only. Values are illustrative and must be customer-corrected before any external use. Not a live bureau pull. Upload-without-purchase: customers may upload reports they already obtained (e.g. AnnualCreditReport.com).",
    personalInfo: [
      { fieldKey: "name", label: "Name on report", value: "Alex Demo", confidence: 0.92, sourcePage: 1 },
      { fieldKey: "address", label: "Address", value: "100 Wall St, New York, NY", confidence: 0.87, sourcePage: 1 },
    ],
    accounts,
    scores: [
      {
        bureau,
        score: bureau === "equifax" ? 612 : bureau === "transunion" ? 628 : 605,
        confidence: 0.9,
        sourcePage: 2,
      },
    ],
    liveOcr: false,
  };
}

function parseBalanceCents(hint: string | null): number {
  if (!hint) return 0;
  const n = Number(String(hint).replace(/,/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

async function extractWithPdfHeuristics(input: OcrExtractInput): Promise<ExtractionResult> {
  const base = mockFromFilename(input.filename, input.bureauHint);
  if (!input.buffer || !looksLikePdf(input.mimeType, input.filename)) {
    return { ...base, provider: "mock-ocr+filename", pdfText: null };
  }

  try {
    const pdf = await extractPdfText(input.buffer);
    const detection = detectBureauFormat(pdf.text, input.filename);
    const bureau = input.bureauHint || (detection.bureau === "unknown" ? base.scores[0]?.bureau : detection.bureau);
    const heuristics = heuristicAccountsFromText(pdf.text);

    const accounts: ExtractedAccount[] =
      heuristics.length > 0
        ? heuristics.slice(0, 8).map((h, idx) => ({
            tempId: `pdf-acct-${idx + 1}`,
            creditorName: h.creditorName,
            accountType: /collection/i.test(h.creditorName) ? "collection" : "unknown",
            accountStatus: /collection/i.test(h.creditorName) ? "collection" : "unknown",
            balanceCents: parseBalanceCents(h.balanceHint),
            isCollection: /collection/i.test(h.creditorName),
            confidence: h.confidence,
            sourcePage: h.sourcePage,
            fields: [
              {
                fieldKey: "creditor_name",
                label: "Creditor",
                value: h.creditorName,
                confidence: h.confidence,
                sourcePage: h.sourcePage,
                bureauHint: bureau,
              },
              ...(h.balanceHint
                ? [
                    {
                      fieldKey: "balance",
                      label: "Balance",
                      value: h.balanceHint,
                      confidence: h.confidence,
                      sourcePage: h.sourcePage,
                    } satisfies ExtractedField,
                  ]
                : []),
            ],
          }))
        : base.accounts;

    return {
      provider: "pdf-parse+heuristics",
      status: "extracted",
      disclaimer:
        "PDF text extracted locally with bureau heuristics. Customer must correct/confirm. Not a live bureau pull. Cloud OCR not used. Upload-without-purchase supported for reports the customer already has.",
      personalInfo: base.personalInfo.map((p) => ({ ...p, confidence: Math.min(p.confidence, 0.7) })),
      accounts,
      scores: [
        {
          bureau: bureau || "unknown",
          score: base.scores[0]?.score || 0,
          confidence: detection.confidence * 0.5,
          sourcePage: 1,
        },
      ],
      bureauDetection: detection,
      pdfText: { pageCount: pdf.pageCount, truncated: pdf.truncated, charCount: pdf.text.length },
      liveOcr: false,
    };
  } catch (err) {
    return {
      ...base,
      provider: "mock-ocr+pdf-fallback",
      disclaimer: `${base.disclaimer} PDF parse failed (${err instanceof Error ? err.message : "error"}); fell back to mock enrichment.`,
      pdfText: null,
    };
  }
}

export const localOcrAdapter: OcrAdapter = {
  name: "local-pdf-heuristics",
  live: false,
  async extractCreditReport(input) {
    return extractWithPdfHeuristics(input);
  },
};

/** AWS Textract stub — no live API calls. */
export const textractStubAdapter: OcrAdapter = {
  name: "aws-textract-stub",
  live: false,
  async extractCreditReport(input) {
    const local = await extractWithPdfHeuristics(input);
    return {
      ...local,
      provider: "aws-textract-stub",
      disclaimer:
        "AWS Textract stub only. LIVE_OCR_SPEND is disabled — no Textract API calls or charges. Local PDF heuristics used instead.",
      liveOcr: false,
    };
  },
};

/** Google Document AI stub — no live API calls. */
export const documentAiStubAdapter: OcrAdapter = {
  name: "google-document-ai-stub",
  live: false,
  async extractCreditReport(input) {
    const local = await extractWithPdfHeuristics(input);
    return {
      ...local,
      provider: "google-document-ai-stub",
      disclaimer:
        "Google Document AI stub only. LIVE_OCR_SPEND is disabled — no Document AI API calls or charges. Local PDF heuristics used instead.",
      liveOcr: false,
    };
  },
};

export const mockOcrAdapter: OcrAdapter = {
  name: "mock-ocr",
  live: false,
  async extractCreditReport(input) {
    return mockFromFilename(input.filename, input.bureauHint);
  },
};

export function getOcrAdapter(provider?: string): OcrAdapter {
  if (process.env.LIVE_OCR_SPEND === "true") {
    // Still refuse until explicit provider wiring + owner auth — never spend by default.
    console.warn("[ocr] LIVE_OCR_SPEND=true but no authorized live OCR credentials — using local/stub path.");
  }
  const name = (provider || process.env.OCR_ADAPTER || process.env.OCR_PROVIDER || "local").toLowerCase();
  if (name === "mock") return mockOcrAdapter;
  if (name === "textract" || name === "aws") return textractStubAdapter;
  if (name === "documentai" || name === "google") return documentAiStubAdapter;
  return localOcrAdapter;
}
