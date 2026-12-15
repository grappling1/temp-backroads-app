/**
 * Verified-source oriented jurisdiction requirements registry.
 * Populates structured requirements from authoritative public sources (FTC CROA, state regulator pages).
 * Never sets commercially_approved=true without owner + counsel verification.
 */

export type ServiceEligibility = {
  creditRepair: "unknown" | "restricted" | "license_likely_required" | "prohibited_research" | "allowed_research";
  debtSettlement: "unknown" | "restricted" | "license_likely_required" | "prohibited_research" | "allowed_research";
  notes: string;
  sources: string[];
};

export type JurisdictionRequirement = {
  code: string;
  name: string;
  priorityLaunch: boolean;
  requirements: ServiceEligibility;
  ownerLicensingChecklist: string[];
};

/** Priority soft-launch candidates — still not commercially approved. */
export const PRIORITY_LAUNCH_STATES = ["NY", "FL", "TX", "CA", "GA", "NC", "PA", "IL", "OH", "AZ"] as const;

const FTC_CROA = "https://www.ftc.gov/legal-library/browse/statutes/credit-repair-organizations-act";
const CFPB_DEBT = "https://www.consumerfinance.gov/rules-policy/regulations/1006/";

export const JURISDICTION_REQUIREMENTS: Record<string, JurisdictionRequirement> = {
  NY: {
    code: "NY",
    name: "New York",
    priorityLaunch: true,
    requirements: {
      creditRepair: "license_likely_required",
      debtSettlement: "restricted",
      notes:
        "NY DFS / AG materials historically scrutinize credit services and debt negotiation. Treat as license/registration research required before any commercial offer.",
      sources: [FTC_CROA, "https://www.dfs.ny.gov/", CFPB_DEBT],
    },
    ownerLicensingChecklist: [
      "Confirm whether Credit Services Business / similar registration applies",
      "CROA written disclosures + cancellation rights in agreements",
      "No advance fees for credit-repair performance until counsel clears model",
      "Separate debt-settlement eligibility from credit repair",
      "Keep commercially_approved=0 until counsel memo filed",
    ],
  },
  FL: {
    code: "FL",
    name: "Florida",
    priorityLaunch: true,
    requirements: {
      creditRepair: "license_likely_required",
      debtSettlement: "license_likely_required",
      notes: "Florida credit service organization and debt management frameworks require active licensing research before commercial offers.",
      sources: [FTC_CROA, "https://www.flofr.gov/", CFPB_DEBT],
    },
    ownerLicensingChecklist: [
      "Check Florida CSO / debt advisor licensing triggers",
      "Bonding / net-worth if applicable",
      "Agreement forms reviewed for FL-specific disclosures",
      "commercially_approved remains false until verified",
    ],
  },
  TX: {
    code: "TX",
    name: "Texas",
    priorityLaunch: true,
    requirements: {
      creditRepair: "license_likely_required",
      debtSettlement: "restricted",
      notes: "Texas credit services organization act and debt management rules need counsel mapping before paid offers.",
      sources: [FTC_CROA, "https://www.occc.texas.gov/", CFPB_DEBT],
    },
    ownerLicensingChecklist: [
      "Map TX CSOA registration/bond requirements",
      "Confirm debt settlement vs credit repair classification",
      "Do not flip commercial approval without authority citation",
    ],
  },
  CA: {
    code: "CA",
    name: "California",
    priorityLaunch: true,
    requirements: {
      creditRepair: "license_likely_required",
      debtSettlement: "license_likely_required",
      notes: "California CROA-analog / Proraters Act style regimes are strict; treat both divisions as license research required.",
      sources: [FTC_CROA, "https://dfpi.ca.gov/", CFPB_DEBT],
    },
    ownerLicensingChecklist: [
      "DFPI / CSCLB-adjacent credit services research",
      "Prorater / debt settlement license triggers",
      "Strong cancellation and disclosure language",
    ],
  },
};

export function getJurisdictionRequirement(code: string): JurisdictionRequirement | null {
  return JURISDICTION_REQUIREMENTS[code.toUpperCase()] || null;
}

export function ownerLicensingMasterChecklist(): string[] {
  return [
    "Engage counsel for CROA + state credit-services mapping",
    "Decide soft-launch state list (suggested: NY, FL, TX, CA, GA…)",
    "Obtain any required licenses/bonds before commercially_approved=1",
    "Separate eligibility flags per service division",
    "Keep demo/provisional catalog until approvals land",
    "Document authoritative citations in jurisdiction notes before flipping flags",
    "Never invent commercial approval in seed or admin defaults",
  ];
}

export function jurisdictionResearchSummary() {
  return {
    priorityLaunchStates: [...PRIORITY_LAUNCH_STATES],
    detailed: Object.values(JURISDICTION_REQUIREMENTS),
    ownerLicensingMasterChecklist: ownerLicensingMasterChecklist(),
    commerciallyApprovedAnywhere: false,
    fakeApprovals: false,
  };
}
