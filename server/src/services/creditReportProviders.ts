/**
 * Commercial credit-report provider research (no paid accounts / purchases).
 * Free customer uploads remain primary; ACR notice retained in product copy.
 */

export type CreditReportProviderOption = {
  id: string;
  label: string;
  fit: "primary_candidate" | "alternative" | "free_path" | "not_recommended_yet";
  estimatedCost: string;
  notes: string;
  liveReady: false;
};

export const CREDIT_REPORT_PROVIDER_RESEARCH: CreditReportProviderOption[] = [
  {
    id: "annualcreditreport",
    label: "AnnualCreditReport.com (free statutory)",
    fit: "free_path",
    estimatedCost: "$0 (statutory free weekly in US as of current FTC guidance — verify before launch)",
    notes:
      "Keep upload-without-purchase as default. Customer obtains their own reports; platform never purchases on their behalf without separate owner authorization.",
    liveReady: false,
  },
  {
    id: "array",
    label: "Array",
    fit: "primary_candidate",
    estimatedCost: "Per-pull / SaaS contract (varies; typically mid-market API pricing)",
    notes:
      "Strong consumer credit API surface for hosted pulls with consent. Requires business agreement, KYC, and state compliance review. Do not create paid accounts in this build.",
    liveReady: false,
  },
  {
    id: "methodfi",
    label: "Method Financial",
    fit: "alternative",
    estimatedCost: "Per-connection / usage contract",
    notes:
      "Liability & account connectivity oriented; useful for debt context more than classic tri-merge PDFs. Evaluate alongside Array for soft-launch scope.",
    liveReady: false,
  },
  {
    id: "spinwheel",
    label: "Spinwheel",
    fit: "alternative",
    estimatedCost: "Per-consumer / usage contract",
    notes:
      "Debt and credit liability APIs. Good secondary for settlement workflows; not a drop-in ACR PDF replacement.",
    liveReady: false,
  },
  {
    id: "experian-connect",
    label: "Experian Connect / partner APIs",
    fit: "not_recommended_yet",
    estimatedCost: "Enterprise partner pricing",
    notes: "Heavier partner onboarding; revisit after primary API vendor and counsel clear soft-launch states.",
    liveReady: false,
  },
];

export function recommendCreditReportProviders() {
  return {
    providers: CREDIT_REPORT_PROVIDER_RESEARCH,
    recommendation:
      "Primary commercial candidate: Array (consent-based API). Alternatives: Method Financial and Spinwheel for liability connectivity. Always retain free ACR / customer-owned uploads. No paid provider accounts or purchases in this build.",
    freeUploadsRetained: true,
    paidAccountsCreated: false,
    liveBureauPulls: false,
  };
}
