import { Router } from "express";
import multer from "multer";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../middleware/auth.js";
import { getDb } from "../db/connection.js";
import { getStorageAdapter } from "../adapters/storage.js";

export const documentsRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

documentsRouter.get("/", requireAuth, (req, res) => {
  const docs = getDb()
    .prepare(
      `SELECT id, category, original_filename AS originalFilename, mime_type AS mimeType,
              size_bytes AS sizeBytes, untrusted, created_at AS createdAt
       FROM documents WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(req.user!.id);
  res.json({ documents: docs, notice: "Uploaded files are treated as untrusted." });
});

documentsRouter.post("/", requireAuth, upload.single("file"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "file required" });
    return;
  }
  const category = String(req.body.category || "general");
  const stored = await getStorageAdapter().save(req.file, category);
  const id = uuid();
  const ts = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO documents (id, user_id, category, original_filename, stored_path, mime_type, size_bytes, untrusted, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(
      id,
      req.user!.id,
      category,
      stored.originalFilename,
      stored.storedPath,
      stored.mimeType,
      stored.sizeBytes,
      ts,
    );

  if (category === "credit_report") {
    getDb()
      .prepare(
        `INSERT INTO credit_reports (id, user_id, bureau, original_filename, stored_path, mime_type, status, scan_notes, is_demo, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, 'uploaded', 'Queued for untrusted document review (no bureau scrape).', 0, ?)`,
      )
      .run(
        uuid(),
        req.user!.id,
        req.body.bureau || null,
        stored.originalFilename,
        stored.storedPath,
        stored.mimeType,
        ts,
      );
    getDb()
      .prepare(
        `INSERT INTO activities (id, user_id, title, kind, occurred_at, is_demo) VALUES (?, ?, ?, 'report', ?, 0)`,
      )
      .run(uuid(), req.user!.id, "Credit report uploaded", ts);
  }

  res.status(201).json({
    id,
    category,
    originalFilename: stored.originalFilename,
    untrusted: true,
  });
});

documentsRouter.get("/credit-reports", requireAuth, (req, res) => {
  const reports = getDb()
    .prepare(
      `SELECT id, bureau, original_filename AS originalFilename, status, scan_notes AS scanNotes,
              is_demo AS isDemo, uploaded_at AS uploadedAt
       FROM credit_reports WHERE user_id = ? ORDER BY uploaded_at DESC`,
    )
    .all(req.user!.id);
  res.json({ reports });
});
