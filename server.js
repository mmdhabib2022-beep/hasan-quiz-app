const setupAdmin = require("./admin-auth");
const crypto = require("crypto");
const express = require("express");
const fs = require("fs");
const path = require("path");
const initializeDatabase = require("./database/db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

async function startServer() {
    const { db, saveDatabase } = await initializeDatabase();

    // প্রথমবার চালুর সময় ডিফল্ট প্রশ্ন যোগ করা
    const questionCount = db.exec("SELECT COUNT(*) FROM questions")[0].values[0][0];

    if (questionCount === 0) {
        const initialQuestions = JSON.parse(
            fs.readFileSync(path.join(__dirname, "data", "questions.json"), "utf8")
        );

        for (const q of initialQuestions) {
            db.run(
                "INSERT INTO questions (id, question, options, answer) VALUES (?, ?, ?, ?)",
                [q.id, q.question, JSON.stringify(q.options), q.answer]
            );
        }

        saveDatabase();
    }
    const requireAdmin = setupAdmin(app);

    // Admin Question Management API
    app.get("/api/admin/questions", requireAdmin, (req, res) => {
        try {
            const result = db.exec(
                "SELECT id, question, options, answer, category FROM questions ORDER BY id"
            );

            const questions = result.length
                ? result[0].values.map(row => ({
                    id: row[0],
                    question: row[1],
                    options: JSON.parse(row[2]),
                    answer: row[3],
                    category: row[4]
                }))
                : [];

            res.json({ success: true, questions });

        } catch (error) {
            res.status(500).json({ success: false });
        }
    });



    // Admin Statistics API
    app.get("/api/admin/stats", requireAdmin, (req, res) => {
        try {
            const questions = db.exec("SELECT COUNT(*) FROM questions")[0].values[0][0];
            const results = db.exec("SELECT COUNT(*) FROM results")[0].values[0][0];
            const players = db.exec("SELECT COUNT(DISTINCT player_name) FROM results")[0].values[0][0];

            res.json({ success: true, questions, players, results });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    // Admin Question Management API
    app.get("/api/admin/questions", requireAdmin, (req, res) => {
        try {
            const result = db.exec(
                "SELECT id, question, options, answer FROM questions ORDER BY id"
            );
            const questions = result.length ? result[0].values.map(row => ({
                id: row[0],
                question: row[1],
                options: JSON.parse(row[2]),
                answer: row[3]
            })) : [];
            res.json({ success: true, questions });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.post("/api/admin/questions", requireAdmin, (req, res) => {
        try {
            const { question, options, answer } = req.body;
            const category = req.body.category || "সাধারণ জ্ঞান";

            const allowedCategories = [
                "বাংলা",
                "সাধারণ জ্ঞান",
                "বিজ্ঞান",
                "প্রযুক্তি"
            ];

            if (
                typeof question !== "string" || !question.trim() ||
                !Array.isArray(options) || options.length < 2 ||
                options.length > 6 ||
                options.some(x => typeof x !== "string" || !x.trim()) ||
                typeof answer !== "string" ||
                !options.includes(answer) ||
                !allowedCategories.includes(category)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "প্রশ্ন, বিষয় ও উত্তর সঠিকভাবে দিন"
                });
            }

            const result = db.exec(
                "SELECT COALESCE(MAX(id), 0) + 1 FROM questions"
            );
            const id = result[0].values[0][0];

            db.run(
                "INSERT INTO questions (id, question, options, answer, category) VALUES (?, ?, ?, ?, ?)",
                [id, question.trim(), JSON.stringify(options), answer, category]
            );

            saveDatabase();

            res.json({ success: true, id });

        } catch (error) {
            res.status(500).json({ success: false });
        }
    });


    app.put("/api/admin/questions/:id", requireAdmin, (req, res) => {
        try {
            const id = Number(req.params.id);
            const { question, options, answer } = req.body;
            const category = req.body.category || "সাধারণ জ্ঞান";

            const allowedCategories = [
                "বাংলা",
                "সাধারণ জ্ঞান",
                "বিজ্ঞান",
                "প্রযুক্তি"
            ];

            if (
                !Number.isInteger(id) || id < 1 ||
                typeof question !== "string" || !question.trim() ||
                !Array.isArray(options) || options.length < 2 ||
                options.length > 6 ||
                options.some(x => typeof x !== "string" || !x.trim()) ||
                typeof answer !== "string" ||
                !options.includes(answer) ||
                !allowedCategories.includes(category)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "প্রশ্ন, বিষয় ও উত্তর সঠিকভাবে দিন"
                });
            }

            db.run(
                "UPDATE questions SET question = ?, options = ?, answer = ?, category = ? WHERE id = ?",
                [question.trim(), JSON.stringify(options), answer, category, id]
            );

            if (db.getRowsModified() === 0) {
                return res.status(404).json({ success: false });
            }

            saveDatabase();
            res.json({ success: true });

        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    app.delete("/api/admin/questions/:id", requireAdmin, (req, res) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id < 1) {
                return res.status(400).json({ success: false });
            }

            db.run("DELETE FROM questions WHERE id = ?", [id]);

            if (db.getRowsModified() === 0) {
                return res.status(404).json({ success: false });
            }

            saveDatabase();
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ success: false });
        }
    });

    // Load questions into SQLite if database is empty
    const countResult = db.exec(
        "SELECT COUNT(*) FROM questions"
    );

    const total = countResult[0].values[0][0];

    if (total === 0) {
        const filePath = path.join(
            __dirname,
            "data",
            "questions.json"
        );

        const questions = JSON.parse(
            fs.readFileSync(filePath, "utf8")
        );

        for (const question of questions) {
            db.run(
                `INSERT INTO questions
                (id, question, options, answer)
                VALUES (?, ?, ?, ?)`,
                [
                    question.id,
                    question.question,
                    JSON.stringify(question.options),
                    question.answer
                ]
            );
        }

        saveDatabase();
        console.log("Questions imported into SQLite!");
    }

    // Server Status API
    app.get("/api/status", (req, res) => {
        res.json({
            success: true,
            message: "Hasan Quiz App Server is running!"
        });
    });

    // Questions API with Category Filter
    app.get("/api/questions", (req, res) => {
        try {
            const category = req.query.category;

            let result;

            if (category) {
                result = db.exec(
                    "SELECT id, question, options FROM questions WHERE category = ? ORDER BY id",
                    [category]
                );
            } else {
                result = db.exec(
                    "SELECT id, question, options FROM questions ORDER BY id"
                );
            }

            const questions = result.length
                ? result[0].values.map(row => ({
                    id: row[0],
                    question: row[1],
                    options: JSON.parse(row[2])
                }))
                : [];

            res.json({
                success: true,
                total: questions.length,
                questions
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "প্রশ্ন লোড করা যায়নি"
            });
        }
    });

    // Answer Checking API
    app.post("/api/answer", (req, res) => {
        try {
            const { questionId, answer } = req.body;

            const result = db.exec(
                "SELECT options, answer FROM questions WHERE id = ?",
                [Number(questionId)]
            );

            if (
                !result.length ||
                typeof answer !== "string"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid question or answer"
                });
            }

            const options = JSON.parse(result[0].values[0][0]);
            const correctAnswer = result[0].values[0][1];

            if (!options.includes(answer)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid answer"
                });
            }

            res.json({
                success: true,
                correct: answer === correctAnswer,
                correctIndex: options.indexOf(correctAnswer)
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: "উত্তর যাচাই করা যায়নি"
            });
        }
    });
