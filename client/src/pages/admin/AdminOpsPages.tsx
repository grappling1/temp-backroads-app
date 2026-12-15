import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";

function Banner({ children }: { children: string }) {
  return (
    <div className="demo-banner" style={{ margin: "0.75rem 0 1rem" }}>
      {children}
    </div>
  );
}

function Title({ title }: { title: string }) {
  return (
    <h1 className="brand-serif" style={{ margin: 0, color: "var(--navy)" }}>
      {title}
    </h1>
  );
}

export function AdminQueuesPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<Record<string, unknown>>("/api/admin/queues").then(setData);
  }, []);
  const correspondence = (data?.correspondence as Array<Record<string, unknown>>) || [];
  const mailing = (data?.mailingFulfillment as Array<Record<string, unknown>>) || [];
  const review = (data?.professionalReview as Array<Record<string, unknown>>) || [];
  return (
    <>
      <Title title="Ops Queues" />
      <Banner>{String(data?.notice || "Exception queues — live mail not enabled.")}</Banner>
      <div className="grid-3">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Correspondence</h3>
          <ul>
            {correspondence.slice(0, 12).map((c) => (
              <li key={String(c.id)}>
                {String(c.direction)} · {String(c.status)} · {String(c.subject).slice(0, 48)}
                {c.requiresSenderVerification && !c.senderVerified ? " · verify sender" : ""}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Mailing / fulfillment</h3>
          <ul>
            {mailing.slice(0, 12).map((c) => (
              <li key={String(c.id)}>
                {String(c.channel)} · {String(c.mailStatus || "—")} · {String(c.mailProvider || "—")}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Professional review</h3>
          {review.length === 0 ? (
            <p className="muted">No negotiations currently flagged for professional review.</p>
          ) : (
            <ul>
              {review.map((n) => (
                <li key={String(n.id)}>
                  {String(n.creditorName)} · {String(n.status)} · {String(n.strategy)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

export function AdminNotificationsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    api<{ notifications: Array<Record<string, unknown>>; notice: string }>("/api/admin/notifications").then((d) => {
      setRows(d.notifications);
      setNotice(d.notice);
    });
  }, []);
  return (
    <>
      <Title title="Notifications" />
      <Banner>{notice || "Customer notification feed."}</Banner>
      <div className="panel">
        <ul>
          {rows.map((n) => (
            <li key={String(n.id)}>
              {String(n.userEmail)} · {String(n.title)} · {String(n.createdAt).slice(0, 19)}
              {n.isRead ? "" : " · unread"}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminCalendarPage() {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [workflow, setWorkflow] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    api<{ items: Array<Record<string, unknown>>; workflowDeadlines: Array<Record<string, unknown>>; notice: string }>(
      "/api/admin/calendar",
    ).then((d) => {
      setItems(d.items);
      setWorkflow(d.workflowDeadlines);
      setNotice(d.notice);
    });
  }, []);
  return (
    <>
      <Title title="Compliance Calendar" />
      <Banner>{notice}</Banner>
      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Operational items</h3>
          <ul>
            {items.map((i) => (
              <li key={String(i.id)}>
                {String(i.dueAt)} · {String(i.title)}
                {i.isLegalDeadline ? " · legal" : " · not a legal deadline"}
                {i.fabricated ? " · FABRICATED (should not appear)" : ""}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Workflow deadlines</h3>
          <ul>
            {workflow.map((d) => (
              <li key={String(d.id)}>
                {String(d.dueAt)} · {String(d.title)} · {String(d.kind)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export function AdminBillingPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<Record<string, unknown>>("/api/admin/billing").then(setData);
  }, []);
  const plans = (data?.plans as Array<Record<string, unknown>>) || [];
  const processors = (data?.processors as Array<Record<string, unknown>>) || [];
  return (
    <>
      <Title title="Billing" />
      <Banner>{String(data?.notice || "Abstract payment processor — no live Stripe.")}</Banner>
      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Provisional plans</h3>
          <ul>
            {plans.map((p) => (
              <li key={String(p.id)}>
                {String(p.name)} · ${((Number(p.priceCents) || 0) / 100).toFixed(2)}/{String(p.interval)} · offered{" "}
                {String(p.commerciallyOffered)} · provisional {String(p.provisional)}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Processors</h3>
          <ul>
            {processors.map((p) => (
              <li key={String(p.id)}>
                {String(p.id)} · live {String(p.live)} · active {String(p.active)}
                <div className="muted">{String((p.sample as Record<string, unknown>)?.message || "")}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export function AdminPaymentEligibilityPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");
  async function load() {
    const d = await api<{ eligibility: Array<Record<string, unknown>> }>("/api/admin/payment-eligibility");
    setRows(d.eligibility);
  }
  useEffect(() => {
    void load();
  }, []);
  async function toggle(userId: string, eligible: boolean) {
    await api(`/api/admin/payment-eligibility/${userId}`, {
      method: "PUT",
      json: { eligible, reason: eligible ? "Ops marked eligible (checkout still disabled)" : "Not eligible — live checkout disabled" },
    });
    setMessage("Eligibility updated. Live checkout remains disabled.");
    await load();
  }
  return (
    <>
      <Title title="Payment Eligibility" />
      <Banner>Internal gate only. Live checkout stays disabled regardless of flags.</Banner>
      {message && <p className="muted">{message}</p>}
      <div className="panel">
        <ul>
          {rows.map((r) => (
            <li key={String(r.id)} style={{ marginBottom: "0.5rem" }}>
              {String(r.userEmail)} · eligible {String(r.eligible)} · {String(r.jurisdictionCode || "—")} ·{" "}
              {String(r.reason || "")}{" "}
              <button
                type="button"
                className="btn btn-ghost-dark"
                style={{ minHeight: 28 }}
                onClick={() => void toggle(String(r.userId), !r.eligible)}
              >
                Toggle
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminJurisdictionsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [meta, setMeta] = useState({ nationwide: 0, approved: 0, notice: "" });
  const [message, setMessage] = useState("");
  async function load() {
    const d = await api<{
      jurisdictions: Array<Record<string, unknown>>;
      nationwideCoverageCount: number;
      commerciallyApprovedCount: number;
      notice: string;
    }>("/api/admin/jurisdictions");
    setRows(d.jurisdictions);
    setMeta({ nationwide: d.nationwideCoverageCount, approved: d.commerciallyApprovedCount, notice: d.notice });
  }
  useEffect(() => {
    void load();
  }, []);
  async function ensureNationwide() {
    const d = await api<{ inserted: number; total: number; notice: string }>("/api/admin/jurisdictions/ensure-nationwide", {
      method: "POST",
      json: {},
    });
    setMessage(d.notice);
    await load();
  }
  return (
    <>
      <Title title="Jurisdictions" />
      <Banner>{meta.notice}</Banner>
      <p className="muted">
        Nationwide foundation rows: {meta.nationwide} · commercially approved: {meta.approved}
      </p>
      <button className="btn btn-ghost-dark" type="button" onClick={() => void ensureNationwide()}>
        Ensure nationwide foundation rows
      </button>
      {message && <p className="muted">{message}</p>}
      <div className="panel" style={{ marginTop: "1rem", maxHeight: 420, overflow: "auto" }}>
        <ul>
          {rows.map((j) => (
            <li key={String(j.code)}>
              <strong>{String(j.code)}</strong> {String(j.name)} · authority {String(j.authorityStatus)} · commercial{" "}
              {String(j.commerciallyApproved)} · CR {String(j.creditRepairEligible)} · DS{" "}
              {String(j.debtSettlementEligible)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminAgreementsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [auths, setAuths] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const d = await api<{ agreements: Array<Record<string, unknown>> }>("/api/admin/agreements");
    setRows(d.agreements);
  }
  useEffect(() => {
    void load();
  }, []);

  async function openItem(id: string) {
    const d = await api<{ agreement: Record<string, unknown>; authorizations: Array<Record<string, unknown>> }>(
      `/api/admin/agreements/${id}`,
    );
    setSelected(d.agreement);
    setAuths(d.authorizations);
  }

  async function createDraft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data = await api<{ id: string; message: string }>("/api/admin/agreements", {
      method: "POST",
      json: {
        kind: String(fd.get("kind") || "other"),
        title: String(fd.get("title")),
        body: String(fd.get("body")),
        jurisdictionCode: String(fd.get("jurisdictionCode") || "") || undefined,
      },
    });
    setMessage(data.message);
    form.reset();
    await load();
    await openItem(data.id);
  }

  async function recordAuth() {
    if (!selected?.id) return;
    const data = await api<{ message: string }>(`/api/admin/agreements/${String(selected.id)}/authorize-record`, {
      method: "POST",
      json: { action: "authorization_recorded", note: "Internal authorization record (mock — not live execution)" },
    });
    setMessage(data.message);
    await openItem(String(selected.id));
    await load();
  }

  return (
    <>
      <Title title="Agreements" />
      <Banner>Drafts + authorization records only. Not executed legal instruments in mock mode.</Banner>
      <form className="panel" onSubmit={createDraft} style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0 }}>New draft</h3>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="kind">Kind</label>
            <select id="kind" name="kind" defaultValue="credit_repair_authorization">
              <option value="credit_repair_authorization">Credit repair authorization</option>
              <option value="terms_of_service">Terms of service</option>
              <option value="power_of_attorney_draft">Power of attorney (draft)</option>
              <option value="privacy_notice">Privacy notice</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="jurisdictionCode">Jurisdiction</label>
            <input id="jurisdictionCode" name="jurisdictionCode" placeholder="NY" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="title">Title</label>
          <input id="title" name="title" required />
        </div>
        <div className="field">
          <label htmlFor="body">Body</label>
          <textarea id="body" name="body" rows={4} required />
        </div>
        <button className="btn btn-gold" type="submit">
          Create draft
        </button>
      </form>
      {message && <p className="muted">{message}</p>}
      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Agreements</h3>
          <ul>
            {rows.map((a) => (
              <li key={String(a.id)}>
                <button type="button" className="btn btn-ghost-dark" onClick={() => void openItem(String(a.id))}>
                  {String(a.status)} · {String(a.title)}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Detail</h3>
          {!selected ? (
            <p className="muted">Select an agreement.</p>
          ) : (
            <>
              <p>
                <strong>{String(selected.title)}</strong> · {String(selected.status)} · v{String(selected.version)}
              </p>
              <pre style={{ whiteSpace: "pre-wrap", background: "var(--off-white)", padding: "0.85rem", borderRadius: 8 }}>
                {String(selected.body)}
              </pre>
              <button className="btn btn-ghost-dark" type="button" onClick={() => void recordAuth()}>
                Record authorization (mock)
              </button>
              <h4>Authorization history</h4>
              <ul>
                {auths.map((a) => (
                  <li key={String(a.id)}>
                    {String(a.action)} · {String(a.createdAt).slice(0, 19)}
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

export function AdminCreditorsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  const [message, setMessage] = useState("");
  async function load() {
    const d = await api<{ creditors: Array<Record<string, unknown>>; notice: string }>("/api/admin/creditors");
    setRows(d.creditors);
    setNotice(d.notice);
  }
  useEffect(() => {
    void load();
  }, []);
  async function sync() {
    const d = await api<{ notice: string; inserted: number }>("/api/admin/creditors/sync-from-accounts", {
      method: "POST",
      json: {},
    });
    setMessage(d.notice);
    await load();
  }
  return (
    <>
      <Title title="Creditor Directory" />
      <Banner>{notice}</Banner>
      <button className="btn btn-ghost-dark" type="button" onClick={() => void sync()}>
        Sync names from credit accounts
      </button>
      {message && <p className="muted">{message}</p>}
      <div className="panel" style={{ marginTop: "1rem" }}>
        <ul>
          {rows.map((c) => (
            <li key={String(c.id)}>
              <strong>{String(c.displayName)}</strong> · verified: {(c.verifiedFields as string[]).join(", ")} · contacts{" "}
              {c.phone || c.email || c.mailingAddress || c.website ? "present" : "none (unverified)"} ·{" "}
              {String(c.contactVerificationStatus)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminAiUsagePage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<Record<string, unknown>>("/api/admin/ai-usage").then(setData);
  }, []);
  const usage = (data?.usage as Array<Record<string, unknown>>) || [];
  return (
    <>
      <Title title="AI Usage & Costs" />
      <Banner>{String(data?.notice || "Mock cost rollup only.")}</Banner>
      <p>
        Estimated mock cost: ${(((Number(data?.estimatedMockCostCents) || 0) as number) / 100).toFixed(2)} · live billing{" "}
        {String(data?.liveBilling)}
      </p>
      <div className="panel">
        <ul>
          {usage.slice(0, 30).map((u) => (
            <li key={String(u.id)}>
              {String(u.createdAt).slice(0, 19)} · {String(u.userEmail)} · {String(u.provider)} ·{" "}
              {String(u.question || u.insight).slice(0, 80)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminIntegrationsPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    api<{ integrations: Array<Record<string, unknown>>; notice: string }>("/api/admin/integrations").then((d) => {
      setRows(d.integrations);
      setNotice(d.notice);
    });
  }, []);
  return (
    <>
      <Title title="Integrations" />
      <Banner>{notice}</Banner>
      <div className="panel">
        <ul>
          {rows.map((i) => (
            <li key={String(i.id)}>
              {String(i.category)} · <strong>{String(i.label)}</strong> · {String(i.status)} · live {String(i.live)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminAuditPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ audit: Array<Record<string, unknown>> }>("/api/admin/audit").then((d) => setRows(d.audit));
  }, []);
  return (
    <>
      <Title title="Audit Log" />
      <Banner>Admin action audit trail.</Banner>
      <div className="panel">
        <ul>
          {rows.length === 0 ? (
            <li className="muted">No audit events yet — actions like jurisdiction ensure or agreement drafts will appear here.</li>
          ) : (
            rows.map((a) => (
              <li key={String(a.id)}>
                {String(a.createdAt).slice(0, 19)} · {String(a.action)} · {String(a.targetType || "")}{" "}
                {String(a.targetId || "")}
              </li>
            ))
          )}
        </ul>
      </div>
    </>
  );
}

export function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [notice, setNotice] = useState("");
  const [me, setMe] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<{ settings: Record<string, unknown>; notice: string }>("/api/admin/settings").then((d) => {
      setSettings(d.settings);
      setNotice(d.notice);
    });
    api<Record<string, unknown>>("/api/admin/me").then(setMe);
  }, []);
  return (
    <>
      <Title title="Settings" />
      <Banner>{notice}</Banner>
      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Platform</h3>
          {settings && (
            <ul>
              {Object.entries(settings).map(([k, v]) => (
                <li key={k}>
                  {k}: {String(v)}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>RBAC</h3>
          {me && (
            <>
              <p>
                Role: {String((me.user as Record<string, unknown>)?.role)} · ops model {String(me.opsModel)}
              </p>
              <ul>
                {((me.permissions as string[]) || []).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}
