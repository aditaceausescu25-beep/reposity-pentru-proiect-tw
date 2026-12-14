import { Router } from "express";
import { pool } from "../db.js";
import { creeazaNotificare } from "./notificari.js";

const router = Router();

const EXPEDITORI_PERMISIONATI = new Set(["eu", "vanzator"]);
const SELECT_CONVERSATIE = `
  SELECT id, peer_user_id, produs_id, produs_titlu, produs_pret, produs_zona,
         vanzator, necitite, barter_chain, mesaje, updated_at
  FROM conversatii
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

function oraCurenta() {
  return new Date().toLocaleTimeString("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function trimSafe(value, maxLen, fallback = "") {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function parseOptionalInt(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function mapConversatie(row) {
  return {
    id: row.id,
    peerUserId: row.peer_user_id ?? null,
    produsId: row.produs_id ?? null,
    produsTitlu: row.produs_titlu,
    produsPret: row.produs_pret,
    produsZona: row.produs_zona,
    vanzator: row.vanzator,
    necitite: Number(row.necitite) || 0,
    ...(row.barter_chain
      ? { barterChain: parseJsonSafe(row.barter_chain, null) }
      : {}),
    mesaje: parseJsonSafe(row.mesaje, []),
    updatedAt: row.updated_at,
  };
}

async function getConversatie(userId, convId) {
  const [rows] = await pool.query(
    `${SELECT_CONVERSATIE}
     WHERE user_id = ? AND id = ?`,
    [userId, convId]
  );
  return rows.length ? mapConversatie(rows[0]) : null;
}

// Migrare sigură la pornire pentru volume Docker deja existente
export async function ensureConversatiiTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS conversatii (
      id VARCHAR(100) NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      peer_user_id INT UNSIGNED NULL,
      produs_id INT UNSIGNED NULL,
      produs_titlu VARCHAR(150) NOT NULL,
      produs_pret VARCHAR(60) NOT NULL DEFAULT 'Disponibil',
      produs_zona VARCHAR(120) NOT NULL DEFAULT 'Comunitate locală',
      vanzator VARCHAR(120) NOT NULL DEFAULT 'Client Târg Local',
      necitite INT UNSIGNED NOT NULL DEFAULT 0,
      barter_chain LONGTEXT NULL,
      mesaje LONGTEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, id),
      CONSTRAINT fk_conversatii_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      INDEX idx_conversatii_user_updated (user_id, updated_at),
      INDEX idx_conversatii_peer (user_id, peer_user_id)
    )
  `);

  const [[countRow]] = await pool.query(
    "SELECT COUNT(*) AS cnt FROM conversatii"
  );
  if ((Number(countRow?.cnt) || 0) > 0) return;

  const [demoUsers] = await pool.query(
    "SELECT id, email FROM users WHERE email IN (?, ?)",
    ["ana@targlocal.local", "bogdan@targlocal.local"]
  );
  const byEmail = new Map(demoUsers.map((u) => [u.email, u.id]));
  const anaId = byEmail.get("ana@targlocal.local");
  const bogdanId = byEmail.get("bogdan@targlocal.local");

  const seedRows = [];
  if (anaId) {
    seedRows.push(
      [
        "conv-1",
        anaId,
        1,
        "Bicicletă pentru copii",
        "Gratuit",
        "Sector 3, Dristor",
        "Andreea M.",
        1,
        null,
        JSON.stringify([
          {
            id: "m-101",
            expeditor: "vanzator",
            text: "Bună, Ana! Mai este disponibilă bicicleta pentru copii? O pot ridica azi după 17:30 la metrou Dristor.",
            ora: "10:14",
          },
          {
            id: "m-102",
            expeditor: "eu",
            text: "Bună, Andreea! Da, este încă disponibilă și în stare excelentă.",
            ora: "10:18",
          },
          {
            id: "m-103",
            expeditor: "vanzator",
            text: "Super, atunci ne vedem diseară la 18:00 la ieșirea principală?",
            ora: "10:21",
          },
        ]),
      ],
      [
        "conv-6",
        anaId,
        6,
        "Chitară acustică Yamaha",
        "400 RON",
        "Iași, Copou",
        "Vlad Popescu",
        0,
        null,
        JSON.stringify([
          {
            id: "m-201",
            expeditor: "vanzator",
            text: "Salut! Se poate proba chitara înainte de predare? Vine și cu husă?",
            ora: "Ieri, 18:40",
          },
          {
            id: "m-202",
            expeditor: "eu",
            text: "Sigur că se poate proba! Corzile sunt schimbate săptămâna trecută și ofer și husa cadou.",
            ora: "Ieri, 18:52",
          },
        ]),
      ],
      [
        "conv-8",
        anaId,
        8,
        "Espressor cafea cu capsule",
        "200 RON",
        "Sibiu, Centru",
        "Ioana D.",
        0,
        null,
        JSON.stringify([
          {
            id: "m-301",
            expeditor: "vanzator",
            text: "Bună! Accepți și 180 RON cu ridicare personală mâine din centru?",
            ora: "Ieri, 14:10",
          },
          {
            id: "m-302",
            expeditor: "eu",
            text: "Da, e în regulă 180 RON dacă îl ridici mâine. Îl păstrez pentru tine!",
            ora: "Ieri, 14:25",
          },
        ]),
      ]
    );
  }

  if (bogdanId) {
    seedRows.push(
      [
        "conv-11",
        bogdanId,
        11,
        "Trotinetă electrică",
        "900 RON",
        "București, Titan",
        "Alexandru R.",
        1,
        null,
        JSON.stringify([
          {
            id: "m-401",
            expeditor: "vanzator",
            text: "Salut, Bogdan! Cât mai ține bateria la trotineta electrică? Aș vrea să o testez azi în parcul IOR.",
            ora: "09:42",
          },
          {
            id: "m-402",
            expeditor: "eu",
            text: "Salut! Scoate lejer 22–25 km reali pe mod standard. Ne putem vedea după 18:00 în Titan.",
            ora: "09:50",
          },
          {
            id: "m-403",
            expeditor: "vanzator",
            text: "Perfect! Îți scriu la 17:30 când pornesc spre parc.",
            ora: "09:54",
          },
        ]),
      ],
      [
        "conv-14",
        bogdanId,
        14,
        "Skateboard profesional",
        "120 RON",
        "Galați",
        "Marian T.",
        0,
        null,
        JSON.stringify([
          {
            id: "m-501",
            expeditor: "vanzator",
            text: "Salut! Am trimis o ofertă de schimb cu niște căști de studio pentru skateboard. Te-ar interesa?",
            ora: "Ieri, 16:15",
          },
          {
            id: "m-502",
            expeditor: "eu",
            text: "Sună interesant! Îmi poți spune modelul exact al căștilor și când ne putem vedea în Galați?",
            ora: "Ieri, 16:28",
          },
        ]),
      ],
      [
        "conv-10",
        bogdanId,
        10,
        "Rucsac munte 50L",
        "Schimb",
        "Brașov, Noua",
        "Cristina P.",
        0,
        null,
        JSON.stringify([
          {
            id: "m-601",
            expeditor: "vanzator",
            text: "Bună! Am văzut că vrei un rucsac mai mic de 30L. Am unul Quechua 30L aproape nou, facem schimb?",
            ora: "Ieri, 11:20",
          },
          {
            id: "m-602",
            expeditor: "eu",
            text: "Da, exact așa ceva caut! Ne putem întâlni în weekend în Brașov să le vedem pe amândouă.",
            ora: "Ieri, 11:37",
          },
        ]),
      ]
    );
  }

  for (const row of seedRows) {
    await pool.query(
      `INSERT IGNORE INTO conversatii (
         id, user_id, produs_id, produs_titlu, produs_pret,
         produs_zona, vanzator, necitite, barter_chain, mesaje
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row
    );
  }
}

// GET /conversatii — lista conversațiilor contului curent
router.get("/", async (req, res) => {
  const [rows] = await pool.query(
    `${SELECT_CONVERSATIE}
     WHERE user_id = ?
     ORDER BY updated_at DESC, id DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapConversatie));
});

