import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { ScoreGauge } from "../../components/ScoreGauge";

type Overview = {
  demonstration: boolean;
  demonstrationNotice: string;
  scores: Array<{
    bureau: string;
    score: number | null;
    label: string;
    deltaPts: number;
    deltaMonths: number;
  }>;
  history: Array<{ bureau: string; score: number; captured_on: string }>;
  metrics: {
    totalOutstandingDebt: number;
    documentedPotentialErrors: number;
    activeDisputes: number;
    activeNegotiations: number;
    debtResolved: number;
    settlementSavings: number;
  };
  insight?: { message: string; ctaLabel?: string; ctaHref?: string };
  activities: Array<{ id: string; title: string; occurredAt: string }>;
  deadlines: Array<{ id: string; title: string; dueAt: string }>;
  unreadNotifications: number;
};

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(
    cents / 100,
  );
}

export function OverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Overview>("/api/dashboard/overview")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  if (error) return <p style={{ color: "var(--danger)" }}>{error}</p>;
  if (!data) return <p className="muted">Loading dashboard…</p>;

  const months = [...new Set(data.history.map((h) => h.captured_on.slice(0, 7)))];

  return (
    <>
      <div className="app-topbar">
        <div>
          <h1>Your Financial Recovery</h1>
          <p className="subtitle">Demonstration dashboard</p>
        </div>
        <div className="topbar-tools">
          <span className="muted">Demo Account</span>
          {data.unreadNotifications > 0 && <span className="badge">{data.unreadNotifications}</span>}
        </div>
      </div>

      <div className="demo-banner">{data.demonstrationNotice}</div>

      <div className="dash-grid">
        <div>
          <div className="score-row">
            {data.scores.map((s) => (
              <ScoreGauge
                key={s.bureau}
                bureau={s.bureau}
                score={s.score}
                label={s.label}
                deltaPts={s.deltaPts}
                deltaMonths={s.deltaMonths}
              />
            ))}
          </div>

          <div className="history-panel">
            <h3>Credit Score History</h3>
            <svg viewBox="0 0 560 180" width="100%" height="180" role="img" aria-label="Score history chart">
              <line x1="40" y1="20" x2="40" y2="150" stroke="#e4e7ec" />
              <line x1="40" y1="150" x2="540" y2="150" stroke="#e4e7ec" />
              {(["equifax", "experian", "transunion"] as const).map((bureau, idx) => {
                const color = ["#C9A34E", "#102C46", "#98A2B3"][idx];
                const points = months
                  .map((m, i) => {
                    const row = data.history.find((h) => h.bureau === bureau && h.captured_on.startsWith(m));
                    if (!row) return null;
                    const x = 40 + (i / Math.max(months.length - 1, 1)) * 500;
                    const y = 150 - ((row.score - 500) / 150) * 120;
                    return `${x},${y}`;
                  })
                  .filter(Boolean)
                  .join(" ");
                return <polyline key={bureau} fill="none" stroke={color} strokeWidth="3" points={points} />;
              })}
              {months.map((m, i) => (
                <text
                  key={m}
                  x={40 + (i / Math.max(months.length - 1, 1)) * 500}
                  y={170}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#667085"
                >
                  {m.slice(5)}
                </text>
              ))}
            </svg>
          </div>
        </div>

        <aside className="metrics-list">
          <h3>Financial Recovery Metrics</h3>
          <dl>
            <div>
              <dt>Total outstanding debt</dt>
              <dd>{money(data.metrics.totalOutstandingDebt)}</dd>
            </div>
            <div>
              <dt>Documented potential errors</dt>
              <dd>{data.metrics.documentedPotentialErrors}</dd>
            </div>
            <div>
              <dt>Active disputes</dt>
              <dd>{data.metrics.activeDisputes}</dd>
            </div>
            <div>
              <dt>Active negotiations</dt>
              <dd>{data.metrics.activeNegotiations}</dd>
            </div>
            <div>
              <dt>Debt resolved</dt>
              <dd>{money(data.metrics.debtResolved)}</dd>
            </div>
            <div>
              <dt>Settlement savings</dt>
              <dd>{money(data.metrics.settlementSavings)}</dd>
            </div>
          </dl>
        </aside>
      </div>

      {data.insight && (
        <div className="ai-banner">
          <div>
            <strong>AI Financial Recovery Advisor</strong>
            <span>{data.insight.message}</span>
          </div>
          <Link className="btn" style={{ background: "var(--navy)", color: "white" }} to={data.insight.ctaHref || "/app/disputes"}>
            {data.insight.ctaLabel || "Review"}
          </Link>
        </div>
      )}

      <div className="quick-grid">
        {[
          ["/app/credit-reports", "Credit Reports"],
          ["/app/disputes", "Dispute Center"],
          ["/app/negotiations", "Negotiations"],
          ["/app/correspondence", "Correspondence"],
          ["/app/financial-profile", "Financial Profile"],
          ["/app/ai-advisor", "AI Advisor"],
        ].map(([to, label]) => (
          <Link key={to} className="quick-card" to={to}>
            <div className="icon">◆</div>
            <div>{label}</div>
          </Link>
        ))}
      </div>

      <div className="bottom-grid">
        <section className="panel list-panel">
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.75rem" }}>
            <h3 className="brand-serif" style={{ margin: 0, color: "var(--navy)" }}>
              Recent Activity
            </h3>
            <Link to="/app/notifications">View All Activity</Link>
          </div>
          <ul>
            {data.activities.map((a) => (
              <li key={a.id}>
                <span>{a.title}</span>
                <time>{a.occurredAt.slice(0, 10)}</time>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel list-panel">
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.75rem" }}>
            <h3 className="brand-serif" style={{ margin: 0, color: "var(--navy)" }}>
              Upcoming Deadlines
            </h3>
            <Link to="/app/notifications">View Calendar</Link>
          </div>
          <ul>
            {data.deadlines.map((d) => (
              <li key={d.id}>
                <span>{d.title}</span>
                <time>{d.dueAt}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
