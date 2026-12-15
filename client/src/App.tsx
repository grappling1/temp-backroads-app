import { Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "./components/PublicLayout";
import { AppShell } from "./components/AppShell";
import { AdminShell } from "./components/AdminShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { HomePage } from "./pages/HomePage";
import { ServicePage } from "./pages/public/ServicePage";
import { SimplePage } from "./pages/public/SimplePage";
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  VerifyEmailPage,
} from "./pages/auth/AuthPages";
import { OnboardingPage } from "./pages/OnboardingPage";
import { OverviewPage } from "./pages/dashboard/OverviewPage";
import {
  AiAdvisorPage,
  BillingPage,
  CorrespondencePage,
  CreditAccountsPage,
  CreditReportsPage,
  DebtValidationPage,
  DisputesPage,
  DocumentsPage,
  FinancialProfilePage,
  NegotiationsPage,
  NotificationsPage,
  RecoveryPlanPage,
  SettingsPage,
  SettlementsPage,
} from "./pages/dashboard/AppPages";
import {
  AdminAgreementsPage,
  AdminAiUsagePage,
  AdminAuditPage,
  AdminBillingPage,
  AdminCalendarPage,
  AdminCasesPage,
  AdminCatalogPage,
  AdminCreditorsPage,
  AdminCustomersPage,
  AdminIntegrationsPage,
  AdminJurisdictionsPage,
  AdminNotificationsPage,
  AdminOverviewPage,
  AdminPaymentEligibilityPage,
  AdminQueuesPage,
  AdminSettingsPage,
} from "./pages/admin/AdminPages";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route
          path="credit-repair"
          element={
            <ServicePage
              title="Credit Repair Intelligence"
              eyebrow="Division"
              summary="Analyze reports, organize potential inaccuracies, and manage dispute workflows without live bureau submissions."
              image="/photography/credit-repair.jpg"
              points={[
                "Credit report upload and document vault",
                "Dispute case drafting and status tracking",
                "AI-assisted review prompts (mock provider)",
                "Clear separation of demo vs customer data",
              ]}
            />
          }
        />
        <Route
          path="debt-negotiation"
          element={
            <ServicePage
              title="Debt Negotiation Intelligence"
              eyebrow="Division"
              summary="Structure creditor outreach plans and track negotiation progress in-platform."
              image="/photography/debt-negotiation.jpg"
              points={[
                "Negotiation case tracking",
                "Validation request foundations",
                "Correspondence drafting",
                "No live creditor submission in foundation",
              ]}
            />
          }
        />
        <Route
          path="debt-settlement"
          element={
            <ServicePage
              title="Debt Settlement Intelligence"
              eyebrow="Division"
              summary="Document settlement proposals and outcomes as a technical workflow foundation."
              image="/photography/debt-settlement.jpg"
              points={[
                "Settlement record keeping",
                "Savings and outcome metrics",
                "Linked negotiation references",
                "Commercial availability remains separate",
              ]}
            />
          }
        />
        <Route
          path="financial-recovery"
          element={
            <ServicePage
              title="Financial Recovery Intelligence"
              eyebrow="Division"
              summary="Connect credit, debt, and recovery planning into one customer workspace."
              image="/photography/financial-recovery.jpg"
              points={[
                "Recovery plan outline",
                "Financial profile foundations",
                "Deadline and notification tracking",
                "Dashboard metrics with labeled demo data",
              ]}
            />
          }
        />
        <Route
          path="how-it-works"
          element={
            <SimplePage title="How It Works" image="/photography/ai-correspondence.jpg">
              <ol>
                <li>Create an account and complete guided onboarding (optional fields skippable).</li>
                <li>Upload your own credit documents — never bureau passwords.</li>
                <li>Organize disputes, negotiations, settlements, and correspondence in one place.</li>
                <li>Use mock AI insights and calendar reminders to prioritize next actions.</li>
              </ol>
              <p className="muted">
                This describes product workflow readiness. It is not a promise of credit improvement or debt
                resolution outcomes.
              </p>
            </SimplePage>
          }
        />
        <Route
          path="pricing"
          element={
            <SimplePage title="Pricing">
              <p>
                Pricing packages will be published when commercial availability is authorized. Live payments
                are not enabled in this foundation.
              </p>
              <div className="grid-3" style={{ marginTop: "1.5rem" }}>
                {["Foundation Access", "Recovery Workspace", "Advisor Plus"].map((name) => (
                  <div className="panel" key={name}>
                    <h3 className="brand-serif" style={{ marginTop: 0, color: "var(--navy)" }}>
                      {name}
                    </h3>
                    <p className="muted">Coming later — not commercially available yet.</p>
                  </div>
                ))}
              </div>
            </SimplePage>
          }
        />
        <Route
          path="about"
          element={
            <SimplePage title="About Treydora Credit Intelligence" image="/photography/hero-financial-intelligence.jpg">
              <p>
                Treydora Credit Intelligence brings together Credit Repair, Debt Resolution, and Financial
                Recovery intelligence under one brand: <em>Repair. Resolve. Rebuild.</em>
              </p>
              <p className="muted">Proposed domain: TreydoraCredit.com</p>
            </SimplePage>
          }
        />
        <Route
          path="faq"
          element={
            <SimplePage title="FAQ">
              <h3>Do you guarantee score increases?</h3>
              <p>No. We do not fabricate testimonials, success rates, or guarantees.</p>
              <h3>Do you scrape credit bureaus?</h3>
              <p>No. Users upload their own documents. Bureau passwords are not collected.</p>
              <h3>Are payments live?</h3>
              <p>Not in this foundation. Billing uses a mock adapter until authorized.</p>
            </SimplePage>
          }
        />
        <Route
          path="contact"
          element={
            <SimplePage title="Contact">
              <p>Email: hello@treydoracredit.local (placeholder for foundation)</p>
              <p className="muted">Contact form wiring can use the mock mail adapter in a later slice.</p>
            </SimplePage>
          }
        />
        <Route
          path="privacy"
          element={
            <SimplePage title="Privacy">
              <p>
                Customer data for this product is intended to remain separate from other Treydora applications.
                Uploaded documents are treated as untrusted. This page is a foundation stub, not final legal
                counsel.
              </p>
            </SimplePage>
          }
        />
        <Route
          path="terms"
          element={
            <SimplePage title="Terms">
              <p>
                Technical access to this foundation does not create commercial service availability. No live
                regulated filings or payment processing are authorized by default.
              </p>
            </SimplePage>
          }
        />
        <Route
          path="consumer-rights"
          element={
            <SimplePage title="Consumer Rights">
              <p>
                Consumers may have rights under applicable credit reporting and debt collection laws. This
                product does not replace legal advice. Jurisdiction eligibility flags in the catalog are
                placeholders, not legal determinations.
              </p>
            </SimplePage>
          }
        />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route
          path="onboarding"
          element={
            <ProtectedRoute>
              <OnboardingPage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route
        path="/app"
        element={
          <ProtectedRoute roles={["customer", "admin", "ops"]}>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<OverviewPage />} />
        <Route path="credit-reports" element={<CreditReportsPage />} />
        <Route path="credit-accounts" element={<CreditAccountsPage />} />
        <Route path="disputes" element={<DisputesPage />} />
        <Route path="debt-validation" element={<DebtValidationPage />} />
        <Route path="negotiations" element={<NegotiationsPage />} />
        <Route path="settlements" element={<SettlementsPage />} />
        <Route path="correspondence" element={<CorrespondencePage />} />
        <Route path="financial-profile" element={<FinancialProfilePage />} />
        <Route path="recovery-plan" element={<RecoveryPlanPage />} />
        <Route path="ai-advisor" element={<AiAdvisorPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="billing" element={<BillingPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["admin", "ops"]}>
            <AdminShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminOverviewPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="cases" element={<AdminCasesPage />} />
        <Route path="disputes" element={<AdminCasesPage />} />
        <Route path="negotiations" element={<AdminCasesPage />} />
        <Route path="settlements" element={<AdminCasesPage />} />
        <Route path="queues" element={<AdminQueuesPage />} />
        <Route path="correspondence" element={<AdminQueuesPage />} />
        <Route path="documents" element={<AdminCasesPage />} />
        <Route path="services" element={<AdminCatalogPage />} />
        <Route path="billing" element={<AdminBillingPage />} />
        <Route path="payment-eligibility" element={<AdminPaymentEligibilityPage />} />
        <Route path="jurisdictions" element={<AdminJurisdictionsPage />} />
        <Route path="agreements" element={<AdminAgreementsPage />} />
        <Route path="creditors" element={<AdminCreditorsPage />} />
        <Route path="ai-usage" element={<AdminAiUsagePage />} />
        <Route path="integrations" element={<AdminIntegrationsPage />} />
        <Route path="audit" element={<AdminAuditPage />} />
        <Route path="notifications" element={<AdminNotificationsPage />} />
        <Route path="calendar" element={<AdminCalendarPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
