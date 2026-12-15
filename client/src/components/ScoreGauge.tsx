type Props = {
  score: number | null;
  label: string;
  bureau: string;
  deltaPts?: number;
  deltaMonths?: number;
};

export function ScoreGauge({ score, label, bureau, deltaPts = 0, deltaMonths = 6 }: Props) {
  const value = score ?? 0;
  const pct = Math.max(0, Math.min(1, (value - 300) / 550));
  const circumference = 160;
  const offset = circumference * (1 - pct);

  return (
    <div className="score-card">
      <div className="bureau">{bureau}</div>
      <svg viewBox="0 0 120 80" width="120" height="80" aria-hidden="true">
        <path
          d="M15 70 A45 45 0 0 1 105 70"
          fill="none"
          stroke="#e8edf3"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M15 70 A45 45 0 0 1 105 70"
          fill="none"
          stroke="#C9A34E"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={offset}
          style={{ animation: "gauge-draw 1s ease both" }}
        />
      </svg>
      <div className="value">{score == null ? "—" : score}</div>
      <div className="muted">{label}</div>
      {score != null && (
        <div className="delta">
          {deltaPts >= 0 ? "+" : ""}
          {deltaPts} pts / {deltaMonths} months
        </div>
      )}
    </div>
  );
}
