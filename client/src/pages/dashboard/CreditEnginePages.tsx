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
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    report: Record<string, unknown>;
    items: Array<Record<string, unknown>>;
  } | null>(null);
  const [flags, setFlags] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");
  const [ack, setAck] = useState(false);
  const [corrections, setCorrections] = useState<Record<string, string>>({});

  async function load() {
    const data = await api<{ reports: Array<Record<string, unknown>>; annualCreditReportNotice: string }>(
      "/api/reports",
    );
    setReports(data.reports);
    setNotice(data.annualCreditReportNotice);
    const flagData = await api<{ flags: Array<Record<string, unknown>> }>("/api/reports/meta/cross-bureau-flags");
    setFlags(flagData.flags);
  }

  useEffect(() => {
    void load();
  }, []);

  async function openReport(id: string) {
    setSelectedId(id);
    const data = await api<{ report: Record<string, unknown>; items: Array<Record<string, unknown>> }>(
      `/api/reports/${id}`,
    );
    setDetail(data);
    const initial: Record<string, string> = {};
    for (const item of data.items) {
      initial[String(item.id)] = String(item.correctedValue || item.extractedValue || "");
    }
    setCorrections(initial);
  }

  async function onUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    const fd = new FormData(e.currentTarget);
    fd.set("annualCreditReportNoticeAck", ack ? "true" : "false");
    const token = localStorage.getItem("tci_token");
    const res = await fetch("/api/reports/upload", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Upload failed");
      return;
    }
    setMessage(data.message || "Uploaded");
    e.currentTarget.reset();
    setAck(false);
    await load();
    if (data.id) await openReport(data.id);
  }

  async function saveCorrections() {
    if (!selectedId) return;
    await api(`/api/reports/${selectedId}/corrections`, {
      method: "PATCH",
      json: {
        itemCorrections: Object.entries(corrections).map(([itemId, correctedValue]) => ({
          itemId,
          correctedValue,
        })),
      },
    });
    setMessage("Corrections saved. Confirm before any external use.");
    await openReport(selectedId);
  }

  async function confirmReport() {
    if (!selectedId) return;
    const data = await api<{ message: string; importedAccounts: number }>(`/api/reports/${selectedId}/confirm`, {
      method: "POST",
      json: {},
    });
    setMessage(`${data.message} Imported accounts: ${data.importedAccounts}`);
    await load();
    await openReport(selectedId);
  }

  return (
    <>
      <PageTitle
        title="Credit Reports"
        notice="Upload PDF/images only. Mock OCR/AI extraction. No bureau scraping or bureau passwords."
      />
      <div className="panel" style={{ marginBottom: "1rem", borderColor: "var(--gold)" }}>
        <strong>AnnualCreditReport.com notice</strong>
        <p className="muted" style={{ marginBottom: 0 }}>
          {notice ||
            "Obtain free annual credit reports at AnnualCreditReport.com — the only federally authorized source for free annual reports."}
        </p>
      </div>

      <form className="panel" onSubmit={onUpload} style={{ marginBottom: "1rem" }}>
        <div className="field">
          <label htmlFor="file">Credit report (PDF or image)</label>
          <input id="file" name="file" type="file" accept=".pdf,image/*" required />
        </div>
        <div className="field">
          <label htmlFor="bureau">Bureau hint (optional)</label>
          <select id="bureau" name="bureau" defaultValue="">
            <option value="">Unspecified</option>
            <option value="equifax">Equifax</option>
            <option value="experian">Experian</option>
            <option value="transunion">TransUnion</option>
          </select>
        </div>
        <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", marginBottom: "1rem" }}>
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>
            I acknowledge the AnnualCreditReport.com notice and that Treydora does not scrape bureaus or collect
            bureau passwords.
          </span>
        </label>
        <button className="btn btn-gold" type="submit" disabled={!ack}>
          Upload &amp; extract
        </button>
        {message && <p className="muted">{message}</p>}
      </form>

      {flags.length > 0 && (
        <div className="panel" style={{ marginBottom: "1rem" }}>
          <h3 style={{ marginTop: 0 }}>Cross-bureau inconsistency flags</h3>
          <p className="muted">For customer review only — not invented errors.</p>
          <ul>
            {flags.map((f) => (
              <li key={String(f.id)}>
                <strong>{String(f.severity)}</strong>: {String(f.message)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Reports</h3>
          {reports.length === 0 ? (
            <p className="muted">No reports yet.</p>
          ) : (
            <ul>
              {reports.map((r) => (
                <li key={String(r.id)} style={{ marginBottom: "0.5rem" }}>
                  <button type="button" className="btn btn-ghost-dark" onClick={() => void openReport(String(r.id))}>
                    {String(r.originalFilename)} · {String(r.status)}
                    {r.customerConfirmed ? " · confirmed" : ""}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Extraction review</h3>
          {!detail ? (
            <p className="muted">Select a report to review confidence scores and source pages.</p>
          ) : (
            <>
              <p className="muted">
                Status: {String(detail.report.status)} · Confirmed: {String(Boolean(detail.report.customerConfirmed))}
              </p>
              <div style={{ maxHeight: 360, overflow: "auto" }}>
                {detail.items.map((item) => (
                  <div key={String(item.id)} style={{ marginBottom: "0.75rem", borderBottom: "1px solid var(--border)", paddingBottom: "0.5rem" }}>
                    <div>
                      <strong>{String(item.label)}</strong>{" "}
                      <span className="muted">
                        conf {(Number(item.confidence) * 100).toFixed(0)}% · p.{String(item.sourcePage)}
                      </span>
                    </div>
                    <input
                      value={corrections[String(item.id)] || ""}
                      onChange={(e) =>
                        setCorrections((prev) => ({ ...prev, [String(item.id)]: e.target.value }))
                      }
                      style={{ width: "100%", marginTop: "0.35rem" }}
                    />
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
                <button className="btn btn-ghost-dark" type="button" onClick={() => void saveCorrections()}>
                  Save corrections
                </button>
                <button className="btn btn-gold" type="button" onClick={() => void confirmReport()}>
                  Confirm for internal use
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function CreditAccountsPage() {
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [duplicates, setDuplicates] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const data = await api<{ accounts: Array<Record<string, unknown>> }>("/api/accounts");
    setAccounts(data.accounts);
    const dups = await api<{ candidates: Array<Record<string, unknown>> }>("/api/accounts/tools/duplicates");
    setDuplicates(dups.candidates);
  }

  useEffect(() => {
    void load();
  }, []);

  async function openAccount(id: string) {
    const data = await api<{
      account: Record<string, unknown>;
      history: Array<Record<string, unknown>>;
      sources: Array<Record<string, unknown>>;
    }>(`/api/accounts/${id}`);
    setSelected(data as unknown as Record<string, unknown>);
  }

  async function addManual(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await api("/api/accounts", {
      method: "POST",
      json: {
        creditorName: String(fd.get("creditorName")),
        accountType: String(fd.get("accountType") || "manual_debt"),
        accountStatus: String(fd.get("accountStatus") || "open"),
        balanceCents: Math.round(Number(fd.get("balance") || 0) * 100),
        accountNumberLast4: String(fd.get("last4") || "") || undefined,
        openedOn: String(fd.get("openedOn") || "") || undefined,
        isCollection: fd.get("isCollection") === "on",
        notes: String(fd.get("notes") || "") || undefined,
      },
    });
    e.currentTarget.reset();
    setMessage("Manual debt added.");
    await load();
  }

  async function merge(keepId: string, mergeId: string) {
    await api("/api/accounts/tools/merge-duplicates", {
      method: "POST",
      json: { keepId, mergeId },
    });
    setMessage("Duplicate linked. Source row preserved.");
    await load();
  }

  const detail = selected as
    | {
        account: Record<string, unknown>;
        history: Array<Record<string, unknown>>;
        sources: Array<Record<string, unknown>>;
      }
    | null;

  async function saveAccountEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const accountId = detail?.account?.id;
    if (!accountId) return;
    const fd = new FormData(e.currentTarget);
    await api(`/api/accounts/${String(accountId)}`, {
      method: "PATCH",
      json: {
        balanceCents: Math.round(Number(fd.get("balance") || 0) * 100),
        accountStatus: String(fd.get("accountStatus") || "") || undefined,
        notes: String(fd.get("notes") || "") || undefined,
      },
    });
    setMessage("Account updated. History event recorded.");
    await load();
    await openAccount(String(accountId));
  }

  return (
    <>
      <PageTitle
        title="Credit Accounts"
        notice="Centralized accounts with history and source preservation. Duplicate matching does not destroy source data."
      />

      <form className="panel" onSubmit={addManual} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>Manual debt add</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="creditorName">Creditor</label>
            <input id="creditorName" name="creditorName" required />
          </div>
          <div className="field">
            <label htmlFor="balance">Balance (USD)</label>
            <input id="balance" name="balance" type="number" min={0} step="0.01" defaultValue={0} />
          </div>
          <div className="field">
            <label htmlFor="last4">Account last4</label>
            <input id="last4" name="last4" maxLength={4} />
          </div>
          <div className="field">
            <label htmlFor="openedOn">Opened on</label>
            <input id="openedOn" name="openedOn" type="date" />
          </div>
          <div className="field">
            <label htmlFor="accountType">Type</label>
            <input id="accountType" name="accountType" defaultValue="manual_debt" />
          </div>
          <div className="field">
            <label htmlFor="accountStatus">Status</label>
            <input id="accountStatus" name="accountStatus" defaultValue="open" />
          </div>
        </div>
        <label style={{ display: "block", marginBottom: "0.75rem" }}>
          <input type="checkbox" name="isCollection" /> Collection
        </label>
        <div className="field">
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" name="notes" rows={2} />
        </div>
        <button className="btn btn-gold" type="submit">
          Add debt
        </button>
        {message && <p className="muted">{message}</p>}
      </form>

      {duplicates.length > 0 && (
        <div className="panel" style={{ marginBottom: "1rem" }}>
          <h3 style={{ marginTop: 0 }}>Duplicate matching</h3>
          <ul>
            {duplicates.map((d, i) => (
              <li key={i} style={{ marginBottom: "0.55rem" }}>
                Score {String(d.score)} · {String((d.reasons as string[]).join(", "))} · {String(d.leftId)} ↔{" "}
                {String(d.rightId)}{" "}
                <button
                  type="button"
                  className="btn btn-ghost-dark"
                  style={{ minHeight: 32, padding: "0.2rem 0.6rem" }}
                  onClick={() => void merge(String(d.leftId), String(d.rightId))}
                >
                  Keep left / merge right
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid-2">
        <div className="panel">
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th align="left">Creditor</th>
                <th align="left">Bureau</th>
                <th align="right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={String(a.id)} style={{ borderTop: "1px solid var(--border)" }}>
                  <td>
                    <button type="button" className="btn btn-ghost-dark" style={{ minHeight: 32 }} onClick={() => void openAccount(String(a.id))}>
                      {String(a.creditorName)} {a.accountNumberLast4 ? `••••${a.accountNumberLast4}` : ""}
                      {a.manualEntry ? " (manual)" : ""}
                      {a.isDemo ? " · demo" : ""}
                    </button>
                  </td>
                  <td>{String(a.bureau || "—")}</td>
                  <td align="right">${(Number(a.balanceCents) / 100).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Account detail</h3>
          {!detail ? (
            <p className="muted">Select an account.</p>
          ) : (
            <>
              <p>
                <strong>{String(detail.account.creditorName)}</strong> · {String(detail.account.accountStatus)} ·
                high ${((Number(detail.account.highBalanceCents) || 0) / 100).toLocaleString()} · limit $
                {((Number(detail.account.creditLimitCents) || 0) / 100).toLocaleString()}
              </p>
              <form onSubmit={saveAccountEdit} style={{ marginBottom: "1rem" }}>
                <h4 style={{ marginTop: 0 }}>Edit account</h4>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="editBalance">Balance (USD)</label>
                    <input
                      id="editBalance"
                      name="balance"
                      type="number"
                      min={0}
                      step="0.01"
                      defaultValue={(Number(detail.account.balanceCents) / 100).toFixed(2)}
                      key={`bal-${String(detail.account.id)}-${String(detail.account.updatedAt)}`}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="editStatus">Status</label>
                    <input
                      id="editStatus"
                      name="accountStatus"
                      defaultValue={String(detail.account.accountStatus || "")}
                      key={`st-${String(detail.account.id)}-${String(detail.account.updatedAt)}`}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="editNotes">Notes</label>
                  <textarea
                    id="editNotes"
                    name="notes"
                    rows={2}
                    defaultValue={String(detail.account.notes || "")}
                    key={`nt-${String(detail.account.id)}-${String(detail.account.updatedAt)}`}
                  />
                </div>
                <button className="btn btn-ghost-dark" type="submit">
                  Save account changes
                </button>
              </form>
              <h4>History</h4>
              <ul>
                {detail.history.map((h) => (
                  <li key={String(h.id)}>
                    {String(h.eventType)} · {String(h.eventOn || "—")} · {String(h.notes || "")}
                  </li>
                ))}
              </ul>
              <h4>Preserved sources</h4>
              <ul>
                {detail.sources.map((s) => (
                  <li key={String(s.id)}>
                    {String(s.sourceKind)} · {String(s.preservedAt).slice(0, 19)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function DisputesPage() {
  const [cases, setCases] = useState<Array<Record<string, unknown>>>([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);
  const [packages, setPackages] = useState<Array<Record<string, unknown>>>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [metro2Catalog, setMetro2Catalog] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [metro2Draft, setMetro2Draft] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    category: "inaccurate_balance",
    bureau: "experian",
    creditAccountId: "",
    packageId: "",
    customerStatement: "",
    evidenceProvided: [] as string[],
  });

  async function load() {
    const [cat, pkg, list, accts, metro] = await Promise.all([
      api<{ categories: Array<Record<string, unknown>> }>("/api/disputes/categories"),
      api<{ packages: Array<Record<string, unknown>> }>("/api/disputes/packages"),
      api<{ cases: Array<Record<string, unknown>> }>("/api/disputes"),
      api<{ accounts: Array<Record<string, unknown>> }>("/api/accounts"),
      api<{ fields: Array<Record<string, unknown>> }>("/api/disputes/metro2-fields"),
    ]);
    setCategories(cat.categories);
    setPackages(pkg.packages);
    setCases(list.cases);
    setAccounts(accts.accounts);
    setMetro2Catalog(metro.fields);
  }

  useEffect(() => {
    void load();
  }, []);

  async function createPackage(allowance: "standard" | "extended") {
    await api("/api/disputes/packages", { method: "POST", json: { allowance } });
    await load();
  }

  async function createDispute(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    try {
      const data = await api<{ id: string; missingEvidence: string[]; message: string }>("/api/disputes", {
        method: "POST",
        json: {
          category: form.category,
          bureau: form.bureau,
          creditAccountId: form.creditAccountId || undefined,
          packageId: form.packageId || undefined,
          customerStatement: form.customerStatement,
          evidenceProvided: form.evidenceProvided,
        },
      });
      setMessage(
        `${data.message}${data.missingEvidence?.length ? ` Missing evidence: ${data.missingEvidence.join(", ")}` : ""}`,
      );
      setForm((f) => ({ ...f, customerStatement: "", evidenceProvided: [] }));
      await load();
      await openCase(data.id);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    }
  }

  async function openCase(id: string) {
    const detail = await api<{
      case: Record<string, unknown>;
      metro2Catalog?: Array<Record<string, unknown>>;
    }>(`/api/disputes/${id}`);
    setSelected(detail.case);
    const fields = (detail.case.metro2Fields || {}) as Record<string, string>;
    setMetro2Draft({ ...fields });
    if (detail.metro2Catalog?.length) setMetro2Catalog(detail.metro2Catalog);
  }

  async function saveMetro2() {
    if (!selected?.id) return;
    await api(`/api/disputes/${String(selected.id)}`, {
      method: "PATCH",
      json: { metro2Fields: metro2Draft },
    });
    setMessage("Metro 2 fields saved for in-platform tracking only.");
    await openCase(String(selected.id));
  }

  async function setStatus(status: string) {
    if (!selected?.id) return;
    try {
      const data = await api<{ message?: string }>(`/api/disputes/${String(selected.id)}/status`, {
        method: "PATCH",
        json: { status },
      });
      setMessage(data.message || `Status set to ${status}`);
      await load();
      await openCase(String(selected.id));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Status update failed");
    }
  }

  async function uploadEvidence(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected?.id) return;
    const fd = new FormData(e.currentTarget);
    const token = localStorage.getItem("tci_token");
    const res = await fetch(`/api/disputes/${String(selected.id)}/evidence`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Evidence upload failed");
      return;
    }
    setMessage(data.message || "Evidence linked");
    e.currentTarget.reset();
    await load();
    await openCase(String(selected.id));
  }

  async function unlinkEvidence(linkId: string) {
    if (!selected?.id) return;
    await api(`/api/disputes/${String(selected.id)}/evidence/${linkId}`, { method: "DELETE" });
    setMessage("Evidence file unlinked (document preserved for audit).");
    await openCase(String(selected.id));
  }

  const selectedCategory = categories.find((c) => c.id === form.category);
  const evidenceFiles = (selected?.evidenceFiles as Array<Record<string, unknown>> | undefined) || [];

  return (
    <>
      <PageTitle
        title="Dispute Center"
        notice="Legitimate categories only. Individualized drafts. Package 3/5 caps are limits, not quotas. No live bureau submissions."
      />

      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>Dispute packages</h3>
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem" }}>
          <button className="btn btn-ghost-dark" type="button" onClick={() => void createPackage("standard")}>
            New standard (cap 3)
          </button>
          <button className="btn btn-ghost-dark" type="button" onClick={() => void createPackage("extended")}>
            New extended (cap 5)
          </button>
        </div>
        <ul>
          {packages.map((p) => (
            <li key={String(p.id)}>
              {String(p.label)} · used {String(p.used)}/{String(p.capacity)} · remaining {String(p.remaining)}
            </li>
          ))}
        </ul>
      </div>

      <form className="panel" onSubmit={createDispute} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>New dispute</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="category">Category</label>
            <select
              id="category"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value, evidenceProvided: [] }))}
            >
              {categories.map((c) => (
                <option key={String(c.id)} value={String(c.id)}>
                  {String(c.label)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="bureau">Bureau</label>
            <select id="bureau" value={form.bureau} onChange={(e) => setForm((f) => ({ ...f, bureau: e.target.value }))}>
              <option value="equifax">Equifax</option>
              <option value="experian">Experian</option>
              <option value="transunion">TransUnion</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="account">Account</label>
            <select
              id="account"
              value={form.creditAccountId}
              onChange={(e) => setForm((f) => ({ ...f, creditAccountId: e.target.value }))}
            >
              <option value="">Unspecified</option>
              {accounts.map((a) => (
                <option key={String(a.id)} value={String(a.id)}>
                  {String(a.creditorName)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="package">Package (optional)</label>
            <select
              id="package"
              value={form.packageId}
              onChange={(e) => setForm((f) => ({ ...f, packageId: e.target.value }))}
            >
              <option value="">None</option>
              {packages.map((p) => (
                <option key={String(p.id)} value={String(p.id)}>
                  {String(p.label)} ({String(p.remaining)} left)
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="statement">Individualized customer statement</label>
          <textarea
            id="statement"
            rows={4}
            required
            minLength={10}
            value={form.customerStatement}
            onChange={(e) => setForm((f) => ({ ...f, customerStatement: e.target.value }))}
          />
        </div>
        {selectedCategory && (
          <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "0.85rem", marginBottom: "1rem" }}>
            <legend>Evidence checklist</legend>
            <p className="muted" style={{ marginTop: 0 }}>
              Requested: {(selectedCategory.requiresEvidence as string[]).join(", ")}
            </p>
            {(selectedCategory.requiresEvidence as string[]).map((ev) => (
              <label key={ev} style={{ display: "block", marginBottom: "0.35rem" }}>
                <input
                  type="checkbox"
                  checked={form.evidenceProvided.includes(ev)}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      evidenceProvided: e.target.checked
                        ? [...f.evidenceProvided, ev]
                        : f.evidenceProvided.filter((x) => x !== ev),
                    }))
                  }
                />{" "}
                {ev}
              </label>
            ))}
          </fieldset>
        )}
        <button className="btn btn-gold" type="submit">
          Draft individualized dispute
        </button>
        {message && <p className="muted">{message}</p>}
      </form>

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Cases</h3>
          <ul>
            {cases.map((c) => (
              <li key={String(c.id)} style={{ marginBottom: "0.45rem" }}>
                <button type="button" className="btn btn-ghost-dark" onClick={() => void openCase(String(c.id))}>
                  {String(c.category || c.reason)} · {String(c.status)} · {String(c.creditorName || "—")}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Case / letter draft</h3>
          {!selected ? (
            <p className="muted">Select a case.</p>
          ) : (
            <>
              <p>
                <strong>{String(selected.category)}</strong> · {String(selected.status)} · due{" "}
                {String(selected.bureauResponseDueOn || "—")}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.75rem" }}>
                {["draft", "evidence_needed", "ready", "submitted", "in_review", "closed"].map((s) => {
                  const active = String(selected.status) === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      className={active ? "btn btn-gold" : "btn btn-ghost-dark"}
                      style={{ minHeight: 30, padding: "0.2rem 0.55rem" }}
                      aria-pressed={active}
                      onClick={() => void setStatus(s)}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
              {message && <p className="muted">{message}</p>}
              <p className="muted">{String(selected.customerStatement || "")}</p>
              <h4>{String(selected.letterSubject || "Letter")}</h4>
              <pre
                style={{
                  whiteSpace: "pre-wrap",
                  background: "var(--off-white)",
                  padding: "0.85rem",
                  borderRadius: 8,
                  fontSize: "0.85rem",
                }}
              >
                {String(selected.letterBody || "No letter draft yet")}
              </pre>

              <h4>Evidence files</h4>
              {evidenceFiles.length === 0 ? (
                <p className="muted">No files linked yet.</p>
              ) : (
                <ul>
                  {evidenceFiles.map((f) => (
                    <li key={String(f.id)} style={{ marginBottom: "0.35rem" }}>
                      {String(f.evidenceLabel)} · {String(f.originalFilename)} · untrusted{" "}
                      <button
                        type="button"
                        className="btn btn-ghost-dark"
                        style={{ minHeight: 28, padding: "0.15rem 0.5rem" }}
                        onClick={() => void unlinkEvidence(String(f.id))}
                      >
                        Unlink
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={uploadEvidence} style={{ marginBottom: "1rem" }}>
                <div className="field">
                  <label htmlFor="evidenceLabel">Evidence label</label>
                  <select id="evidenceLabel" name="evidenceLabel" required defaultValue="">
                    <option value="" disabled>
                      Select checklist item
                    </option>
                    {((selected.evidenceRequested as string[]) || []).map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="evidenceFile">File</label>
                  <input id="evidenceFile" name="file" type="file" required />
                </div>
                <p className="muted">Uploading the same label replaces the prior linked file.</p>
                <button className="btn btn-ghost-dark" type="submit">
                  Link evidence file
                </button>
              </form>

              <h4>Metro 2 field editor</h4>
              <p className="muted">In-platform tracking only — does not submit to bureaus.</p>
              <div className="grid-2">
                {metro2Catalog.map((field) => (
                  <div className="field" key={String(field.key)}>
                    <label htmlFor={`m2-${String(field.key)}`}>{String(field.label)}</label>
                    <input
                      id={`m2-${String(field.key)}`}
                      value={metro2Draft[String(field.key)] || ""}
                      onChange={(e) =>
                        setMetro2Draft((prev) => ({ ...prev, [String(field.key)]: e.target.value }))
                      }
                      placeholder={String(field.description || "")}
                      title={String(field.description || "")}
                    />
                  </div>
                ))}
              </div>
              <button className="btn btn-gold" type="button" onClick={() => void saveMetro2()}>
                Save Metro 2 fields
              </button>
              {message && <p className="muted">{message}</p>}
              <p className="muted">Draft only — no live bureau submission.</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function DebtValidationPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const data = await api<{ validations: Array<Record<string, unknown>>; disclaimer: string }>(
      "/api/debt/validations",
    );
    setRows(data.validations);
    const accts = await api<{ accounts: Array<Record<string, unknown>> }>("/api/accounts");
    setAccounts(accts.accounts);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await api<{ id: string; notice: { subject: string; body: string; disclaimer: string } }>(
      "/api/debt/validations",
      {
        method: "POST",
        json: {
          creditAccountId: String(fd.get("creditAccountId") || "") || undefined,
          creditorName: String(fd.get("creditorName") || "") || undefined,
          trackingNotes: String(fd.get("trackingNotes") || "") || undefined,
        },
      },
    );
    setMessage(data.notice.disclaimer);
    setSelected({ ...data.notice, id: data.id, status: "draft_notice" });
    e.currentTarget.reset();
    await load();
  }

  async function track(id: string, patch: Record<string, unknown>) {
    await api(`/api/debt/validations/${id}`, { method: "PATCH", json: patch });
    setMessage("Tracking updated in-platform only (not mailed).");
    await load();
  }

  return (
    <>
      <PageTitle
        title="Debt Validation"
        notice="Draft notices and tracking only. No false legal obligations. No live mailing."
      />
      <form className="panel" onSubmit={create} style={{ marginBottom: "1rem" }}>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="creditAccountId">Account</label>
            <select id="creditAccountId" name="creditAccountId" defaultValue="">
              <option value="">Select or enter creditor</option>
              {accounts.map((a) => (
                <option key={String(a.id)} value={String(a.id)}>
                  {String(a.creditorName)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="creditorName">Creditor override</label>
            <input id="creditorName" name="creditorName" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="trackingNotes">Tracking notes</label>
          <textarea id="trackingNotes" name="trackingNotes" rows={2} />
        </div>
        <button className="btn btn-gold" type="submit">
          Draft validation notice
        </button>
        {message && <p className="muted">{message}</p>}
      </form>

      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Validation cases</h3>
          <ul>
            {rows.map((r) => (
              <li key={String(r.id)} style={{ marginBottom: "0.65rem" }}>
                <button type="button" className="btn btn-ghost-dark" onClick={() => setSelected(r)}>
                  {String(r.creditorName)} · {String(r.status)}
                </button>
                <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.35rem" }}>
                  <button type="button" className="btn btn-ghost-dark" style={{ minHeight: 30 }} onClick={() => void track(String(r.id), { markNoticeTracked: true, status: "awaiting_response" })}>
                    Mark tracked
                  </button>
                  <button type="button" className="btn btn-ghost-dark" style={{ minHeight: 30 }} onClick={() => void track(String(r.id), { markValidationReceived: true, status: "validation_received" })}>
                    Mark received
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Notice draft</h3>
          {!selected ? (
            <p className="muted">Select a validation case.</p>
          ) : (
            <>
              <h4>{String(selected.noticeSubject || selected.subject || "")}</h4>
              <pre style={{ whiteSpace: "pre-wrap", background: "var(--off-white)", padding: "0.85rem", borderRadius: 8, fontSize: "0.85rem" }}>
                {String(selected.noticeBody || selected.body || "")}
              </pre>
            </>
          )}
        </div>
      </div>
    </>
  );
}
