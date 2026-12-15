export type UserRole = "customer" | "admin" | "ops";

export type ServiceDivision =
  | "credit_repair"
  | "debt_negotiation"
  | "debt_settlement"
  | "financial_recovery";

export interface PublicService {
  id: string;
  slug: string;
  name: string;
  division: ServiceDivision;
  summary: string;
  commerciallyAvailable: boolean;
  technicallyReady: boolean;
}

export interface CreditScoreSnapshot {
  bureau: "equifax" | "experian" | "transunion";
  score: number;
  label: string;
  deltaPts: number;
  deltaMonths: number;
  isDemo: boolean;
}

export interface DashboardMetrics {
  totalOutstandingDebt: number;
  documentedPotentialErrors: number;
  activeDisputes: number;
  activeNegotiations: number;
  debtResolved: number;
  settlementSavings: number;
  isDemo: boolean;
}

export interface ActivityItem {
  id: string;
  title: string;
  occurredAt: string;
  kind: string;
}

export interface DeadlineItem {
  id: string;
  title: string;
  dueAt: string;
  kind: string;
}

export interface AiInsight {
  id: string;
  message: string;
  ctaLabel: string;
  ctaHref: string;
  isDemo: boolean;
}

export const BRAND = {
  name: "Treydora Credit Intelligence",
  tagline: "Repair. Resolve. Rebuild.",
  domain: "TreydoraCredit.com",
  colors: {
    navy: "#081B2D",
    navySecondary: "#102C46",
    gold: "#C9A34E",
    goldLight: "#E5BD6B",
    white: "#FFFFFF",
    offWhite: "#F7F8FA",
    text: "#101828",
    muted: "#667085",
  },
} as const;

export const PUBLIC_NAV = [
  { label: "Home", path: "/" },
  { label: "Credit Repair", path: "/credit-repair" },
  { label: "Debt Negotiation", path: "/debt-negotiation" },
  { label: "Debt Settlement", path: "/debt-settlement" },
  { label: "Financial Recovery", path: "/financial-recovery" },
  { label: "How It Works", path: "/how-it-works" },
  { label: "Pricing", path: "/pricing" },
  { label: "About", path: "/about" },
] as const;

export const CUSTOMER_NAV = [
  { label: "Overview", path: "/app", icon: "overview" },
  { label: "Credit Reports", path: "/app/credit-reports", icon: "reports" },
  { label: "Credit Accounts", path: "/app/credit-accounts", icon: "accounts" },
  { label: "Dispute Center", path: "/app/disputes", icon: "disputes" },
  { label: "Debt Negotiation", path: "/app/negotiations", icon: "negotiate" },
  { label: "Settlement Center", path: "/app/settlements", icon: "settle" },
  { label: "Correspondence", path: "/app/correspondence", icon: "mail" },
  { label: "Financial Profile", path: "/app/financial-profile", icon: "profile" },
  { label: "Recovery Plan", path: "/app/recovery-plan", icon: "plan" },
  { label: "AI Advisor", path: "/app/ai-advisor", icon: "ai", accent: true },
  { label: "Documents", path: "/app/documents", icon: "docs" },
  { label: "Notifications", path: "/app/notifications", icon: "bell" },
  { label: "Billing", path: "/app/billing", icon: "billing" },
  { label: "Settings", path: "/app/settings", icon: "settings" },
] as const;

export const ADMIN_NAV = [
  { label: "Overview", path: "/admin" },
  { label: "Customers", path: "/admin/customers" },
  { label: "Cases", path: "/admin/cases" },
  { label: "Disputes", path: "/admin/disputes" },
  { label: "Negotiations", path: "/admin/negotiations" },
  { label: "Settlements", path: "/admin/settlements" },
  { label: "Correspondence", path: "/admin/correspondence" },
  { label: "Documents", path: "/admin/documents" },
  { label: "Service Catalog", path: "/admin/services" },
  { label: "Jurisdictions", path: "/admin/jurisdictions" },
  { label: "Notifications", path: "/admin/notifications" },
  { label: "Calendar", path: "/admin/calendar" },
  { label: "Settings", path: "/admin/settings" },
] as const;
