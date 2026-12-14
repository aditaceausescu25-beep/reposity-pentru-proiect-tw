import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  formatTimpRamas,
  obtineGalerie,
  urlProdus,
} from "../constants.js";
import {
  IconArrowRight,
  IconCart,
  IconCheck,
  IconClock,
  IconClose,
  IconCompare,
  IconHeart,
  IconLeaf,
  IconMapPin,
} from "./Icons.jsx";
import styles from "./QuickViewDrawer.module.css";

export default function QuickViewDrawer({
  produs,
  onInchide,
  onAdaugaInCos,
  isFavorite,
  onToggleFavorite,
  inCompara,
  onToggleCompara,
  acum,
}) {
  const closeBtnRef = useRef(null);
  const adaugatTimerRef = useRef(null);
  const [selectieFoto, setSelectieFoto] = useState({ prodId: null, idx: 0 });
  const [adaugatProdId, setAdaugatProdId] = useState(null);

  useEffect(() => {
    return () => {
      if (adaugatTimerRef.current) {
        clearTimeout(adaugatTimerRef.current);
        adaugatTimerRef.current = null;
      }
    };
  }, [produs?.id]);

  useEffect(() => {
    if (!produs) return;
    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 40);
    function handleEsc(e) {
      if (e.key === "Escape") onInchide();
    }
    window.addEventListener("keydown", handleEsc);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [produs, onInchide]);

  const galerie = produs ? obtineGalerie(produs) : [];
  const fotoIndex =
    produs && selectieFoto.prodId === produs.id ? selectieFoto.idx : 0;
  const indexSigur = fotoIndex < galerie.length ? fotoIndex : 0;
  const fotoCurenta = galerie[indexSigur];
  const eco = produs ? calculeazaImpactEco(produs) : null;
  const timpRezervare = produs
    ? formatTimpRamas(produs.rezervare?.expiraLa, acum)
    : "";
  const esteRezervat = Boolean(timpRezervare) && !produs?.gata;

  const adaugat = Boolean(produs && adaugatProdId === produs.id);

  function handleAdauga() {
    if (!produs || produs.gata) return;
    const currentId = produs.id;
    onAdaugaInCos(produs);
    setAdaugatProdId(currentId);
    if (adaugatTimerRef.current) clearTimeout(adaugatTimerRef.current);
    adaugatTimerRef.current = setTimeout(() => {
      setAdaugatProdId((curr) => (curr === currentId ? null : curr));
      adaugatTimerRef.current = null;
    }, 1100);
  }

  return (
    <AnimatePresence>
      {produs && (
        <motion.div
          className={styles.backdrop}
          onClick={onInchide}
          role="dialog"
          aria-modal="true"
          aria-label={`Previzualizare rapidă: ${produs.titlu}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.aside
            className={styles.drawer}
            onClick={(e) => e.stopPropagation()}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.34, ease: EASE_EXPO }}
          >
            <div className={styles.header}>
              <span className={styles.eyebrow}>
                Previzualizare rapidă • #{produs.id}
              </span>
              <button
                ref={closeBtnRef}
                type="button"
                className={styles.closeBtn}
                onClick={onInchide}
                aria-label="Închide previzualizarea"
              >
                <IconClose size={16} />
              </button>
            </div>

            <div className={styles.body}>
              {fotoCurenta && (
                <div className={styles.mediaBox}>
                  <img
                    key={`${produs.id}-${indexSigur}`}
                    src={fotoCurenta.url}
                    alt={produs.titlu}
                    style={{
                      objectPosition: fotoCurenta.position,
                      transform: `scale(${fotoCurenta.scale})`,
                    }}
                    className={styles.heroImg}
                  />
                  <span
                    className={`badge badge-${(produs.eticheta ?? "vanzare").toLowerCase()} ${styles.badgePos}`}
                  >
                    {ETICHETE_LABEL[produs.eticheta] ?? produs.eticheta}
                  </span>
                </div>
              )}

              {galerie.length > 1 && (
                <div className={styles.thumbRow}>
                  {galerie.map((foto, idx) => (
                    <button
                      key={`${foto.url}-${idx}`}
                      type="button"
                      className={
                        idx === indexSigur
                          ? `${styles.thumbBtn} ${styles.thumbActive}`
                          : styles.thumbBtn
                      }
                      onClick={() =>
                        setSelectieFoto({ prodId: produs.id, idx })
                      }
                      aria-pressed={idx === indexSigur}
                      aria-label={foto.label}
                    >
                      <img
                        src={foto.url}
                        alt={foto.label}
                        style={{
                          objectPosition: foto.position,
                          transform: `scale(${foto.scale})`,
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className={styles.titleRow}>
                <h2>{produs.titlu}</h2>
                <strong className={styles.price}>
                  {produs.pret ?? (produs.eticheta === "Donatie" ? "Gratuit" : "-")}
                </strong>
              </div>

              <div className={styles.metaPills}>
                <span className={styles.metaChip}>
                  <IconMapPin size={13} />
                  <span>{produs.zona ?? "Predare locală"}</span>
                </span>
                {eco && (
                  <span className={styles.ecoChip}>
                    <IconLeaf size={13} />
                    <span>−{eco.co2Kg} kg CO₂ • {eco.categorie}</span>
                  </span>
                )}
                {esteRezervat && (
                  <span className={styles.resChip}>
                    <IconClock size={13} />
                    <span>Rezervat ({timpRezervare})</span>
                  </span>
                )}
              </div>

              <p className={styles.desc}>
                {produs.descriere ?? "Produs disponibil în comunitatea Târg Local."}
              </p>

              {produs.motivVanzare && produs.motivVanzare !== "-" && (
                <div className={styles.quoteBox}>
                  <small>De ce își caută un nou proprietar</small>
                  <p>„{produs.motivVanzare}”</p>
                </div>
              )}
            </div>

            <div className={styles.footer}>
              <div className={styles.footerRow}>
                {!produs.gata && (
                  <motion.button
                    type="button"
                    className={
                      adaugat ? `btn ${styles.addBtn} ${styles.addBtnOk}` : `btn ${styles.addBtn}`
                    }
                    onClick={handleAdauga}
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                  >
                    {adaugat ? <IconCheck size={16} /> : <IconCart size={16} />}
                    <span>{adaugat ? "Adăugat în coș!" : "Adaugă în coș"}</span>
                  </motion.button>
                )}

                <button
                  type="button"
                  className={
                    isFavorite
                      ? `${styles.iconAction} ${styles.iconActionFav}`
                      : styles.iconAction
                  }
                  onClick={(e) => onToggleFavorite(produs.id, e)}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? "Scoate de la favorite" : "Salvează la favorite"}
                  title="Favorite"
                >
                  <IconHeart size={16} filled={isFavorite} />
                </button>

                {onToggleCompara && (
                  <button
                    type="button"
                    className={
                      inCompara
                        ? `${styles.iconAction} ${styles.iconActionActive}`
                        : styles.iconAction
                    }
                    onClick={() => onToggleCompara(produs)}
                    aria-pressed={inCompara}
                    aria-label="Compară produsul"
                    title="Compară"
                  >
                    <IconCompare size={16} />
                  </button>
                )}
              </div>

              <Link
                to={urlProdus(produs)}
                className={styles.fullLink}
                onClick={onInchide}
              >
                <span>Deschide pagina completă (oferte, rezervare 24h, comentarii)</span>
                <IconArrowRight size={15} />
              </Link>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
