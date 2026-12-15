import fs from "node:fs";
import path from "node:path";
import { v4 as uuid } from "uuid";

/** Minimal mock "PDF" artifact — text payload labeled as PDF draft for technical readiness. */
export function generateMockPdf(input: {
  subject: string;
  body: string;
  recipientName?: string;
  storageDir: string;
}): { filename: string; storedPath: string; mimeType: string; sizeBytes: number; provider: string } {
  fs.mkdirSync(input.storageDir, { recursive: true });
  const filename = `letter-${uuid().slice(0, 8)}.pdf`;
  const storedPath = path.join(input.storageDir, filename);
  const content = `%PDF-1.4 MOCK
% Treydora Credit Intelligence — mock PDF draft (not a production renderer)
% Subject: ${input.subject}
% Recipient: ${input.recipientName || "Unspecified"}
%
${input.body}
%
%%EOF
`;
  fs.writeFileSync(storedPath, content, "utf8");
  return {
    filename,
    storedPath,
    mimeType: "application/pdf",
    sizeBytes: Buffer.byteLength(content),
    provider: "mock-pdf",
  };
}
