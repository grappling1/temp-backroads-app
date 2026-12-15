/**
 * Array credit-report vendor investigation + onboarding request draft.
 * Upload-first launch remains unblocked. No paid Array account created here.
 */

export const ARRAY_INVESTIGATION = {
  vendor: "Array",
  preferred: true,
  uploadFirstLaunchUnblocked: true,
  paidAccountCreated: false,
  combinedRepairAndNegotiationFit: {
    triBureauReports: "Investigate — Array historically supports multi-bureau consumer credit products; confirm current 3-bureau pull SKUs in sales packet.",
    resaleRights: "Must confirm contract language for displaying/storing report data inside TCI (not reselling raw bureau files).",
    monitoring: "Ask for monitoring / alert SKUs and soft-launch pricing floors.",
    eDisputes: "Ask whether Array exposes e-dispute submission or status webhooks; TCI keeps in-platform dispute drafts regardless.",
    statusApis: "Confirm report refresh status, enrollment status, and error codes for UX.",
    pricingMinimums: "Request current per-pull, monthly minimums, and any credit-repair / debt-negotiation use-case restrictions.",
  },
  onboardingRequestDraft: {
    subject: "Treydora Credit Intelligence — Array partner / API onboarding inquiry",
    body: [
      "Company: Treydora / Treydora Credit Intelligence",
      "Use case: consent-based consumer credit report enrichment for credit-repair intelligence and debt-negotiation workflows.",
      "Launch posture: upload-first (AnnualCreditReport / customer-owned PDFs) remains primary; Array is preferred commercial API after contract.",
      "Please provide: (1) 3-bureau / tri-merge options, (2) monitoring SKUs, (3) e-dispute or status APIs if any, (4) pricing & monthly minimums,",
      "(5) allowed use for credit repair + debt negotiation platforms, (6) sandbox access steps, (7) KYC / underwriting requirements.",
      "We will not purchase or commit to paid volume until owner authorization.",
    ].join("\n"),
    ownerMustSend: true,
    doNotCreatePaidAccountInApp: true,
  },
  contactsHint: "Use Array’s public partner / sales contact form or existing Treydora vendor intro — do not fabricate a sales email.",
};

export function getArrayLaunchPrep() {
  return {
    ...ARRAY_INVESTIGATION,
    recommendation:
      "Keep upload-first path live. Prefer Array as commercial primary after owner sends onboarding inquiry and receives sandbox terms. No paid pulls until authorized.",
  };
}
