import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { EASE_EXPO } from "../constants.js";
import { IconLeaf, IconShield, IconSparkles } from "./Icons.jsx";
import styles from "./DirectCard3DPayment.module.css";

const PARTICULE = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  angle: `${i * 22.5}deg`,
  dist: `${104 + (i % 3) * 28}px`,
  delay: `${(i % 5) * 34}ms`,
  tip: i % 3 === 0 ? "sage" : i % 3 === 1 ? "terracotta" : "amber",
}));

function formateazaCard(valoare) {
  const cifre = String(valoare ?? "").replace(/\D/g, "").slice(0, 16);
  return cifre.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function formateazaExpirare(valoare) {
  const cifre = String(valoare ?? "").replace(/\D/g, "").slice(0, 4);
  return cifre.length > 2 ? `${cifre.slice(0, 2)}/${cifre.slice(2)}` : cifre;
}

function detecteazaBrand(numarCard) {
  const cifre = String(numarCard ?? "").replace(/\D/g, "");
  if (cifre.startsWith("4")) return "VISA";
  if (cifre.startsWith("5")) return "MASTERCARD";
  return "TÂRG PAY";
}

export default function DirectCard3DPayment({
  necesitaCard = true,
  totalPret = 0,
  totalCo2 = 0,
  titular = "",
  onChangeTitular,
  numarCard = "",
  onChangeNumarCard,
  expirare = "",
  onChangeExpirare,
  cvv = "",
  onChangeCvv,
  onPlateste,
  eroare = "",
  starePlata = "editare",
  comanda = null,
}) {
  const [peVerso, setPeVerso] = useState(false);
  const sceneRef = useRef(null);
  const cvvInputRef = useRef(null);
  const expInputRef = useRef(null);
  const focusTimerRef = useRef(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, []);

  const esteEditare = starePlata === "editare";
  const esteProcesare = starePlata === "procesare";
  const esteSucces = starePlata === "succes";
  const afiseazaVerso = esteEditare && necesitaCard && peVerso;

  const brand = detecteazaBrand(numarCard);
  const totalAfisat = comanda ? comanda.total : totalPret;
  const co2Afisat = comanda ? comanda.co2Economisit : totalCo2;

  const cifreCard = String(numarCard).replace(/\D/g, "");
  const cardComplet = cifreCard.length === 16;
  const titularComplet = Boolean(titular.trim());
  const expirareCompleta = /^\d{2}\/\d{2}$/.test(expirare.trim());
  const cvvComplet = /^\d{3}$/.test(cvv.trim());
  const eroareCvv = Boolean(eroare && /cvv/i.test(eroare));

  function handlePointerMove(e) {
    if (
      esteProcesare ||
      prefersReduced ||
      e.pointerType !== "mouse" ||
      !sceneRef.current
    ) {
      return;
    }
    const rect = sceneRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const maxAngle = esteEditare ? 9 : 16;
    const rx = (0.5 - py) * maxAngle;
    const ry = (px - 0.5) * (maxAngle + 4);

    const el = sceneRef.current;
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--sheen-o", "1");
  }

  function handlePointerLeave() {
    if (!sceneRef.current) return;
    const el = sceneRef.current;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");
    el.style.setProperty("--sheen-o", "0");
  }

  function comutaPeVerso(catreVerso) {
    if (!esteEditare || !necesitaCard) return;
    setPeVerso(catreVerso);
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => {
      focusTimerRef.current = null;
      if (catreVerso && cvvInputRef.current) {
        cvvInputRef.current.focus();
      } else if (!catreVerso && expInputRef.current) {
        expInputRef.current.focus();
      }
    }, prefersReduced ? 20 : 280);
  }

  function handleKeyDownExpirare(e) {
    if (e.key === "Tab" && !e.shiftKey && esteEditare && necesitaCard) {
      e.preventDefault();
      comutaPeVerso(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      declanseazaPlata();
    }
  }

  function handleKeyDownCvv(e) {
    if (e.key === "Tab" && e.shiftKey && esteEditare && necesitaCard) {
      e.preventDefault();
      comutaPeVerso(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      declanseazaPlata();
    }
  }

  function handleKeyDownEnter(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      declanseazaPlata();
    }
  }

  function declanseazaPlata() {
    if (!esteEditare || !onPlateste) return;
    onPlateste();
  }

  // Coregrafie 3D exactă:
  // editare -> flip 0 / 180
  // procesare -> rotație continuă 360° (câteva secunde)
  // succes -> oprire lină în poziție frontală (360° === 0° fără recul)
  const cardAnimate = esteProcesare
    ? prefersReduced
      ? { rotateY: 0, scale: 1 }
      : { rotateY: [0, 360], scale: 1.03 }
    : esteSucces
      ? { rotateY: prefersReduced ? 0 : 360, scale: 1 }
      : { rotateY: afiseazaVerso ? 180 : 0, scale: 1 };

  const cardTransition = esteProcesare
    ? prefersReduced
      ? { duration: 0.01 }
      : {
          rotateY: { duration: 0.72, repeat: Infinity, ease: "linear" },
          scale: { duration: 0.35, ease: EASE_EXPO },
        }
    : esteSucces
      ? prefersReduced
        ? { duration: 0.01 }
        : {
            rotateY: { duration: 0.85, ease: EASE_EXPO },
            scale: { duration: 0.45, ease: EASE_EXPO },
          }
      : prefersReduced
        ? { duration: 0.01 }
        : { duration: 0.65, ease: EASE_EXPO };

  return (
    <div
      className={`${styles.stage} ${
        esteProcesare
          ? styles.stageProcessing
          : esteSucces
            ? styles.stageSuccess
            : styles.stageEdit
      }`}
    >
      {esteEditare && (
        <div className={styles.stageHeader}>
          <span className={styles.eyebrow}>
            Pasul 3 din 3 • {necesitaCard ? "Plată direct pe card 3D" : "Confirmare Eco Pass 3D"}
          </span>
          <h2>
            {necesitaCard
              ? "Completează datele direct pe card"
              : "Confirmă comanda ta circulară"}
          </h2>
          <p className={styles.subtitle}>
            {necesitaCard
              ? "Apasă pe câmpurile de pe card, apoi întoarce-l pentru a introduce codul CVV."
              : "Produsele din coș sunt donații sau schimburi — nu este necesar niciun card bancar."}
          </p>
        </div>
      )}

      {/* Arena 3D cu cardul mare în centru */}
      <div className={styles.arena}>
        <div className={styles.haloGlow} aria-hidden="true" />

        {esteSucces && !prefersReduced && (
          <div className={styles.particleBurst} aria-hidden="true">
            {PARTICULE.map((p) => (
              <span
                key={p.id}
                className={`${styles.particle} ${styles[`particle_${p.tip}`]}`}
                style={{
                  "--angle": p.angle,
                  "--dist": p.dist,
                  "--delay": p.delay,
                }}
              />
            ))}
          </div>
        )}

        <div
          ref={sceneRef}
          className={styles.cardScene}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div className={styles.tiltShell}>
            <motion.div
              className={styles.cardInner}
              animate={cardAnimate}
              transition={cardTransition}
            >
              {/* FAȚA CARDULUI */}
              <div
                className={`${styles.face} ${styles.front} ${
                  necesitaCard ? styles.frontBank : styles.frontEco
                } ${esteSucces ? styles.faceSuccess : ""} ${
                  afiseazaVerso ? styles.faceInactive : ""
                }`}
              >
                <div className={styles.metallicGrain} aria-hidden="true" />
                <div className={styles.glowBlob} aria-hidden="true" />
                <div className={styles.holoSheen} aria-hidden="true" />

                {necesitaCard ? (
                  <>
                    <div className={styles.topRow}>
                      <div className={styles.chipGroup}>
                        <div className={styles.chip} aria-hidden="true">
                          <span className={styles.chipLineH} />
                          <span className={styles.chipLineV} />
                        </div>
                        <svg
                          className={styles.contactless}
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="M8.5 9.5a4 4 0 0 1 0 5" />
                          <path d="M12 7a7.5 7.5 0 0 1 0 10" />
                          <path d="M15.5 4.5a11 11 0 0 1 0 15" />
                        </svg>
                      </div>

                      <div className={styles.topRightMeta}>
                        <span className={styles.amountPill}>
                          {totalAfisat} RON
                        </span>
                        <span className={styles.brand}>{brand}</span>
                      </div>
                    </div>

                    {/* Input integrat direct pe card: NUMĂR CARD */}
                    <div className={styles.numberFieldWrap}>
                      <label className={styles.cardFieldLabel} htmlFor="card3d-numar">
                        Număr card
                      </label>
                      <input
                        id="card3d-numar"
                        type="text"
                        inputMode="numeric"
                        autoComplete="cc-number"
                        className={styles.cardNumberInput}
                        value={numarCard}
                        onChange={(e) =>
                          onChangeNumarCard(formateazaCard(e.target.value))
                        }
                        onKeyDown={handleKeyDownEnter}
                        placeholder="1234 5678 9012 3456"
                        disabled={!esteEditare}
                        tabIndex={afiseazaVerso || !esteEditare ? -1 : 0}
                        aria-label="Număr card (16 cifre)"
                      />
                    </div>

                    {/* Input-uri integrate direct pe card: TITULAR & EXPIRARE */}
                    <div className={styles.bottomRow}>
                      <div className={styles.holderWrap}>
                        <label className={styles.cardFieldLabel} htmlFor="card3d-titular">
                          Titular card
                        </label>
                        <input
                          id="card3d-titular"
                          type="text"
                          autoComplete="cc-name"
                          className={styles.cardHolderInput}
                          value={titular}
                          onChange={(e) => onChangeTitular(e.target.value)}
                          onKeyDown={handleKeyDownEnter}
                          placeholder="ANDREI POPESCU"
                          disabled={!esteEditare}
                          tabIndex={afiseazaVerso || !esteEditare ? -1 : 0}
                          aria-label="Titular card"
                        />
                      </div>

                      <div className={styles.expiryWrap}>
                        <label className={styles.cardFieldLabelRight} htmlFor="card3d-expirare">
                          Expiră
                        </label>
                        <input
                          ref={expInputRef}
                          id="card3d-expirare"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-exp"
                          maxLength={5}
                          className={styles.cardExpiryInput}
                          value={expirare}
                          onChange={(e) =>
                            onChangeExpirare(formateazaExpirare(e.target.value))
                          }
                          onKeyDown={handleKeyDownExpirare}
                          placeholder="09/28"
                          disabled={!esteEditare}
                          tabIndex={afiseazaVerso || !esteEditare ? -1 : 0}
                          aria-label="Data expirării LL/AA"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className={styles.topRow}>
                      <div className={styles.ecoChip} aria-hidden="true">
                        <IconLeaf size={18} />
                      </div>
                      <span className={styles.ecoTag}>TÂRG LOCAL • ECO PASS</span>
                    </div>

                    <div className={styles.ecoBody}>
                      <strong className={styles.ecoPrice}>
                        {totalAfisat > 0 ? `${totalAfisat} RON` : "0 RON / Schimb"}
                      </strong>
                      <span className={styles.ecoImpactPill}>
                        <IconSparkles size={14} />
                        <span>−{co2Afisat} kg CO₂ economisiți</span>
                      </span>
                    </div>

                    <div className={styles.ecoFooter}>
                      <div>
                        <span className={styles.cardFieldLabel}>Beneficiar</span>
                        <strong className={styles.ecoValue}>
                          {(titular.trim() || comanda?.nume || "MEMBRU COMUNITATE").toUpperCase()}
                        </strong>
                      </div>
                      <div className={styles.ecoRight}>
                        <span className={styles.cardFieldLabelRight}>Regim</span>
                        <strong className={styles.ecoValue}>Donație / Schimb</strong>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* VERSO CARD (CVV direct pe banda albă sau verso Eco Pass) */}
              <div
                className={`${styles.face} ${styles.back} ${
                  necesitaCard ? styles.backBank : styles.backEco
                } ${!afiseazaVerso ? styles.faceInactive : ""}`}
              >
                <div className={styles.metallicGrain} aria-hidden="true" />
                <div className={styles.holoSheen} aria-hidden="true" />

                {necesitaCard ? (
                  <>
                    <div className={styles.magStripe} aria-hidden="true" />

                    <div className={styles.cvvSection}>
                      <div className={styles.cvvHeaderRow}>
                        <label className={styles.cvvLabel} htmlFor="card3d-cvv">
                          Cod de securitate (CVV / CVC)
                        </label>
                        <span className={styles.cvvHint}>3 cifre</span>
                      </div>

                      <div className={styles.signatureStrip}>
                        <span className={styles.signatureLines} aria-hidden="true">
                          SEMNĂTURĂ AUTORIZATĂ
                        </span>
                        <input
                          ref={cvvInputRef}
                          id="card3d-cvv"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          maxLength={3}
                          className={styles.cvvInput}
                          value={cvv}
                          onChange={(e) =>
                            onChangeCvv(e.target.value.replace(/\D/g, "").slice(0, 3))
                          }
                          onKeyDown={handleKeyDownCvv}
                          placeholder="123"
                          disabled={!esteEditare}
                          tabIndex={!afiseazaVerso || !esteEditare ? -1 : 0}
                          aria-label="Cod CVV (3 cifre)"
                        />
                      </div>
                    </div>

                    <div className={styles.backFooter}>
                      <span className={styles.holoSeal} aria-hidden="true" />
                      <p className={styles.backNote}>
                        Tranzacție protejată 3D • Târg Local Comunitate
                      </p>
                    </div>
                  </>
                ) : (
                  <div className={styles.ecoBackCenter}>
                    <span className={styles.ecoBackSeal} aria-hidden="true">
                      <IconLeaf size={26} />
                    </span>
                    <strong>TÂRG LOCAL • ECO PASS</strong>
                    <p>Comunitate circulară • −{co2Afisat} kg CO₂</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </div>

        {/* Piedestal 3D cu inel orbital */}
        <div className={styles.pedestal} aria-hidden="true">
          <div className={styles.pedestalShadow} />
          <div className={styles.orbitRing} />
        </div>
      </div>

      {/* Controale în starea EDITARE */}
      {esteEditare && (
        <div className={styles.editControls}>
          {necesitaCard && (
            <div className={styles.cardBar}>
              <button
                type="button"
                className={`${styles.flipBtn} ${
                  eroareCvv && !afiseazaVerso ? styles.flipBtnAlert : ""
                }`}
                onClick={() => comutaPeVerso(!afiseazaVerso)}
              >
                {afiseazaVerso ? "← Înapoi pe față" : "Întoarce pentru CVV ↻"}
              </button>

              <div className={styles.fieldDots} aria-label="Progres completare card">
                <span className={`${styles.dotPill} ${cardComplet ? styles.dotPillOk : ""}`}>
                  Card
                </span>
                <span className={`${styles.dotPill} ${titularComplet ? styles.dotPillOk : ""}`}>
                  Titular
                </span>
                <span className={`${styles.dotPill} ${expirareCompleta ? styles.dotPillOk : ""}`}>
                  Expirare
                </span>
                <span className={`${styles.dotPill} ${cvvComplet ? styles.dotPillOk : ""}`}>
                  CVV
                </span>
              </div>
            </div>
          )}

          {eroare && (
            <p className={`error ${styles.errorBanner}`} role="alert">
              {eroare}
            </p>
          )}

          <button
            type="button"
            className={`btn ${styles.payBtn}`}
            onClick={declanseazaPlata}
          >
            <IconShield size={16} />
            <span>
              {necesitaCard
                ? `Plătește ${totalPret} RON`
                : "Confirmă comanda"}
            </span>
          </button>
        </div>
      )}

      {/* Feedback în starea PROCESARE (cardul se învârte continuu) */}
      {esteProcesare && (
        <motion.div
          className={styles.processingBox}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReduced ? 0.01 : 0.3, ease: EASE_EXPO }}
        >
          <span className={styles.processingPill}>
            <span className={styles.processingDot} aria-hidden="true" />
            <span>
              {necesitaCard
                ? "Se procesează plata..."
                : "Se confirmă comanda Eco Pass..."}
            </span>
          </span>
          <p className={styles.processingSub}>
            {necesitaCard
              ? "Verificăm datele cardului și rezervăm produsele tale în siguranță."
              : "Înregistrăm comanda și calculăm impactul tău ecologic."}
          </p>
        </motion.div>
      )}

      {/* Mesaj final în starea SUCCES (cardul s-a oprit din învârtit) */}
      {esteSucces && (
        <motion.div
          className={styles.successBox}
          role="status"
          aria-live="polite"
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: prefersReduced ? 0.01 : 0.45, ease: EASE_EXPO }}
        >
          <div className={styles.successCheckWrap} aria-hidden="true">
            <svg viewBox="0 0 44 44" className={styles.successCheckSvg}>
              <circle
                cx="22"
                cy="22"
                r="19"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                className={styles.checkCircle}
              />
              <path
                d="M13.5 22.5 L19.5 28.5 L31 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={styles.checkPath}
              />
            </svg>
          </div>

          <h2 className={styles.successTitle}>
            {necesitaCard
              ? "Plata a fost realizată cu succes!"
              : "Comanda a fost confirmată cu succes!"}
          </h2>

          <div className={styles.successPills}>
            {comanda?.numar && (
              <span className={styles.successMetaPill}>
                Comandă #{comanda.numar}
              </span>
            )}
            <span className={styles.successMetaPill}>
              {necesitaCard
                ? `Total achitat: ${totalAfisat} RON`
                : `Total: ${totalAfisat > 0 ? `${totalAfisat} RON` : "Gratuit / Schimb"}`}
            </span>
            <span className={styles.successEcoPill}>
              <IconLeaf size={14} />
              <span>−{co2Afisat} kg CO₂ economisiți</span>
            </span>
          </div>
        </motion.div>
      )}
    </div>
  );
}
