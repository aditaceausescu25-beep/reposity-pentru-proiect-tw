import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import styles from "./AuthForm.module.css";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [parola, setParola] = useState("");
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);

  // Pagina pe care utilizatorul a încercat să o deschidă înainte de redirecționare
  const from = location.state?.from;
  const destinatie = from?.pathname
    ? `${from.pathname}${from.search || ""}${from.hash || ""}`
    : "/produse";

  if (user) return <Navigate to={destinatie} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !parola) {
      setEroare("Completează email-ul și parola.");
      return;
    }
    setEroare("");
    setTrimite(true);
    try {
      await login(email, parola);
      navigate(destinatie, { replace: true });
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  return (
    <section className={`panel ${styles.wrap}`}>
      <span className={styles.eyebrow}>Târg Local • Acces membru</span>
      <h1 className={styles.heading}>Autentificare</h1>
      <p className={styles.lead}>
        Intră în cont pentru a explora tarabele tale 3D, a publica anunțuri și a
        gestiona schimburile locale.
      </p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="ana@targlocal.local"
            data-testid="login-email"
          />
        </label>

        <label>
          Parolă
          <input
            type="password"
            value={parola}
            onChange={(e) => setParola(e.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
            data-testid="login-password"
          />
        </label>

        {eroare && (
          <p className="error" data-testid="login-error">
            {eroare}
          </p>
        )}

        <button
          type="submit"
          className="btn"
          disabled={trimite}
          data-testid="login-submit"
        >
          {trimite ? "Se verifică..." : "Intră în cont"}
        </button>
      </form>

      <p className={styles.alt}>
        Nu ai cont? <Link to="/register">Creează unul</Link>
      </p>

      <div className={styles.demoBox}>
        <span className={styles.demoTitle}>Conturi demo (parolă: parola123)</span>
        <div className={styles.demoActions}>
          <button
            type="button"
            className={styles.demoChip}
            onClick={() => {
              setEmail("ana@targlocal.local");
              setParola("parola123");
              setEroare("");
            }}
          >
            ana@targlocal.local
          </button>
          <button
            type="button"
            className={styles.demoChip}
            onClick={() => {
              setEmail("bogdan@targlocal.local");
              setParola("parola123");
              setEroare("");
            }}
          >
            bogdan@targlocal.local
          </button>
        </div>
      </div>
    </section>
  );
}
