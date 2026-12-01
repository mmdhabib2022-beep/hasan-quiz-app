const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true"
    ? {
          ca: fs.readFileSync(path.join(__dirname, "../certs/supabase-ca.crt"), "utf8"),
          rejectUnauthorized: true
      }
    : false
});

async function initializePostgres() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS questions (
            id SERIAL PRIMARY KEY,
            question TEXT NOT NULL,
            options JSONB NOT NULL,
            answer TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'সাধারণ জ্ঞান'
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS results (
            id BIGSERIAL PRIMARY KEY,
            player_name TEXT,
            score INTEGER NOT NULL,
            total_questions INTEGER NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )
    `);

    return pool;
}

module.exports = initializePostgres;
