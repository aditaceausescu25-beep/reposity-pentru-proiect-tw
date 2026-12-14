import "dotenv/config"; // încarcă .env în process.env
import app from "./app.js";
import { pool } from "./db.js";
import { ensureSchemaUpToDate } from "./migrations.js";

const PORT = Number(process.env.PORT) || 3001;

// Fără secret, token-urile ar putea fi falsificate: serverul refuză să pornească
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error(
    "JWT_SECRET lipsește sau e prea scurt (minimum 32 de caractere)."
  );
  process.exit(1);
}

// Verifică legătura cu baza de date (cu reîncercări la pornire în Docker) înainte de a primi cereri
async function asteaptaDb(incercari = 10, pauzaMs = 3000) {
  for (let i = 1; i <= incercari; i++) {
    try {
      await pool.query("SELECT 1");
      // Migrări idempotente pentru volume Docker existente și tabele noi
      await ensureSchemaUpToDate();
      console.log("Conectat la MariaDB");
      return;
    } catch (err) {
      console.log(`Baza de date indisponibilă (${i}/${incercari}): ${err.message}`);
      await new Promise((r) => setTimeout(r, pauzaMs));
    }
  }
  console.error("Nu mă pot conecta la baza de date.");
  process.exit(1);
}

await asteaptaDb();

app.listen(PORT, () => {
  console.log(`API pornit pe http://localhost:${PORT}`);
});
