import { pool } from "./db.js";
import { ensureConversatiiTable } from "./routes/conversatii.js";

async function getColumnInfo(table, column) {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME, DATA_TYPE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0] ?? null;
}

async function ensureColumn(table, column, definition) {
  const existing = await getColumnInfo(table, column);
  if (!existing) {
    await pool.query(
      `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`
    );
  }
}

async function ensureIndex(table, indexName, columnsSql) {
  const [rows] = await pool.query(
    `SELECT INDEX_NAME
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?`,
    [table, indexName]
  );
  if (rows.length === 0) {
    await pool.query(
      `ALTER TABLE \`${table}\` ADD INDEX \`${indexName}\` (${columnsSql})`
    );
  }
}

// Migrare idempotentă la pornirea API-ului pentru volume Docker deja existente
export async function ensureSchemaUpToDate() {
  // 1. Coloane profil pe tabela users
  await ensureColumn("users", "telefon", "VARCHAR(30) NULL");
  await ensureColumn("users", "oras", "VARCHAR(80) NULL");
  await ensureColumn("users", "adresa", "VARCHAR(200) NULL");
  await ensureColumn("users", "bio", "VARCHAR(280) NULL");

  // 2. Coloane imagine LONGTEXT, imagini LONGTEXT și pret_dinamic pe tabela produse
  const imagineCol = await getColumnInfo("produse", "imagine");
  if (!imagineCol) {
    await pool.query("ALTER TABLE `produse` ADD COLUMN `imagine` LONGTEXT NULL");
  } else if (String(imagineCol.DATA_TYPE).toLowerCase() !== "longtext") {
    await pool.query(
      "ALTER TABLE `produse` MODIFY COLUMN `imagine` LONGTEXT NULL"
    );
  }
  await ensureColumn("produse", "imagini", "LONGTEXT NULL");
  await ensureColumn("produse", "pret_dinamic", "LONGTEXT NULL");

  // 3. Tabela conversatii (+ seed demo) și coloana peer_user_id + index
  await ensureConversatiiTable();
  await ensureColumn("conversatii", "peer_user_id", "INT UNSIGNED NULL");
  await ensureIndex("conversatii", "idx_conversatii_peer", "user_id, peer_user_id");

  // 4. Tabele noi: favorite, comenzi, notificari
  await pool.query(`
    CREATE TABLE IF NOT EXISTS favorite (
      user_id INT UNSIGNED NOT NULL,
      produs_id INT UNSIGNED NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, produs_id),
      CONSTRAINT fk_favorite_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      CONSTRAINT fk_favorite_produs
        FOREIGN KEY (produs_id) REFERENCES produse (id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS comenzi (
      id VARCHAR(80) NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      data_afisata VARCHAR(60) NOT NULL,
      total DECIMAL(10, 2) NOT NULL DEFAULT 0,
      co2_economisit INT UNSIGNED NOT NULL DEFAULT 0,
      metoda_plata VARCHAR(80) NOT NULL,
      adresa VARCHAR(255) NOT NULL,
      telefon VARCHAR(40) NOT NULL,
      produse LONGTEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, id),
      CONSTRAINT fk_comenzi_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      INDEX idx_comenzi_user_created (user_id, created_at)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notificari (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      tip VARCHAR(40) NOT NULL,
      titlu VARCHAR(160) NOT NULL,
      mesaj VARCHAR(400) NOT NULL,
      link VARCHAR(200) NULL,
      citita BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_notificari_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      INDEX idx_notificari_user (user_id, citita, created_at)
    )
  `);

  // 5. Îmbogățire blândă a descrierilor scurte ale produselor seed pe volume existente
  await upgradeDescrieriSeedScurte();
}

