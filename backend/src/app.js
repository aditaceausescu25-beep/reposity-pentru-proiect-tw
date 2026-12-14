import express from "express";
import cors from "cors";
import produseRouter from "./routes/produse.js";
import categoriiRouter from "./routes/categorii.js";
import conversatiiRouter from "./routes/conversatii.js";
import contRouter from "./routes/cont.js";
import notificariRouter from "./routes/notificari.js";
import authRouter from "./routes/auth.js";
import { requireAuth } from "./middleware/auth.js";

const app = express();

// CORS: browserul blochează cererile de pe :5173 către :3001
// dacă serverul nu declară explicit că le permite
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));

// Transformă corpul JSON al cererii în req.body (limită 6mb pentru până la 4 imagini comprimate încărcate local)
app.use(express.json({ limit: "6mb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/auth", authRouter);

// Tot ce e sub /produse, /conversatii, /cont și /notificari cere un token JWT valid
app.use("/produse", requireAuth, produseRouter);
app.use("/conversatii", requireAuth, conversatiiRouter);
app.use("/cont", requireAuth, contRouter);
app.use("/notificari", requireAuth, notificariRouter);
app.use("/categorii", categoriiRouter);

// Rută necunoscută
app.use((req, res) => {
  res.status(404).json({ error: "Ruta nu există" });
});

// Tratare centralizată a erorilor (Express 5 trimite aici și erorile async)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Cheie străină invalidă, de exemplu categorie_id inexistent
  if (err.code === "ER_NO_REFERENCED_ROW_2") {
    return res.status(400).json({ error: "Categoria nu există" });
  }
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? "Eroare internă" : err.message,
  });
});

export default app;
