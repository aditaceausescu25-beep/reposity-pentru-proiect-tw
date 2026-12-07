import { useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { EASE_EXPO } from "../constants.js";
import styles from "./CreditCard3D.module.css";

function formateazaAfisareNumar(numarCard) {
  const cifre = String(numarCard ?? "").replace(/\D/g, "").slice(0, 16);
  const grupuri = [];
  for (let i = 0; i < 4; i++) {
    const felie = cifre.slice(i * 4, i * 4 + 4);
    grupuri.push(felie.padEnd(4, "•"));
  }
  return grupuri;
}

export default function CreditCard3D({
  titular = "",
  numar = "",
  expirare = "",
  cvv = "",
  flipped = false,
}) {
  const sceneRef = useRef(null);
  const prefersReduced = useReducedMotion();

  const grupuri = formateazaAfisareNumar(numar);
  const cifreCurate = String(numar ?? "").replace(/\D/g, "");
  const brand = cifreCurate.startsWith("4")
    ? "VISA"
    : cifreCurate.startsWith("5")
      ? "MASTERCARD"
      : "TÂRG PAY";

  function handlePointerMove(e) {
    if (prefersReduced || e.pointerType !== "mouse" || !sceneRef.current) return;
    const rect = sceneRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 16;
    const ry = (px - 0.5) * 20;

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

  return (
    <div
      ref={sceneRef}
      className={styles.scene}
      aria-hidden="true"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className={styles.tiltShell}>
        <motion.div
          className={styles.cardInner}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={
            prefersReduced
              ? { duration: 0.01 }
              : { duration: 0.65, ease: EASE_EXPO }
          }
        >
          <div className={`${styles.face} ${styles.front}`}>
            <div className={styles.metallicGrain} />
            <div className={styles.glowBlob} />
            <div className={styles.holoSheen} />

            <div className={styles.topRow}>
              <div className={styles.chipGroup}>
                <div className={styles.chip}>
                  <span className={styles.chipLineH} />
                  <span className={styles.chipLineV} />
                </div>
                <svg
                  className={styles.contactless}
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                >
                  <path d="M8.5 9.5a4 4 0 0 1 0 5" />
                  <path d="M12 7a7.5 7.5 0 0 1 0 10" />
                  <path d="M15.5 4.5a11 11 0 0 1 0 15" />
                </svg>
              </div>
              <span className={styles.brand}>{brand}</span>
            </div>

            <div className={styles.numberRow}>
              {grupuri.map((g, idx) => (
                <span key={idx} className={styles.numGroup}>
                  {g}
                </span>
              ))}
            </div>

            <div className={styles.bottomRow}>
              <div className={styles.metaCol}>
                <span className={styles.metaLabel}>Titular</span>
                <strong className={styles.metaValue}>
                  {titular.trim() ? titular.trim().toUpperCase() : "NUME PRENUME"}
                </strong>
              </div>
              <div className={styles.metaColRight}>
                <span className={styles.metaLabel}>Expiră</span>
                <strong className={styles.metaValue}>
                  {expirare.trim() || "LL/AA"}
                </strong>
              </div>
            </div>
          </div>

          <div className={`${styles.face} ${styles.back}`}>
            <div className={styles.holoSheen} />
            <div className={styles.magStripe} />
            <div className={styles.cvvSection}>
              <span className={styles.cvvLabel}>CVV / CVC</span>
              <div className={styles.cvvStrip}>
                <span>{cvv.trim() ? "•".repeat(cvv.length) : "•••"}</span>
                {cvv.trim() && (
                  <strong className={styles.cvvLive}>{cvv}</strong>
                )}
              </div>
            </div>
            <div className={styles.backFooter}>
              <span className={styles.holoSeal} />
              <p className={styles.backNote}>
                Plată protejată • Târg Local Comunitate
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
