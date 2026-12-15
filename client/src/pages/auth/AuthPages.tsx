import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { api } from "../../lib/api";

function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      style={{
        minHeight: "calc(100vh - var(--header-h))",
        display: "grid",
        placeItems: "center",
        padding: "2rem 1rem",
        background:
          "linear-gradient(160deg, rgba(8,27,45,0.92), rgba(16,44,70,0.85)), url('/photography/hero-financial-intelligence.jpg') center/cover",
      }}
    >
      <div className="panel" style={{ width: "min(440px, 100%)" }}>
        <h1 className="brand-serif" style={{ marginTop: 0, color: "var(--navy)" }}>
          {title}
        </h1>
        {children}
      </div>
    </section>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    try {
      const user = await login(String(fd.get("email")), String(fd.get("password")));
      navigate(user.role === "admin" ? "/admin" : "/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Log In">
      <p className="muted">Use your account or the seeded demo credentials.</p>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required defaultValue="demo@treydoracredit.local" />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required defaultValue="DemoPass123!" />
        </div>
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
        <button className="btn btn-gold" type="submit" disabled={loading} style={{ width: "100%" }}>
          {loading ? "Signing in…" : "Log In"}
        </button>
      </form>
      <p style={{ marginTop: "1rem" }}>
        <Link to="/forgot-password">Forgot password?</Link> · <Link to="/register">Create account</Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    try {
      await register({
        email: String(fd.get("email")),
        password: String(fd.get("password")),
        firstName: String(fd.get("firstName") || ""),
        lastName: String(fd.get("lastName") || ""),
      });
      navigate("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    }
  }

  return (
    <AuthShell title="Get Started">
      <form onSubmit={onSubmit}>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="firstName">First name</label>
            <input id="firstName" name="firstName" required />
          </div>
          <div className="field">
            <label htmlFor="lastName">Last name</label>
            <input id="lastName" name="lastName" required />
          </div>
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" minLength={8} required />
        </div>
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
        <button className="btn btn-gold" type="submit" style={{ width: "100%" }}>
          Create account
        </button>
      </form>
      <p style={{ marginTop: "1rem" }}>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await api<{ message: string }>("/api/auth/forgot-password", {
      method: "POST",
      json: { email: String(fd.get("email")) },
    });
    setMessage(data.message);
  }

  return (
    <AuthShell title="Password recovery">
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required />
        </div>
        <button className="btn btn-gold" type="submit" style={{ width: "100%" }}>
          Send reset link
        </button>
      </form>
      {message && <p className="muted">{message}</p>}
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await api("/api/auth/verify-email", { method: "POST", json: { token } });
    setMessage("Email verified (mock flow).");
  }

  return (
    <AuthShell title="Verify email">
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="token">Verification token</label>
          <input id="token" value={token} onChange={(e) => setToken(e.target.value)} required />
        </div>
        <button className="btn btn-gold" type="submit" style={{ width: "100%" }}>
          Verify
        </button>
      </form>
      {message && <p className="muted">{message}</p>}
    </AuthShell>
  );
}
