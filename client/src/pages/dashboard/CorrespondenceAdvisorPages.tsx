import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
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

export function CorrespondencePage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [templates, setTemplates] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [versions, setVersions] = useState<Array<Record<string, unknown>>>([]);
  const [timeline, setTimeline] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editSubject, setEditSubject] = useState("");

  async function load() {
    const [list, tpls] = await Promise.all([
      api<{ correspondence: Array<Record<string, unknown>> }>("/api/correspondence"),
      api<{ templates: Array<Record<string, unknown>> }>("/api/correspondence/templates"),
    ]);
    setRows(list.correspondence);
    setTemplates(tpls.templates);
  }

  useEffect(() => {
    void load();
  }, []);

  async function openItem(id: string) {
    const data = await api<{
      item: Record<string, unknown>;
      versions: Array<Record<string, unknown>>;
      timeline: Array<Record<string, unknown>>;
    }>(`/api/correspondence/${id}`);
    setSelected(data.item);
    setVersions(data.versions);
    setTimeline(data.timeline);
    setEditSubject(String(data.item.subject || ""));
    setEditBody(String(data.item.body || ""));
  }

  async function createDraft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data = await api<{ id: string; message: string }>("/api/correspondence/draft", {
      method: "POST",
      json: {
        templateId: String(fd.get("templateId") || "") || undefined,
        creditorName: String(fd.get("creditorName") || "") || undefined,
        accountNumberLast4: String(fd.get("last4") || "") || undefined,
        customerStatement: String(fd.get("customerStatement") || "") || undefined,
        recipientEmail: String(fd.get("recipientEmail") || "") || undefined,
        channel: String(fd.get("channel") || "email"),
        recipientAddress: String(fd.get("address") || "")
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
      },
    });
    setMessage(data.message);
    form.reset();
    await load();
    await openItem(data.id);
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!selected?.id) return;
    await api(`/api/correspondence/${String(selected.id)}`, {
      method: "PATCH",
      json: { subject: editSubject, body: editBody, changeNote: "Customer edit in UI" },
    });
    setMessage("Edits saved with version history.");
    await openItem(String(selected.id));
    await load();
  }

  async function generatePdf() {
    if (!selected?.id) return;
    const data = await api<{ message?: string; notice?: string; filename: string }>(
      `/api/correspondence/${String(selected.id)}/pdf`,
      { method: "POST", json: {} },
    );
    setMessage(data.notice || `PDF draft: ${data.filename}`);
    await openItem(String(selected.id));
  }

  async function enableEsign() {
    if (!selected?.id) return;
    const data = await api<{ message: string }>(`/api/correspondence/${String(selected.id)}/esign-hook`, {
      method: "POST",
      json: { enable: true, provider: "mock-esign" },
    });
    setMessage(data.message);
    await openItem(String(selected.id));
  }

  async function authorizeSend() {
    if (!selected?.id) return;
    try {
      const data = await api<{ message: string }>(`/api/correspondence/${String(selected.id)}/authorize-send`, {
        method: "POST",
        json: {
          channel: selected.channel || "email",
          mailProvider: "mock",
          acknowledgeNotLive: true,
        },
      });
      setMessage(data.message);
      await openItem(String(selected.id));
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Send failed");
    }
  }

  async function addIncoming(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data = await api<{ id: string; requiresSenderVerification: boolean; analysis: Record<string, unknown> }>(
      "/api/correspondence/incoming",
      {
        method: "POST",
        json: {
          subject: String(fd.get("subject")),
          body: String(fd.get("body")),
          senderName: String(fd.get("senderName") || "") || undefined,
        },
      },
    );
    setMessage(
      data.requiresSenderVerification
        ? `Incoming analyzed — sender verification required (${String((data.analysis.letterType as string) || "")}).`
        : `Incoming analyzed as ${String(data.analysis.letterType)}.`,
    );
    form.reset();
    await load();
    await openItem(data.id);
  }

  async function verifySender(verified: boolean) {
    if (!selected?.id) return;
    await api(`/api/correspondence/${String(selected.id)}/verify-sender`, {
      method: "PATCH",
      json: { verified, note: verified ? "Customer verified sender" : "Marked unverified" },
    });
    setMessage(verified ? "Sender verified." : "Sender left unverified.");
    await openItem(String(selected.id));
  }

  return (
    <>
      <PageTitle
        title="Correspondence"
        notice="Shared letter engine: templates, edits, PDF mock, e-sign hooks, mock/certified mail stubs. Live mail not enabled."
      />

      <form className="panel" onSubmit={createDraft} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>New outbound draft</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="templateId">Template</label>
            <select id="templateId" name="templateId" defaultValue="dispute_general">
              {templates.map((t) => (
                <option key={String(t.id)} value={String(t.id)}>
                  {String(t.label)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="channel">Channel</label>
            <select id="channel" name="channel" defaultValue="email">
              <option value="email">Email (mock)</option>
              <option value="physical">Physical (mock)</option>
              <option value="certified">Certified (mock)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="creditorName">Creditor / recipient</label>
            <input id="creditorName" name="creditorName" />
          </div>
          <div className="field">
            <label htmlFor="last4">Account last4</label>
            <input id="last4" name="last4" maxLength={4} />
          </div>
          <div className="field">
            <label htmlFor="recipientEmail">Recipient email</label>
            <input id="recipientEmail" name="recipientEmail" type="email" />
          </div>
          <div className="field">
            <label htmlFor="address">Mailing address (one line per row)</label>
            <textarea id="address" name="address" rows={2} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="customerStatement">Customer statement</label>
          <textarea id="customerStatement" name="customerStatement" rows={3} />
        </div>
        <button className="btn btn-gold" type="submit">
          Draft from template
        </button>
      </form>

      <form className="panel" onSubmit={addIncoming} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>Log incoming (untrusted)</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="inSubject">Subject</label>
            <input id="inSubject" name="subject" required />
          </div>
          <div className="field">
            <label htmlFor="senderName">Sender name</label>
            <input id="senderName" name="senderName" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="inBody">Body</label>
          <textarea id="inBody" name="body" rows={3} required />
        </div>
        <button className="btn btn-ghost-dark" type="submit">
          Analyze incoming
        </button>
      </form>

      {message && (
        <p className="muted" style={{ marginBottom: "1rem" }}>
          {message}
        </p>
      )}

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Mailbox</h3>
          <ul>
            {rows.map((r) => (
              <li key={String(r.id)} style={{ marginBottom: "0.4rem" }}>
                <button type="button" className="btn btn-ghost-dark" onClick={() => void openItem(String(r.id))}>
                  {String(r.direction)} · {String(r.status)} · {String(r.subject)}
                  {r.isDemo ? " · demo" : ""}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Letter detail</h3>
          {!selected ? (
            <p className="muted">Select a letter.</p>
          ) : (
            <>
              <p>
                <strong>{String(selected.direction)}</strong> · {String(selected.status)} · channel{" "}
                {String(selected.channel)}
              </p>
              {selected.direction === "inbound" && (
                <div className="demo-banner">
                  Untrusted incoming
                  {selected.requiresSenderVerification ? " — verify sender before acting." : "."}
                  {selected.analysis ? (
                    <div>
                      Type: {String((selected.analysis as Record<string, unknown>).letterType)} ·{" "}
                      {String((selected.analysis as Record<string, unknown>).summary)}
                    </div>
                  ) : null}
                  <div style={{ marginTop: "0.5rem" }}>
                    <button className="btn btn-ghost-dark" type="button" onClick={() => void verifySender(true)}>
                      Verify sender
                    </button>
                  </div>
                </div>
              )}
              {selected.direction === "outbound" && (
                <form onSubmit={saveEdit}>
                  <div className="field">
                    <label htmlFor="editSub">Subject</label>
                    <input id="editSub" value={editSubject} onChange={(e) => setEditSubject(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="editBody">Body</label>
                    <textarea id="editBody" rows={8} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                    <button className="btn btn-ghost-dark" type="submit">
                      Save edit
                    </button>
                    <button className="btn btn-ghost-dark" type="button" onClick={() => void generatePdf()}>
                      Generate mock PDF
                    </button>
                    <button className="btn btn-ghost-dark" type="button" onClick={() => void enableEsign()}>
                      E-sign hook (stub)
                    </button>
                    <button className="btn btn-gold" type="button" onClick={() => void authorizeSend()}>
                      Authorize mock send
                    </button>
                  </div>
                </form>
              )}
              {selected.direction === "inbound" && (
                <pre style={{ whiteSpace: "pre-wrap", background: "var(--off-white)", padding: "0.85rem", borderRadius: 8 }}>
                  {String(selected.body)}
                </pre>
              )}
              <h4>Version history</h4>
              <ul>
                {versions.map((v) => (
                  <li key={String(v.id)}>
                    v{String(v.versionNumber)}
                    {v.authorizedSend ? " · authorized send" : ""} · {String(v.changeNote || "")}
                  </li>
                ))}
              </ul>
              <h4>Timeline</h4>
              <ul>
                {timeline.map((ev) => (
                  <li key={String(ev.id)}>
                    {String(ev.eventType)} · {String(ev.createdAt).slice(0, 19)}
                  </li>
                ))}
              </ul>
              {selected.mailTrackingNumber ? (
                <p className="muted">
                  Tracking: {String(selected.mailTrackingNumber)} ({String(selected.mailProvider)} /{" "}
                  {String(selected.mailStatus)})
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function AiAdvisorPage() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Record<string, unknown> | null>(null);
  const [playbook, setPlaybook] = useState<Record<string, unknown> | null>(null);
  const [usage, setUsage] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const [manual, u] = await Promise.all([
      api<{ recommendations: Array<Record<string, unknown>>; context: Record<string, unknown> }>(
        "/api/ai/manual-playbook",
      ),
      api<{ usage: Array<Record<string, unknown>> }>("/api/ai/usage"),
    ]);
    setPlaybook(manual as unknown as Record<string, unknown>);
    setUsage(u.usage);
  }

  useEffect(() => {
    void load();
  }, []);

  async function ask(e: FormEvent) {
    e.preventDefault();
    const data = await api<Record<string, unknown>>("/api/ai/advise", {
      method: "POST",
      json: { context: "advisor", question, useCustomerContext: true },
    });
    setAnswer(data);
    setMessage("");
    await load();
  }

  async function convert(rec: Record<string, unknown>, usageId?: string) {
    const data = await api<{ message: string }>("/api/ai/convert-recommendation", {
      method: "POST",
      json: {
        usageId,
        recommendationId: String(rec.id),
        workflow: String(rec.workflow),
        href: String(rec.href),
        title: String(rec.title),
      },
    });
    setMessage(data.message);
    await load();
  }

  const recommendations =
    ((answer?.recommendations as Array<Record<string, unknown>>) ||
      (playbook?.recommendations as Array<Record<string, unknown>>) ||
      []) as Array<Record<string, unknown>>;

  return (
    <>
      <PageTitle
        title="AI Financial Recovery Advisor"
        notice="Mock AI with authorized customer context. Approve recommendations to convert into workflows. Not legal/financial advice."
      />

      <form className="panel" onSubmit={ask} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>Interactive advisor</h3>
        <div className="field">
          <label htmlFor="q">Ask a question (optional — leave blank for context briefing)</label>
          <textarea id="q" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} />
        </div>
        <button className="btn btn-gold" type="submit">
          Get mock insight
        </button>
      </form>

      {answer && (
        <div className="panel" style={{ marginBottom: "1rem" }}>
          <p>{String(answer.insight)}</p>
          <p className="muted">{String(answer.disclaimer)}</p>
        </div>
      )}

      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>Manual playbook (no chat required)</h3>
        {playbook?.context ? (
          <p className="muted">
            Context: {String((playbook.context as Record<string, unknown>).accountCount)} accounts · open disputes{" "}
            {String((playbook.context as Record<string, unknown>).openDisputes)} · open negotiations{" "}
            {String((playbook.context as Record<string, unknown>).openNegotiations)}
          </p>
        ) : null}
        <ul>
          {recommendations.map((r) => (
            <li key={String(r.id)} style={{ marginBottom: "0.65rem" }}>
              <strong>{String(r.title)}</strong> — {String(r.rationale)}{" "}
              <button
                type="button"
                className="btn btn-ghost-dark"
                style={{ minHeight: 30 }}
                onClick={() => void convert(r, answer?.id ? String(answer.id) : undefined)}
              >
                Approve → workflow
              </button>{" "}
              <Link to={String(r.href)}>Open</Link>
            </li>
          ))}
        </ul>
        {message && <p className="muted">{message}</p>}
      </div>

      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Usage tracking</h3>
        <ul>
          {usage.map((u) => (
            <li key={String(u.id)}>
              {String(u.createdAt).slice(0, 19)} · {String(u.provider)} ·{" "}
              {String(u.question || u.insight).slice(0, 80)}
              {u.convertedWorkflow ? " · converted" : ""}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function RecoveryPlanPage() {
  const [plan, setPlan] = useState<Record<string, unknown> | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const data = await api<{ plan: Record<string, unknown>; notice: string }>("/api/recovery/plan");
    setPlan(data.plan);
  }

  useEffect(() => {
    void load();
  }, []);

  async function markMilestoneDone(id: string) {
    if (!plan) return;
    const milestones = ((plan.milestones as Array<Record<string, unknown>>) || []).map((m) =>
      String(m.id) === id ? { ...m, status: "done" } : m,
    );
    const actual = {
      ...(plan.actualProgress as Record<string, unknown>),
      milestonesCompleted: milestones.filter((m) => m.status === "done").length,
    };
    await api("/api/recovery/plan", {
      method: "PUT",
      json: { milestones, actualProgress: actual },
    });
    setMessage("Milestone updated. Actual progress refreshed.");
    await load();
  }

  if (!plan) {
    return (
      <>
        <PageTitle title="Recovery Plan" />
        <p className="muted">Loading…</p>
      </>
    );
  }

  const budget = (plan.budget || {}) as Record<string, unknown>;
  const projected = (plan.projectedProgress || {}) as Record<string, unknown>;
  const actual = (plan.actualProgress || {}) as Record<string, unknown>;

  return (
    <>
      <PageTitle
        title="Recovery Plan"
        notice="Income, expenses, budget, debt prioritization, goals, and milestones — no bank connectivity required."
      />
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>Budget snapshot</h3>
        <p>
          Income ${((Number(budget.monthlyIncomeCents) || 0) / 100).toLocaleString()} · Expenses $
          {((Number(budget.monthlyExpensesCents) || 0) / 100).toLocaleString()} · Surplus $
          {((Number(budget.monthlySurplusCents) || 0) / 100).toLocaleString()}
        </p>
        <ul>
          {((budget.categories as Array<Record<string, unknown>>) || []).map((c, i) => (
            <li key={i}>
              {String(c.name)}: ${((Number(c.cents) || 0) / 100).toLocaleString()}
            </li>
          ))}
        </ul>
        <p className="muted">Bank connectivity required: {String(Boolean(plan.bankConnectivityRequired))}</p>
      </div>

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Goals</h3>
          <ul>
            {((plan.goals as Array<Record<string, unknown>>) || []).map((g) => (
              <li key={String(g.id)}>
                {String(g.label)} · {String(g.status)}
              </li>
            ))}
          </ul>
          <h3>Debt prioritization</h3>
          <ul>
            {((plan.debtPrioritization as Array<Record<string, unknown>>) || []).map((d) => (
              <li key={String(d.accountId)}>
                #{String(d.priority)} {String(d.creditorName)} · $
                {((Number(d.balanceCents) || 0) / 100).toLocaleString()} — {String(d.reason)}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Milestones</h3>
          <ul>
            {((plan.milestones as Array<Record<string, unknown>>) || []).map((m) => (
              <li key={String(m.id)} style={{ marginBottom: "0.45rem" }}>
                {String(m.label)} · {String(m.status)}{" "}
                {m.status !== "done" ? (
                  <button
                    type="button"
                    className="btn btn-ghost-dark"
                    style={{ minHeight: 28 }}
                    onClick={() => void markMilestoneDone(String(m.id))}
                  >
                    Mark done
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <h3>Projected vs actual</h3>
          <p>
            Projected {String(projected.months)}-mo paydown: $
            {((Number(projected.projectedDebtPaydownCents) || 0) / 100).toLocaleString()}
          </p>
          <p>
            Actual paydown: ${((Number(actual.debtPaydownCents) || 0) / 100).toLocaleString()} · milestones completed{" "}
            {String(actual.milestonesCompleted || 0)}
          </p>
          {message && <p className="muted">{message}</p>}
          <p className="muted">{String(plan.notes || "")}</p>
        </div>
      </div>
    </>
  );
}
