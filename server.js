require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const nodemailer = require("nodemailer");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const UPLOAD_DIR = path.join(ROOT, "public", "uploads");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET must be set to a random value of at least 32 characters.");
  process.exit(1);
}
if (!process.env.ADMIN_PASSWORD_HASH) {
  console.error("ADMIN_PASSWORD_HASH is missing. Set it in your .env file.");
  process.exit(1);
}

const db = new Database(path.join(DATA_DIR, "fixfocal.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, company TEXT,
    email TEXT NOT NULL, phone TEXT NOT NULL, subject TEXT, message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, status TEXT NOT NULL DEFAULT 'New'
  );
  CREATE TABLE IF NOT EXISTS vendors (
    id INTEGER PRIMARY KEY AUTOINCREMENT, company TEXT NOT NULL, contact TEXT NOT NULL,
    phone TEXT NOT NULL, email TEXT NOT NULL, gst TEXT, category TEXT,
    services TEXT, location TEXT, message TEXT, profile_file TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, status TEXT NOT NULL DEFAULT 'Pending'
  );
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT,
    image TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
const count = db.prepare("SELECT COUNT(*) AS n FROM projects").get().n;
if (!count) {
  const add = db.prepare("INSERT INTO projects (name, description, image) VALUES (?, ?, ?)");
  [
    ["Appaswamy Group", "Security and surveillance project portfolio.", "/assets/project-placeholder.svg"],
    ["Prime Space", "Commercial and site security installation portfolio.", "/assets/project-placeholder.svg"],
    ["Adani Port – Chennai", "Industrial and port security project portfolio.", "/assets/project-placeholder.svg"],
    ["ISF", "Security installation project portfolio.", "/assets/project-placeholder.svg"],
    ["Y V Seshachalam & Co", "Commercial security installation portfolio.", "/assets/project-placeholder.svg"]
  ].forEach(p => add.run(...p));
}

app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"], imgSrc: ["'self'", "data:"],
      scriptSrc: ["'self'"], connectSrc: ["'self'"], objectSrc: ["'none'"],
      upgradeInsecureRequests: null
    }
  }
}));
app.use(express.urlencoded({ extended: false, limit: "30kb" }));
app.use(express.json({ limit: "30kb" }));
app.use(session({
  store: new SQLiteStore({ db: "sessions.sqlite", dir: DATA_DIR }),
  secret: process.env.SESSION_SECRET,
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 1000 * 60 * 60 * 8 }
}));
app.use(express.static(path.join(ROOT, "public"), { extensions: ["html"] }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false });
const formLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 15, standardHeaders: "draft-7", legacyHeaders: false });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, UPLOAD_DIR),
    filename: (_, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const ok = /^(application\/pdf|image\/jpeg|image\/png)$/i.test(file.mimetype);
    cb(ok ? null : new Error("Only PDF, JPG or PNG files are allowed."), ok);
  }
});

function clean(v, max = 2000) { return String(v || "").trim().slice(0, max); }
function loggedIn(req, res, next) {
  if (req.session && req.session.admin === true) return next();
  return res.status(401).json({ error: "Please sign in again." });
}
function mailer() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}
async function notify(subject, text) {
  const transport = mailer();
  if (!transport) return false;
  await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: process.env.ENQUIRY_TO || "fixfocalservice@gmail.com",
    subject, text
  });
  return true;
}

app.post("/api/enquiries", formLimiter, async (req, res) => {
  const name = clean(req.body.name, 120), company = clean(req.body.company, 160);
  const email = clean(req.body.email, 160), phone = clean(req.body.phone, 40);
  const subject = clean(req.body.subject, 180), message = clean(req.body.message, 3000);
  if (!name || !email || !phone || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: "Please complete all required fields with a valid email." });
  const result = db.prepare("INSERT INTO enquiries (name,company,email,phone,subject,message) VALUES (?,?,?,?,?,?)")
    .run(name, company, email, phone, subject, message);
  let emailSent = false;
  try { emailSent = await notify(`Website sales enquiry #${result.lastInsertRowid}`, `Name: ${name}\nCompany: ${company}\nEmail: ${email}\nPhone: ${phone}\nSubject: ${subject}\n\n${message}`); } catch (e) { console.error("Email delivery failed:", e.message); }
  res.json({ ok: true, message: emailSent ? "Thank you. Your enquiry has been submitted." : "Enquiry saved. Email notification is not configured yet." });
});

