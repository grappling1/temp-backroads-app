/**
 * Production preparation checklist — configs only; no paid infra / domain purchase / publish.
 */

export type PrepItem = {
  id: string;
  area: string;
  status: "draft_config" | "owner_action" | "blocked_until_auth";
  notes: string;
};

export function productionPrepChecklist(): {
  items: PrepItem[];
  domainCheck: { candidate: string; purchased: false; availabilityVerified: false; notes: string };
  estimatedMonthlyRunCostUsd: { low: number; high: number; notes: string };
  startupOneTimeUsd: { low: number; high: number; notes: string };
} {
  return {
    items: [
      {
        id: "hosting-netlify-client",
        area: "Netlify (client)",
        status: "draft_config",
        notes: "Static Vite build → Netlify. Env: VITE_API_URL. No publish in this phase.",
      },
      {
        id: "hosting-aws-api",
        area: "AWS (API)",
        status: "draft_config",
        notes: "ECS/Fargate or Elastic Beanstalk candidate for Express API; HTTPS via ALB + ACM.",
      },
      {
        id: "postgres",
        area: "Postgres",
        status: "draft_config",
        notes: "SQLite for demo; Postgres migration path planned (RDS). DATABASE_URL placeholder only.",
      },
      {
        id: "s3",
        area: "S3 documents",
        status: "draft_config",
        notes: "Replace local uploads with private S3 + SSE. STORAGE_ADAPTER=s3 when authorized.",
      },
      {
        id: "secrets",
        area: "Secrets",
        status: "owner_action",
        notes: "JWT_SECRET, OPENAI_API_KEY, LOB_API_KEY, RESEND_API_KEY via AWS Secrets Manager / Netlify env — never commit.",
      },
      {
        id: "backups",
        area: "Backups",
        status: "draft_config",
        notes: "RDS automated backups + S3 versioning. Point-in-time recovery target RPO < 24h.",
      },
      {
        id: "malware",
        area: "Upload malware scan",
        status: "draft_config",
        notes: "ClamAV or cloud scanner on document ingest before OCR.",
      },
      {
        id: "logging",
        area: "Logging / error monitoring",
        status: "draft_config",
        notes: "Structured JSON logs + Sentry/CloudWatch. PII redaction required.",
      },
      {
        id: "https",
        area: "HTTPS / TLS",
        status: "draft_config",
        notes: "Force HTTPS; HSTS; secure cookies when auth moves beyond JWT bearer demo.",
      },
      {
        id: "live-gates",
        area: "Live spend/send gates",
        status: "blocked_until_auth",
        notes: "LIVE_AI_SPEND / LIVE_OCR_SPEND / LIVE_MAIL_SEND / LIVE_PAYMENTS remain false until Mark authorizes.",
      },
    ],
    domainCheck: {
      candidate: "TreydoraCredit.com",
      purchased: false,
      availabilityVerified: false,
      notes:
        "Candidate brand domain recorded for deploy prep. Do not purchase or register in this phase — owner confirms availability via registrar of choice.",
    },
    estimatedMonthlyRunCostUsd: {
      low: 35,
      high: 180,
      notes:
        "Rough soft-launch envelope: Netlify free/pro + small API host + RDS micro + S3 + Resend free tier. Excludes Lob postage, OpenAI (ceiling $10/mo when authorized), and paid credit pulls.",
    },
    startupOneTimeUsd: {
      low: 0,
      high: 250,
      notes: "Domain + TLS + initial secrets wiring if owner authorizes purchases later. Nothing purchased here.",
    },
  };
}
