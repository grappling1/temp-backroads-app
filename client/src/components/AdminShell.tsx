import { NavLink, Outlet, Link } from "react-router-dom";
import { Logo } from "./Logo";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/admin", label: "Overview", end: true },
  { to: "/admin/customers", label: "Customers" },
  { to: "/admin/cases", label: "Cases" },
  { to: "/admin/disputes", label: "Disputes" },
  { to: "/admin/negotiations", label: "Negotiations" },
  { to: "/admin/settlements", label: "Settlements" },
  { to: "/admin/correspondence", label: "Correspondence" },
  { to: "/admin/documents", label: "Documents" },
  { to: "/admin/services", label: "Service Catalog" },
  { to: "/admin/jurisdictions", label: "Jurisdictions" },
  { to: "/admin/notifications", label: "Notifications" },
  { to: "/admin/calendar", label: "Calendar" },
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
