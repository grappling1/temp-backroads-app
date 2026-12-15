/**
 * Private authenticated launch preview (Grok Build private/team sign-in).
 * No public password gate — Mark approved private preview.
 * LIVE_* spend/send remain off in product docs; this surface is static.
 */
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const app = express();
const port = Number(process.env.PORT || 4177);

app.get("/api/preview-status", (_req, res) => {
  res.json({
    ok: true,
    product: "Treydora Credit Intelligence",
    access: "private_authenticated",
    passwordGate: false,
    liveSpend: false,
    notice: "Private owner preview. No paid OpenAI/Lob postage/payments from this surface.",
  });
});

app.use(express.static(publicDir));

app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(port, "127.0.0.1", () => {
  console.log(`TCI private launch preview on http://127.0.0.1:${port}`);
});
