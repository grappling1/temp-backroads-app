import { getCategory, type DisputeCategoryId } from "./disputeCategories.js";

export function draftDisputeLetter(input: {
  firstName?: string | null;
  lastName?: string | null;
  category: DisputeCategoryId;
  bureau?: string | null;
  creditorName?: string | null;
  accountNumberLast4?: string | null;
  customerStatement: string;
  evidenceLabels: string[];
}): { subject: string; body: string; provider: string } {
  const category = getCategory(input.category);
  const name = [input.firstName, input.lastName].filter(Boolean).join(" ") || "Consumer";
  const bureau = (input.bureau || "credit bureau").toUpperCase();
  const account = input.accountNumberLast4
    ? `${input.creditorName || "Account"} ending ${input.accountNumberLast4}`
    : input.creditorName || "the referenced account";

  const evidence =
    input.evidenceLabels.length > 0
      ? input.evidenceLabels.map((e) => `- ${e}`).join("\n")
      : "- (Evidence list to be attached by consumer)";

  const subject = `Dispute regarding ${account} — ${category?.label || input.category}`;
  const body = `To: ${bureau}

Re: Consumer dispute — ${category?.label || input.category}

Dear ${bureau} disputes department,

My name is ${name}. I am writing to dispute information on my credit file regarding ${account}.

Dispute basis: ${category?.description || input.category}

Consumer statement:
${input.customerStatement.trim() || "(Customer statement required before external use.)"}

Supporting documentation I am preparing to include:
${evidence}

Please investigate this item under applicable law and provide the results of your investigation in writing.

This letter was drafted in-platform as a draft only. It has not been mailed or submitted to any bureau by Treydora Credit Intelligence. No live regulated submission has occurred.

Sincerely,
${name}
`;

  return { subject, body, provider: "mock-letter" };
}

export function draftDebtValidationNotice(input: {
  firstName?: string | null;
  lastName?: string | null;
  creditorName: string;
  accountNumberLast4?: string | null;
  balanceCents?: number | null;
}): { subject: string; body: string; provider: string; disclaimer: string } {
  const name = [input.firstName, input.lastName].filter(Boolean).join(" ") || "Consumer";
  const acct = input.accountNumberLast4 ? ` ending ${input.accountNumberLast4}` : "";
  const balance =
    input.balanceCents != null
      ? ` Reported balance on my records: $${(input.balanceCents / 100).toFixed(2)}.`
      : "";

  const subject = `Request for debt validation — ${input.creditorName}${acct}`;
  const body = `To: ${input.creditorName}

Re: Request for validation of alleged debt

Dear Sir or Madam,

My name is ${name}. I am writing regarding an alleged debt attributed to me with ${input.creditorName}${acct}.${balance}

I request that you provide validation of this debt, including documentation sufficient to show the amount and your authority to collect, to the extent applicable law provides.

This is a draft correspondence generated in-platform for the consumer's review. It does not create or assert any false legal obligation, and Treydora Credit Intelligence has not mailed or submitted this letter on the consumer's behalf.

Sincerely,
${name}
`;

  return {
    subject,
    body,
    provider: "mock-letter",
    disclaimer:
      "Draft only. Not legal advice. No false legal obligations are asserted. No live mailing has occurred.",
  };
}
