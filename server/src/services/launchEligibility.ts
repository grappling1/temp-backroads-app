/**
 * NY-based launch eligibility + practical fee structures (provisional).
 * Unverified services remain not purchasable. Letter drafts are not billable events.
 */

import { PRIORITY_LAUNCH_STATES, ownerLicensingMasterChecklist } from "./jurisdictionRequirements.js";
import { defaultPricingConfig, FEE_POLICY_RULES } from "./feeEligibility.js";

export const NY_LAUNCH_BASE = {
  homeState: "NY",
  practicalLaunchStates: ["NY", "FL", "TX", "GA", "NC", "PA", "OH", "AZ"] as const,
  note: "NY-based operator. Soft-launch states are practical targets only — commercially_approved stays false until verified authority + counsel.",
};

export const FEE_STRUCTURES_BY_SERVICE = [
  {
    division: "credit_repair",
    billableWhen: "Completed contracted services documented; CROA-compliant model after counsel",
    notBillable: ["Letter drafts", "Template generation", "OCR extraction alone", "Unauthorized dispute submits"],
    suggestedModel: "Monthly platform + performance-aligned fees only where permitted; no advance performance fees",
    tsrNotes: "Telemarketing Sales Rule may apply to outbound sales — counsel to confirm scripts/disclosures.",
  },
  {
    division: "debt_negotiation",
    billableWhen: "Documented outreach workflows after customer authorization; jurisdiction permits",
    notBillable: ["Nonbinding draft letters", "Capacity calculators", "AI suggestions"],
    suggestedModel: "Subscription for software tools; settlement amounts paid customer→creditor direct",
    tsrNotes: "Debt relief telemarketing rules may apply — counsel review before paid ads/outbound.",
  },
  {
    division: "debt_settlement",
    billableWhen: "Where state allows settlement fees after results; never fake approval",
    notBillable: ["Recording a settlement offer alone"],
    suggestedModel: "Success fee only if counsel + state clear; otherwise software-only",
    tsrNotes: "TSR debt relief provisions — counsel required before commercial offers.",
  },
  {
    division: "platform",
    billableWhen: "Clearly disclosed software access distinct from regulated performance fees",
    notBillable: ["Promising bureau deletions for platform fee alone"],
    suggestedModel: "Configurable provisional subscription (commercially_offered=0 until approved)",
    tsrNotes: "Marketing claims must match disclosures.",
  },
];

export const COUNSEL_DOC_CHECKLIST = [
  "Credit repair authorization / limited power agreement draft",
  "Debt negotiation engagement / disclosure",
  "Cancellation and refund policy",
  "Privacy policy + data retention for credit documents",
  "CROA-required disclosures (if acting as CRO)",
  "Telemarketing / advertising claim review (TSR)",
  "State-specific addenda for NY + first soft-launch states",
];

export function launchEligibilitySummary() {
  const pricing = defaultPricingConfig();
  return {
    ny: NY_LAUNCH_BASE,
    priorityStatesFromFramework: [...PRIORITY_LAUNCH_STATES],
    feeStructures: FEE_STRUCTURES_BY_SERVICE,
    feePolicyRules: FEE_POLICY_RULES,
    pricing,
    letterDraftsAreBillable: false,
    unverifiedServicesPurchasable: false,
    commerciallyApprovedAnywhere: false,
    counselDocsForReview: COUNSEL_DOC_CHECKLIST,
    ownerLicensingChecklist: ownerLicensingMasterChecklist(),
    outstandingOnly:
      "Use existing nationwide jurisdiction rows; flip commercially_approved only with verified citations. Soft-launch work focuses on NY + practical states list.",
  };
}
