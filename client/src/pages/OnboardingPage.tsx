import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";

const GOALS = [
  { id: "credit_repair", label: "Credit repair" },
  { id: "debt_negotiation", label: "Debt negotiation" },
  { id: "debt_settlement", label: "Debt settlement" },
  { id: "financial_recovery", label: "Financial recovery" },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const [goals, setGoals] = useState<string[]>([]);
  const [error, setError] = useState("");

  function toggleGoal(id: string) {
    setGoals((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    try {
      await api("/api/onboarding", {
        method: "POST",
        json: {
          firstName: String(fd.get("firstName")),
          lastName: String(fd.get("lastName")),
          phone: String(fd.get("phone") || "") || undefined,
          addressLine1: String(fd.get("addressLine1") || "") || undefined,
          city: String(fd.get("city") || "") || undefined,
          state: String(fd.get("state")),
          postalCode: String(fd.get("postalCode") || "") || undefined,
          jurisdictionCode: String(fd.get("state")),
          preferredContact: String(fd.get("preferredContact") || "email"),
          employmentStatus: String(fd.get("employmentStatus") || "") || undefined,
          housingStatus: String(fd.get("housingStatus") || "") || undefined,
          goals,
        },
      });
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onboarding failed");
    }
  }

  return (
    <section className="content-section">
      <div className="container" style={{ maxWidth: 720 }}>
        <div className="demo-banner" style={{ marginBottom: "1rem" }}>
          Guided onboarding — optional fields can be skipped. Full SSN is never collected.
        </div>
        <h1 className="brand-serif" style={{ color: "var(--navy)" }}>
          Set up your recovery workspace
        </h1>
        <form className="panel" onSubmit={onSubmit}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="firstName">First name *</label>
              <input id="firstName" name="firstName" required />
            </div>
            <div className="field">
              <label htmlFor="lastName">Last name *</label>
              <input id="lastName" name="lastName" required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="phone">Phone (optional)</label>
            <input id="phone" name="phone" />
          </div>
          <div className="field">
            <label htmlFor="addressLine1">Address (optional)</label>
            <input id="addressLine1" name="addressLine1" />
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="city">City (optional)</label>
              <input id="city" name="city" />
            </div>
            <div className="field">
              <label htmlFor="state">State / jurisdiction *</label>
              <input id="state" name="state" maxLength={2} required placeholder="NY" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="postalCode">Postal code (optional)</label>
            <input id="postalCode" name="postalCode" />
          </div>
          <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "0.85rem" }}>
            <legend>Goals</legend>
            {GOALS.map((g) => (
              <label key={g.id} style={{ display: "block", marginBottom: "0.35rem" }}>
                <input
                  type="checkbox"
                  checked={goals.includes(g.id)}
                  onChange={() => toggleGoal(g.id)}
                />{" "}
                {g.label}
              </label>
            ))}
          </fieldset>
          <div className="grid-2" style={{ marginTop: "1rem" }}>
            <div className="field">
              <label htmlFor="employmentStatus">Employment (optional)</label>
              <select id="employmentStatus" name="employmentStatus" defaultValue="">
                <option value="">Skip</option>
                <option value="employed">Employed</option>
                <option value="self_employed">Self-employed</option>
                <option value="unemployed">Unemployed</option>
                <option value="retired">Retired</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="housingStatus">Housing (optional)</label>
              <select id="housingStatus" name="housingStatus" defaultValue="">
                <option value="">Skip</option>
                <option value="rent">Rent</option>
                <option value="own">Own</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="preferredContact">Preferred contact</label>
            <select id="preferredContact" name="preferredContact" defaultValue="email">
              <option value="email">Email</option>
              <option value="phone">Phone</option>
              <option value="sms">SMS</option>
            </select>
          </div>
          {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
          <button className="btn btn-gold" type="submit">
            Continue to dashboard
          </button>
        </form>
      </div>
    </section>
  );
}
