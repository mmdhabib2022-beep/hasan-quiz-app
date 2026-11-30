const initSqlJs = require("sql.js");
const fs = require("fs");
const path = require("path");

const dbPath = path.join(__dirname, "quiz.db");

async function initializeDatabase() {
    const SQL = await initSqlJs();

    let db;

    if (fs.existsSync(dbPath)) {
        db = new SQL.Database(fs.readFileSync(dbPath));
    } else {
        db = new SQL.Database();
    }

    db.run(`
        CREATE TABLE IF NOT EXISTS questions (
            id INTEGER PRIMARY KEY,
            question TEXT NOT NULL,
            options TEXT NOT NULL,
            answer TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'সাধারণ জ্ঞান'
        )
    `);

    // পুরোনো ডেটাবেসে category না থাকলে যোগ করা
    const columns = db.exec("PRAGMA table_info(questions)");
    const hasCategory = columns[0].values.some(
        column => column[1] === "category"
    );

    if (!hasCategory) {
        db.run(`
            ALTER TABLE questions
            ADD COLUMN category TEXT NOT NULL
            DEFAULT 'সাধারণ জ্ঞান'
        `);
    }

    db.run(`
        CREATE TABLE IF NOT EXISTS results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_name TEXT,
            score INTEGER NOT NULL,
            total_questions INTEGER NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    `);

    function saveDatabase() {
        const data = db.export();
        fs.writeFileSync(dbPath, Buffer.from(data));
    }

    saveDatabase();

    return {
        db,
        saveDatabase
    };
}

module.exports = initializeDatabase;
