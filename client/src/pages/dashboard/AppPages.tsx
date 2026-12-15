import { useEffect, useState } from "react";
import { api } from "../../lib/api";

export {
  CreditReportsPage,
  CreditAccountsPage,
  DisputesPage,
  DebtValidationPage,
} from "./CreditEnginePages";

export { NegotiationsPage, SettlementsPage } from "./NegotiationSettlementPages";

export {
  CorrespondencePage,
  AiAdvisorPage,
  RecoveryPlanPage,
} from "./CorrespondenceAdvisorPages";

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
  const [plans, setPlans] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("Live payments are disabled. Abstract processor only.");
  useEffect(() => {
    api<{ plans: Array<Record<string, unknown>>; notice: string }>("/api/catalog/billing-plans")
      .then((d) => {
        setPlans(d.plans);
        setNotice(d.notice);
      })
      .catch(() => {
        /* catalog may be empty before seed */
      });
  }, []);
  return (
    <>
      <PageTitle title="Billing" notice={notice} />
      <div className="panel">
        <p>No live Stripe products or checkout sessions are configured.</p>
        <ul>
          {plans.map((p) => (
            <li key={String(p.id)}>
              {String(p.name)} · ${((Number(p.priceCents) || 0) / 100).toFixed(2)}/{String(p.interval)} · commercially
              offered {String(p.commerciallyOffered)}
            </li>
          ))}
        </ul>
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
