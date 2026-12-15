import { Link } from "react-router-dom";

function MiniGauge({ label, score }: { label: string; score: number }) {
  const pct = (score - 300) / 550;
  const circ = 110;
  const offset = circ * (1 - pct);
  return (
    <div className="mini-gauge">
      <svg viewBox="0 0 100 70">
        <path d="M12 58 A38 38 0 0 1 88 58" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="8" strokeLinecap="round" />
        <path
          d="M12 58 A38 38 0 0 1 88 58"
          fill="none"
          stroke="#E5BD6B"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circ}`}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="score">{score}</div>
      <div className="label">{label}</div>
    </div>
  );
}

export function HomePage() {
  return (
    <>
      <section className="home-hero">
        <div className="inner">
          <div className="animate-fade-up">
            <h1>
              Treydora
              <br />
              <span className="gold">Credit Intelligence</span>
            </h1>
            <p className="tagline">Repair. Resolve. Rebuild.</p>
            <p className="sub">AI-Powered Credit Repair, Debt Resolution &amp; Financial Recovery</p>
            <div className="hero-cta">
              <Link className="btn btn-gold" to="/register">
                Start Your Recovery →
              </Link>
              <Link className="btn btn-outline-light" to="/how-it-works">
                ▶ How It Works
              </Link>
            </div>
          </div>

          <div className="hero-stage animate-fade-up-delay">
            <div className="hero-laptop">
              <h3>Your Credit Progress</h3>
              <div className="gauge-row">
                <MiniGauge label="Equifax" score={712} />
                <MiniGauge label="Experian" score={708} />
                <MiniGauge label="TransUnion" score={715} />
              </div>
              <div className="hero-chart" aria-hidden="true">
                <svg viewBox="0 0 360 70" width="100%" height="70">
                  <polyline
                    fill="none"
                    stroke="#C9A34E"
                    strokeWidth="3"
                    points="10,55 70,48 130,42 190,35 250,28 310,18 350,12"
                  />
                  <polyline
                    fill="none"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="2"
                    points="10,60 70,54 130,49 190,44 250,38 310,30 350,24"
                  />
                </svg>
              </div>
              <p style={{ margin: "0.55rem 0 0", textAlign: "center", fontSize: "0.72rem", color: "rgba(255,255,255,0.55)" }}>
                Illustrative UI mock — not live credit data
              </p>
            </div>

            <div className="hero-float hero-books" aria-hidden="true">
              <div className="book">Credit Repair</div>
              <div className="book">Debt Negotiation</div>
              <div className="book">Financial Recovery</div>
            </div>

            <div className="hero-float hero-plan">
              <strong>RESOLUTION PLAN</strong>
              <ul style={{ margin: 0, paddingLeft: "1rem" }}>
                <li>Dispute Inaccuracies</li>
                <li>Negotiate with Creditors</li>
                <li>Reduce &amp; Resolve Debt</li>
              </ul>
            </div>

            <div className="hero-float hero-shield" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3l7 3v5c0 4.5-2.9 7.8-7 9-4.1-1.2-7-4.5-7-9V6l7-3z"
                  stroke="#081B2D"
                  strokeWidth="1.8"
                />
                <path d="M9.5 12.2l1.8 1.8 3.5-3.8" stroke="#081B2D" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>
      </section>

      <section className="benefits">
        <div className="container">
          <div className="benefits-grid animate-fade-up-delay-2">
            <article className="benefit">
              <svg className="benefit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6" />
              </svg>
              <h3>Improve Your Credit Profile</h3>
              <p>Address reporting inaccuracies with AI-powered analysis.</p>
            </article>
            <article className="benefit">
              <svg className="benefit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M8 14c-2 0-4-1.5-4-3.5S6 7 8 7h1M16 10c2 0 4 1.5 4 3.5S18 17 16 17h-1" />
                <path d="M9 12h6" />
              </svg>
              <h3>Resolve &amp; Negotiate Debt</h3>
              <p>Communicate with creditors to pursue better terms and solutions.</p>
            </article>
            <article className="benefit">
              <svg className="benefit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M7 3h7l4 4v14H7V3z" />
                <path d="M14 3v4h4M9 13h6M9 17h6" />
              </svg>
              <h3>Automate Your Correspondence</h3>
              <p>Generate professional, personalized letters and track every response.</p>
            </article>
            <article className="benefit">
              <svg className="benefit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M12 3l8 3v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3z" />
              </svg>
              <h3>Build Lasting Financial Health</h3>
              <p>A structured plan to reduce debt, strengthen credit and move forward.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="content-section" style={{ background: "var(--off-white)" }}>
        <div className="container grid-3">
          {[
            {
              title: "Credit Repair Intelligence",
              img: "/photography/credit-repair.jpg",
              to: "/credit-repair",
              copy: "Organize reports, flag potential issues, and manage dispute workflows.",
            },
            {
              title: "Debt Resolution Intelligence",
              img: "/photography/debt-negotiation.jpg",
              to: "/debt-negotiation",
              copy: "Track negotiations, validation requests, and settlement documentation.",
            },
            {
              title: "Financial Recovery Intelligence",
              img: "/photography/financial-recovery.jpg",
              to: "/financial-recovery",
              copy: "Connect credit, debt, and recovery planning in one customer workspace.",
            },
          ].map((item) => (
            <Link key={item.to} to={item.to} style={{ color: "inherit" }}>
              <img
                src={item.img}
                alt=""
                style={{ width: "100%", height: 210, objectFit: "cover", borderRadius: 12 }}
              />
              <h3 className="brand-serif" style={{ margin: "1rem 0 0.4rem", fontSize: "1.45rem", color: "var(--navy)" }}>
                {item.title}
              </h3>
              <p className="muted" style={{ margin: 0 }}>
                {item.copy}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
