export type AccountLike = {
  id: string;
  creditorName: string;
  accountNumberLast4?: string | null;
  balanceCents?: number | null;
  openedOn?: string | null;
  bureau?: string | null;
};

export type DuplicateCandidate = {
  leftId: string;
  rightId: string;
  score: number;
  reasons: string[];
};

function normalizeCreditor(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\b(NA|N A|LLC|INC|CORP|BANK|THE)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenOverlap(a: string, b: string): number {
  const ta = new Set(normalizeCreditor(a).split(" ").filter(Boolean));
  const tb = new Set(normalizeCreditor(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit += 1;
  return hit / Math.max(ta.size, tb.size);
}

/** Suggest duplicate pairs while preserving both source records for review. */
export function findDuplicateCandidates(accounts: AccountLike[]): DuplicateCandidate[] {
  const out: DuplicateCandidate[] = [];
  for (let i = 0; i < accounts.length; i++) {
    for (let j = i + 1; j < accounts.length; j++) {
      const left = accounts[i];
      const right = accounts[j];
      const reasons: string[] = [];
      let score = 0;

      const overlap = tokenOverlap(left.creditorName, right.creditorName);
      if (overlap >= 0.5) {
        score += overlap * 0.5;
        reasons.push(`creditor_name_overlap:${overlap.toFixed(2)}`);
      }

      if (
        left.accountNumberLast4 &&
        right.accountNumberLast4 &&
        left.accountNumberLast4 === right.accountNumberLast4
      ) {
        score += 0.35;
        reasons.push("matching_last4");
      }

      if (left.openedOn && right.openedOn && left.openedOn === right.openedOn) {
        score += 0.1;
        reasons.push("same_opened_on");
      }

      if (
        left.balanceCents != null &&
        right.balanceCents != null &&
        Math.abs(left.balanceCents - right.balanceCents) <= 5000
      ) {
        score += 0.1;
        reasons.push("similar_balance");
      }

      if (score >= 0.55) {
        out.push({ leftId: left.id, rightId: right.id, score: Number(score.toFixed(3)), reasons });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
