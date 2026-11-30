const setupAdmin = require("./admin-auth");
const express = require("express");
const fs = require("fs");
const path = require("path");
const initializePostgres = require("./database/postgres");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

async function startServer() {
    if (!process.env.DATABASE_URL) {
        throw new Error("DATABASE_URL সেট করা নেই।");
    }

    const pool = await initializePostgres();

    const requireAdmin = setupAdmin(app);

    const questionCount = await pool.query(
        "SELECT COUNT(*)::int AS count FROM questions"
    );

    if (questionCount.rows[0].count === 0) {
        const initialQuestions = JSON.parse(
            fs.readFileSync(
                path.join(__dirname, "data", "questions.json"),
                "utf8"
            )
        );

        for (const q of initialQuestions) {
            await pool.query(
                `INSERT INTO questions
                (id, question, options, answer)
                VALUES ($1, $2, $3, $4)`,
                [q.id, q.question, JSON.stringify(q.options), q.answer]
            );
        }
    }

    await pool.query(`
        SELECT setval(
            pg_get_serial_sequence('questions', 'id'),
            COALESCE((SELECT MAX(id) FROM questions), 1),
            EXISTS(SELECT 1 FROM questions)
        )
    `);

    console.log("PostgreSQL প্রস্তুত!");
app.get("/api/admin/questions", requireAdmin, async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT id, question, options, answer, category
                FROM questions ORDER BY id`
            );
            res.json({ success: true, questions: result.rows });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.get("/api/admin/stats", requireAdmin, async (req, res) => {
        try {
            const [questions, results, players] = await Promise.all([
                pool.query("SELECT COUNT(*)::int AS count FROM questions"),
                pool.query("SELECT COUNT(*)::int AS count FROM results"),
                pool.query(
                    "SELECT COUNT(DISTINCT LOWER(TRIM(player_name)))::int AS count FROM results"
                )
            ]);

            res.json({
                success: true,
                totalQuestions: questions.rows[0].count,
                totalResults: results.rows[0].count,
                totalPlayers: players.rows[0].count
            });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.post("/api/admin/questions", requireAdmin, async (req, res) => {
        try {
            const { question, options, answer, category } = req.body;
            const allowedCategories = [
                "বাংলা", "সাধারণ জ্ঞান", "বিজ্ঞান", "প্রযুক্তি"
            ];

            if (
                typeof question !== "string" ||
                !question.trim() ||
                !Array.isArray(options) ||
                options.length !== 4 ||
                options.some(option => typeof option !== "string" || !option.trim()) ||
                typeof answer !== "string" ||
                !options.includes(answer) ||
                !allowedCategories.includes(category)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "প্রশ্ন, বিষয় ও উত্তর সঠিকভাবে দিন"
                });
            }

            const result = await pool.query(
                `INSERT INTO questions
                (question, options, answer, category)
                VALUES ($1, $2, $3, $4)
                RETURNING id`,
                [question.trim(), JSON.stringify(options), answer, category]
            );

            res.json({
                success: true,
                id: result.rows[0].id
            });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });
app.put("/api/admin/questions/:id", requireAdmin, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const { question, options, answer, category } = req.body;
            const allowedCategories = [
                "বাংলা", "সাধারণ জ্ঞান", "বিজ্ঞান", "প্রযুক্তি"
            ];

            if (
                !Number.isInteger(id) || id < 1 ||
                typeof question !== "string" || !question.trim() ||
                !Array.isArray(options) || options.length !== 4 ||
                options.some(option => typeof option !== "string" || !option.trim()) ||
                typeof answer !== "string" || !options.includes(answer) ||
                !allowedCategories.includes(category)
            ) {
                return res.status(400).json({ success: false });
            }

            const result = await pool.query(
                `UPDATE questions
                SET question = $1, options = $2, answer = $3, category = $4
                WHERE id = $5`,
                [question.trim(), JSON.stringify(options), answer, category, id]
            );

            if (result.rowCount === 0) {
                return res.status(404).json({ success: false });
            }

            res.json({ success: true, message: "Quiz result saved successfully!" });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.delete("/api/admin/questions/:id", requireAdmin, async (req, res) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id < 1) {
                return res.status(400).json({ success: false });
            }

            const result = await pool.query(
                "DELETE FROM questions WHERE id = $1",
                [id]
            );

            if (result.rowCount === 0) {
                return res.status(404).json({ success: false });
            }

            res.json({ success: true, message: "Quiz result saved successfully!" });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });
app.get("/api/status", (req, res) => {
        res.json({
            success: true,
            message: "Hasan Quiz App Server is running!"
        });
    });

    app.get("/api/questions", async (req, res) => {
        try {
            const category = req.query.category;

            let result;

            if (category) {
                result = await pool.query(
                    `SELECT id, question, options, category
                    FROM questions WHERE category = $1 ORDER BY id`,
                    [category]
                );
            } else {
                result = await pool.query(
                    `SELECT id, question, options, category
                    FROM questions ORDER BY id`
                );
            }

            res.json({ success: true, questions: result.rows });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.post("/api/answer", async (req, res) => {
        try {
            const { questionId, answer } = req.body;

            if (
                !Number.isInteger(Number(questionId)) ||
                Number(questionId) < 1 ||
                typeof answer !== "string"
            ) {
                return res.status(400).json({ success: false });
            }

            const result = await pool.query(
                "SELECT options, answer FROM questions WHERE id = $1",
                [Number(questionId)]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ success: false });
            }

            const question = result.rows[0];
            const options = question.options;
            const correctIndex = options.indexOf(question.answer);

            if (!options.includes(answer)) {
                return res.status(400).json({ success: false });
            }

            res.json({
                success: true,
                correct: answer === question.answer,
                correctIndex
            });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });
app.post("/api/results", async (req, res) => {
        try {
            const { playerName, score, totalQuestions } = req.body;

            if (
                typeof playerName !== "string" ||
                !playerName.trim() ||
                playerName.trim().length > 50 ||
                !Number.isInteger(score) ||
                !Number.isInteger(totalQuestions) ||
                totalQuestions < 1 ||
                score < 0 ||
                score > totalQuestions
            ) {
                return res.status(400).json({
                    success: false,
                    message: "তথ্য সঠিকভাবে দিন"
                });
            }

            await pool.query(
                `INSERT INTO results
                (player_name, score, total_questions)
                VALUES ($1, $2, $3)`,
                [playerName.trim(), score, totalQuestions]
            );

            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.get("/api/results", async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT player_name AS "playerName", score, total_questions AS "totalQuestions", created_at AS "createdAt"
                FROM (
                    SELECT
                        player_name,
                        score,
                        total_questions,
                        created_at,
                        ROW_NUMBER() OVER (
                            PARTITION BY LOWER(TRIM(player_name))
                            ORDER BY score DESC, created_at ASC, id ASC
                        ) AS player_rank
                    FROM results
                ) ranked
                WHERE player_rank = 1
                ORDER BY score DESC, created_at ASC
                LIMIT 10
            `);

            res.json({ success: true, leaderboard: result.rows });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });
app.get("/api/player/:playerName", async (req, res) => {
        try {
            const playerName = req.params.playerName.trim();

            if (!playerName || playerName.length > 50) {
                return res.status(400).json({ success: false });
            }

            const result = await pool.query(
                `SELECT player_name AS "playerName", score, total_questions AS "totalQuestions", created_at AS "createdAt"
                FROM results
                WHERE LOWER(TRIM(player_name)) = LOWER($1)
                ORDER BY created_at DESC, id DESC
                LIMIT 20`,
                [playerName]
            );

            res.json({
                success: true,
                playerName,
                history: result.rows
            });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Quiz App PostgreSQL Server চলছে: ${PORT}`);
    });
}

startServer().catch(error => {
    console.error("সার্ভার চালু করা যায়নি:", error.message);
    process.exit(1);
});
