import "dotenv/config"; // încarcă .env în process.env
import app from "./app.js";
import { pool } from "./db.js";

const PORT = Number(process.env.PORT) || 3001;

// Fără secret, token-urile ar putea fi falsificate: serverul refuză să pornească
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error(
    "JWT_SECRET lipsește sau e prea scurt (minimum 32 de caractere)."
  );
  process.exit(1);
}

// Verifică legătura cu baza de date înainte de a primi cereri
try {
  await pool.query("SELECT 1");
  // Asigură suportul pentru imagini încărcate local (data URL) și pe volume Docker existente
  await pool.query("ALTER TABLE produse MODIFY COLUMN imagine LONGTEXT NULL");
  console.log("Conectat la MariaDB");
} catch (err) {
  console.error("Nu mă pot conecta la baza de date:", err.message);
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`API pornit pe http://localhost:${PORT}`);
});
