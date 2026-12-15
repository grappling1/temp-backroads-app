import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, timingSafeEqual } from "node:crypto";
import { checkPreviewPassword, previewPasswordConfigured } from "./preview-gate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const app = express();
const port = Number(process.env.PORT || 4177);

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "32kb" }));

function sessionToken(password) {
  return createHash("sha256").update(`tci-preview:${password}`).digest("hex");
}

function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  const parts = raw.split(";").map((p) => p.trim());
  for (const p of parts) {
    if (p.startsWith(`${name}=`)) return decodeURIComponent(p.slice(name.length + 1));
  }
  return null;
}

function isAuthed(req) {
  const expectedPw = process.env.ADMIN_PASSWORD || "";
  if (!expectedPw && process.env.NODE_ENV !== "production") return true;
  if (!expectedPw) return false;
  const cookie = readCookie(req, "tci_preview");
  if (!cookie) return false;
  const expected = sessionToken(expectedPw);
  try {
    const a = Buffer.from(cookie);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

app.get("/api/preview-status", (req, res) => {
  res.json({
    ok: true,
    product: "Treydora Credit Intelligence",
    passwordConfigured: previewPasswordConfigured(),
    authenticated: isAuthed(req),
    liveSpend: false,
    notice: "Password-protected launch preview. No paid OpenAI/Lob/payments from this surface.",
  });
});

app.post("/api/preview-login", (req, res) => {
  const password = String(req.body?.password || "");
  if (!checkPreviewPassword(password)) {
    res.status(401).json({ error: "Invalid preview password" });
    return;
  }
  const token = sessionToken(process.env.ADMIN_PASSWORD || password || "local-dev");
  res.setHeader(
    "Set-Cookie",
    `tci_preview=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
  );
  res.json({ ok: true });
});

app.post("/api/preview-logout", (_req, res) => {
  res.setHeader("Set-Cookie", "tci_preview=; Path=/; HttpOnly; Max-Age=0");
  res.json({ ok: true });
});

// Gate page assets must remain reachable without auth (CSS only — never secrets).
app.get("/preview.css", (_req, res) => {
  res.sendFile(path.join(publicDir, "preview.css"));
});

app.get("/", (req, res) => {
  if (!isAuthed(req)) {
    res.sendFile(path.join(publicDir, "gate.html"));
    return;
  }
  res.sendFile(path.join(publicDir, "index.html"));
});

app.use((req, res, next) => {
  if (req.path.startsWith("/api/") || req.path === "/preview.css") return next();
  if (!isAuthed(req)) {
    res.redirect("/");
    return;
  }
  next();
});

app.use(express.static(publicDir));

app.listen(port, "127.0.0.1", () => {
  console.log(`TCI launch preview on http://127.0.0.1:${port} (password gate; paid spend off)`);
});
