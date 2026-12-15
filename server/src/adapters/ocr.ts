/**
 * Mock OCR / report extraction.
 * Never scrapes bureaus. Operates only on customer-uploaded bytes metadata.
 */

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
};

export interface OcrAdapter {
  extractCreditReport(input: {
    filename: string;
    mimeType: string;
    bureauHint?: string | null;
  }): Promise<ExtractionResult>;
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
      "Mock extraction only. Values are illustrative and must be customer-corrected before any external use. Not a live bureau pull.",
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
  };
}

export const mockOcrAdapter: OcrAdapter = {
  async extractCreditReport(input) {
    return mockFromFilename(input.filename, input.bureauHint);
  },
};

export function getOcrAdapter(): OcrAdapter {
  return mockOcrAdapter;
}
