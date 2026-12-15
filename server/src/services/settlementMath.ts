export function percentOf(partCents: number, wholeCents: number): number | null {
  if (!wholeCents || wholeCents <= 0) return null;
  return Math.round((partCents / wholeCents) * 1000) / 10;
}

export function projectedSavingsCents(originalCents: number, proposedCents: number): number {
  return Math.max(0, originalCents - proposedCents);
}

export function realizedSavingsCents(originalCents: number, settledCents: number): number {
  return Math.max(0, originalCents - settledCents);
}

export function suggestOfferFromCapacity(input: {
  balanceCents: number;
  monthlyIncomeCents: number | null;
  monthlyExpensesCents: number | null;
  strategy: string;
}): {
  suggestedOfferCents: number;
  monthlySurplusCents: number | null;
  rationale: string;
  withinCapacity: boolean;
} {
  const balance = Math.max(0, input.balanceCents);
  const income = input.monthlyIncomeCents;
  const expenses = input.monthlyExpensesCents;
  const surplus =
    income != null && expenses != null ? Math.max(0, income - expenses) : null;

  let suggested = Math.round(balance * 0.55);
  let rationale = "Default mock suggestion ~55% of balance for lump-sum style outreach.";

  switch (input.strategy) {
    case "lump_sum":
      suggested = Math.round(balance * 0.5);
      rationale = "Lump-sum mock suggestion at ~50% of balance, capped by capacity when known.";
      break;
    case "payment_plan":
      if (surplus != null && surplus > 0) {
        const months = 12;
        suggested = Math.min(balance, surplus * months);
        rationale = `Payment-plan mock suggestion using ~${months} months of reported surplus ($${ (surplus / 100).toFixed(2) }/mo).`;
      } else {
        suggested = Math.round(balance * 0.7);
        rationale = "Payment-plan mock suggestion ~70% of balance (no surplus capacity provided).";
      }
      break;
    case "hardship":
      suggested = Math.round(balance * 0.35);
      rationale = "Hardship mock suggestion starts lower (~35%) pending creditor response.";
      break;
    case "fee_rate":
      suggested = balance;
      rationale = "Fee/rate request keeps principal reference at current balance; ask for fee/APR relief.";
      break;
    case "goodwill":
      suggested = balance;
      rationale = "Goodwill requests usually do not change the balance figure; tracking uses full balance.";
      break;
    case "pay_for_delete":
      suggested = Math.round(balance * 0.65);
      rationale =
        "Pay-for-delete inquiry mock suggestion ~65% — deletion is never guaranteed and may be ineligible.";
      break;
    default:
      break;
  }

  if (surplus != null && input.strategy === "lump_sum") {
    const capacityCap = surplus * 6;
    if (suggested > capacityCap && capacityCap > 0) {
      suggested = capacityCap;
      rationale += " Capped to ~6 months of surplus capacity.";
    }
  }

  suggested = Math.min(balance, Math.max(0, suggested));
  const withinCapacity =
    surplus == null ? true : input.strategy === "payment_plan" ? suggested <= surplus * 24 : suggested <= Math.max(surplus * 12, balance);

  return {
    suggestedOfferCents: suggested,
    monthlySurplusCents: surplus,
    rationale,
    withinCapacity,
  };
}
