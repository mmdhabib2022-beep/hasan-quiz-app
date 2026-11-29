const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const isProduction = process.env.NODE_ENV === "production";

let config;

if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
    config = {
        username: process.env.ADMIN_USERNAME,
        password: process.env.ADMIN_PASSWORD
    };
} else if (!isProduction && !process.env.ADMIN_USERNAME && !process.env.ADMIN_PASSWORD) {
    config = JSON.parse(
        fs.readFileSync(path.join(__dirname, "admin-config.json"), "utf8")
    );
} else {
    throw new Error("ADMIN_USERNAME and ADMIN_PASSWORD environment variables are required");
}

const sessions = new Map();
const SESSION_TIME = 30 * 60 * 1000;
const secureCookie = isProduction ? "; Secure" : "";

function requireAdmin(req, res, next) {
    const cookie = req.headers.cookie || "";
    const match = cookie.match(/(?:^|;\s*)admin_session=([a-f0-9]+)/);
    const token = match ? match[1] : "";
    const expiry = sessions.get(token);

    if (!expiry || expiry < Date.now()) {
        sessions.delete(token);
        return res.status(401).json({ success: false });
    }

    next();
}

function setupAdmin(app) {
    app.post("/api/admin/login", (req, res) => {
        const { username, password } = req.body;

        if (username !== config.username || password !== config.password) {
            return res.status(401).json({
                success: false,
                message: "ভুল Username অথবা Password"
            });
        }

        const token = crypto.randomBytes(32).toString("hex");
        sessions.set(token, Date.now() + SESSION_TIME);

        res.setHeader(
            "Set-Cookie",
            `admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800${secureCookie}`
        );

        res.json({ success: true });
    });

    app.get("/api/admin/me", requireAdmin, (req, res) => {
        res.json({ success: true });
    });

    app.post("/api/admin/logout", (req, res) => {
        const cookie = req.headers.cookie || "";
        const match = cookie.match(/(?:^|;\s*)admin_session=([a-f0-9]+)/);

        if (match) sessions.delete(match[1]);

        res.setHeader(
            "Set-Cookie",
            `admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`
        );

        res.json({ success: true });
    });

    return requireAdmin;
}

module.exports = setupAdmin;
