import { NavLink, Outlet, Link } from "react-router-dom";
import { Logo } from "./Logo";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/admin", label: "Overview", end: true },
  { to: "/admin/customers", label: "Customers" },
  { to: "/admin/cases", label: "Reports / Cases" },
  { to: "/admin/queues", label: "Queues" },
  { to: "/admin/notifications", label: "Notifications" },
  { to: "/admin/calendar", label: "Calendar" },
  { to: "/admin/services", label: "Catalog" },
  { to: "/admin/billing", label: "Billing" },
  { to: "/admin/payment-eligibility", label: "Payment eligibility" },
  { to: "/admin/jurisdictions", label: "Jurisdictions" },
  { to: "/admin/agreements", label: "Agreements" },
  { to: "/admin/creditors", label: "Creditors" },
  { to: "/admin/ai-usage", label: "AI usage" },
  { to: "/admin/integrations", label: "Integrations" },
  { to: "/admin/audit", label: "Audit" },
  { to: "/admin/settings", label: "Settings" },
];

export function AdminShell() {
  const { logout, user } = useAuth();
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link to="/">
          <Logo />
        </Link>
        <p style={{ margin: 0, color: "var(--gold-light)", fontSize: "0.85rem" }}>Admin console</p>
        <nav>
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost" type="button" onClick={logout}>
          Sign out ({user?.email})
        </button>
      </aside>
      <div className="app-main">
        <Outlet />
      </div>
    </div>
  );
}
