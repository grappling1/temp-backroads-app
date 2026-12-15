/**
 * Local Tesseract OCR (no paid cloud OCR).
 * Prefers tesseract.js; falls back to system `tesseract` CLI when available.
 * Optional sharp preprocess: grayscale, normalize, rotate (auto-orient).
 */

import { createWorker } from "tesseract.js";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

export type TesseractResult = {
  provider: "tesseract.js" | "tesseract-cli";
  text: string;
  confidence: number;
  preprocess: string[];
  corrections: string[];
  livePaidOcr: false;
};

async function preprocessImage(buffer: Buffer): Promise<{ buffer: Buffer; steps: string[] }> {
  const steps: string[] = [];
  try {
    const sharp = (await import("sharp")).default;
    let img = sharp(buffer, { failOn: "none" }).rotate(); // EXIF orientation
    steps.push("sharp_auto_orient");
    img = img.grayscale().normalize();
    steps.push("sharp_grayscale", "sharp_normalize");
    const out = await img.png().toBuffer();
    return { buffer: out, steps };
  } catch {
    return { buffer, steps: ["preprocess_skipped"] };
  }
}

function tryCliOcr(buffer: Buffer, lang = "eng"): TesseractResult | null {
  const bin = spawnSync("tesseract", ["--version"], { encoding: "utf8" });
  if (bin.status !== 0) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tci-ocr-"));
  const input = path.join(dir, `${randomUUID()}.img`);
  const outBase = path.join(dir, "out");
  try {
    fs.writeFileSync(input, buffer);
    const run = spawnSync("tesseract", [input, outBase, "-l", lang, "--psm", "3"], { encoding: "utf8" });
    if (run.status !== 0) return null;
    const text = fs.readFileSync(`${outBase}.txt`, "utf8");
    return {
      provider: "tesseract-cli",
      text: text.trim(),
      confidence: 0.7,
      preprocess: ["cli_passthrough"],
      corrections: [],
      livePaidOcr: false,
    };
  } catch {
    return null;
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

export async function runTesseractOcr(input: {
  buffer: Buffer;
  mimeType?: string | null;
  lang?: string;
}): Promise<TesseractResult> {
  const preprocess = ["normalize_buffer"];
  const corrections: string[] = [];
  let working = input.buffer;
  const isImage = Boolean(input.mimeType?.startsWith("image/"));
  if (isImage) {
    const pre = await preprocessImage(input.buffer);
    working = pre.buffer;
    preprocess.push(...pre.steps);
  }

  // Images: try CLI first when present (faster in CI after apt), else tesseract.js
  if (isImage) {
    const cli = tryCliOcr(working, input.lang || "eng");
    if (cli && cli.text.length > 0) {
      return { ...cli, preprocess: [...preprocess, "cli"], corrections };
    }
  }

  try {
    const worker = await createWorker(input.lang || "eng");
    try {
      const {
        data: { text, confidence },
      } = await worker.recognize(working);
      const cleaned = String(text || "")
        .trim()
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n");
      if (cleaned !== String(text || "").trim()) corrections.push("whitespace_normalize");
      return {
        provider: "tesseract.js",
        text: cleaned,
        confidence: Math.max(0, Math.min(1, Number(confidence || 0) / 100)),
        preprocess: [...preprocess, "tesseract.js_recognize", "psm_auto"],
        corrections,
        livePaidOcr: false,
      };
    } finally {
      await worker.terminate();
    }
  } catch {
    return {
      provider: "tesseract.js",
      text: "",
      confidence: 0,
      preprocess: [...preprocess, "recognize_failed"],
      corrections,
      livePaidOcr: false,
    };
  }
}

export function isOcrCandidate(mimeType?: string | null, filename?: string | null): boolean {
  if (mimeType?.startsWith("image/")) return true;
  return Boolean(filename && /\.(png|jpe?g|webp|tif{1,2}|bmp)$/i.test(filename));
}
