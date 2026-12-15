import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";

export {
  CreditReportsPage,
  CreditAccountsPage,
  DisputesPage,
  DebtValidationPage,
} from "./CreditEnginePages";

function PageTitle({ title, notice }: { title: string; notice?: string }) {
  return (
    <div style={{ marginBottom: "1rem" }}>
      <h1 className="brand-serif" style={{ margin: 0, color: "var(--navy)" }}>
        {title}
      </h1>
      {notice && (
        <div className="demo-banner" style={{ marginTop: "0.75rem" }}>
          {notice}
        </div>
      )}
    </div>
  );
}

export function NegotiationsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ negotiations: Array<Record<string, unknown>> }>("/api/debt/negotiations").then((d) => setRows(d.negotiations));
  }, []);
  return (
    <>
      <PageTitle title="Debt Negotiation" notice="In-platform tracking only. No live creditor submissions." />
      <div className="panel">
        <ul>
          {rows.map((r) => (
            <li key={String(r.id)}>
              {String(r.creditorName)} · {String(r.status)} · offered $
              {((Number(r.offeredAmountCents) || 0) / 100).toLocaleString()}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function SettlementsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ settlements: Array<Record<string, unknown>> }>("/api/debt/settlements").then((d) => setRows(d.settlements));
  }, []);
  return (
    <>
      <PageTitle title="Settlement Center" notice="Documentation foundation — not live settlement processing." />
      <div className="panel">
        <ul>
          {rows.map((r) => (
            <li key={String(r.id)}>
              {String(r.creditorName)} · {String(r.status)} · settled $
              {((Number(r.settledAmountCents) || 0) / 100).toLocaleString()}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function CorrespondencePage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ correspondence: Array<Record<string, unknown>> }>("/api/debt/correspondence").then((d) =>
      setRows(d.correspondence),
    );
  }, []);
  return (
    <>
      <PageTitle title="Correspondence" notice="Letter drafting/tracking foundation with mock mail adapter." />
      <div className="panel">
        <ul>
          {rows.map((r) => (
            <li key={String(r.id)}>
              {String(r.subject)} · {String(r.status)} · {String(r.direction)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function FinancialProfilePage() {
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<{ profile: Record<string, unknown> | null }>("/api/financial-profile").then((d) => setProfile(d.profile));
  }, []);
  return (
    <>
      <PageTitle title="Financial Profile" />
      <div className="panel">
        {!profile ? (
          <p className="muted">No financial profile yet.</p>
        ) : (
          <dl>
            <p>Employment: {String(profile.employmentStatus || "—")}</p>
            <p>Monthly income: ${((Number(profile.monthlyIncomeCents) || 0) / 100).toLocaleString()}</p>
            <p>Housing: {String(profile.housingStatus || "—")}</p>
            {profile.isDemo ? <p className="muted">Labeled synthetic demo profile</p> : null}
          </dl>
        )}
      </div>
    </>
  );
}

export function RecoveryPlanPage() {
  return (
    <>
      <PageTitle title="Recovery Plan" notice="Foundation outline — customize after more customer data is available." />
      <div className="panel">
        <ol>
          <li>Upload and review credit reports</li>
          <li>Identify potential inaccuracies for dispute drafting</li>
          <li>Organize negotiation and validation workflows</li>
          <li>Document settlements and correspondence</li>
          <li>Track deadlines and recovery metrics</li>
        </ol>
      </div>
    </>
  );
}

export function AiAdvisorPage() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ insight: string; disclaimer: string; provider: string } | null>(null);

  async function ask(e: FormEvent) {
    e.preventDefault();
    const data = await api<{ insight: string; disclaimer: string; provider: string }>("/api/ai/advise", {
      method: "POST",
      json: { context: "advisor", question },
    });
    setAnswer(data);
  }

  return (
    <>
      <PageTitle title="AI Advisor" notice="Mock AI provider only. Not legal or credit advice." />
      <form className="panel" onSubmit={ask}>
        <div className="field">
          <label htmlFor="q">Ask a question</label>
          <textarea id="q" rows={4} value={question} onChange={(e) => setQuestion(e.target.value)} />
        </div>
        <button className="btn btn-gold" type="submit">
          Get mock insight
        </button>
      </form>
      {answer && (
        <div className="panel" style={{ marginTop: "1rem" }}>
          <p>{answer.insight}</p>
          <p className="muted">
            {answer.disclaimer} (provider: {answer.provider})
          </p>
        </div>
      )}
    </>
  );
}

export function DocumentsPage() {
  const [docs, setDocs] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ documents: Array<Record<string, unknown>> }>("/api/documents").then((d) => setDocs(d.documents));
  }, []);
  return (
    <>
      <PageTitle title="Documents" notice="All uploads are treated as untrusted." />
      <div className="panel">
        <ul>
          {docs.map((d) => (
            <li key={String(d.id)}>
              {String(d.originalFilename)} · {String(d.category)} · {String(d.createdAt).slice(0, 10)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [deadlines, setDeadlines] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ notifications: Array<Record<string, unknown>> }>("/api/notifications").then((d) => setItems(d.notifications));
    api<{ deadlines: Array<Record<string, unknown>> }>("/api/notifications/calendar").then((d) => setDeadlines(d.deadlines));
  }, []);
  return (
    <>
      <PageTitle title="Notifications & Calendar" />
      <div className="grid-2">
        <div className="panel">
          <h3>Notifications</h3>
          <ul>
            {items.map((n) => (
              <li key={String(n.id)}>
                <strong>{String(n.title)}</strong>
                <div className="muted">{String(n.body)}</div>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3>Deadlines</h3>
          <ul>
            {deadlines.map((d) => (
              <li key={String(d.id)}>
                {String(d.title)} · {String(d.dueAt)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export function BillingPage() {
  return (
    <>
      <PageTitle title="Billing" notice="Live payments are disabled. Mock adapter only." />
      <div className="panel">
        <p>No live Stripe or payment processing is configured for this foundation.</p>
      </div>
    </>
  );
}

export function SettingsPage() {
  return (
    <>
      <PageTitle title="Settings" />
      <div className="panel">
        <p>Profile, security, and notification preferences will expand here.</p>
      </div>
    </>
  );
}
