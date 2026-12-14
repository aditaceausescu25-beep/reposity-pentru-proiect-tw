import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NUME_MAX = 100;
const EMAIL_MAX = 255;
const PAROLA_MIN = 8;
const PAROLA_MAX = 128;
const BCRYPT_COST = 10;

function creeazaToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "2h" }
  );
}

// Hash-ul parolei nu pleacă niciodată către client
function userPublic(user) {
  return { id: user.id, nume: user.nume, email: user.email };
}

// POST /auth/register
router.post("/register", async (req, res) => {
  if (
    typeof req.body?.nume !== "string" ||
    typeof req.body?.email !== "string" ||
    typeof req.body?.parola !== "string"
  ) {
    return res
      .status(400)
      .json({ error: "Numele, email-ul și parola trebuie să fie texte valide" });
  }

  const nume = req.body.nume.trim();
  const email = req.body.email.trim().toLowerCase();
  const parola = req.body.parola;

  if (!nume) return res.status(400).json({ error: "Numele este obligatoriu" });
  if (nume.length > NUME_MAX) {
    return res
      .status(400)
      .json({ error: `Numele poate avea maximum ${NUME_MAX} de caractere` });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Email invalid" });
  }
  if (email.length > EMAIL_MAX) {
    return res
      .status(400)
      .json({ error: `Email-ul poate avea maximum ${EMAIL_MAX} de caractere` });
  }
  if (parola.length < PAROLA_MIN) {
    return res
      .status(400)
      .json({ error: `Parola trebuie să aibă minimum ${PAROLA_MIN} caractere` });
  }
  if (parola.length > PAROLA_MAX) {
    return res
      .status(400)
      .json({ error: `Parola poate avea maximum ${PAROLA_MAX} de caractere` });
  }

  const parolaHash = await bcrypt.hash(parola, BCRYPT_COST);

  try {
    const [result] = await pool.query(
      "INSERT INTO users (nume, email, parola_hash) VALUES (?, ?, ?)",
      [nume, email, parolaHash]
    );
    const user = { id: result.insertId, nume, email };
    res.status(201).json({ token: creeazaToken(user), user: userPublic(user) });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({ error: "Există deja un cont cu acest email" });
    }
    throw err;
  }
});

// POST /auth/login
router.post("/login", async (req, res) => {
  if (
    typeof req.body?.email !== "string" ||
    typeof req.body?.parola !== "string"
  ) {
    return res
      .status(400)
      .json({ error: "Email-ul și parola trebuie să fie texte valide" });
  }

  const email = req.body.email.trim().toLowerCase();
  const parola = req.body.parola;

  const [rows] = await pool.query(
    "SELECT id, nume, email, parola_hash FROM users WHERE email = ?",
    [email]
  );
  const user = rows[0];

  // Același mesaj pentru email inexistent și pentru parolă greșită
  const ok = user ? await bcrypt.compare(parola, user.parola_hash) : false;
  if (!ok) {
    return res.status(401).json({ error: "Email sau parolă greșită" });
  }

  res.json({ token: creeazaToken(user), user: userPublic(user) });
});

// GET /auth/me (verifică token-ul și întoarce utilizatorul curent)
router.get("/me", requireAuth, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT id, nume, email FROM users WHERE id = ?",
    [req.user.id]
  );
  if (rows.length === 0) {
    return res.status(401).json({ error: "Utilizatorul nu mai există" });
  }
  res.json(rows[0]);
});

// PATCH /auth/parola — actualizare parolă pentru utilizatorul autentificat
router.patch("/parola", requireAuth, async (req, res) => {
  if (
    typeof req.body?.parolaVeche !== "string" ||
    typeof req.body?.parolaNoua !== "string"
  ) {
    return res.status(400).json({
      error: "Parola actuală și parola nouă trebuie să fie texte valide",
    });
  }

  const { parolaVeche, parolaNoua } = req.body;

  if (parolaNoua.length < PAROLA_MIN) {
    return res.status(400).json({
      error: `Parola nouă trebuie să aibă minimum ${PAROLA_MIN} caractere`,
    });
  }
  if (parolaNoua.length > PAROLA_MAX) {
    return res.status(400).json({
      error: `Parola nouă poate avea maximum ${PAROLA_MAX} de caractere`,
    });
  }
  if (parolaNoua === parolaVeche) {
    return res.status(400).json({
      error: "Parola nouă trebuie să fie diferită de parola actuală",
    });
  }

  const [rows] = await pool.query(
    "SELECT parola_hash FROM users WHERE id = ?",
    [req.user.id]
  );
  if (rows.length === 0) {
    return res.status(401).json({ error: "Utilizatorul nu mai există" });
  }

  const ok = await bcrypt.compare(parolaVeche, rows[0].parola_hash);
  if (!ok) {
    return res.status(400).json({ error: "Parola actuală este incorectă" });
  }

  const parolaHashNoua = await bcrypt.hash(parolaNoua, BCRYPT_COST);
  await pool.query("UPDATE users SET parola_hash = ? WHERE id = ?", [
    parolaHashNoua,
    req.user.id,
  ]);

  res.json({ ok: true, mesaj: "Parola a fost actualizată" });
});

export default router;
