import { NavLink, Outlet, Link } from "react-router-dom";
import { Logo } from "./Logo";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/app", label: "Overview", end: true },
  { to: "/app/credit-reports", label: "Credit Reports" },
  { to: "/app/credit-accounts", label: "Credit Accounts" },
  { to: "/app/disputes", label: "Dispute Center" },
  { to: "/app/debt-validation", label: "Debt Validation" },
  { to: "/app/negotiations", label: "Debt Negotiation" },

  { to: "/app/settlements", label: "Settlement Center" },
  { to: "/app/correspondence", label: "Correspondence" },
  { to: "/app/financial-profile", label: "Financial Profile" },
  { to: "/app/recovery-plan", label: "Recovery Plan" },
  { to: "/app/ai-advisor", label: "AI Advisor", accent: true },
  { to: "/app/documents", label: "Documents" },
  { to: "/app/notifications", label: "Notifications" },
  { to: "/app/billing", label: "Billing" },
  { to: "/app/settings", label: "Settings" },
];

export function AppShell() {
  const { user, logout } = useAuth();

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link to="/">
          <Logo compact={false} />
        </Link>
        <nav aria-label="Customer">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `${isActive ? "active" : ""} ${item.accent ? "accent" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-secure">🔒 Secure &amp; Encrypted · Documents treated as untrusted</div>
        <button className="btn btn-ghost" type="button" onClick={logout} style={{ width: "100%" }}>
          Sign out ({user?.email})
        </button>
      </aside>
      <div className="app-main">
        <Outlet />
      </div>
    </div>
  );
}
