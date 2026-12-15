export type BureauAccount = {
  id: string;
  creditorName: string;
  bureau: string | null;
  balanceCents: number;
  accountStatus: string | null;
  accountNumberLast4?: string | null;
};

export type CrossBureauFlag = {
  kind: string;
  severity: "info" | "review";
  message: string;
  accountIds: string[];
};

function norm(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Flag cross-bureau inconsistencies without inventing errors. */
export function detectCrossBureauInconsistencies(accounts: BureauAccount[]): CrossBureauFlag[] {
  const flags: CrossBureauFlag[] = [];
  const byKey = new Map<string, BureauAccount[]>();

  for (const a of accounts) {
    const key = `${a.accountNumberLast4 || "x"}:${norm(a.creditorName).slice(0, 12)}`;
    const list = byKey.get(key) || [];
    list.push(a);
    byKey.set(key, list);
  }

  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    const bureaus = new Set(group.map((g) => g.bureau).filter(Boolean));
    if (bureaus.size < 2 && group.length < 2) continue;

    const balances = group.map((g) => g.balanceCents);
    const minB = Math.min(...balances);
    const maxB = Math.max(...balances);
    if (maxB - minB > 10000) {
      flags.push({
        kind: "balance_mismatch",
        severity: "review",
        message: `Possible balance inconsistency across reports for ${group[0].creditorName} (spread $${((maxB - minB) / 100).toFixed(0)}). Customer review required — not an invented error.`,
        accountIds: group.map((g) => g.id),
      });
    }

    const statuses = new Set(group.map((g) => (g.accountStatus || "").toLowerCase()).filter(Boolean));
    if (statuses.size > 1) {
      flags.push({
        kind: "status_mismatch",
        severity: "review",
        message: `Account status differs across bureau rows for ${group[0].creditorName}: ${[...statuses].join(", ")}.`,
        accountIds: group.map((g) => g.id),
      });
    }

    if (bureaus.size >= 2) {
      flags.push({
        kind: "multi_bureau_presence",
        severity: "info",
        message: `${group[0].creditorName} appears under multiple bureau rows (${[...bureaus].join(", ")}).`,
        accountIds: group.map((g) => g.id),
      });
    }
  }

  return flags;
}
