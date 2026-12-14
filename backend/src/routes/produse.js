import { Router } from "express";
import { pool } from "../db.js";
import { parseId, valideazaProdus } from "../validation.js";
import { creeazaNotificare } from "./notificari.js";

const router = Router();

const LISTA_MAX = 200;
const PRET_NUMERIC_MAX = 99999999.99;
const TIPURI_OFERTA = new Set(["pret", "schimb"]);
const ACTIUNI_OFERTA = new Set(["accepta", "refuza", "contraoferta"]);

// JOIN cu categorii și users, ca răspunsul să conțină numele categoriei și al vânzătorului
const SELECT_PRODUS = `
  SELECT p.id, p.user_id, p.titlu, p.gata, p.eticheta, p.categorie_id,
         c.nume AS categorie_nume,
         u.nume AS vanzator_nume,
         p.pret, p.pret_numeric, p.descriere, p.motiv_vanzare,
         p.zona, p.imagine, p.imagini, p.oferte, p.comentarii, p.rezervare,
         p.pret_dinamic, p.created_at
  FROM produse p
  LEFT JOIN categorii c ON c.id = p.categorie_id
  LEFT JOIN users u ON u.id = p.user_id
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

function trimSafe(value, maxLen, fallback = "") {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function esteRezervareActiva(rezervare) {
  if (!rezervare || typeof rezervare !== "object") return false;
  if (!rezervare.expiraLa) return true;
  const ts = Date.parse(rezervare.expiraLa);
  return Number.isNaN(ts) ? true : ts > Date.now();
}

// MariaDB întoarce BOOLEAN ca 0 sau 1 și coloanele JSON ca text
function mapProdus(row, currentUserId) {
  const imaginiRaw = parseJsonSafe(row.imagini, []);
  return {
    id: row.id,
    ownerId: row.user_id,
    vanzatorNume: row.vanzator_nume ?? "Vecin Târg Local",
    esteAlMeu: currentUserId ? row.user_id === currentUserId : true,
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
    imagini: Array.isArray(imaginiRaw) ? imaginiRaw : [],
    oferte: parseJsonSafe(row.oferte, []),
    comentarii: parseJsonSafe(row.comentarii, []),
    rezervare: parseJsonSafe(row.rezervare, null),
    pretDinamic: parseJsonSafe(row.pret_dinamic, null),
    created_at: row.created_at,
  };
}

// Calculează într-un singur query scorul real de încredere per set unic de vânzători
export async function calculeazaScoruriVanzatori(ownerIds) {
  const idsUnice = [
    ...new Set(
      (Array.isArray(ownerIds) ? ownerIds : [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    ),
  ];
  const rezultat = new Map();
  if (idsUnice.length === 0) return rezultat;

  const stats = new Map();
  for (const id of idsUnice) {
    stats.set(id, { predari: 0, sumaRating: 0, recenzii: 0 });
  }

  const placeholders = idsUnice.map(() => "?").join(", ");
  const [rows] = await pool.query(
    `SELECT user_id, gata, comentarii
     FROM produse
     WHERE user_id IN (${placeholders})`,
    idsUnice
  );

  for (const row of rows) {
    const acc = stats.get(Number(row.user_id));
    if (!acc) continue;
    if (Boolean(row.gata)) {
      acc.predari += 1;
    }
    const comentarii = parseJsonSafe(row.comentarii, []);
    if (Array.isArray(comentarii)) {
      for (const com of comentarii) {
        const r = Number(com?.rating);
        if (Number.isFinite(r) && r >= 1 && r <= 5) {
          acc.sumaRating += r;
          acc.recenzii += 1;
        }
      }
    }
  }

  for (const [id, acc] of stats.entries()) {
    rezultat.set(id, {
      rating:
        acc.recenzii > 0
          ? Math.round((acc.sumaRating / acc.recenzii) * 10) / 10
          : null,
      recenzii: acc.recenzii,
      predari: acc.predari,
    });
  }
  return rezultat;
}

async function atasazaScoruriVanzatori(produseList) {
  if (!Array.isArray(produseList) || produseList.length === 0) {
    return [];
  }
  const scoruri = await calculeazaScoruriVanzatori(
    produseList.map((p) => p.ownerId)
  );
  return produseList.map((p) => {
    const s = scoruri.get(Number(p.ownerId)) ?? {
      rating: null,
      recenzii: 0,
      predari: 0,
    };
    return {
      ...p,
      vanzatorRating: s.rating,
      vanzatorRecenzii: s.recenzii,
      vanzatorPredari: s.predari,
    };
  });
}

async function getUserNume(userId) {
  const [rows] = await pool.query("SELECT nume FROM users WHERE id = ?", [
    userId,
  ]);
  return rows[0]?.nume || "Vecin Târg Local";
}

// STRICT proprietarul produsului (pentru PATCH /:id, DELETE /:id și POST /)
async function getProdus(id, userId) {
  const [rows] = await pool.query(
    `${SELECT_PRODUS} WHERE p.id = ? AND p.user_id = ?`,
    [id, userId]
  );
  return rows.length ? mapProdus(rows[0], userId) : null;
}

// Orice produs existent (propriu sau din comunitate)
async function getProdusById(id, currentUserId) {
  const [rows] = await pool.query(`${SELECT_PRODUS} WHERE p.id = ?`, [id]);
  return rows.length ? mapProdus(rows[0], currentUserId) : null;
}

// Încarcă produsul și atașează scorul real de încredere al vânzătorului
async function getProdusCuScor(id, userId, onlyOwner = false) {
  const produs = onlyOwner
    ? await getProdus(id, userId)
    : await getProdusById(id, userId);
  if (!produs) return null;
  const [cuScor] = await atasazaScoruriVanzatori([produs]);
  return cuScor;
}

// Validează :id și încarcă elementul utilizatorului curent, sau răspunde cu 400 / 404
async function loadProdusPropriu(req, res) {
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

// Validează :id și încarcă produsul (propriu sau comunitate), sau răspunde cu 400 / 404
async function loadProdusOrice(req, res) {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Id invalid" });
    return null;
  }
  const produs = await getProdusById(id, req.user.id);
  if (!produs) {
    res.status(404).json({ error: "Produsul nu există" });
    return null;
  }
  return produs;
}

// GET /produse — STRICT produsele utilizatorului curent (compatibilitate Etapa 11)
router.get("/", async (req, res) => {
  const [rows] = await pool.query(
    `${SELECT_PRODUS} WHERE p.user_id = ? ORDER BY p.gata ASC, p.created_at DESC, p.id DESC`,
    [req.user.id]
  );
  const lista = rows.map((row) => mapProdus(row, req.user.id));
  res.json(await atasazaScoruriVanzatori(lista));
});

// GET /produse/comunitate — produsele publicate de ceilalți membri (înainte de /:id!)
router.get("/comunitate", async (req, res) => {
  const [rows] = await pool.query(
    `${SELECT_PRODUS} WHERE p.user_id <> ? ORDER BY p.gata ASC, p.created_at DESC, p.id DESC`,
    [req.user.id]
  );
  const lista = rows.map((row) => mapProdus(row, req.user.id));
  res.json(await atasazaScoruriVanzatori(lista));
});

// GET /produse/comunitate/:id — detaliu pentru produs (propriu sau din comunitate)
router.get("/comunitate/:id", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;
  const [cuScor] = await atasazaScoruriVanzatori([produs]);
  res.json(cuScor);
});

// GET /produse/:id — STRICT produsul utilizatorului curent (404 pentru alți utilizatori — S11-R5)
router.get("/:id", async (req, res) => {
  const produs = await loadProdusPropriu(req, res);
  if (!produs) return;
  const [cuScor] = await atasazaScoruriVanzatori([produs]);
  res.json(cuScor);
});

// POST /produse — creare produs propriu
router.post("/", async (req, res) => {
  const { erori, date } = valideazaProdus(req.body ?? {});
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  const [result] = await pool.query(
    `INSERT INTO produse (
       user_id, categorie_id, titlu, gata, eticheta,
       pret, pret_numeric, descriere, motiv_vanzare,
       zona, imagine, imagini, oferte, comentarii, rezervare, pret_dinamic
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      date.imagini,
      date.oferte,
      date.comentarii,
      date.rezervare,
      date.pret_dinamic,
    ]
  );
  const creat = await getProdus(result.insertId, req.user.id);
  const [cuScor] = creat ? await atasazaScoruriVanzatori([creat]) : [null];
  res.status(201).json(cuScor);
});

