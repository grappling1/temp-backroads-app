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

function money(cents: unknown) {
  return `$${((Number(cents) || 0) / 100).toLocaleString()}`;
}

export function NegotiationsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [strategies, setStrategies] = useState<Array<Record<string, unknown>>>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [flagsCatalog, setFlagsCatalog] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");
  const [boundary, setBoundary] = useState("");
  const [form, setForm] = useState({
    creditAccountId: "",
    strategy: "lump_sum",
    customerStatement: "",
    hardshipNotes: "",
    notes: "",
    explicitFlags: [] as string[],
  });

  async function load() {
    const [list, meta, accts] = await Promise.all([
      api<{ negotiations: Array<Record<string, unknown>>; boundaryNotice: string }>("/api/debt/negotiations"),
      api<{
        strategies: Array<Record<string, unknown>>;
        professionalReviewFlags: Array<Record<string, unknown>>;
        boundaryNotice: string;
      }>("/api/debt/negotiations/meta"),
      api<{ accounts: Array<Record<string, unknown>> }>("/api/accounts"),
    ]);
    setRows(list.negotiations);
    setBoundary(list.boundaryNotice || meta.boundaryNotice);
    setStrategies(meta.strategies);
    setFlagsCatalog(meta.professionalReviewFlags);
    setAccounts(accts.accounts);
  }

  useEffect(() => {
    void load();
  }, []);

  async function openCase(id: string) {
    const data = await api<{ negotiation: Record<string, unknown>; offers: Array<Record<string, unknown>> }>(
      `/api/debt/negotiations/${id}`,
    );
    setSelected(data.negotiation);
    setOffers(data.offers);
  }

  async function createCase(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    try {
      const data = await api<{
        id: string;
        message: string;
        requiresProfessionalReview: boolean;
      }>("/api/debt/negotiations", {
        method: "POST",
        json: {
          creditAccountId: form.creditAccountId || undefined,
          strategy: form.strategy,
          customerStatement: form.customerStatement || undefined,
          hardshipNotes: form.hardshipNotes || undefined,
          notes: form.notes || undefined,
          explicitFlags: form.explicitFlags,
        },
      });
      setMessage(data.message);
      setForm((f) => ({ ...f, customerStatement: "", hardshipNotes: "", notes: "", explicitFlags: [] }));
      await load();
      await openCase(data.id);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    }
  }

  async function setStatus(status: string) {
    if (!selected?.id) return;
    try {
      const notes =
        status === "proposal_ready" && selected.requiresProfessionalReview
          ? "review cleared after professional consult (demo)"
          : undefined;
      const data = await api<{ message?: string }>(`/api/debt/negotiations/${String(selected.id)}/status`, {
        method: "PATCH",
        json: { status, notes },
      });
      setMessage(data.message || `Status → ${status}`);
      await load();
      await openCase(String(selected.id));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Status update failed");
    }
  }

  async function addCounter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected?.id) return;
    const fd = new FormData(e.currentTarget);
    await api(`/api/debt/negotiations/${String(selected.id)}/counteroffer`, {
      method: "POST",
      json: {
        amountCents: Math.round(Number(fd.get("amount") || 0) * 100),
        notes: String(fd.get("notes") || "") || undefined,
      },
    });
    setMessage("Counteroffer recorded for customer review — not an acceptance.");
    e.currentTarget.reset();
    await load();
    await openCase(String(selected.id));
  }

  const lifecycle = [
    "identified",
    "analyzing",
    "proposal_ready",
    "outreach_drafted",
    "awaiting_creditor",
    "counteroffer_received",
    "customer_review",
    "customer_approved",
    "payment_pending_customer",
    "reporting_verification",
    "resolved",
    "declined",
    "withdrawn",
    "referred_professional",
    "closed_unresolved",
  ];

  return (
    <>
      <PageTitle title="Debt Negotiation" notice={boundary || "Mock AI/mail only. No live creditor submissions."} />

      <form className="panel" onSubmit={createCase} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>New negotiation case</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="negAccount">Account</label>
            <select
              id="negAccount"
              value={form.creditAccountId}
              onChange={(e) => setForm((f) => ({ ...f, creditAccountId: e.target.value }))}
              required
            >
              <option value="">Select account</option>
              {accounts.map((a) => (
                <option key={String(a.id)} value={String(a.id)}>
                  {String(a.creditorName)} · {money(a.balanceCents)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="negStrategy">Strategy</label>
            <select
              id="negStrategy"
              value={form.strategy}
              onChange={(e) => setForm((f) => ({ ...f, strategy: e.target.value }))}
            >
              {strategies.map((s) => (
                <option key={String(s.id)} value={String(s.id)}>
                  {String(s.label)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="negStatement">Customer statement</label>
          <textarea
            id="negStatement"
            rows={3}
            value={form.customerStatement}
            onChange={(e) => setForm((f) => ({ ...f, customerStatement: e.target.value }))}
          />
        </div>
        <div className="field">
          <label htmlFor="negHardship">Hardship / capacity notes</label>
          <textarea
            id="negHardship"
            rows={2}
            value={form.hardshipNotes}
            onChange={(e) => setForm((f) => ({ ...f, hardshipNotes: e.target.value }))}
          />
        </div>
        <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "0.85rem", marginBottom: "1rem" }}>
          <legend>Professional review flags</legend>
          <p className="muted" style={{ marginTop: 0 }}>
            Flag lawsuits, judgments, garnishments, bankruptcy, uncertain ownership, or time-barred debts.
          </p>
          {flagsCatalog.map((f) => (
            <label key={String(f.id)} style={{ display: "block", marginBottom: "0.35rem" }}>
              <input
                type="checkbox"
                checked={form.explicitFlags.includes(String(f.id))}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    explicitFlags: e.target.checked
                      ? [...prev.explicitFlags, String(f.id)]
                      : prev.explicitFlags.filter((x) => x !== String(f.id)),
                  }))
                }
              />{" "}
              {String(f.label)}
            </label>
          ))}
        </fieldset>
        <button className="btn btn-gold" type="submit">
          Draft negotiation proposal
        </button>
        {message && <p className="muted">{message}</p>}
      </form>

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Cases</h3>
          <ul>
            {rows.map((r) => (
              <li key={String(r.id)} style={{ marginBottom: "0.45rem" }}>
                <button type="button" className="btn btn-ghost-dark" onClick={() => void openCase(String(r.id))}>
                  {String(r.creditorName)} · {String(r.status)} · {String(r.strategy || "—")}
                  {r.requiresProfessionalReview ? " · REVIEW" : ""}
                  {r.isDemo ? " · demo" : ""}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Case detail</h3>
          {!selected ? (
            <p className="muted">Select a negotiation case.</p>
          ) : (
            <>
              <p>
                <strong>{String(selected.creditorName)}</strong> · {String(selected.status)} · offer{" "}
                {money(selected.offeredAmountCents)} / balance {money(selected.originalBalanceCents)}
              </p>
              {Boolean(selected.requiresProfessionalReview) && (
                <div className="demo-banner">Professional review required before outreach.</div>
              )}
              <ul>
                {((selected.professionalReviewFlags as Array<Record<string, unknown>>) || []).map((f, i) => (
                  <li key={i}>
                    <strong>{String(f.severity)}</strong>: {String(f.message)}
                  </li>
                ))}
              </ul>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.75rem" }}>
                {lifecycle.map((s) => {
                  const active = String(selected.status) === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      className={active ? "btn btn-gold" : "btn btn-ghost-dark"}
                      style={{ minHeight: 28, padding: "0.15rem 0.45rem", fontSize: "0.75rem" }}
                      onClick={() => void setStatus(s)}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
              <h4>{String(selected.outreachSubject || "Outreach draft")}</h4>
              <pre
                style={{
                  whiteSpace: "pre-wrap",
                  background: "var(--off-white)",
                  padding: "0.85rem",
                  borderRadius: 8,
                  fontSize: "0.85rem",
                }}
              >
                {String(selected.outreachBody || "No draft yet")}
              </pre>
              <h4>Offers / counteroffers</h4>
              <ul>
                {offers.map((o) => (
                  <li key={String(o.id)}>
                    {String(o.offerKind)} · {money(o.amountCents)}
                    {o.percentOfBalance != null ? ` · ${o.percentOfBalance}%` : ""} · {String(o.notes || "")}
                  </li>
                ))}
              </ul>
              <form onSubmit={addCounter}>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="counterAmt">Counteroffer (USD)</label>
                    <input id="counterAmt" name="amount" type="number" min={0} step="0.01" required />
                  </div>
                  <div className="field">
                    <label htmlFor="counterNotes">Notes</label>
                    <input id="counterNotes" name="notes" />
                  </div>
                </div>
                <button className="btn btn-ghost-dark" type="submit">
                  Record counteroffer
                </button>
              </form>
              <p className="muted">Draft/tracking only — never accepts binding terms or authorizes payment.</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function SettlementsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [negotiations, setNegotiations] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [message, setMessage] = useState("");
  const [notices, setNotices] = useState({ tax: "", escrow: "" });

  async function load() {
    const [list, negs] = await Promise.all([
      api<{
        settlements: Array<Record<string, unknown>>;
        taxFlagNotice: string;
        noEscrowNotice: string;
      }>("/api/debt/settlements"),
      api<{ negotiations: Array<Record<string, unknown>> }>("/api/debt/negotiations"),
    ]);
    setRows(list.settlements);
    setNotices({ tax: list.taxFlagNotice, escrow: list.noEscrowNotice });
    setNegotiations(negs.negotiations);
  }

  useEffect(() => {
    void load();
  }, []);

  async function openSettlement(id: string) {
    const data = await api<{ settlement: Record<string, unknown> }>(`/api/debt/settlements/${id}`);
    setSelected(data.settlement);
  }

  async function createSettlement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await api<{ id: string; message: string }>("/api/debt/settlements", {
      method: "POST",
      json: {
        negotiationId: String(fd.get("negotiationId") || "") || undefined,
        creditorName: String(fd.get("creditorName") || "") || undefined,
        originalBalanceCents: Math.round(Number(fd.get("original") || 0) * 100) || undefined,
        settledAmountCents: Math.round(Number(fd.get("settled") || 0) * 100),
        feeCents: fd.get("feesPermitted") === "on" ? Math.round(Number(fd.get("fee") || 0) * 100) : undefined,
        feesPermitted: fd.get("feesPermitted") === "on",
        deadlineOn: String(fd.get("deadlineOn") || "") || undefined,
        writtenTerms: String(fd.get("writtenTerms") || "") || undefined,
      },
    });
    setMessage(data.message);
    e.currentTarget.reset();
    await load();
    await openSettlement(data.id);
  }

  async function patch(patchBody: Record<string, unknown>) {
    if (!selected?.id) return;
    try {
      const data = await api<{ message?: string }>(`/api/debt/settlements/${String(selected.id)}`, {
        method: "PATCH",
        json: patchBody,
      });
      setMessage(data.message || "Updated");
      await load();
      await openSettlement(String(selected.id));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Update failed");
    }
  }

  return (
    <>
      <PageTitle
        title="Settlement Center"
        notice="Balances, proposals, approvals, and payment confirmation tracking. Customer pays creditor directly — no escrow. Mock only."
      />

      <div className="panel" style={{ marginBottom: "1rem" }}>
        <p className="muted" style={{ marginTop: 0 }}>
          {notices.escrow}
        </p>
        <p className="muted">{notices.tax}</p>
      </div>

      <form className="panel" onSubmit={createSettlement} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>New settlement worksheet</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="setNeg">Linked negotiation</label>
            <select id="setNeg" name="negotiationId" defaultValue="">
              <option value="">None</option>
              {negotiations.map((n) => (
                <option key={String(n.id)} value={String(n.id)}>
                  {String(n.creditorName)} · {String(n.status)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="setCreditor">Creditor override</label>
            <input id="setCreditor" name="creditorName" />
          </div>
          <div className="field">
            <label htmlFor="setOriginal">Original balance (USD)</label>
            <input id="setOriginal" name="original" type="number" min={0} step="0.01" />
          </div>
          <div className="field">
            <label htmlFor="setSettled">Settled / proposed amount (USD)</label>
            <input id="setSettled" name="settled" type="number" min={0} step="0.01" required />
          </div>
          <div className="field">
            <label htmlFor="setDeadline">Deadline</label>
            <input id="setDeadline" name="deadlineOn" type="date" />
          </div>
          <div className="field">
            <label htmlFor="setFee">Fee (USD, only if permitted)</label>
            <input id="setFee" name="fee" type="number" min={0} step="0.01" />
          </div>
        </div>
        <label style={{ display: "block", marginBottom: "0.75rem" }}>
          <input type="checkbox" name="feesPermitted" /> Fees permitted for this worksheet
        </label>
        <div className="field">
          <label htmlFor="setTerms">Written terms</label>
          <textarea id="setTerms" name="writtenTerms" rows={3} />
        </div>
        <button className="btn btn-gold" type="submit">
          Create settlement worksheet
        </button>
        {message && <p className="muted">{message}</p>}
      </form>

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Settlements</h3>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th align="left">Creditor</th>
                <th align="right">Settled</th>
                <th align="right">Save</th>
                <th align="left">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r.id)} style={{ borderTop: "1px solid var(--border)" }}>
                  <td>
                    <button type="button" className="btn btn-ghost-dark" style={{ minHeight: 30 }} onClick={() => void openSettlement(String(r.id))}>
                      {String(r.creditorName)}
                      {r.isDemo ? " · demo" : ""}
                    </button>
                  </td>
                  <td align="right">{money(r.settledAmountCents)}</td>
                  <td align="right">{money(r.realizedSavingsCents ?? r.projectedSavingsCents)}</td>
                  <td>{String(r.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Settlement detail</h3>
          {!selected ? (
            <p className="muted">Select a settlement.</p>
          ) : (
            <>
              <p>
                <strong>{String(selected.creditorName)}</strong> · {String(selected.status)}
              </p>
              <ul>
                <li>Original: {money(selected.originalBalanceCents)}</li>
                <li>
                  Settled: {money(selected.settledAmountCents)}
                  {selected.settlementPercent != null ? ` (${selected.settlementPercent}%)` : ""}
                </li>
                <li>Projected savings: {money(selected.projectedSavingsCents)}</li>
                <li>Realized savings: {money(selected.realizedSavingsCents)}</li>
                <li>
                  Fees:{" "}
                  {selected.feesPermitted ? money(selected.feeCents) : "not permitted on this worksheet"}
                </li>
                <li>Deadline: {String(selected.deadlineOn || "—")}</li>
                <li>Customer approved: {String(Boolean(selected.customerApproved))}</li>
                <li>Payment confirmed (customer→creditor): {String(Boolean(selected.paymentConfirmed))}</li>
                <li>Reporting verification: {String(selected.reportingVerificationStatus || "—")}</li>
              </ul>
              <div className="demo-banner">Tax consequence flag: {String(selected.taxFlagNotice || notices.tax)}</div>
              <pre
                style={{
                  whiteSpace: "pre-wrap",
                  background: "var(--off-white)",
                  padding: "0.85rem",
                  borderRadius: 8,
                  fontSize: "0.85rem",
                }}
              >
                {String(selected.writtenTerms || "")}
              </pre>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                <button className="btn btn-ghost-dark" type="button" onClick={() => void patch({ customerApproved: true })}>
                  Customer approve terms
                </button>
                <button
                  className="btn btn-ghost-dark"
                  type="button"
                  onClick={() =>
                    void patch({
                      paymentConfirmed: true,
                      paymentConfirmationNotes: "Customer confirmed direct payment to creditor (demo)",
                    })
                  }
                >
                  Confirm customer payment
                </button>
                <button
                  className="btn btn-ghost-dark"
                  type="button"
                  onClick={() =>
                    void patch({
                      reportingVerificationStatus: "verified",
                      reportingVerificationNotes: "Post-settlement reporting checked in-platform (demo)",
                      status: "completed",
                    })
                  }
                >
                  Mark reporting verified
                </button>
              </div>
              <p className="muted">{String(selected.noEscrowNotice || notices.escrow)}</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
