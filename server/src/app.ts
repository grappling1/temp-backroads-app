import express from "express";
import cors from "cors";
import { authRouter } from "./routes/auth.js";
import { onboardingRouter } from "./routes/onboarding.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { documentsRouter } from "./routes/documents.js";
import { reportsRouter } from "./routes/reports.js";
import { disputesRouter } from "./routes/disputes.js";
import { accountsRouter } from "./routes/accounts.js";
import { financialRouter } from "./routes/financial.js";
import { debtRouter } from "./routes/debt.js";
import { correspondenceRouter } from "./routes/correspondence.js";
import { recoveryRouter } from "./routes/recovery.js";
import { aiRouter } from "./routes/ai.js";
import { catalogRouter } from "./routes/catalog.js";
import { notificationsRouter } from "./routes/notifications.js";
import { adminRouter } from "./routes/admin.js";


export function createApp() {
  const app = express();
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "treydora-credit-intelligence",
      demoMode: process.env.DEMO_MODE !== "false",
      paymentsLive: false,
      regulatedSubmissionsLive: false,
      gates: {
        LIVE_AI_SPEND: process.env.LIVE_AI_SPEND === "true",
        LIVE_OCR_SPEND: process.env.LIVE_OCR_SPEND === "true",
        LIVE_MAIL_SEND: process.env.LIVE_MAIL_SEND === "true",
        LIVE_PAYMENTS: process.env.LIVE_PAYMENTS === "true",
      },
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/onboarding", onboardingRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/documents", documentsRouter);
  app.use("/api/reports", reportsRouter);
  app.use("/api/disputes", disputesRouter);
  app.use("/api/accounts", accountsRouter);
  app.use("/api/financial-profile", financialRouter);
  app.use("/api/debt", debtRouter);
  app.use("/api/correspondence", correspondenceRouter);
  app.use("/api/recovery", recoveryRouter);
  app.use("/api/ai", aiRouter);
  app.use("/api/catalog", catalogRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/admin", adminRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