const DESCRIERI_SEED_DETALIATE = [
  [
    "Bicicletă pentru copii",
    "Bicicletă ușoară cu roți de 16 inch și cadru solid din aluminiu, potrivită pentru copii cu vârsta între 5 și 8 ani (înălțime 105–125 cm). A fost folosită două veri doar prin parc și păstrată mereu în interior, fără rugină sau lovituri pe cadru. Vine echipată cu apărătoare de lanț completă, sonerie, cric lateral, frâne V-brake reglate recent și roți ajutătoare detașabile incluse. Se poate vedea și testa împreună cu copilul în zona Dristor, la o oră convenabilă.",
  ],
  [
    "Culegere mate clasa a X-a",
    "Culegere de matematică pentru clasa a X-a (M1 și M2), ediția Editura Paralela 45, cu toate capitolele de algebră și geometrie analitică complete. Coperțile sunt curate, paginile nu sunt rupte sau îndoite, iar în interior există doar câteva sublinieri discrete cu creionul la exercițiile de recapitulare. Conține teste recapitulative, probleme progresive pentru olimpiadă și secțiunea de indicații și răspunsuri la final. Se poate răsfoi fără grabă la predarea personală în Cluj-Napoca.",
  ],
  [
    "Monitor LCD vechi",
    "Monitor LCD de 19 inch (raport 5:4, rezoluție 1280×1024), perfect funcțional, fără pixeli morți, pete sau linii pe ecran. Carcasa prezintă urme fine de utilizare normală, însă panoul afișează culori clare și uniforme, fiind ideal ca ecran secundar pentru birou sau studiu. Se predă împreună cu cablul de alimentare, cablu VGA/DVI și suportul original reglabil pe înclinare. Se poate conecta și verifica pe loc la predare în Sector 6.",
  ],
  [
    "Set de oale inox",
    "Set format din 4 oale din oțel inoxidabil 18/10 cu capacitate între 1,5 L și 5 L, compatibile atât cu plita pe gaz, cât și cu inducție. Au fund capsulat gros pentru distribuție uniformă a căldurii și au fost folosite cu grijă, având doar mici urme normale de utilizare pe exterior. Fiecare oală vine cu capacul ei original din sticlă termorezistentă cu orificiu de abur și mânere bine fixate. Pot fi inspectate în detaliu la ridicarea din Brașov.",
  ],
  [
    "Aspirator vertical",
    "Aspirator vertical cu fir, putere 600W și greutate redusă (circa 2 kg), foarte manevrabil în garsoniere și apartamente cu suprafețe mixte. A fost folosit puțin peste un an, cu filtrul HEPA și recipientul ciclonic de 0,8 L curățate regulat după fiecare utilizare. Include peria principală pentru parchet și covoare, duza îngustă pentru colțuri, peria mică pentru tapițerie și cablu de alimentare de 5 metri. Se poate porni și proba pe loc la predarea din Timișoara.",
  ],
  [
    "Chitară acustică Yamaha",
    "Chitară acustică full-size (4/4) Yamaha, model ideal pentru începători și nivel intermediar, cu top din molid și grif confortabil cu acțiune joasă. Nu are fisuri sau lovituri majore pe cutia de rezonanță, cheițele de acordaj țin foarte bine acordajul, iar corzile din bronz (calibru 011) au fost schimbate recent. Se oferă împreună cu husă textilă căptușită, două pene și un acordor clip-on funcțional. Se poate cânta și proba în liniște la predare în zona Copou, Iași.",
  ],
  [
    "Pătuț bebe pliant",
    "Pătuț pliant pentru bebeluși și copii mici (0–3 ani, dimensiuni standard 120×60 cm), cu pereți laterali din plasă respirabilă și sistem rapid de pliere tip umbrelă. Materialul textil este curat și igienizat, fără pete sau rupturi, fiind folosit doar în câteva vacanțe de weekend și păstrat în casă. Include salteaua pliabilă de bază, o saltea suplimentară mai fermă cu husă detașabilă lavabilă, plasă anti-țânțari și geanta originală cu mâner. Putem desface și plia pătuțul împreună la predare în Constanța.",
  ],
  [
    "Espressor cafea cu capsule",
    "Espressor compact cu capsule, presiune 19 bar și timp de încălzire sub 30 de secunde, folosit aproximativ 6 luni doar cu apă filtrată. A fost decalcifiat periodic, nu are scurgeri sau zgârieturi vizibile și prepară atât espresso scurt (40 ml), cât și lungo (110 ml) cu cremă bogată. Vine cu rezervorul detașabil de 0,7 L, tăvița reglabilă pentru căni înalte, manualul de utilizare și un set de 10 capsule compatibile cadou. Se poate testa cu o cafea proaspătă la ridicarea din centrul Sibiului.",
  ],
  [
    "Set 4 anvelope de iarnă",
    "Set complet de 4 anvelope de iarnă dimensiune 195/65 R15 (indice 91T, marcaj M+S și 3PMSF), rulate un singur sezon aproximativ 4.500 km în regim urban. Profilul rămas este uniform, de circa 7–7,5 mm pe toate cele patru bucăți, fără galme, tăieturi, petice sau uzură neuniformă. Au fost depozitate corect în garaj uscat și ferit de soare, în saci individuali de protecție. Se pot verifica vizual și măsura profilul pe loc la predarea din Oradea.",
  ],
  [
    "Rucsac munte 50L",
    "Rucsac de drumeție cu volum de 50L, cadru intern ergonomic din aluminiu și sistem de spate ventilat reglabil pe înălțime, potrivit pentru ture de 2–4 zile. Materialul rezistent la abraziune nu are rupturi, iar toate fermoarele, cataramele și chingile de compresie funcționează impecabil. Dispune de compartiment separat pentru sacul de dormit, buzunare laterale elastice pentru bidon, prindere pentru bețe de trekking și husă de ploaie dedicată integrată la bază. Se poate proba încărcat și ajusta la întâlnirea din Brașov.",
  ],
  [
    "Trotinetă electrică",
    "Trotinetă electrică pliabilă cu motor de 350W, viteză maximă 25 km/h și autonomie reală de 22–25 km pe mod standard, ideală pentru naveta zilnică prin oraș. A fost ținută exclusiv în apartament și încărcată corect, având frână pe disc pe spate plus frână regenerativă, far LED și stop funcționale. Vine împreună cu încărcătorul original, un cauciuc de rezervă de 8,5 inch și cheia imbus pentru reglaje rapide. Se poate testa pe alee sau în parcul IOR la predarea din București, Titan.",
  ],
  [
    "Lustră modernă sufragerie",
    "Lustră modernă pentru living sau dining, cu structură metalică negru mat și trei abajururi geometrice deschise, lungime aproximativ 65 cm și înălțime reglabilă. A fost montată într-o sufragerie fără fum și arată ca nouă, fără zgârieturi pe finisaj sau defecte la dulii (soclu standard E27). Se oferă completă cu suportul de prindere pe tavan, clemele de conectare și cele 3 becuri LED cu lumină caldă (3000K) incluse. Poate fi verificată și preluată ușor din Craiova.",
  ],
  [
    "Bibliotecă lemn masiv",
    "Bibliotecă solidă din lemn masiv finisaj nuc cald, dimensiuni generoase 200 cm lungime × 185 cm înălțime × 34 cm adâncime, cu polițe rezistente pentru cărți grele. Suprafața lăcuită mat este foarte bine întreținută, fără umflături sau piese slăbite, având doar două-trei urme discrete aproape invizibile la baza unui picior. Include 5 niveluri de rafturi și două dulăpioare inferioare cu uși și feronerie metalică funcțională; se poate demonta parțial pentru transport. Se poate viziona înainte de schimb în Pitești.",
  ],
  [
    "Skateboard profesional",
    "Skateboard complet tip street (lățime 8.0 inch), cu placă din 7 straturi de arțar canadian presat la rece și griptape aderent în stare impecabilă. Este practic nefolosit, fără ciobituri la nose sau tail, echipat cu axe din aluminiu rezistent, rulmenți ABEC-7 rapizi și roți din poliuretan 52 mm / 99A. Nu necesită nicio investiție suplimentară și este pregătit atât pentru începători, cât și pentru trick-uri în skatepark. Se poate inspecta și încerca pe loc la predarea din Galați.",
  ],
  [
    "Set 6 pahare de cristal",
    "Set elegant de 6 pahare din cristal transparent cu tăietură fină fațetată (capacitate 300 ml fiecare), potrivite pentru apă, sucuri sau băuturi fine la mesele festive. Au fost primite cadou și nu au fost folosite niciodată, neavând nicio ciobitură, zgârietură sau urmă de calcar. Se predau ambalate individual cu separatoare de protecție, direct în cutia originală rigidă, ușor de transportat în siguranță. Pot fi verificate bucată cu bucată la ridicarea din Arad.",
  ],
];

async function upgradeDescrieriSeedScurte() {
  for (const [titlu, descriere] of DESCRIERI_SEED_DETALIATE) {
    await pool.query(
      `UPDATE produse
       SET descriere = ?
       WHERE titlu = ?
         AND CHAR_LENGTH(descriere) < 85`,
      [descriere, titlu]
    );
  }
}
