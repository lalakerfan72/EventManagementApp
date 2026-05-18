import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";

const { Pool } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function initDb() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const sqlFiles = [
      "venues.sql",
      "artists.sql",
      "events.sql",
      "event_artists.sql",
    ];

    for (const file of sqlFiles) {
      const filePath = path.join(__dirname, "..", "databaseScripts", file);
      const sql = fs.readFileSync(filePath, "utf-8");
      console.log(`Executing ${file}...`);
      await pool.query(sql);
      console.log(`✓ ${file} completed`);
    }

    console.log("Database initialization complete!");
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error("Database initialization failed:", err.message);
    await pool.end();
    process.exit(1);
  }
}

initDb();
