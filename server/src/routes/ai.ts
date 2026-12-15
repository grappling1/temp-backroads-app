import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { getAiAdapter } from "../adapters/ai.js";

export const aiRouter = Router();

aiRouter.post("/advise", requireAuth, async (req, res) => {
  const schema = z.object({
    context: z.string().default("dashboard"),
    question: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const result = await getAiAdapter().advise(parsed.data);
  res.json(result);
});
