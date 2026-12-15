import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { getDb, closeDb } from "./connection.js";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function migrate(): void {
  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  const database = getDb();
  database.exec(schema);
  console.log(`Migrated database at ${process.env.DATABASE_PATH || "./data/treydora.sqlite"}`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("migrate.ts")) {
  migrate();
  closeDb();
}