async function oglindesteMesajCatrePeer({
  senderUserId,
  peerUserId,
  convId,
  produsId,
  produsTitlu,
  produsPret,
  produsZona,
  barterChain,
  mesajNou,
}) {
  const [peerRows] = await pool.query(
    "SELECT id, nume FROM users WHERE id = ?",
    [peerUserId]
  );
  if (peerRows.length === 0) return;

  const [senderRows] = await pool.query(
    "SELECT nume FROM users WHERE id = ?",
    [senderUserId]
  );
  const expeditorNume = senderRows[0]?.nume || "Vecin Târg Local";

  const mesajOglinda = {
    ...mesajNou,
    expeditor: "vanzator",
    autorMesaj: expeditorNume,
  };

  const peerExistenta = await getConversatie(peerUserId, convId);
  if (peerExistenta) {
    const mesajePeer = [...(peerExistenta.mesaje || []), mesajOglinda];
    const necititePeer = (peerExistenta.necitite || 0) + 1;
    const nextChainPeer = barterChain ?? peerExistenta.barterChain ?? null;

    await pool.query(
      `UPDATE conversatii
       SET mesaje = ?, necitite = ?, peer_user_id = ?, barter_chain = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND id = ?`,
      [
        JSON.stringify(mesajePeer),
        necititePeer,
        senderUserId,
        nextChainPeer ? JSON.stringify(nextChainPeer) : null,
        peerUserId,
        peerExistenta.id,
      ]
    );
  } else {
    await pool.query(
      `INSERT INTO conversatii (
         id, user_id, peer_user_id, produs_id, produs_titlu, produs_pret,
         produs_zona, vanzator, necitite, barter_chain, mesaje
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        convId,
        peerUserId,
        senderUserId,
        produsId,
        produsTitlu,
        produsPret,
        produsZona,
        expeditorNume,
        1,
        barterChain ? JSON.stringify(barterChain) : null,
        JSON.stringify([mesajOglinda]),
      ]
    );
  }

  await creeazaNotificare(peerUserId, {
    tip: "mesaj",
    titlu: `Mesaj nou de la ${expeditorNume}`,
    mesaj: `${produsTitlu}: ${mesajNou.text.slice(0, 140)}`,
    link: "/conversatii",
  });
}

// POST /conversatii/mesaje — adaugă un mesaj sau creează o conversație nouă (cu oglindire P2P reală)
router.post("/mesaje", async (req, res) => {
  const body = req.body ?? {};
  const text = trimSafe(body.text, 2000);
  if (!text) {
    return res.status(400).json({ error: "Mesajul nu poate fi gol" });
  }

  const expeditor = EXPEDITORI_PERMISIONATI.has(body.expeditor)
    ? body.expeditor
    : "eu";
  const autorMesaj = trimSafe(body.autorMesaj, 100);
  const barterChain =
    body.barterChain &&
    typeof body.barterChain === "object" &&
    !Array.isArray(body.barterChain)
      ? body.barterChain
      : null;
  const produsId = parseOptionalInt(body.produsId);
  const rawPeerId = parseOptionalInt(body.peerUserId);
  const validBodyPeerId =
    rawPeerId !== null && rawPeerId !== req.user.id ? rawPeerId : null;
  const rawConvId = trimSafe(body.convId, 100);
  const esteTriunghi =
    Boolean(barterChain) || rawConvId.startsWith("conv-triunghi-");

  const targetId =
    rawConvId ||
    (barterChain?.id
      ? `conv-triunghi-${String(barterChain.id).slice(0, 80)}`
      : validBodyPeerId
        ? `conv-p2p-${produsId || "chat"}-${Math.min(req.user.id, validBodyPeerId)}-${Math.max(req.user.id, validBodyPeerId)}`
        : `conv-${produsId ?? Date.now()}`);

  const mesajNou = {
    id:
      trimSafe(body.mesajId, 60) ||
      `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    expeditor,
    text,
    ora: trimSafe(body.ora, 40) || oraCurenta(),
    ...(autorMesaj ? { autorMesaj } : {}),
  };

  let existenta = await getConversatie(req.user.id, targetId);
  if (!existenta && !esteTriunghi && validBodyPeerId && produsId !== null) {
    const [byPeerProd] = await pool.query(
      `${SELECT_CONVERSATIE}
       WHERE user_id = ? AND peer_user_id = ? AND produs_id = ? AND barter_chain IS NULL
       LIMIT 1`,
      [req.user.id, validBodyPeerId, produsId]
    );
    if (byPeerProd.length) {
      existenta = mapConversatie(byPeerProd[0]);
    }
  }
  if (!existenta && !esteTriunghi && produsId !== null && !validBodyPeerId) {
    const [byProd] = await pool.query(
      `${SELECT_CONVERSATIE}
       WHERE user_id = ? AND produs_id = ? AND barter_chain IS NULL
       LIMIT 1`,
      [req.user.id, produsId]
    );
    if (byProd.length) {
      existenta = mapConversatie(byProd[0]);
    }
  }

  const effectivePeerId =
    validBodyPeerId ??
    (existenta?.peerUserId && existenta.peerUserId !== req.user.id
      ? existenta.peerUserId
      : null);

  if (existenta) {
    const mesajeActualizate = [...(existenta.mesaje || []), mesajNou];
    const necititeNoi =
      expeditor === "vanzator" ? (existenta.necitite || 0) + 1 : 0;
    const nextChain = barterChain ?? existenta.barterChain ?? null;

    await pool.query(
      `UPDATE conversatii
       SET mesaje = ?, necitite = ?, peer_user_id = ?, barter_chain = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND id = ?`,
      [
        JSON.stringify(mesajeActualizate),
        necititeNoi,
        effectivePeerId,
        nextChain ? JSON.stringify(nextChain) : null,
        req.user.id,
        existenta.id,
      ]
    );

    if (effectivePeerId && expeditor === "eu") {
      await oglindesteMesajCatrePeer({
        senderUserId: req.user.id,
        peerUserId: effectivePeerId,
        convId: existenta.id,
        produsId: existenta.produsId ?? produsId,
        produsTitlu: existenta.produsTitlu,
        produsPret: existenta.produsPret,
        produsZona: existenta.produsZona,
        barterChain: nextChain,
        mesajNou,
      });
    }

    const actualizata = await getConversatie(req.user.id, existenta.id);
    return res.json(actualizata);
  }

  const produsTitlu = trimSafe(body.produsTitlu, 150, "Anunț Târg Local");
  const produsPret = trimSafe(body.produsPret, 60, "Disponibil");
  const produsZona = trimSafe(body.produsZona, 120, "Comunitate locală");
  let vanzator = trimSafe(
    body.vanzator,
    120,
    barterChain ? "Triunghi de Schimb (3 persoane)" : "Vecin Târg Local"
  );

  if (effectivePeerId && !trimSafe(body.vanzator, 120)) {
    const [peerInfo] = await pool.query(
      "SELECT nume FROM users WHERE id = ?",
      [effectivePeerId]
    );
    if (peerInfo[0]?.nume) {
      vanzator = peerInfo[0].nume;
    }
  }

  await pool.query(
    `INSERT INTO conversatii (
       id, user_id, peer_user_id, produs_id, produs_titlu, produs_pret,
       produs_zona, vanzator, necitite, barter_chain, mesaje
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      targetId,
      req.user.id,
      effectivePeerId,
      produsId,
      produsTitlu,
      produsPret,
      produsZona,
      vanzator,
      0,
      barterChain ? JSON.stringify(barterChain) : null,
      JSON.stringify([mesajNou]),
    ]
  );

  if (effectivePeerId && expeditor === "eu") {
    await oglindesteMesajCatrePeer({
      senderUserId: req.user.id,
      peerUserId: effectivePeerId,
      convId: targetId,
      produsId,
      produsTitlu,
      produsPret,
      produsZona,
      barterChain,
      mesajNou,
    });
  }

  const creata = await getConversatie(req.user.id, targetId);
  return res.status(201).json(creata);
});

// PATCH /conversatii/:id/citita — marchează conversația ca citită
router.patch("/:id/citita", async (req, res) => {
  const convId = trimSafe(req.params.id, 100);
  if (!convId) {
    return res.status(400).json({ error: "Id conversație invalid" });
  }

  const [result] = await pool.query(
    `UPDATE conversatii
     SET necitite = 0, updated_at = updated_at
     WHERE user_id = ? AND id = ?`,
    [req.user.id, convId]
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Conversația nu există" });
  }

  res.json(await getConversatie(req.user.id, convId));
});

// PATCH /conversatii/:id/triunghi — actualizează starea unui Schimb în 3
router.patch("/:id/triunghi", async (req, res) => {
  const convId = trimSafe(req.params.id, 100);
  if (!convId) {
    return res.status(400).json({ error: "Id conversație invalid" });
  }
  const barterChain = req.body?.barterChain;
  if (
    !barterChain ||
    typeof barterChain !== "object" ||
    Array.isArray(barterChain)
  ) {
    return res.status(400).json({ error: "Datele schimbului sunt invalide" });
  }

  const [result] = await pool.query(
    `UPDATE conversatii
     SET barter_chain = ?
     WHERE user_id = ? AND id = ?`,
    [JSON.stringify(barterChain), req.user.id, convId]
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Conversația nu există" });
  }

  res.json(await getConversatie(req.user.id, convId));
});

// DELETE /conversatii/:id — șterge o conversație a contului curent
router.delete("/:id", async (req, res) => {
  const convId = trimSafe(req.params.id, 100);
  if (!convId) {
    return res.status(400).json({ error: "Id conversație invalid" });
  }

  const [result] = await pool.query(
    "DELETE FROM conversatii WHERE user_id = ? AND id = ?",
    [req.user.id, convId]
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Conversația nu există" });
  }
  res.status(204).end();
});

export default router;
