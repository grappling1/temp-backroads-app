/** Legitimate dispute categories only — no invented identity-theft or fabricated error categories. */
export const LEGITIMATE_DISPUTE_CATEGORIES = [
  {
    id: "not_mine",
    label: "Account not mine / never opened",
    requiresEvidence: ["government_id", "proof_of_address"],
    description: "You believe the account does not belong to you.",
  },
  {
    id: "inaccurate_balance",
    label: "Inaccurate balance or credit limit",
    requiresEvidence: ["statement", "payment_confirmation"],
    description: "Reported balance or limit does not match your records.",
  },
  {
    id: "inaccurate_status",
    label: "Inaccurate account status",
    requiresEvidence: ["statement", "creditor_letter"],
    description: "Status (open/closed/collection/charge-off) appears incorrect.",
  },
  {
    id: "late_payment",
    label: "Late payment inaccuracy",
    requiresEvidence: ["payment_confirmation", "bank_record"],
    description: "A reported late payment may be inaccurate.",
  },
  {
    id: "duplicate_account",
    label: "Duplicate account reporting",
    requiresEvidence: ["credit_report_pages"],
    description: "The same obligation appears more than once.",
  },
  {
    id: "incorrect_personal_info",
    label: "Incorrect personal information",
    requiresEvidence: ["government_id", "proof_of_address"],
    description: "Name, address, or other personal data on the report is wrong.",
  },
  {
    id: "mixed_file",
    label: "Possible mixed file",
    requiresEvidence: ["government_id", "credit_report_pages"],
    description: "Information that may belong to another consumer appears on your file.",
  },
  {
    id: "outdated_item",
    label: "Outdated or time-barred reporting",
    requiresEvidence: ["credit_report_pages"],
    description: "An item may be reporting beyond applicable reporting periods.",
  },
] as const;

export type DisputeCategoryId = (typeof LEGITIMATE_DISPUTE_CATEGORIES)[number]["id"];

export function isLegitimateCategory(id: string): id is DisputeCategoryId {
  return LEGITIMATE_DISPUTE_CATEGORIES.some((c) => c.id === id);
}

export function getCategory(id: string) {
  return LEGITIMATE_DISPUTE_CATEGORIES.find((c) => c.id === id);
}

/** Package size allowances — caps, not quotas or guarantees of volume. */
export const PACKAGE_ALLOWANCES = {
  standard: { size: 3, label: "Standard (up to 3 items)" },
  extended: { size: 5, label: "Extended (up to 5 items)" },
} as const;

export type PackageAllowance = keyof typeof PACKAGE_ALLOWANCES;