app.post("/api/vendors", formLimiter, upload.single("profile"), async (req, res) => {
  const company = clean(req.body.company, 160), contact = clean(req.body.contact, 120);
  const phone = clean(req.body.phone, 40), email = clean(req.body.email, 160);
  if (!company || !contact || !phone || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: "Company, contact person, phone and valid email are required." });
  const values = [company, contact, phone, email, clean(req.body.gst, 40), clean(req.body.category, 120),
    clean(req.body.services, 1000), clean(req.body.location, 200), clean(req.body.message, 2000),
    req.file ? `/uploads/${req.file.filename}` : null];
  const result = db.prepare(`INSERT INTO vendors
    (company,contact,phone,email,gst,category,services,location,message,profile_file)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(...values);
  let emailSent = false;
  try { emailSent = await notify(`New vendor registration #${result.lastInsertRowid}`, values.slice(0, 9).join("\n")); } catch (e) { console.error("Email delivery failed:", e.message); }
  res.json({ ok: true, message: emailSent ? "Vendor registration submitted successfully." : "Registration saved. Email notification is not configured yet." });
});

app.post("/api/admin/login", authLimiter, async (req, res) => {
  const username = clean(req.body.username, 80), password = String(req.body.password || "");
  const valid = username === (process.env.ADMIN_USERNAME || "fixfocal") &&
    await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
  if (!valid) return res.status(401).json({ error: "Invalid username or password." });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Could not create a secure session." });
    req.session.admin = true;
    res.json({ ok: true });
  });
});
app.post("/api/admin/logout", loggedIn, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/admin/me", (req, res) => res.json({ authenticated: !!(req.session && req.session.admin) }));
app.get("/api/admin/data", loggedIn, (req, res) => {
  res.json({
    enquiries: db.prepare("SELECT * FROM enquiries ORDER BY id DESC LIMIT 300").all(),
    vendors: db.prepare("SELECT * FROM vendors ORDER BY id DESC LIMIT 300").all(),
    projects: db.prepare("SELECT * FROM projects ORDER BY id DESC").all()
  });
});
app.patch("/api/admin/enquiries/:id", loggedIn, (req, res) => {
  const status = ["New", "Contacted", "Closed"].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: "Invalid status." });
  db.prepare("UPDATE enquiries SET status=? WHERE id=?").run(status, Number(req.params.id));
  res.json({ ok: true });
});
app.patch("/api/admin/vendors/:id", loggedIn, (req, res) => {
  const status = ["Pending", "Approved", "Rejected"].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: "Invalid status." });
  db.prepare("UPDATE vendors SET status=? WHERE id=?").run(status, Number(req.params.id));
  res.json({ ok: true });
});
app.post("/api/admin/projects", loggedIn, (req, res) => {
  const name = clean(req.body.name, 160), description = clean(req.body.description, 1000);
  if (!name) return res.status(400).json({ error: "Project name is required." });
  db.prepare("INSERT INTO projects (name,description,image) VALUES (?,?,?)")
    .run(name, description, "/assets/project-placeholder.svg");
  res.json({ ok: true });
});
app.delete("/api/admin/projects/:id", loggedIn, (req, res) => {
  db.prepare("DELETE FROM projects WHERE id=?").run(Number(req.params.id));
  res.json({ ok: true });
});

app.get("/admin", (_, res) => res.sendFile(path.join(ROOT, "public", "admin.html")));
app.use((err, req, res, next) => {
  console.error(err);
  if (err instanceof multer.MulterError || err.message?.includes("Only PDF")) return res.status(400).json({ error: err.message });
  res.status(500).json({ error: "Something went wrong. Please try again." });
});
app.listen(PORT, () => console.log(`FIX FOCAL TECHNOLOGY website running on port ${PORT}`));
