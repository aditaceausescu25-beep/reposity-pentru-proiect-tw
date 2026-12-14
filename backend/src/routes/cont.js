import { Router } from "express";
import { pool } from "../db.js";
import { parseId } from "../validation.js";
import { creeazaNotificare } from "./notificari.js";
import { calculeazaScoruriVanzatori } from "./produse.js";

const router = Router();

const NUME_MAX = 100;
const TELEFON_MAX = 30;
const ORAS_MAX = 80;
const ADRESA_MAX = 200;
const BIO_MAX = 280;
const COMANDA_ID_MAX = 80;
const COMANDA_DATA_MAX = 60;
const COMANDA_METODA_MAX = 80;
const COMANDA_ADRESA_MAX = 255;
const COMANDA_TELEFON_MAX = 40;
const COMANDA_PRODUSE_MAX = 100;
const TOTAL_MAX = 99999999.99;

function parseJsonSafe(value, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function mapProfil(row) {
  return {
    nume: row.nume ?? "",
    email: row.email ?? "",
    telefon: row.telefon ?? "",
    oras: row.oras ?? "",
    adresa: row.adresa ?? "",
    bio: row.bio ?? "",
  };
}

function mapComanda(row) {
  return {
    id: row.id,
    data: row.data_afisata,
    total: Number(row.total) || 0,
    co2Economisit: Number(row.co2_economisit) || 0,
    metodaPlata: row.metoda_plata,
    adresa: row.adresa,
    telefon: row.telefon,
    produse: parseJsonSafe(row.produse, []),
  };
}

async function getFavoriteIds(userId) {
  const [rows] = await pool.query(
    `SELECT produs_id
     FROM favorite
     WHERE user_id = ?
     ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map((r) => Number(r.produs_id));
}

async function buildProfilRaspuns(userId, row) {
  const scoruri = await calculeazaScoruriVanzatori([userId]);
  const scor = scoruri.get(Number(userId)) ?? {
    rating: null,
    recenzii: 0,
    predari: 0,
  };
  return {
    ...mapProfil(row),
    rating: scor.rating,
    recenziiCount: scor.recenzii,
    predariReusite: scor.predari,
  };
}

// GET /cont/profil — profilul utilizatorului curent + statistici reale de încredere
router.get("/profil", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT nume, email, telefon, oras, adresa, bio
     FROM users
     WHERE id = ?`,
    [req.user.id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: "Utilizatorul nu există" });
  }
  res.json(await buildProfilRaspuns(req.user.id, rows[0]));
});

// PATCH /cont/profil — actualizare validată a profilului curent
router.patch("/profil", async (req, res) => {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const erori = [];
  const date = {};

  if (input.nume !== undefined) {
    if (typeof input.nume !== "string" || input.nume.trim() === "") {
      erori.push("Numele este obligatoriu");
    } else if (input.nume.trim().length > NUME_MAX) {
      erori.push(`Numele poate avea maximum ${NUME_MAX} de caractere`);
    } else {
      date.nume = input.nume.trim();
    }
  }

  const campuriOptionale = [
    ["telefon", TELEFON_MAX, "Telefonul"],
    ["oras", ORAS_MAX, "Orașul"],
    ["adresa", ADRESA_MAX, "Adresa"],
    ["bio", BIO_MAX, "Descrierea (bio)"],
  ];

  for (const [camp, maxLen, eticheta] of campuriOptionale) {
    if (input[camp] !== undefined) {
      if (input[camp] !== null && typeof input[camp] !== "string") {
        erori.push(`${eticheta} trebuie să fie text`);
      } else {
        const val = input[camp] ? input[camp].trim() : "";
        if (val.length > maxLen) {
          erori.push(`${eticheta} poate avea maximum ${maxLen} de caractere`);
        } else {
          date[camp] = val || null;
        }
      }
    }
  }

  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  const coloane = Object.keys(date);
  if (coloane.length === 0) {
    return res.status(400).json({ error: "Nimic de actualizat" });
  }

  const set = coloane.map((col) => `${col} = ?`).join(", ");
  await pool.query(`UPDATE users SET ${set} WHERE id = ?`, [
    ...coloane.map((col) => date[col]),
    req.user.id,
  ]);

  const [rows] = await pool.query(
    `SELECT nume, email, telefon, oras, adresa, bio
     FROM users
     WHERE id = ?`,
    [req.user.id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: "Utilizatorul nu există" });
  }

  res.json(await buildProfilRaspuns(req.user.id, rows[0]));
});

// GET /cont/favorite — lista ID-urilor de produse salvate ca favorite
router.get("/favorite", async (req, res) => {
  res.json(await getFavoriteIds(req.user.id));
});

