import { Link } from "react-router-dom";

type Props = {
  title: string;
  eyebrow: string;
  summary: string;
  image: string;
  points: string[];
};

export function ServicePage({ title, eyebrow, summary, image, points }: Props) {
  return (
    <>
      <section className="page-hero" style={{ ["--hero-image" as string]: `url(${image})` }}>
        <div className="container">
          <p style={{ color: "var(--gold-light)", marginBottom: "0.4rem", letterSpacing: "0.08em" }}>{eyebrow}</p>
          <h1>{title}</h1>
          <p>{summary}</p>
        </div>
      </section>
      <section className="content-section">
        <div className="container grid-2">
          <div>
            <h2>What this division covers</h2>
            <p className="muted">
              This page describes technical product capabilities under development. Commercial
              availability is separate from technical readiness. No outcomes are guaranteed.
            </p>
            <ul>
              {points.map((p) => (
                <li key={p} style={{ marginBottom: "0.55rem" }}>
                  {p}
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.25rem" }}>
              <Link className="btn btn-gold" to="/register">
                Get Started
              </Link>
              <Link className="btn btn-ghost-dark" to="/contact">
                Contact
              </Link>
            </div>
          </div>
          <img src={image} alt="" style={{ width: "100%", height: 360, objectFit: "cover", borderRadius: 14 }} />
        </div>
      </section>
    </>
  );
}
