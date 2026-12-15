import { useEffect, useState } from "react";
import { api } from "../../lib/api";

export function AdminOverviewPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    api<Record<string, unknown>>("/api/admin/overview").then(setData);
  }, []);
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Admin Overview
      </h1>
      <div className="demo-banner" style={{ margin: "0.75rem 0 1rem" }}>
        Payments and regulated submissions remain non-live.
      </div>
      {data && (
        <div className="grid-3">
          {["customers", "disputes", "negotiations", "documents"].map((key) => (
            <div className="panel" key={key}>
              <div className="muted" style={{ textTransform: "uppercase", fontSize: "0.8rem" }}>
                {key}
              </div>
              <div className="brand-serif" style={{ fontSize: "2rem", color: "var(--navy)" }}>
                {String(data[key])}
              </div>
            </div>
          ))}
        </div>
      )}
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
              {String(c.jurisdictionCode || "—")}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminCasesPage() {
  const [disputes, setDisputes] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ disputes: Array<Record<string, unknown>> }>("/api/admin/cases").then((d) => setDisputes(d.disputes));
  }, []);
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Cases / Disputes
      </h1>
      <div className="panel">
        <ul>
          {disputes.map((d) => (
            <li key={String(d.id)}>
              {String(d.reason)} · {String(d.status)} · user {String(d.userId)}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AdminCatalogPage() {
  const [services, setServices] = useState<Array<Record<string, unknown>>>([]);
  const [jurisdictions, setJurisdictions] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    api<{ services: Array<Record<string, unknown>> }>("/api/catalog/services").then((d) => setServices(d.services));
    api<{ jurisdictions: Array<Record<string, unknown>> }>("/api/catalog/jurisdictions").then((d) =>
      setJurisdictions(d.jurisdictions),
    );
  }, []);
  return (
    <>
      <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
        Service Catalog & Jurisdictions
      </h1>
      <div className="grid-2" style={{ marginTop: "1rem" }}>
        <div className="panel">
          <h3>Services</h3>
          <ul>
            {services.map((s) => (
              <li key={String(s.id)}>
                {String(s.name)} · technical {String(s.technicallyReady)} · commercial{" "}
                {String(s.commerciallyAvailable)}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h3>Jurisdictions</h3>
          <ul>
            {jurisdictions.map((j) => (
              <li key={String(j.code)}>
                {String(j.code)} — {String(j.name)}
              </li>
            ))}
          </ul>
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
        <p className="muted">Admin shell section ready for deeper operational tooling.</p>
      </div>
    </>
  );
}
