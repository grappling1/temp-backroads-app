import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";

export {
  AdminQueuesPage,
  AdminNotificationsPage,
  AdminCalendarPage,
  AdminBillingPage,
  AdminPaymentEligibilityPage,
  AdminJurisdictionsPage,
  AdminAgreementsPage,
  AdminCreditorsPage,
  AdminAiUsagePage,
  AdminIntegrationsPage,
  AdminAuditPage,
  AdminSettingsPage,
} from "./AdminOpsPages";

export function AdminOverviewPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<Record<string, unknown>>("/api/admin/overview").then(setData);
  }, []);
  const business = (data?.business as Record<string, unknown>) || {};
  const exceptions = (data?.exceptions as Record<string, unknown>) || {};
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Business Overview
      </h1>
      <div className="demo-banner" style={{ margin: "0.75rem 0 1rem" }}>
        {String(data?.notice || "Exception-based ops. Payments and regulated submissions remain non-live.")}
      </div>
      <h3>Exceptions needing attention</h3>
      <div className="grid-3" style={{ marginBottom: "1.25rem" }}>
        {[
          ["professionalReview", "Professional review", "/admin/queues"],
          ["inboundUnverified", "Inbound verify sender", "/admin/queues"],
          ["mailingQueued", "Mailing / fulfillment", "/admin/queues"],
          ["paymentEligibilityPending", "Payment eligibility", "/admin/payment-eligibility"],
          ["draftAgreements", "Draft agreements", "/admin/agreements"],
        ].map(([key, label, href]) => (
          <Link key={key} to={href} className="panel" style={{ textDecoration: "none", color: "inherit" }}>
            <div className="muted" style={{ textTransform: "uppercase", fontSize: "0.8rem" }}>
              {label}
            </div>
            <div className="brand-serif" style={{ fontSize: "2rem", color: "var(--navy)" }}>
              {String(exceptions[key] ?? "—")}
            </div>
          </Link>
        ))}
      </div>
      <h3>Workspace volume</h3>
      <div className="grid-3">
        {(
          [
            ["customers", "Customers"],
            ["reports", "Reports"],
            ["accounts", "Accounts"],
            ["disputes", "Disputes"],
            ["negotiations", "Negotiations"],
            ["settlements", "Settlements"],
            ["correspondence", "Correspondence"],
            ["documents", "Documents"],
            ["aiUsage", "AI usage"],
          ] as const
        ).map(([key, label]) => (
          <div className="panel" key={key}>
            <div className="muted" style={{ textTransform: "uppercase", fontSize: "0.8rem" }}>
              {label}
            </div>
            <div className="brand-serif" style={{ fontSize: "2rem", color: "var(--navy)" }}>
              {String(business[key] ?? "—")}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function AdminCustomersPage() {
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ customers: Array<Record<string, unknown>> }>("/api/admin/customers").then((d) => setCustomers(d.customers));
  }, []);
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Customers
      </h1>
      <div className="panel">
        <ul>
          {customers.map((c) => (
            <li key={String(c.id)}>
              {String(c.firstName || "")} {String(c.lastName || "")} · {String(c.email)} ·{" "}
              {String(c.jurisdictionCode || "—")} · payment eligible {String(c.paymentEligible)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminCasesPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<Record<string, unknown>>("/api/admin/cases").then(setData);
  }, []);
  const disputes = (data?.disputes as Array<Record<string, unknown>>) || [];
  const negotiations = (data?.negotiations as Array<Record<string, unknown>>) || [];
  const settlements = (data?.settlements as Array<Record<string, unknown>>) || [];
  const reports = (data?.reports as Array<Record<string, unknown>>) || [];
  const accounts = (data?.accounts as Array<Record<string, unknown>>) || [];
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Reports / Accounts / Cases
      </h1>
      <div className="demo-banner" style={{ margin: "0.75rem 0 1rem" }}>
        Cross-cutting case inventory for ops. Exception queues live under Queues.
      </div>
      <div className="grid-2">
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Credit reports</h3>
          <ul>
            {reports.map((r) => (
              <li key={String(r.id)}>
                {String(r.bureau || "—")} · {String(r.status)} · {String(r.originalFilename)}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Accounts</h3>
          <ul>
            {accounts.slice(0, 20).map((a) => (
              <li key={String(a.id)}>
                {String(a.creditorName)} · ${((Number(a.balanceCents) || 0) / 100).toLocaleString()}
                {a.isCollection ? " · collection" : ""}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Disputes</h3>
          <ul>
            {disputes.map((d) => (
              <li key={String(d.id)}>
                {String(d.reason)} · {String(d.status)} · {String(d.bureau || "—")}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Negotiations & settlements</h3>
          <ul>
            {negotiations.map((n) => (
              <li key={String(n.id)}>
                Neg · {String(n.creditorName)} · {String(n.status)}
                {n.requiresProfessionalReview ? " · pro review" : ""}
              </li>
            ))}
            {settlements.map((s) => (
              <li key={String(s.id)}>
                Set · {String(s.creditorName)} · {String(s.status)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export function AdminCatalogPage() {
  const [services, setServices] = useState<Array<Record<string, unknown>>>([]);
  const [plans, setPlans] = useState<Array<Record<string, unknown>>>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    api<{ services: Array<Record<string, unknown>>; plans: Array<Record<string, unknown>>; notice: string }>(
      "/api/admin/catalog",
    ).then((d) => {
      setServices(d.services);
      setPlans(d.plans);
      setNotice(d.notice);
    });
  }, []);
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Service Catalog
      </h1>
      <div className="demo-banner" style={{ margin: "0.75rem 0 1rem" }}>
        {notice || "Provisional catalog — technical readiness ≠ commercial availability."}
      </div>
      <div className="grid-2" style={{ marginTop: "1rem" }}>
        <div className="panel">
          <h3>Services</h3>
          <ul>
            {services.map((s) => (
              <li key={String(s.id)}>
                {String(s.name)} · technical {String(s.technicallyReady)} · commercial {String(s.commerciallyAvailable)} ·
                provisional {String(s.provisional)}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3>Linked provisional plans</h3>
          <ul>
            {plans.map((p) => (
              <li key={String(p.id)}>
                {String(p.code)} — {String(p.name)} · offered {String(p.commerciallyOffered)}
              </li>
            ))}
          </ul>
          <p className="muted">
            Jurisdictions moved to <Link to="/admin/jurisdictions">Jurisdictions</Link>.
          </p>
        </div>
      </div>
    </>
  );
}

export function AdminPlaceholder({ title }: { title: string }) {
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        {title}
      </h1>
      <div className="panel">
        <p className="muted">This section is covered by the expanded admin console routes.</p>
      </div>
    </>
  );
}
