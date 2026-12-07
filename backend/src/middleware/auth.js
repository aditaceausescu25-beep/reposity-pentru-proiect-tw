import jwt from "jsonwebtoken";

// Protejează rutele: cere antetul "Authorization: Bearer <token>"
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [tip, token] = header.split(" ");

  if (tip !== "Bearer" || !token) {
    return res.status(401).json({ error: "Autentificare necesară" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    // Singura sursă de încredere pentru id-ul utilizatorului
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch {
    return res.status(401).json({ error: "Token invalid sau expirat" });
  }
}
