import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import styles from "./AuthForm.module.css";

const NUME_MAX = 100;
const EMAIL_MAX = 255;
const PAROLA_MIN = 8;
const PAROLA_MAX = 128;

export default function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();

  const [nume, setNume] = useState("");
  const [email, setEmail] = useState("");
  const [parola, setParola] = useState("");
  const [confirmare, setConfirmare] = useState("");
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);

  if (user) return <Navigate to="/produse" replace />;

  function valideaza() {
    if (!nume.trim()) return "Numele este obligatoriu.";
    if (nume.trim().length > NUME_MAX) {
      return `Numele poate avea maximum ${NUME_MAX} de caractere.`;
    }
    if (!email.includes("@")) return "Email invalid.";
    if (email.trim().length > EMAIL_MAX) {
      return `Email-ul poate avea maximum ${EMAIL_MAX} de caractere.`;
    }
    if (parola.length < PAROLA_MIN) {
      return `Parola trebuie să aibă minimum ${PAROLA_MIN} caractere.`;
    }
    if (parola.length > PAROLA_MAX) {
      return `Parola poate avea maximum ${PAROLA_MAX} de caractere.`;
    }
    if (parola !== confirmare) return "Parolele nu coincid.";
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const mesaj = valideaza();
    if (mesaj) {
      setEroare(mesaj);
      return;
    }
    setEroare("");
    setTrimite(true);
    try {
      await register(nume.trim(), email, parola);
      navigate("/produse", { replace: true });
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  return (
    <section className={`panel ${styles.wrap}`}>
      <span className={styles.eyebrow}>Târg Local • Comunitate circulară</span>
      <h1 className={styles.heading}>Cont nou</h1>
      <p className={styles.lead}>
        Creează-ți propriul spațiu în Târg Local pentru a publica și administra
        anunțurile tale.
      </p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <label>
          Nume
          <input
            type="text"
            value={nume}
            onChange={(e) => setNume(e.target.value)}
            autoComplete="name"
            maxLength={NUME_MAX}
            placeholder="Ex: Maria Popescu"
          />
        </label>

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            maxLength={EMAIL_MAX}
            placeholder="maria@exemplu.ro"
          />
        </label>

        <label>
          Parolă
          <input
            type="password"
            value={parola}
            onChange={(e) => setParola(e.target.value)}
            autoComplete="new-password"
            maxLength={PAROLA_MAX}
            placeholder="Minimum 8 caractere"
          />
        </label>

        <label>
          Confirmă parola
          <input
            type="password"
            value={confirmare}
            onChange={(e) => setConfirmare(e.target.value)}
            autoComplete="new-password"
            maxLength={PAROLA_MAX}
            placeholder="Repetă parola"
          />
        </label>

        {eroare && <p className="error">{eroare}</p>}

        <button type="submit" className="btn" disabled={trimite}>
          {trimite ? "Se creează..." : "Creează cont"}
        </button>
      </form>

      <p className={styles.alt}>
        Ai deja cont? <Link to="/login">Autentifică-te</Link>
      </p>
    </section>
  );
}
