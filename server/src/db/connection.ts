import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let db: Database.Database | null = null;

export function getDbPath(): string {
  const configured = process.env.DATABASE_PATH || "./data/treydora.sqlite";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(path.join(__dirname, "../.."), configured);
}

export function getDb(): Database.Database {
  if (db) return db;
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new Database(dbPath);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function resetDbForTests(testPath: string): Database.Database {
  closeDb();
  process.env.DATABASE_PATH = testPath;
  if (fs.existsSync(testPath)) fs.unlinkSync(testPath);
  return getDb();
}
