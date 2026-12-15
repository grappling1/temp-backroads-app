import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v4 as uuid } from "uuid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface StoredFile {
  storedPath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageAdapter {
  save(file: Express.Multer.File, category: string): Promise<StoredFile>;
}

function uploadRoot(): string {
  const configured = process.env.UPLOAD_DIR || "./uploads";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(path.join(__dirname, "../.."), configured);
}

export const localStorageAdapter: StorageAdapter = {
  async save(file, category) {
    const root = uploadRoot();
    const dir = path.join(root, category);
    fs.mkdirSync(dir, { recursive: true });
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filename = `${uuid()}-${safeName}`;
    const storedPath = path.join(dir, filename);
    fs.writeFileSync(storedPath, file.buffer);
    return {
      storedPath,
      originalFilename: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    };
  },
};

export function getStorageAdapter(): StorageAdapter {
  return localStorageAdapter;
}
