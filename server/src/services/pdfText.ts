/**
 * PDF text extraction for customer-uploaded credit reports.
 * Operates only on provided bytes — never scrapes bureaus.
 */

import { PDFParse } from "pdf-parse";

export type PdfTextResult = {
  provider: "pdf-parse";
  pageCount: number;
  text: string;
  truncated: boolean;
};

export async function extractPdfText(buffer: Buffer, maxChars = 120_000): Promise<PdfTextResult> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const info = await parser.getInfo().catch(() => null);
    const full = String(result.text || "").replace(/\r/g, "").trim();
    const truncated = full.length > maxChars;
    const pageCount =
      Number((info as { total?: number } | null)?.total) ||
      Number((result as { total?: number }).total) ||
      (full ? Math.max(1, Math.ceil(full.length / 3000)) : 0);
    return {
      provider: "pdf-parse",
      pageCount,
      text: truncated ? full.slice(0, maxChars) : full,
      truncated,
    };
  } finally {
    await parser.destroy?.().catch(() => undefined);
  }
}

export function looksLikePdf(mimeType?: string | null, filename?: string | null): boolean {
  if (mimeType === "application/pdf") return true;
  return Boolean(filename && /\.pdf$/i.test(filename));
}
