const initializeDatabase = require("./db");
const initializePostgres = require("./postgres");

async function migrate() {
    if (!process.env.DATABASE_URL) {
        throw new Error("DATABASE_URL সেট করা নেই।");
    }

    const { db } = await initializeDatabase();
    const pool = await initializePostgres();
    const client = await pool.connect();

    try {
        const questions = db.exec(`
            SELECT id, question, options, answer, category
            FROM questions ORDER BY id
        `);

        const results = db.exec(`
            SELECT id, player_name, score, total_questions, created_at
            FROM results ORDER BY id
        `);

        const questionRows = questions[0]?.values || [];
        const resultRows = results[0]?.values || [];

        await client.query("BEGIN");

        for (const row of questionRows) {
            await client.query(
                `INSERT INTO questions
                (id, question, options, answer, category)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (id) DO NOTHING`,
                [
                    row[0],
                    row[1],
                    JSON.stringify(JSON.parse(row[2])),
                    row[3],
                    row[4]
                ]
            );
        }

        for (const row of resultRows) {
            await client.query(
                `INSERT INTO results
                (id, player_name, score, total_questions, created_at)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (id) DO NOTHING`,
                row
            );
        }

        await client.query(`
            SELECT setval(
                pg_get_serial_sequence('questions', 'id'),
                COALESCE((SELECT MAX(id) FROM questions), 1),
                EXISTS(SELECT 1 FROM questions)
            )
        `);

        await client.query(`
            SELECT setval(
                pg_get_serial_sequence('results', 'id'),
                COALESCE((SELECT MAX(id) FROM results), 1),
                EXISTS(SELECT 1 FROM results)
            )
        `);

        await client.query("COMMIT");

        console.log("স্থানান্তর সম্পন্ন!");
        console.log("SQLite প্রশ্ন:", questionRows.length);
        console.log("SQLite ফলাফল:", resultRows.length);
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}

migrate().catch(error => {
    console.error("স্থানান্তরে সমস্যা:", error.message);
    process.exitCode = 1;
});
