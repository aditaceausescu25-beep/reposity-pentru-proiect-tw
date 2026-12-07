import { useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { IconCheck, IconPackage, IconShield } from "./Icons.jsx";
import styles from "./Phone3DInput.module.css";

const TASTE_TELEFON = [
  { digit: "1", sub: "" },
  { digit: "2", sub: "ABC" },
  { digit: "3", sub: "DEF" },
  { digit: "4", sub: "GHI" },
  { digit: "5", sub: "JKL" },
  { digit: "6", sub: "MNO" },
  { digit: "7", sub: "PQRS" },
  { digit: "8", sub: "TUV" },
  { digit: "9", sub: "WXYZ" },
];

function formateazaTelefon(valoare) {
  const cifre = String(valoare ?? "").replace(/\D/g, "").slice(0, 12);
  if (cifre.length <= 4) return cifre;
  if (cifre.length <= 7) return `${cifre.slice(0, 4)} ${cifre.slice(4)}`;
  if (cifre.length <= 10) {
    return `${cifre.slice(0, 4)} ${cifre.slice(4, 7)} ${cifre.slice(7)}`;
  }
  return `${cifre.slice(0, 4)} ${cifre.slice(4, 7)} ${cifre.slice(7, 10)} ${cifre.slice(10)}`;
}

function obtineInitiale(nume) {
  const parti = String(nume ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parti.length === 0) return "TL";
  if (parti.length === 1) return parti[0].slice(0, 2).toUpperCase();
  return `${parti[0][0]}${parti[parti.length - 1][0]}`.toUpperCase();
}

export default function Phone3DInput({
  telefon = "",
  onChangeTelefon,
  nume = "",
  onChangeNume,
}) {
  const stageRef = useRef(null);
  const inputTelRef = useRef(null);
  const prefersReduced = useReducedMotion();

  const cifre = String(telefon).replace(/\D/g, "");
  const numarValid = cifre.length >= 9;
  const numeValid = Boolean(nume.trim());
  const initiale = obtineInitiale(nume);

  function handlePointerMove(e) {
    if (prefersReduced || e.pointerType !== "mouse" || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 11;
    const ry = (px - 0.5) * 14;

    const el = stageRef.current;
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--sheen-o", "1");
  }

  function handlePointerLeave() {
    if (!stageRef.current) return;
    const el = stageRef.current;
    el.style.setProperty("--rx", "2deg");
    el.style.setProperty("--ry", "-5deg");
    el.style.setProperty("--mx", "30%");
    el.style.setProperty("--my", "20%");
    el.style.setProperty("--sheen-o", "0");
  }

  function adaugaCifra(digit) {
    if (cifre.length >= 12) return;
    const urmator = formateazaTelefon(cifre + digit);
    onChangeTelefon(urmator);
  }

  function stergeUltimaCifra() {
    if (cifre.length === 0) return;
    const urmator = formateazaTelefon(cifre.slice(0, -1));
    onChangeTelefon(urmator);
  }

  function stergeTot() {
    onChangeTelefon("");
    if (inputTelRef.current) {
      inputTelRef.current.focus();
    }
  }

  function handleInputTelefon(e) {
    onChangeTelefon(formateazaTelefon(e.target.value));
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.leftCol}>
        <div className={styles.headerBlock}>
          <span className={styles.eyebrow}>Pasul 1 din 3 • Contact</span>
          <h2>Cine primește comanda?</h2>
          <p className={styles.subtitle}>
            Completează numele tău și tastează numărul de telefon direct pe telefonul 3D sau de la tastatură.
          </p>
        </div>

        <label className={styles.fieldLabel}>
          <span>Nume complet</span>
          <input
            type="text"
            className={styles.textInput}
            value={nume}
            onChange={(e) => onChangeNume(e.target.value)}
            placeholder="Ex: Andrei Popescu"
            autoComplete="name"
          />
        </label>

        <div className={styles.statusRow} aria-live="polite">
          <span
            className={`${styles.statusChip} ${
              numeValid ? styles.statusChipOk : ""
            }`}
          >
            <IconCheck size={13} />
            <span>{numeValid ? "Nume completat" : "Lipsește numele"}</span>
          </span>
          <span
            className={`${styles.statusChip} ${
              numarValid ? styles.statusChipOk : ""
            }`}
          >
            <IconCheck size={13} />
            <span>
              {numarValid
                ? "Număr valid ✓"
                : `Telefon: ${cifre.length}/9+ cifre`}
            </span>
          </span>
        </div>

        <div className={styles.hintCard}>
          <div className={styles.hintItem}>
            <span className={styles.hintIcon}>
              <IconPackage size={16} />
            </span>
            <div>
              <strong>Confirmare rapidă a predării</strong>
              <p>
                Vânzătorul sau curierul te va contacta telefonic cu 30 de minute înainte de predare.
              </p>
            </div>
          </div>
          <div className={styles.hintItem}>
            <span className={styles.hintIcon}>
              <IconShield size={16} />
            </span>
            <div>
              <strong>Date protejate în comunitate</strong>
              <p>
                Numărul tău este folosit exclusiv pentru livrarea acestei comenzi locale.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.rightCol}>
        <div
          ref={stageRef}
          className={styles.phoneStage}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div className={styles.phoneShell}>
            {/* Butoane laterale metalice 3D */}
            <span className={styles.sideBtnMute} aria-hidden="true" />
            <span className={styles.sideBtnVolUp} aria-hidden="true" />
            <span className={styles.sideBtnVolDown} aria-hidden="true" />
            <span className={styles.sideBtnPower} aria-hidden="true" />

            {/* Ramă metalică 3D și ecran OLED */}
            <div className={styles.phoneBezel}>
              <div className={styles.oledScreen}>
                <div className={styles.glassSheen} aria-hidden="true" />

                {/* Bară de status + Insulă dinamică */}
                <div className={styles.statusBar}>
                  <span className={styles.statusTime}>09:41</span>
                  <div className={styles.dynamicIsland} aria-hidden="true">
                    <span className={styles.islandSpeaker} />
                    <span className={styles.islandCam} />
                  </div>
                  <div className={styles.statusIcons} aria-hidden="true">
                    <svg width="14" height="10" viewBox="0 0 14 10" fill="currentColor">
                      <rect x="0" y="6.5" width="2.2" height="3.5" rx="0.6" />
                      <rect x="3.4" y="4.5" width="2.2" height="5.5" rx="0.6" />
                      <rect x="6.8" y="2.5" width="2.2" height="7.5" rx="0.6" />
                      <rect x="10.2" y="0.5" width="2.2" height="9.5" rx="0.6" />
                    </svg>
                    <span className={styles.netTag}>5G</span>
                    <span className={styles.battery} />
                  </div>
                </div>

                {/* Identitate apelant & semnal validare */}
                <div className={styles.callerHeader}>
                  <span className={styles.callerAvatar} aria-hidden="true">
                    {initiale}
                  </span>
                  <div className={styles.callerMeta}>
                    <strong className={styles.callerName}>
                      {nume.trim() || "Târg Local"}
                    </strong>
                    <span
                      className={`${styles.validBadge} ${
                        numarValid ? styles.validBadgeOk : ""
                      }`}
                    >
                      <span className={styles.signalDot} aria-hidden="true" />
                      <span>
                        {numarValid ? "Număr valid ✓" : "Introdu numărul de telefon"}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Display input integrat direct pe ecranul OLED */}
                <div className={styles.displayBox}>
                  <label className={styles.srOnly} htmlFor="checkout-phone-3d">
                    Număr de telefon
                  </label>
                  <input
                    ref={inputTelRef}
                    id="checkout-phone-3d"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    className={styles.displayInput}
                    value={telefon}
                    onChange={handleInputTelefon}
                    placeholder="07XX XXX XXX"
                    aria-label="Număr de telefon"
                  />
                  <span className={styles.displayHint}>
                    Tastează de la tastatură sau apasă tastele 3D
                  </span>
                </div>

                {/* Tastatură numerică 3D complet funcțională */}
                <div
                  className={styles.keypad}
                  role="group"
                  aria-label="Tastatură numerică telefon 3D"
                >
                  {TASTE_TELEFON.map((tasta) => (
                    <button
                      key={tasta.digit}
                      type="button"
                      className={styles.keyBtn}
                      onClick={() => adaugaCifra(tasta.digit)}
                      aria-label={`Cifra ${tasta.digit}`}
                    >
                      <span className={styles.keyDigit}>{tasta.digit}</span>
                      {tasta.sub ? (
                        <span className={styles.keySub}>{tasta.sub}</span>
                      ) : (
                        <span className={styles.keySubEmpty} aria-hidden="true">
                          •
                        </span>
                      )}
                    </button>
                  ))}

                  <button
                    type="button"
                    className={`${styles.keyBtn} ${styles.keyActionClear}`}
                    onClick={stergeTot}
                    disabled={cifre.length === 0}
                    aria-label="Șterge tot numărul"
                  >
                    <span className={styles.keyActionText}>Șterge</span>
                  </button>

                  <button
                    type="button"
                    className={styles.keyBtn}
                    onClick={() => adaugaCifra("0")}
                    aria-label="Cifra 0"
                  >
                    <span className={styles.keyDigit}>0</span>
                    <span className={styles.keySub}>+</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.keyBtn} ${styles.keyActionBack}`}
                    onClick={stergeUltimaCifra}
                    disabled={cifre.length === 0}
                    aria-label="Șterge ultima cifră"
                  >
                    <span className={styles.keyBackSymbol} aria-hidden="true">
                      ⌫
                    </span>
                  </button>
                </div>

                <div className={styles.homeIndicator} aria-hidden="true" />
              </div>
            </div>
          </div>

          <div className={styles.phoneShadow} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
