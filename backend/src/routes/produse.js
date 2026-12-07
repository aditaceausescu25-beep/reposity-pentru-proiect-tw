import { Router } from "express";
import { pool } from "../db.js";
import { parseId, valideazaProdus } from "../validation.js";

const router = Router();

// Regula de proprietate: fiecare interogare filtrează după req.user.id,
// adică după id-ul din token, niciodată după un user_id trimis de client.

// JOIN cu categorii, ca răspunsul să conțină și numele categoriei
const SELECT_PRODUS = `
  SELECT p.id, p.titlu, p.gata, p.eticheta, p.categorie_id,
         c.nume AS categorie_nume,
         p.pret, p.pret_numeric, p.descriere, p.motiv_vanzare,
         p.zona, p.imagine, p.oferte, p.comentarii, p.rezervare,
         p.created_at
  FROM produse p
  LEFT JOIN categorii c ON c.id = p.categorie_id
`;

function parseJsonSafe(value, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

// MariaDB întoarce BOOLEAN ca 0 sau 1 și coloanele JSON ca text
function mapProdus(row) {
  return {
    id: row.id,
    titlu: row.titlu,
    gata: Boolean(row.gata),
    eticheta: row.eticheta,
    categorie_id: row.categorie_id ?? null,
    categorie_nume: row.categorie_nume ?? null,
    pret: row.pret,
    pretNumeric: Number(row.pret_numeric) || 0,
    descriere: row.descriere,
    motivVanzare: row.motiv_vanzare,
    zona: row.zona,
    imagine: row.imagine,
    oferte: parseJsonSafe(row.oferte, []),
    comentarii: parseJsonSafe(row.comentarii, []),
    rezervare: parseJsonSafe(row.rezervare, null),
    created_at: row.created_at,
  };
}

async function getProdus(id, userId) {
  const [rows] = await pool.query(
    `${SELECT_PRODUS} WHERE p.id = ? AND p.user_id = ?`,
    [id, userId]
  );
  return rows.length ? mapProdus(rows[0]) : null;
}

// Validează :id și încarcă elementul utilizatorului curent, sau răspunde cu 400 / 404
async function loadProdus(req, res) {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Id invalid" });
    return null;
  }
  const produs = await getProdus(id, req.user.id);
  if (!produs) {
    res.status(404).json({ error: "Produsul nu există" });
    return null;
  }
  return produs;
}

// GET /produse
router.get("/", async (req, res) => {
  const [rows] = await pool.query(
    `${SELECT_PRODUS} WHERE p.user_id = ? ORDER BY p.gata ASC, p.created_at DESC, p.id DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapProdus));
});

// GET /produse/:id
router.get("/:id", async (req, res) => {
  const produs = await loadProdus(req, res);
  if (produs) res.json(produs);
});

// POST /produse
router.post("/", async (req, res) => {
  const { erori, date } = valideazaProdus(req.body ?? {});
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  // Semnele de întrebare țin datele în afara textului SQL: fără SQL injection
  const [result] = await pool.query(
    `INSERT INTO produse (
       user_id, categorie_id, titlu, gata, eticheta,
       pret, pret_numeric, descriere, motiv_vanzare,
       zona, imagine, oferte, comentarii, rezervare
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user.id,
      date.categorie_id,
      date.titlu,
      date.gata,
      date.eticheta,
      date.pret,
      date.pret_numeric,
      date.descriere,
      date.motiv_vanzare,
      date.zona,
      date.imagine,
      date.oferte,
      date.comentarii,
      date.rezervare,
    ]
  );
  res.status(201).json(await getProdus(result.insertId, req.user.id));
});

// PATCH /produse/:id (modificare parțială)
router.patch("/:id", async (req, res) => {
  const produs = await loadProdus(req, res);
  if (!produs) return;

  const { erori, date } = valideazaProdus(req.body ?? {}, { partial: true });
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  const coloane = Object.keys(date); // doar coloanele acceptate de valideazaProdus
  if (coloane.length === 0) {
    return res.status(400).json({ error: "Nimic de actualizat" });
  }

  const set = coloane.map((col) => `${col} = ?`).join(", ");
  await pool.query(
    `UPDATE produse SET ${set} WHERE id = ? AND user_id = ?`,
    [...coloane.map((col) => date[col]), produs.id, req.user.id]
  );
  res.json(await getProdus(produs.id, req.user.id));
});

// DELETE /produse/:id
router.delete("/:id", async (req, res) => {
  const produs = await loadProdus(req, res);
  if (!produs) return;

  await pool.query("DELETE FROM produse WHERE id = ? AND user_id = ?", [
    produs.id,
    req.user.id,
  ]);
  res.status(204).end();
});

export default router;