// POST /cont/favorite — adaugă un produs la favorite
router.post("/favorite", async (req, res) => {
  const produsId = parseId(req.body?.produsId ?? req.body?.produs_id);
  if (!produsId) {
    return res.status(400).json({ error: "Id produs invalid" });
  }

  const [prodRows] = await pool.query("SELECT id FROM produse WHERE id = ?", [
    produsId,
  ]);
  if (prodRows.length === 0) {
    return res.status(404).json({ error: "Produsul nu există" });
  }

  await pool.query(
    "INSERT IGNORE INTO favorite (user_id, produs_id) VALUES (?, ?)",
    [req.user.id, produsId]
  );

  res.json(await getFavoriteIds(req.user.id));
});

// DELETE /cont/favorite/:produsId — elimină un produs din favorite
router.delete("/favorite/:produsId", async (req, res) => {
  const produsId = parseId(req.params.produsId);
  if (!produsId) {
    return res.status(400).json({ error: "Id produs invalid" });
  }

  await pool.query(
    "DELETE FROM favorite WHERE user_id = ? AND produs_id = ?",
    [req.user.id, produsId]
  );
  res.status(204).end();
});

// GET /cont/comenzi — comenzile utilizatorului curent
router.get("/comenzi", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, data_afisata, total, co2_economisit, metoda_plata,
            adresa, telefon, produse, created_at
     FROM comenzi
     WHERE user_id = ?
     ORDER BY created_at DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapComanda));
});

// POST /cont/comenzi — salvează o comandă nouă și emite notificare de confirmare
router.post("/comenzi", async (req, res) => {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const erori = [];

  const rawId = typeof input.id === "string" ? input.id.trim() : "";
  const id =
    rawId.slice(0, COMANDA_ID_MAX) ||
    `CMD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const rawData = typeof input.data === "string" ? input.data.trim() : "";
  const dataAfisata = (
    rawData ||
    new Date().toLocaleString("ro-RO", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  ).slice(0, COMANDA_DATA_MAX);

  const totalNum = Number(input.total ?? 0);
  if (!Number.isFinite(totalNum) || totalNum < 0 || totalNum > TOTAL_MAX) {
    erori.push("Totalul comenzii este invalid");
  }
  const total = Math.round(totalNum * 100) / 100;

  const co2Num = Number(input.co2Economisit ?? input.co2_economisit ?? 0);
  if (!Number.isFinite(co2Num) || co2Num < 0 || co2Num > 1000000) {
    erori.push("Valoarea CO₂ economisit este invalidă");
  }
  const co2Economisit = Math.round(co2Num);

  const metodaPlata =
    typeof input.metodaPlata === "string" && input.metodaPlata.trim()
      ? input.metodaPlata.trim().slice(0, COMANDA_METODA_MAX)
      : "Predare personală";

  const adresa =
    typeof input.adresa === "string" ? input.adresa.trim() : "";
  if (!adresa) {
    erori.push("Adresa de livrare este obligatorie");
  } else if (adresa.length > COMANDA_ADRESA_MAX) {
    erori.push(`Adresa poate avea maximum ${COMANDA_ADRESA_MAX} de caractere`);
  }

  const telefon =
    typeof input.telefon === "string" ? input.telefon.trim() : "";
  if (!telefon) {
    erori.push("Numărul de telefon este obligatoriu");
  } else if (telefon.length > COMANDA_TELEFON_MAX) {
    erori.push(`Telefonul poate avea maximum ${COMANDA_TELEFON_MAX} de caractere`);
  }

  if (!Array.isArray(input.produse) || input.produse.length === 0) {
    erori.push("Comanda trebuie să conțină cel puțin un produs");
  } else if (input.produse.length > COMANDA_PRODUSE_MAX) {
    erori.push(
      `Comanda poate conține maximum ${COMANDA_PRODUSE_MAX} de produse`
    );
  } else if (
    !input.produse.every(
      (item) => item && typeof item === "object" && !Array.isArray(item)
    )
  ) {
    erori.push("Lista de produse din comandă este invalidă");
  }

  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  try {
    await pool.query(
      `INSERT INTO comenzi (
         id, user_id, data_afisata, total, co2_economisit,
         metoda_plata, adresa, telefon, produse
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.user.id,
        dataAfisata,
        total,
        co2Economisit,
        metodaPlata,
        adresa,
        telefon,
        JSON.stringify(input.produse),
      ]
    );
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({ error: "Există deja o comandă cu acest identificator" });
    }
    throw err;
  }

  const nrProduse = input.produse.length;
  await creeazaNotificare(req.user.id, {
    tip: "comanda",
    titlu: `Comandă confirmată (#${id})`,
    mesaj: `Comanda ta (${nrProduse} ${nrProduse === 1 ? "produs" : "produse"}, ${total} RON) a fost salvată cu succes.`,
    link: "/cont",
  });

  const [rows] = await pool.query(
    `SELECT id, data_afisata, total, co2_economisit, metoda_plata,
            adresa, telefon, produse, created_at
     FROM comenzi
     WHERE user_id = ? AND id = ?`,
    [req.user.id, id]
  );

  res.status(201).json(mapComanda(rows[0]));
});

export default router;
