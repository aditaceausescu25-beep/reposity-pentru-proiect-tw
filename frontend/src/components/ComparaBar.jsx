import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  estimeazaSpecificatii3D,
  obtinePretAfisat,
  urlProdus,
} from "../constants.js";
import {
  IconCart,
  IconClose,
  IconCompare,
  IconLeaf,
  IconMapPin,
  IconPackage,
} from "./Icons.jsx";
import CompareScene3D from "./CompareScene3D.jsx";
import styles from "./ComparaBar.module.css";

export default function ComparaBar({
  compara,
  onScoate,
  onGoleste,
  onAdaugaInCos,
}) {
  const [deschis, setDeschis] = useState(false);

  const areProduse = Boolean(compara && compara.length > 0);
  const modalDeschis = deschis && Boolean(compara && compara.length >= 2);

  useEffect(() => {
    if (!modalDeschis) return;
    function handleKey(e) {
      if (e.key === "Escape") setDeschis(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [modalDeschis]);

  function handleScoateProdus(id) {
    if (!compara || compara.length <= 2) {
      setDeschis(false);
    }
    onScoate(id);
  }

  return (
    <>
      <AnimatePresence>
        {areProduse && (
          <motion.div
            className={styles.dock}
            role="region"
            aria-label="Compară produse"
            initial={{ opacity: 0, y: 36, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 36, x: "-50%" }}
            transition={SPRING_SNAPPY}
          >
            <div className={styles.dockItems}>
              <span className={styles.dockTitle}>
                <IconCompare size={15} />
                <span>Compară ({compara.length}/3)</span>
              </span>
              <AnimatePresence initial={false}>
                {compara.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    className={styles.chip}
                    initial={{ opacity: 0, scale: 0.78 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.78 }}
                    transition={SPRING_SNAPPY}
                  >
                    {item.imagine && (
                      <img src={item.imagine} alt={item.titlu} className={styles.chipImg} />
                    )}
                    <span className={styles.chipName}>{item.titlu}</span>
                    <button
                      type="button"
                      className={styles.chipRemove}
                      onClick={() => handleScoateProdus(item.id)}
                      aria-label={`Scoate ${item.titlu} din comparație`}
                    >
                      <IconClose size={13} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div className={styles.dockActions}>
              <button
                type="button"
                className="btn"
                disabled={compara.length < 2}
                onClick={() => setDeschis(true)}
              >
                {compara.length < 2
                  ? "Mai alege 1 produs"
                  : `Compară acum (${compara.length})`}
              </button>
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => {
                  setDeschis(false);
                  onGoleste();
                }}
              >
                Golește
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {areProduse && modalDeschis && (
          <motion.div
            className={styles.backdrop}
            onClick={() => setDeschis(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Tabel comparativ produse"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.div
              className={styles.modal}
              data-lenis-prevent
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.28, ease: EASE_EXPO }}
            >
              <div className={styles.modalHeader}>
                <div>
                  <h2>Comparație 3D side-by-side</h2>
                  <p className={styles.modalSub}>
                    Rotește sincronizat cele {compara.length} modele 3D și compară specificațiile dedesubt
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.closeBtn}
                  onClick={() => setDeschis(false)}
                  aria-label="Închide comparația"
                >
                  <IconClose size={16} />
                </button>
              </div>

              <CompareScene3D produse={compara} />

              <div
                className={styles.compareGrid}
                style={{ "--cols": Math.min(compara.length, 3) }}
              >
                {compara.map((item) => {
                  const eco = calculeazaImpactEco(item);
                  const specs = estimeazaSpecificatii3D(item);
                  const etichetaKey = (item.eticheta ?? "Vanzare").toLowerCase();
                  const etichetaText =
                    ETICHETE_LABEL[item.eticheta] ?? item.eticheta;

                  return (
                    <article key={item.id} className={styles.compareCard}>
                      <div className={styles.cardTop}>
                        {item.imagine && (
                          <img
                            src={item.imagine}
                            alt={item.titlu}
                            className={styles.modalImg}
                          />
                        )}
                        <div className={styles.cardBadges}>
                          <span className={`badge badge-${etichetaKey}`}>
                            {etichetaText}
                          </span>
                          <span
                            className={
                              item.gata
                                ? `${styles.statusPill} ${styles.statusOff}`
                                : styles.statusPill
                            }
                          >
                            {item.gata ? "Indisponibil" : "Disponibil"}
                          </span>
                        </div>
                        <Link
                          to={urlProdus(item)}
                          className={styles.colTitle}
                          onClick={() => setDeschis(false)}
                        >
                          {item.titlu}
                        </Link>
                      </div>

                      <div className={styles.priceRow}>
                        <strong className={styles.strongCell}>
                          {obtinePretAfisat(item)}
                        </strong>
                        <span className={styles.ecoCell}>
                          <IconLeaf size={14} />
                          <span>−{eco.co2Kg} kg CO₂</span>
                        </span>
                      </div>

                      <p className={styles.descCell}>
                        {item.descriere ?? "Fără descriere suplimentară."}
                      </p>

                      <dl className={styles.specList}>
                        <div className={styles.specRow}>
                          <dt>Greutate</dt>
                          <dd>{specs.greutate}</dd>
                        </div>
                        <div className={styles.specRow}>
                          <dt>Material</dt>
                          <dd>{specs.material}</dd>
                        </div>
                        <div className={styles.specRow}>
                          <dt>Dimensiuni</dt>
                          <dd>{specs.dimensiuni}</dd>
                        </div>
                        <div className={styles.specRow}>
                          <dt>Stare</dt>
                          <dd>{specs.stare}</dd>
                        </div>
                        <div className={styles.specRow}>
                          <dt>Locație</dt>
                          <dd className={styles.inlineCell}>
                            <IconMapPin size={13} />
                            <span>{item.zona ?? "Nespecificat"}</span>
                          </dd>
                        </div>
                        <div className={styles.specRow}>
                          <dt>Categorie eco</dt>
                          <dd className={styles.inlineCell}>
                            <IconPackage size={13} />
                            <span>{eco.categorie}</span>
                          </dd>
                        </div>
                      </dl>

                      <div className={styles.cellActions}>
                        {!item.gata && (
                          <button
                            type="button"
                            className={`btn ${styles.modalCartBtn}`}
                            onClick={() => onAdaugaInCos(item)}
                          >
                            <IconCart size={14} />
                            <span>Adaugă în coș</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() => handleScoateProdus(item.id)}
                        >
                          Elimină
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
