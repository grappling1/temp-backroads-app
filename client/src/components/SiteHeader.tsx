import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Logo } from "./Logo";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/", label: "Home", end: true },
  { to: "/credit-repair", label: "Credit Repair" },
  { to: "/debt-negotiation", label: "Debt Negotiation" },
  { to: "/debt-settlement", label: "Debt Settlement" },
  { to: "/financial-recovery", label: "Financial Recovery" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/pricing", label: "Pricing" },
  { to: "/about", label: "About" },
];

export function SiteHeader() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="inner">
        <Link to="/" aria-label="Treydora Credit Intelligence home">
          <Logo />
        </Link>
        <button className="nav-toggle" type="button" onClick={() => setOpen((v) => !v)}>
          Menu
        </button>
        <nav className={`site-nav ${open ? "open" : ""}`} aria-label="Primary">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "active" : undefined)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="header-actions">
          {user ? (
            <Link className="btn btn-gold" to={user.role === "admin" ? "/admin" : "/app"}>
              Dashboard
            </Link>
          ) : (
            <>
              <Link className="btn btn-ghost" to="/login">
                Log In
              </Link>
              <Link className="btn btn-gold" to="/register">
                Get Started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
