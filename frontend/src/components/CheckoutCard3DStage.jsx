import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { EASE_EXPO } from "../constants.js";
import { IconLeaf, IconShield, IconSparkles } from "./Icons.jsx";
import styles from "./CheckoutCard3DStage.module.css";

const PARTICULE = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  angle: `${i * 20}deg`,
  dist: `${96 + (i % 3) * 28}px`,
  delay: `${(i % 6) * 32}ms`,
  tip: i % 3 === 0 ? "terracotta" : i % 3 === 1 ? "sage" : "amber",
}));

function obtineBrand(numarCard) {
  const cifre = String(numarCard ?? "").replace(/\D/g, "");
  if (cifre.startsWith("4")) return "VISA";
  if (cifre.startsWith("5")) return "MASTERCARD";
  return "TÂRG PAY";
}

function obtineUltimelePatru(numarCard) {
  const cifre = String(numarCard ?? "").replace(/\D/g, "");
  if (cifre.length >= 4) return cifre.slice(-4);
  return cifre.padEnd(4, "•");
}

export default function CheckoutCard3DStage({
  faza = "procesare",
  necesitaCard = true,
  titular = "",
  numarCard = "",
  expirare = "",
  comanda = null,
}) {
  const cardSceneRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const [arataFata, setArataFata] = useState(false);
  const [intorsManual, setIntorsManual] = useState(false);

  const esteProcesare = faza === "procesare";
  const esteAprobat = faza === "aprobat";

  const brand = obtineBrand(numarCard);
  const ultimele4 = obtineUltimelePatru(numarCard);
  const numeTitular =
    titular.trim() ||
    comanda?.nume?.trim() ||
    (necesitaCard ? "TITULAR CARD" : "MEMBRU TÂRG LOCAL");
  const co2Afisat = comanda?.co2Economisit ?? 0;
  const totalNumeric = comanda?.total ?? 0;
  const totalAfisat =
    necesitaCard || totalNumeric > 1
      ? `${totalNumeric} RON`
      : totalNumeric > 0
        ? `${totalNumeric} RON`
        : "Gratuit / Schimb";
  const dataAfisata = comanda?.data || "";
  const numarComanda = comanda?.numar ?? "••••••";

  function handlePointerMove(e) {
    if (
      !esteAprobat ||
      prefersReduced ||
      e.pointerType !== "mouse" ||
      !cardSceneRef.current
    ) {
      return;
    }
    const rect = cardSceneRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 20;
    const ry = (px - 0.5) * 24;

    const el = cardSceneRef.current;
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--sheen-o", "1");
  }

  function handlePointerLeave() {
    if (!cardSceneRef.current) return;
    const el = cardSceneRef.current;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");
    el.style.setProperty("--sheen-o", "0");
  }

  function handleToggleFlip() {
    setIntorsManual(true);
    setArataFata((prev) => !prev);
  }

  const targetRotateY = esteProcesare
    ? 0
    : prefersReduced
      ? arataFata
        ? 0
        : 180
      : arataFata
        ? 360
        : 540;

  const flipperTransition = prefersReduced
    ? { duration: 0.01 }
    : esteProcesare
      ? { duration: 0.45, ease: EASE_EXPO }
      : intorsManual
        ? { duration: 0.68, ease: EASE_EXPO }
        : { duration: 1.08, ease: EASE_EXPO };

  return (
    <div
      className={`${styles.stage} ${
        esteAprobat ? styles.stageApproved : styles.stageProcessing
      }`}
    >
      <div className={styles.studioGlow} aria-hidden="true" />

      <div className={styles.arena}>
        {esteAprobat && !prefersReduced && (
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
          ref={cardSceneRef}
          className={`${styles.cardScene} ${
            esteAprobat ? styles.cardInteractive : ""
          }`}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div className={styles.tiltLayer}>
            <motion.div
              className={styles.floatLayer}
              animate={
                esteProcesare && !prefersReduced
                  ? {
                      y: [0, -9, 0],
                      rotateX: [5, -3, 5],
                      rotateY: [-6, 6, -6],
                    }
                  : { y: 0, rotateX: 0, rotateY: 0 }
              }
              transition={
                esteProcesare && !prefersReduced
                  ? { duration: 2.6, repeat: Infinity, ease: "easeInOut" }
                  : { duration: prefersReduced ? 0.01 : 0.45, ease: EASE_EXPO }
              }
            >
              <motion.div
                className={styles.flipper}
                initial={
                  esteAprobat && !prefersReduced
                    ? { rotateY: 0, scale: 0.94 }
                    : false
                }
                animate={{
                  rotateY: targetRotateY,
                  scale:
                    esteAprobat && !prefersReduced && !intorsManual
                      ? [0.96, 1.08, 1]
                      : 1,
                }}
                transition={flipperTransition}
              >
                {/* FAȚA CARDULUI (Card Bancar 3D sau Eco Pass 3D) */}
                <div
                  className={`${styles.face} ${styles.faceFront} ${
                    necesitaCard ? styles.frontBank : styles.frontEco
                  }`}
                >
                  <div className={styles.metallicGrain} aria-hidden="true" />
                  <div className={styles.holoSheen} aria-hidden="true" />

                  {esteProcesare && !prefersReduced && (
                    <div className={styles.laserSweep} aria-hidden="true">
                      <span className={styles.laserTrail} />
                      <span className={styles.laserCore} />
                    </div>
                  )}

                  {necesitaCard ? (
                    <>
                      <div className={styles.frontTop}>
                        <div className={styles.chipStage}>
                          {esteProcesare && !prefersReduced && (
                            <span className={styles.chipPulses} aria-hidden="true">
                              <span className={styles.chipWave} />
                              <span className={`${styles.chipWave} ${styles.chipWave2}`} />
                            </span>
                          )}
                          <div className={styles.emvChip}>
                            <span className={styles.chipH} />
                            <span className={styles.chipV} />
                          </div>
                        </div>
                        <span className={styles.brandBadge}>{brand}</span>
                      </div>

                      <div className={styles.maskedNumber}>
                        <span className={styles.maskDots}>••••</span>
                        <span className={styles.maskDots}>••••</span>
                        <span className={styles.maskDots}>••••</span>
                        <span className={styles.lastFour}>{ultimele4}</span>
                      </div>

                      <div className={styles.frontBottom}>
                        <div className={styles.frontMeta}>
                          <span className={styles.frontLabel}>Titular</span>
                          <strong className={styles.frontValue}>
                            {numeTitular.toUpperCase()}
                          </strong>
                        </div>
                        <div className={styles.frontMetaRight}>
                          <span className={styles.frontLabel}>Expiră</span>
                          <strong className={styles.frontValue}>
                            {expirare.trim() || "LL/AA"}
                          </strong>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={styles.frontTop}>
                        <div className={styles.chipStage}>
                          {esteProcesare && !prefersReduced && (
                            <span className={styles.chipPulses} aria-hidden="true">
                              <span className={`${styles.chipWave} ${styles.chipWaveEco}`} />
                              <span
                                className={`${styles.chipWave} ${styles.chipWaveEco} ${styles.chipWave2}`}
                              />
                            </span>
                          )}
                          <div className={styles.ecoChip}>
                            <IconLeaf size={17} />
                          </div>
                        </div>
                        <span className={styles.ecoHeaderTag}>
                          TÂRG LOCAL • ECO PASS
                        </span>
                      </div>

                      <div className={styles.ecoCenter}>
                        <span className={styles.ecoImpactPill}>
                          <IconSparkles size={14} />
                          <span>−{co2Afisat} kg CO₂</span>
                        </span>
                        <span className={styles.ecoSubtag}>
                          Economie circulară locală
                        </span>
                      </div>

                      <div className={styles.frontBottom}>
                        <div className={styles.frontMeta}>
                          <span className={styles.frontLabel}>Beneficiar</span>
                          <strong className={styles.frontValue}>
                            {numeTitular.toUpperCase()}
                          </strong>
                        </div>
                        <div className={styles.frontMetaRight}>
                          <span className={styles.frontLabel}>Statut</span>
                          <strong className={styles.frontValue}>
                            Donație / Schimb
                          </strong>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* VERSO-UL DIGITAL PASS APROBAT */}
                <div className={`${styles.face} ${styles.faceBack}`}>
                  <div className={styles.metallicGrain} aria-hidden="true" />
                  <div className={styles.holoSheen} aria-hidden="true" />

                  <div className={styles.passHeader}>
                    <div className={styles.passTitleGroup}>
                      <span className={styles.passCheckBadge} aria-hidden="true">
                        <svg viewBox="0 0 32 32" className={styles.passCheckSvg}>
                          <circle
                            cx="16"
                            cy="16"
                            r="13"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            className={
                              esteAprobat ? styles.passCheckCircle : ""
                            }
                          />
                          <path
                            d="M10 16.5 L14.2 20.8 L22.5 11.8"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className={
                              esteAprobat ? styles.passCheckPath : ""
                            }
                          />
                        </svg>
                      </span>
                      <div>
                        <span className={styles.passStatusLabel}>
                          {necesitaCard
                            ? "PLATĂ APROBATĂ"
                            : "COMANDĂ CONFIRMATĂ"}
                        </span>
                        <strong className={styles.passOrderNo}>
                          #{numarComanda}
                        </strong>
                      </div>
                    </div>

                    <span className={styles.verifiedChip}>
                      <IconShield size={13} />
                      <span>VERIFICAT</span>
                    </span>
                  </div>

                  <div className={styles.holoBand} aria-hidden="true">
                    <span>
                      TÂRG LOCAL • PASS DIGITAL AUTENTIC • VERIFICARE 3D
                    </span>
                  </div>

                  <div className={styles.passDetails}>
                    <div className={styles.passCell}>
                      <span className={styles.passCellLabel}>Total</span>
                      <strong className={styles.passCellValue}>
                        {totalAfisat}
                      </strong>
                    </div>
                    <div className={styles.passCell}>
                      <span className={styles.passCellLabel}>Impact eco</span>
                      <strong className={styles.passCellEco}>
                        <IconLeaf size={13} />
                        <span>−{co2Afisat} kg CO₂ economisiți</span>
                      </strong>
                    </div>
                    <div className={styles.passCell}>
                      <span className={styles.passCellLabel}>Data</span>
                      <strong className={styles.passCellValue}>
                        {dataAfisata || "Astăzi"}
                      </strong>
                    </div>
                    <div className={styles.passCell}>
                      <span className={styles.passCellLabel}>Titular</span>
                      <strong className={styles.passCellValue}>
                        {numeTitular}
                      </strong>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </div>

        {/* Piedestal 3D cu inele orbitale */}
        <div className={styles.pedestal} aria-hidden="true">
          <div className={styles.pedestalShadow} />
          <div className={styles.orbitOuter} />
          <div className={styles.orbitInner} />
        </div>
      </div>

      {/* Status live sau controale suvenir 3D */}
      {esteProcesare ? (
        <div className={styles.statusFooter} role="status" aria-live="polite">
          <div className={styles.statusPill}>
            <span className={styles.scanDot} aria-hidden="true" />
            <span>
              {necesitaCard
                ? "Se autorizează tranzacția 3D..."
                : "Se validează Eco-Pass-ul comunității..."}
            </span>
          </div>
          <p className={styles.statusHint}>
            {necesitaCard
              ? "Verificare criptată EMV • Te rugăm să aștepți un moment"
              : "Pregătim certificatul digital și rezervarea produselor"}
          </p>
        </div>
      ) : (
        <div className={styles.souvenirFooter}>
          <button
            type="button"
            className={styles.flipBtn}
            onClick={handleToggleFlip}
            aria-pressed={arataFata}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            <span>Întoarce cardul 3D</span>
          </button>
          <span className={styles.souvenirHint}>
            {arataFata
              ? "Vezi verso-ul cu pass-ul digital aprobat"
              : "Înclină cardul cu cursorul pentru efectul holographic"}
          </span>
        </div>
      )}
    </div>
  );
}
