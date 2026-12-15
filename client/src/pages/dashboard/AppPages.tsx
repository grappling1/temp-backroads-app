import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";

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

export function CreditReportsPage() {
  const [reports, setReports] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const data = await api<{ reports: Array<Record<string, unknown>> }>("/api/documents/credit-reports");
    setReports(data.reports);
  }

  useEffect(() => {
    void load();
  }, []);

  async function onUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("category", "credit_report");
    const token = localStorage.getItem("tci_token");
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Upload failed");
      return;
    }
    setMessage("Uploaded and treated as untrusted. No bureau scrape performed.");
    e.currentTarget.reset();
    await load();
  }

  return (
    <>
      <PageTitle
        title="Credit Reports"
        notice="Upload your own documents only. We do not collect bureau passwords or scrape bureaus."
      />
      <form className="panel" onSubmit={onUpload} style={{ marginBottom: "1rem" }}>
        <div className="field">
          <label htmlFor="file">Report file</label>
          <input id="file" name="file" type="file" required />
        </div>
        <div className="field">
          <label htmlFor="bureau">Bureau (optional)</label>
          <select id="bureau" name="bureau" defaultValue="">
            <option value="">Unspecified</option>
            <option value="equifax">Equifax</option>
            <option value="experian">Experian</option>
            <option value="transunion">TransUnion</option>
          </select>
        </div>
        <button className="btn btn-gold" type="submit">
          Upload report
        </button>
        {message && <p className="muted">{message}</p>}
      </form>
      <div className="panel">
        {reports.length === 0 ? (
          <p className="muted">No reports uploaded yet.</p>
        ) : (
          <ul>
            {reports.map((r) => (
              <li key={String(r.id)}>
                {String(r.originalFilename)} · {String(r.status)} · {String(r.uploadedAt).slice(0, 10)}
                {r.isDemo ? " · demo" : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function CreditAccountsPage() {
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ accounts: Array<Record<string, unknown>> }>("/api/accounts").then((d) => setAccounts(d.accounts));
  }, []);
  return (
    <>
      <PageTitle title="Credit Accounts" notice="Balances may include labeled synthetic demo data." />
      <div className="panel">
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th align="left">Creditor</th>
              <th align="left">Type</th>
              <th align="left">Status</th>
              <th align="right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={String(a.id)} style={{ borderTop: "1px solid var(--border)" }}>
                <td>{String(a.creditorName)}</td>
                <td>{String(a.accountType)}</td>
                <td>{String(a.accountStatus)}</td>
                <td align="right">${(Number(a.balanceCents) / 100).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function DisputesPage() {
  const [cases, setCases] = useState<Array<Record<string, unknown>>>([]);
  const [reason, setReason] = useState("inaccurate_balance");
  const [summary, setSummary] = useState("");

  async function load() {
    const data = await api<{ cases: Array<Record<string, unknown>> }>("/api/disputes");
    setCases(data.cases);
  }

  useEffect(() => {
    void load();
  }, []);

  async function createDispute(e: FormEvent) {
    e.preventDefault();
    await api("/api/disputes", { method: "POST", json: { reason, summary } });
    setSummary("");
    await load();
  }

  return (
    <>
      <PageTitle title="Dispute Center" notice="Skeleton engine only — no live bureau submissions." />
      <form className="panel" onSubmit={createDispute} style={{ marginBottom: "1rem" }}>
        <div className="field">
          <label htmlFor="reason">Reason</label>
          <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="not_mine">Not mine</option>
            <option value="inaccurate_balance">Inaccurate balance</option>
            <option value="late_payment">Late payment</option>
            <option value="duplicate">Duplicate</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="summary">Summary</label>
          <textarea id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} />
        </div>
        <button className="btn btn-gold" type="submit">
          Draft dispute
        </button>
      </form>
      <div className="panel">
        <ul>
          {cases.map((c) => (
            <li key={String(c.id)} style={{ marginBottom: "0.55rem" }}>
              <strong>{String(c.reason)}</strong> · {String(c.status)} · {String(c.creditorName || "Unspecified")}
              {c.isDemo ? " · demo" : ""}
            </li>
          ))}
        </ul>
      </div>
    </>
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
