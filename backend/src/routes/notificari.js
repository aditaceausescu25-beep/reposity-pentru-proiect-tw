import { Router } from "express";
import { pool } from "../db.js";
import { parseId } from "../validation.js";

const router = Router();

function trimSafe(value, maxLen, fallback = "") {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function mapNotificare(row) {
  return {
    id: row.id,
    tip: row.tip,
    titlu: row.titlu,
    mesaj: row.mesaj,
    link: row.link ?? null,
    citita: Boolean(row.citita),
    createdAt: row.created_at,
  };
}

// Helper sigur pentru crearea notificărilor din orice rută; nu blochează cererea principală
export async function creeazaNotificare(userId, { tip, titlu, mesaj, link = null } = {}) {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return null;

  const tipCurat = trimSafe(tip, 40, "info");
  const titluCurat = trimSafe(titlu, 160);
  const mesajCurat = trimSafe(mesaj, 400);
  const linkCurat = typeof link === "string" && link.trim() ? link.trim().slice(0, 200) : null;

  if (!titluCurat || !mesajCurat) return null;

  try {
    const [result] = await pool.query(
      `INSERT INTO notificari (user_id, tip, titlu, mesaj, link)
       VALUES (?, ?, ?, ?, ?)`,
      [uid, tipCurat, titluCurat, mesajCurat, linkCurat]
    );
    return result.insertId;
  } catch (err) {
    console.warn("Nu s-a putut salva notificarea:", err.message);
    return null;
  }
}

// GET /notificari — ultimele 40 notificări ale utilizatorului curent
router.get("/", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, tip, titlu, mesaj, link, citita, created_at
     FROM notificari
     WHERE user_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 40`,
    [req.user.id]
  );
  res.json(rows.map(mapNotificare));
});

// PATCH /notificari/citeste-toate — marchează toate notificările ca citite
router.patch("/citeste-toate", async (req, res) => {
  await pool.query(
    `UPDATE notificari
     SET citita = TRUE
     WHERE user_id = ? AND citita = FALSE`,
    [req.user.id]
  );
  res.json({ ok: true });
});

// PATCH /notificari/:id/citita — marchează o notificare ca citită
router.patch("/:id/citita", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: "Id notificare invalid" });
  }

  await pool.query(
    `UPDATE notificari
     SET citita = TRUE
     WHERE id = ? AND user_id = ?`,
    [id, req.user.id]
  );

  const [rows] = await pool.query(
    `SELECT id, tip, titlu, mesaj, link, citita, created_at
     FROM notificari
     WHERE id = ? AND user_id = ?`,
    [id, req.user.id]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: "Notificarea nu există" });
  }

  res.json(mapNotificare(rows[0]));
});

// DELETE /notificari/:id — șterge o notificare a utilizatorului curent
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: "Id notificare invalid" });
  }

  const [result] = await pool.query(
    "DELETE FROM notificari WHERE id = ? AND user_id = ?",
    [id, req.user.id]
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Notificarea nu există" });
  }

  res.status(204).end();
});

export default router;
