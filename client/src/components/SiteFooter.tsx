import { Link } from "react-router-dom";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="inner">
        <div className="footer-grid">
          <div>
            <Logo />
            <p style={{ marginTop: "1rem", maxWidth: "26rem" }}>
              Repair. Resolve. Rebuild. Technical platform foundations for credit repair, debt
              resolution, and financial recovery intelligence.
            </p>
          </div>
          <div>
            <h4>Services</h4>
            <ul>
              <li>
                <Link to="/credit-repair">Credit Repair</Link>
              </li>
              <li>
                <Link to="/debt-negotiation">Debt Negotiation</Link>
              </li>
              <li>
                <Link to="/debt-settlement">Debt Settlement</Link>
              </li>
              <li>
                <Link to="/financial-recovery">Financial Recovery</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li>
                <Link to="/about">About</Link>
              </li>
              <li>
                <Link to="/how-it-works">How It Works</Link>
              </li>
              <li>
                <Link to="/pricing">Pricing</Link>
              </li>
              <li>
                <Link to="/faq">FAQ</Link>
              </li>
              <li>
                <Link to="/contact">Contact</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Legal</h4>
            <ul>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
              <li>
                <Link to="/terms">Terms</Link>
              </li>
              <li>
                <Link to="/consumer-rights">Consumer Rights</Link>
              </li>
            </ul>
          </div>
        </div>
        <p className="footer-note">
          Technical readiness does not equal commercial availability. No fabricated results,
          guarantees, or live regulated submissions. Proposed domain: TreydoraCredit.com.
        </p>
      </div>
    </footer>
  );
}
