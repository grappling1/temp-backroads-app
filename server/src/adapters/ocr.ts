/**
 * Credit-report / document extraction.
 * PDF text when available; otherwise local Tesseract OCR for images/scans.
 * No paid cloud OCR unless future LIVE_OCR_SPEND + Textract authorized.
 */

import { detectBureauFormat, heuristicAccountsFromText } from "../services/bureauFormats.js";
import { extractPdfText, looksLikePdf } from "../services/pdfText.js";
import { isOcrCandidate, runTesseractOcr } from "../services/tesseractOcr.js";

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
  ocr?: {
    provider: string;
    confidence: number;
    preprocess: string[];
    corrections: string[];
    charCount: number;
  } | null;
  liveOcr: false;
  paidCloudOcr: false;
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
  extractDocumentText?(input: OcrExtractInput): Promise<{ text: string; provider: string; confidence: number }>;
}

function parseBalanceCents(hint: string | null): number {
  if (!hint) return 0;
  const n = Number(String(hint).replace(/,/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function enrichmentFromText(
  text: string,
  filename: string,
  bureauHint: string | null | undefined,
  provider: string,
  disclaimer: string,
  extras: Partial<ExtractionResult> = {},
): ExtractionResult {
  const detection = detectBureauFormat(text, filename);
  const bureau = bureauHint || (detection.bureau === "unknown" ? "experian" : detection.bureau);
  const heuristics = heuristicAccountsFromText(text);
  const accounts: ExtractedAccount[] =
    heuristics.length > 0
      ? heuristics.slice(0, 8).map((h, idx) => ({
          tempId: `ext-acct-${idx + 1}`,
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
      : [
          {
            tempId: "ext-acct-fallback-1",
            creditorName: "Extracted Account (review required)",
            accountType: "unknown",
            accountStatus: "unknown",
            balanceCents: 0,
            isCollection: false,
            confidence: 0.35,
            sourcePage: 1,
            fields: [
              {
                fieldKey: "creditor_name",
                label: "Creditor",
                value: "Extracted Account (review required)",
                confidence: 0.35,
                sourcePage: 1,
              },
            ],
          },
        ];

  return {
    provider,
    status: "extracted",
    disclaimer,
    personalInfo: [
      {
        fieldKey: "raw_excerpt",
        label: "OCR/text excerpt",
        value: text.slice(0, 240) || "(empty)",
        confidence: detection.confidence,
        sourcePage: 1,
      },
    ],
    accounts,
    scores: [{ bureau, score: 0, confidence: detection.confidence * 0.4, sourcePage: 1 }],
    bureauDetection: detection,
    liveOcr: false,
    paidCloudOcr: false,
    ...extras,
  };
}

export const tesseractOcrAdapter: OcrAdapter = {
  name: "tesseract",
  live: false,
  async extractDocumentText(input) {
    if (!input.buffer) return { text: "", provider: "tesseract", confidence: 0 };
    if (looksLikePdf(input.mimeType, input.filename)) {
      try {
        const pdf = await extractPdfText(input.buffer);
        if (pdf.text.length > 40) {
          return { text: pdf.text, provider: "pdf-parse", confidence: 0.85 };
        }
      } catch {
        /* fall through to OCR if rendered pages unavailable */
      }
    }
    if (isOcrCandidate(input.mimeType, input.filename) || looksLikePdf(input.mimeType, input.filename)) {
      // For PDFs without text layer, tesseract.js may not decode PDF directly —
      // image uploads get full OCR; PDF without text returns empty for caller to note.
      if (isOcrCandidate(input.mimeType, input.filename)) {
        const ocr = await runTesseractOcr({ buffer: input.buffer, mimeType: input.mimeType });
        return { text: ocr.text, provider: ocr.provider, confidence: ocr.confidence };
      }
    }
    return { text: "", provider: "tesseract", confidence: 0 };
  },
  async extractCreditReport(input) {
    if (!input.buffer) {
      return enrichmentFromText(
        "",
        input.filename,
        input.bureauHint,
        "tesseract",
        "No file bytes provided. Customer must upload a report they already have (upload-without-purchase).",
      );
    }

    // 1) PDF text layer when available
    if (looksLikePdf(input.mimeType, input.filename)) {
      try {
        const pdf = await extractPdfText(input.buffer);
        if (pdf.text.length > 40) {
          return enrichmentFromText(
            pdf.text,
            input.filename,
            input.bureauHint,
            "pdf-parse+heuristics",
            "PDF text extracted locally. Customer must correct/confirm. Not a live bureau pull. Paid cloud OCR not used.",
            {
              pdfText: { pageCount: pdf.pageCount, truncated: pdf.truncated, charCount: pdf.text.length },
              ocr: null,
            },
          );
        }
      } catch (err) {
        // continue to image OCR / empty
        void err;
      }
    }

    // 2) Tesseract for images / scanned correspondence
    if (isOcrCandidate(input.mimeType, input.filename)) {
      const ocr = await runTesseractOcr({ buffer: input.buffer, mimeType: input.mimeType });
      return enrichmentFromText(
        ocr.text,
        input.filename,
        input.bureauHint,
        `tesseract+${ocr.provider}`,
        "Local Tesseract OCR (no paid cloud OCR). Customer must correct/confirm. Upload-without-purchase only.",
        {
          pdfText: null,
          ocr: {
            provider: ocr.provider,
            confidence: ocr.confidence,
            preprocess: ocr.preprocess,
            corrections: ocr.corrections,
            charCount: ocr.text.length,
          },
        },
      );
    }

    // PDF without usable text layer / unsupported decode — still return reviewable heuristics (no paid OCR)
    if (looksLikePdf(input.mimeType, input.filename)) {
      return enrichmentFromText(
        "",
        input.filename,
        input.bureauHint,
        "tesseract-pdf-fallback",
        "PDF had no usable text layer and could not be OCR'd as an image in this path. Customer must correct/confirm. No paid OCR used.",
        { pdfText: { pageCount: 0, truncated: false, charCount: 0 }, ocr: null },
      );
    }

    return enrichmentFromText(
      "",
      input.filename,
      input.bureauHint,
      "tesseract-unavailable-format",
      "Could not extract text (unsupported or empty). Try a text PDF or clear PNG/JPEG scan. No paid OCR used.",
    );
  },
};

/** Optional future path — never calls paid APIs in this build. */
export const textractFutureAdapter: OcrAdapter = {
  name: "aws-textract-future",
  live: false,
  async extractCreditReport(input) {
    const local = await tesseractOcrAdapter.extractCreditReport(input);
    return {
      ...local,
      provider: "aws-textract-future+tesseract-fallback",
      disclaimer:
        local.disclaimer +
        " Textract is optional future only — LIVE_OCR_SPEND gated; local Tesseract/PDF used instead.",
      paidCloudOcr: false,
    };
  },
};

export function getOcrAdapter(provider?: string): OcrAdapter {
  if (process.env.LIVE_OCR_SPEND === "true") {
    console.warn("[ocr] LIVE_OCR_SPEND=true but paid cloud OCR is not authorized — using local Tesseract/PDF.");
  }
  const name = (provider || process.env.OCR_ADAPTER || process.env.OCR_PROVIDER || "tesseract").toLowerCase();
  if (name === "textract" || name === "aws") return textractFutureAdapter;
  return tesseractOcrAdapter;
}