// PATCH /produse/:id — modificare parțială STRICT pentru proprietar
router.patch("/:id", async (req, res) => {
  const produs = await loadProdusPropriu(req, res);
  if (!produs) return;

  const { erori, date } = valideazaProdus(req.body ?? {}, {
    partial: true,
    etichetaExistenta: produs.eticheta,
  });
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
  res.json(await getProdusCuScor(produs.id, req.user.id, true));
});

// DELETE /produse/:id — ștergere STRICT pentru proprietar
router.delete("/:id", async (req, res) => {
  const produs = await loadProdusPropriu(req, res);
  if (!produs) return;

  await pool.query("DELETE FROM produse WHERE id = ? AND user_id = ?", [
    produs.id,
    req.user.id,
  ]);
  res.status(204).end();
});

// POST /produse/:id/oferte — oricine autentificat poate trimite o ofertă de preț sau schimb
router.post("/:id/oferte", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;

  if (produs.gata) {
    return res
      .status(409)
      .json({ error: "Acest produs a fost deja finalizat" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const tip = body.tip;
  if (!TIPURI_OFERTA.has(tip)) {
    return res
      .status(400)
      .json({ error: "Tipul ofertei trebuie să fie «pret» sau «schimb»" });
  }

  let valoare = null;
  let produsOferit = "";

  if (tip === "pret") {
    const num = Number(body.valoare);
    if (!Number.isFinite(num) || num <= 0 || num > PRET_NUMERIC_MAX) {
      return res
        .status(400)
        .json({ error: "Valoarea ofertei de preț trebuie să fie pozitivă" });
    }
    valoare = Math.round(num * 100) / 100;
  } else {
    produsOferit = trimSafe(body.produsOferit, 160);
    if (!produsOferit) {
      return res
        .status(400)
        .json({ error: "Specifică produsul oferit la schimb" });
    }
    if (body.valoare !== undefined && body.valoare !== null && body.valoare !== "") {
      const num = Number(body.valoare);
      if (!Number.isFinite(num) || num < 0 || num > PRET_NUMERIC_MAX) {
        return res
          .status(400)
          .json({ error: "Diferența de preț introdusă este invalidă" });
      }
      valoare = Math.round(num * 100) / 100;
    }
  }

  const oferteCurente = Array.isArray(produs.oferte) ? produs.oferte : [];
  if (oferteCurente.length >= LISTA_MAX) {
    return res
      .status(400)
      .json({ error: "Produsul a atins numărul maxim de oferte" });
  }

  const autor =
    trimSafe(body.autor, 100) || (await getUserNume(req.user.id));
  const nota = trimSafe(body.nota, 300);

  const ofertaNoua = {
    id: `of-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tip,
    ...(valoare !== null ? { valoare } : {}),
    ...(produsOferit ? { produsOferit } : {}),
    ...(nota ? { nota } : {}),
    autor,
    autorUserId: req.user.id,
    status: "in_asteptare",
    createdAt: new Date().toISOString(),
  };

  const oferteActualizate = [...oferteCurente, ofertaNoua];
  await pool.query("UPDATE produse SET oferte = ? WHERE id = ?", [
    JSON.stringify(oferteActualizate),
    produs.id,
  ]);

  if (produs.ownerId !== req.user.id) {
    const rezumat =
      tip === "pret"
        ? `${autor} a oferit ${valoare} RON pentru „${produs.titlu}”.`
        : `${autor} a propus un schimb (${produsOferit}) pentru „${produs.titlu}”.`;
    await creeazaNotificare(produs.ownerId, {
      tip: "oferta",
      titlu: `Ofertă nouă pentru „${produs.titlu}”`,
      mesaj: rezumat,
      link: `/produse/${produs.id}`,
    });
  }

  res.status(201).json(await getProdusCuScor(produs.id, req.user.id));
});

// PATCH /produse/:id/oferte/:ofertaId — DOAR proprietarul produsului decide asupra unei oferte
router.patch("/:id/oferte/:ofertaId", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;

  if (produs.ownerId !== req.user.id) {
    return res.status(403).json({
      error: "Doar proprietarul anunțului poate gestiona ofertele primite",
    });
  }

  if (produs.gata) {
    return res.status(409).json({
      error: "Produsul este deja finalizat și nu mai poate accepta oferte",
    });
  }

  const ofertaId = String(req.params.ofertaId || "").trim();
  const oferteCurente = Array.isArray(produs.oferte) ? produs.oferte : [];
  const idx = oferteCurente.findIndex((o) => String(o?.id) === ofertaId);
  if (idx === -1) {
    return res.status(404).json({ error: "Oferta nu a fost găsită" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const actiune = body.actiune;
  if (!ACTIUNI_OFERTA.has(actiune)) {
    return res.status(400).json({
      error: "Acțiunea trebuie să fie «accepta», «refuza» sau «contraoferta»",
    });
  }

  if (
    actiune === "accepta" &&
    oferteCurente.some((o, i) => i !== idx && o?.status === "acceptata")
  ) {
    return res.status(409).json({
      error: "Există deja o ofertă acceptată pe acest produs",
    });
  }

  let valoareContra = null;
  if (body.valoareContra !== undefined && body.valoareContra !== null && body.valoareContra !== "") {
    const num = Number(body.valoareContra);
    if (!Number.isFinite(num) || num <= 0 || num > PRET_NUMERIC_MAX) {
      return res
        .status(400)
        .json({ error: "Valoarea contraofertei trebuie să fie pozitivă" });
    }
    valoareContra = Math.round(num * 100) / 100;
  }

  const nota = trimSafe(body.nota, 300);
  if (actiune === "contraoferta" && valoareContra === null && !nota) {
    return res.status(400).json({
      error: "Specifică o sumă sau un mesaj pentru contraofertă",
    });
  }

  const statusNou =
    actiune === "accepta"
      ? "acceptata"
      : actiune === "refuza"
        ? "refuzata"
        : "contraoferta";

  const ofertaVeche = oferteCurente[idx];
  const ofertaActualizata = {
    ...ofertaVeche,
    status: statusNou,
    raspunsLa: new Date().toISOString(),
    ...(valoareContra !== null ? { valoareContra } : {}),
    ...(nota ? { notaProprietar: nota } : {}),
  };

  const oferteActualizate = oferteCurente.map((o, i) =>
    i === idx ? ofertaActualizata : o
  );

  if (actiune === "accepta") {
    const rezervareNoua = {
      userId: ofertaVeche.autorUserId ?? null,
      autor: ofertaVeche.autor || "Cumpărător Târg Local",
      loc: produs.zona || "De stabilit în conversație",
      interval: "Confirmat prin ofertă acceptată",
      nota: nota || "Rezervare automată 24h după acceptarea ofertei",
      expiraLa: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      ofertaId: ofertaVeche.id,
      creataLa: new Date().toISOString(),
    };
    await pool.query(
      "UPDATE produse SET oferte = ?, rezervare = ? WHERE id = ? AND user_id = ?",
      [
        JSON.stringify(oferteActualizate),
        JSON.stringify(rezervareNoua),
        produs.id,
        req.user.id,
      ]
    );
  } else {
    await pool.query(
      "UPDATE produse SET oferte = ? WHERE id = ? AND user_id = ?",
      [JSON.stringify(oferteActualizate), produs.id, req.user.id]
    );
  }

  const targetUserId = Number(ofertaVeche.autorUserId);
  if (
    Number.isInteger(targetUserId) &&
    targetUserId > 0 &&
    targetUserId !== req.user.id
  ) {
    const numeProprietar = await getUserNume(req.user.id);
    if (actiune === "accepta") {
      await creeazaNotificare(targetUserId, {
        tip: "oferta",
        titlu: `Ofertă acceptată pentru „${produs.titlu}”`,
        mesaj: `${numeProprietar} ți-a acceptat oferta și a rezervat produsul 24h pentru tine.`,
        link: `/produse/${produs.id}?sursa=comunitate`,
      });
    } else if (actiune === "refuza") {
      await creeazaNotificare(targetUserId, {
        tip: "oferta",
        titlu: `Răspuns ofertă: „${produs.titlu}”`,
        mesaj: nota
          ? `${numeProprietar} a refuzat oferta: ${nota}`
          : `${numeProprietar} nu a putut accepta oferta pentru „${produs.titlu}”.`,
        link: `/produse/${produs.id}?sursa=comunitate`,
      });
    } else {
      const detaliiContra = [
        valoareContra !== null ? `${valoareContra} RON` : "",
        nota,
      ]
        .filter(Boolean)
        .join(" — ");
      await creeazaNotificare(targetUserId, {
        tip: "oferta",
        titlu: `Contraofertă pentru „${produs.titlu}”`,
        mesaj: `${numeProprietar} a trimis o contraofertă: ${detaliiContra}.`,
        link: `/produse/${produs.id}?sursa=comunitate`,
      });
    }
  }

  res.json(await getProdusCuScor(produs.id, req.user.id));
});

// POST /produse/:id/rezervare — rezervare 24h pentru orice utilizator autentificat
router.post("/:id/rezervare", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;

  if (produs.gata) {
    return res
      .status(409)
      .json({ error: "Produsul a fost deja finalizat și nu poate fi rezervat" });
  }

  if (esteRezervareActiva(produs.rezervare)) {
    return res
      .status(409)
      .json({ error: "Produsul este deja rezervat în acest moment" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const loc = trimSafe(body.loc, 160, produs.zona || "Punct de întâlnire local");
  const interval = trimSafe(body.interval, 100, "Astăzi sau mâine");
  const nota = trimSafe(body.nota, 300);

  let midpoint = null;
  if (body.midpoint !== undefined && body.midpoint !== null) {
    if (typeof body.midpoint !== "object" || Array.isArray(body.midpoint)) {
      return res
        .status(400)
        .json({ error: "Punctul intermediar de întâlnire este invalid" });
    }
    midpoint = body.midpoint;
  }

  const autor = await getUserNume(req.user.id);
  const rezervareNoua = {
    userId: req.user.id,
    autor,
    loc,
    interval,
    nota,
    ...(midpoint ? { midpoint } : {}),
    expiraLa: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    creataLa: new Date().toISOString(),
  };

  await pool.query("UPDATE produse SET rezervare = ? WHERE id = ?", [
    JSON.stringify(rezervareNoua),
    produs.id,
  ]);

  if (produs.ownerId !== req.user.id) {
    await creeazaNotificare(produs.ownerId, {
      tip: "rezervare",
      titlu: `Produs rezervat 24h: „${produs.titlu}”`,
      mesaj: `${autor} a rezervat „${produs.titlu}” (${loc}, ${interval}).`,
      link: `/produse/${produs.id}`,
    });
  }

  res.status(201).json(await getProdusCuScor(produs.id, req.user.id));
});

// DELETE /produse/:id/rezervare — proprietarul sau persoana care a rezervat anulează rezervarea
router.delete("/:id/rezervare", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;

  const esteProprietar = produs.ownerId === req.user.id;
  const esteRezervator =
    produs.rezervare && Number(produs.rezervare.userId) === req.user.id;

  if (!esteProprietar && !esteRezervator) {
    return res.status(403).json({
      error: "Nu ai permisiunea să anulezi această rezervare",
    });
  }

  const rezervatorId = Number(produs.rezervare?.userId);
  await pool.query("UPDATE produse SET rezervare = NULL WHERE id = ?", [
    produs.id,
  ]);

  if (esteProprietar && Number.isInteger(rezervatorId) && rezervatorId > 0 && rezervatorId !== req.user.id) {
    await creeazaNotificare(rezervatorId, {
      tip: "rezervare",
      titlu: `Rezervare anulată: „${produs.titlu}”`,
      mesaj: `Proprietarul a anulat rezervarea pentru „${produs.titlu}”.`,
      link: `/produse/${produs.id}?sursa=comunitate`,
    });
  } else if (!esteProprietar && produs.ownerId !== req.user.id) {
    const autor = await getUserNume(req.user.id);
    await creeazaNotificare(produs.ownerId, {
      tip: "rezervare",
      titlu: `Rezervare anulată: „${produs.titlu}”`,
      mesaj: `${autor} a anulat rezervarea pentru „${produs.titlu}”.`,
      link: `/produse/${produs.id}`,
    });
  }

  res.json(await getProdusCuScor(produs.id, req.user.id));
});

// POST /produse/:id/comentarii — adaugă un comentariu cu rating 1..5
router.post("/:id/comentarii", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const text = trimSafe(body.text, 1000);
  if (!text) {
    return res.status(400).json({ error: "Comentariul nu poate fi gol" });
  }

  const rating = body.rating !== undefined ? Number(body.rating) : 5;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res
      .status(400)
      .json({ error: "Ratingul trebuie să fie un număr întreg între 1 și 5" });
  }

  const comentariiCurente = Array.isArray(produs.comentarii)
    ? produs.comentarii
    : [];
  if (comentariiCurente.length >= LISTA_MAX) {
    return res
      .status(400)
      .json({ error: "Produsul a atins numărul maxim de comentarii" });
  }

  const autor =
    trimSafe(body.autor, 100) || (await getUserNume(req.user.id));
  const comentariuNou = {
    id: `com-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    autor,
    autorUserId: req.user.id,
    data: "acum",
    rating,
    text,
    util: 0,
    createdAt: new Date().toISOString(),
  };

  const comentariiActualizate = [comentariuNou, ...comentariiCurente];
  await pool.query("UPDATE produse SET comentarii = ? WHERE id = ?", [
    JSON.stringify(comentariiActualizate),
    produs.id,
  ]);

  if (produs.ownerId !== req.user.id) {
    await creeazaNotificare(produs.ownerId, {
      tip: "comentariu",
      titlu: `Recenzie nouă (${rating}★) la „${produs.titlu}”`,
      mesaj: `${autor}: „${text.slice(0, 140)}”`,
      link: `/produse/${produs.id}`,
    });
  }

  const actualizat = await getProdusById(produs.id, req.user.id);
  const [cuScor] = actualizat
    ? await atasazaScoruriVanzatori([actualizat])
    : [null];
  res.status(201).json(cuScor);
});

// POST /produse/:id/cumpara — finalizează produsul la checkout (propriu sau din comunitate)
router.post("/:id/cumpara", async (req, res) => {
  const produs = await loadProdusOrice(req, res);
  if (!produs) return;

  if (produs.gata) {
    return res
      .status(409)
      .json({ error: "Produsul a fost deja vândut sau finalizat" });
  }

  if (
    esteRezervareActiva(produs.rezervare) &&
    produs.rezervare.userId &&
    Number(produs.rezervare.userId) !== req.user.id
  ) {
    return res.status(409).json({
      error: "Produsul este rezervat în acest moment de un alt membru",
    });
  }

  await pool.query(
    "UPDATE produse SET gata = TRUE, rezervare = NULL WHERE id = ?",
    [produs.id]
  );

  if (produs.ownerId !== req.user.id) {
    const cumparatorNume = await getUserNume(req.user.id);
    await creeazaNotificare(produs.ownerId, {
      tip: "comanda",
      titlu: `Produs comandat: „${produs.titlu}”`,
      mesaj: `${cumparatorNume} a finalizat comanda pentru „${produs.titlu}”.`,
      link: `/produse/${produs.id}`,
    });
  }

  const actualizat = await getProdusById(produs.id, req.user.id);
  const [cuScor] = actualizat
    ? await atasazaScoruriVanzatori([actualizat])
    : [null];
  res.json(cuScor);
});

export default router;