// Save Quiz Result API
app.post("/api/results", (req, res) => {
    try {
        const { playerName, score, totalQuestions } = req.body;

        if (
            typeof playerName !== "string" ||
            !playerName.trim() ||
            !Number.isInteger(score) ||
            !Number.isInteger(totalQuestions) ||
            score < 0 ||
            totalQuestions < 1 ||
            score > totalQuestions * 10
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid result data"
            });
        }

        db.run(
            `INSERT INTO results
            (player_name, score, total_questions)
            VALUES (?, ?, ?)`,
            [playerName.trim(), score, totalQuestions]
        );

        saveDatabase();

        res.json({
            success: true,
            message: "Quiz result saved successfully!"
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "ফলাফল সংরক্ষণ করা যায়নি"
        });
    }
});
// Leaderboard API
app.get("/api/results", (req, res) => {
    try {
        const result = db.exec(`
            SELECT player_name, score, total_questions, created_at
            FROM (
                SELECT player_name, score, total_questions, created_at,
                    ROW_NUMBER() OVER (
                        PARTITION BY LOWER(TRIM(player_name))
                        ORDER BY score DESC, created_at ASC, id ASC
                    ) AS player_rank
                FROM results
            )
            WHERE player_rank = 1
            ORDER BY score DESC, created_at ASC
            LIMIT 10
        `);

        const leaderboard = result.length
            ? result[0].values.map(row => ({
                playerName: row[0],
                score: row[1],
                totalQuestions: row[2],
                createdAt: row[3]
            }))
            : [];

        res.json({
            success: true,
            leaderboard
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Leaderboard load করা যায়নি"
        });
    }
});


// Player Previous Results API
app.get("/api/player/:playerName", (req, res) => {
    try {
        const playerName = decodeURIComponent(req.params.playerName).trim();

        if (!playerName || playerName.length > 50) {
            return res.status(400).json({
                success: false,
                message: "সঠিক খেলোয়াড়ের নাম দিন"
            });
        }

        const result = db.exec(
            `SELECT player_name, score, total_questions, created_at
             FROM results
             WHERE LOWER(TRIM(player_name)) = LOWER(TRIM(?))
             ORDER BY created_at DESC, id DESC
             LIMIT 20`,
            [playerName]
        );

        const history = result.length
            ? result[0].values.map(row => ({
                playerName: row[0],
                score: row[1],
                totalQuestions: row[2],
                createdAt: row[3]
            }))
            : [];

        res.json({
            success: true,
            playerName,
            history
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "আগের ফলাফল লোড করা যায়নি"
        });
    }
});

    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Quiz App Server running on port ${PORT}`);
    });
}

startServer().catch(error => {
    console.error("Server startup failed:", error);
});
