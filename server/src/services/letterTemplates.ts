export const LETTER_TEMPLATES = [
  {
    id: "dispute_general",
    label: "General dispute letter",
    category: "dispute",
    subjectTemplate: "Dispute regarding {{creditor}} account {{last4}}",
    bodyTemplate: `Dear Disputes Department,

I am writing to dispute information related to {{creditor}}{{last4Phrase}}.

{{customerStatement}}

Please investigate and respond in writing.

Sincerely,
{{customerName}}
`,
  },
  {
    id: "debt_validation",
    label: "Debt validation request",
    category: "validation",
    subjectTemplate: "Request for debt validation — {{creditor}}",
    bodyTemplate: `Dear {{creditor}},

I request validation of the referenced debt{{last4Phrase}}.

{{customerStatement}}

Please provide validation in writing. This is a draft for my review only.

Sincerely,
{{customerName}}
`,
  },
  {
    id: "negotiation_outreach",
    label: "Negotiation outreach",
    category: "negotiation",
    subjectTemplate: "Account discussion — {{creditor}}{{last4Phrase}}",
    bodyTemplate: `Dear {{creditor}},

I would like to discuss resolution options for the account{{last4Phrase}}.

{{customerStatement}}

Any proposal is for discussion only and is not a binding acceptance.

Sincerely,
{{customerName}}
`,
  },
  {
    id: "goodwill",
    label: "Goodwill request",
    category: "negotiation",
    subjectTemplate: "Goodwill consideration — {{creditor}}",
    bodyTemplate: `Dear {{creditor}},

I am requesting goodwill consideration regarding my account{{last4Phrase}}.

{{customerStatement}}

Thank you for your review.

Sincerely,
{{customerName}}
`,
  },
  {
    id: "settlement_confirm_request",
    label: "Settlement confirmation request",
    category: "settlement",
    subjectTemplate: "Request for written settlement terms — {{creditor}}",
    bodyTemplate: `Dear {{creditor}},

Please provide written settlement terms for my records regarding the account{{last4Phrase}}.

{{customerStatement}}

Sincerely,
{{customerName}}
`,
  },
] as const;

export type LetterTemplateId = (typeof LETTER_TEMPLATES)[number]["id"];

export function getLetterTemplate(id: string) {
  return LETTER_TEMPLATES.find((t) => t.id === id);
}

export function renderTemplate(
  template: { subjectTemplate: string; bodyTemplate: string },
  vars: Record<string, string>,
): { subject: string; body: string } {
  const apply = (s: string) =>
    s.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
  return { subject: apply(template.subjectTemplate).trim(), body: apply(template.bodyTemplate).trim() };
}
