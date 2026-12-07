import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  formatTimpRamas,
} from "../constants.js";
import {
  IconCart,
  IconCheck,
  IconClock,
  IconCompare,
  IconEye,
  IconHeart,
  IconLeaf,
  IconMapPin,
  IconTrash,
} from "./Icons.jsx";
import styles from "./ProdusCard.module.css";

const HEART_PARTICLES = [
  { id: 0, dx: 0, dy: -26, size: 6, tone: "danger" },
  { id: 1, dx: 23, dy: -13, size: 5, tone: "accent" },
  { id: 2, dx: 23, dy: 13, size: 6, tone: "amber" },
  { id: 3, dx: 0, dy: 26, size: 5, tone: "danger" },
  { id: 4, dx: -23, dy: 13, size: 6, tone: "accent" },
  { id: 5, dx: -23, dy: -13, size: 5, tone: "amber" },
];

export default function ProdusCard({
  index = 0,
  produs,
  onToggle,
  onDelete,
  isFavorite,
  onToggleFavorite,
  onAdaugaInCos,
  inCos,
  inCompara,
  onToggleCompara,
  onQuickView,
  acum,
}) {
  const cardRef = useRef(null);
  const timersRef = useRef([]);
  const tokenCounterRef = useRef(0);
  const prefersReduced = useReducedMotion();

  const [tocmaiAdaugat, setTocmaiAdaugat] = useState(false);
  const [flyTokens, setFlyTokens] = useState([]);
  const [burstId, setBurstId] = useState(0);

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((id) => clearTimeout(id));
      activeTimers.length = 0;
    };
  }, []);

  const etichetaKey = (produs.eticheta ?? "vanzare").toLowerCase();
  const eco = calculeazaImpactEco(produs);
  const timpRezervare = formatTimpRamas(produs.rezervare?.expiraLa, acum);
  const esteRezervat = Boolean(timpRezervare) && !produs.gata;

  function scheduleCleanup(fn, ms) {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }

  function handleMouseMove(e) {
    if (prefersReduced) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 15;
    const ry = (px - 0.5) * 15;
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  }

  function handleMouseLeave() {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");
  }

  function handleFavoriteClick(e) {
    if (!isFavorite && !prefersReduced) {
      tokenCounterRef.current += 1;
      const nextBurst = tokenCounterRef.current;
      setBurstId(nextBurst);
      scheduleCleanup(() => {
        setBurstId((curr) => (curr === nextBurst ? 0 : curr));
      }, 540);
    }
    onToggleFavorite(produs.id, e);
  }

  function handleAdaugaClick(e) {
    onAdaugaInCos(produs);
    setTocmaiAdaugat(true);
    scheduleCleanup(() => setTocmaiAdaugat(false), 950);

    if (prefersReduced || typeof document === "undefined") return;
    const cartLink = document.querySelector('[data-testid="nav"] a[href="/cos"]');
    if (!cartLink) return;

    const btnRect = e.currentTarget.getBoundingClientRect();
    const cartRect = cartLink.getBoundingClientRect();
    if (!btnRect.width || !cartRect.width) return;

    const startX = btnRect.left + btnRect.width / 2;
    const startY = btnRect.top + btnRect.height / 2;
    const endX = cartRect.left + cartRect.width / 2;
    const endY = cartRect.top + cartRect.height / 2;
    const arcLift = Math.max(72, Math.min(155, Math.abs(endX - startX) * 0.28));
    const midX = (startX + endX) / 2;
    const midY = Math.min(startY, endY) - arcLift;

    tokenCounterRef.current += 1;
    const tokenId = `${produs.id}-${tokenCounterRef.current}`;

    setFlyTokens((prev) => [
      ...prev,
      { id: tokenId, startX, startY, midX, midY, endX, endY },
    ]);

    scheduleCleanup(() => {
      setFlyTokens((prev) => prev.filter((item) => item.id !== tokenId));
    }, 820);
  }

  const staggerDelay =
    index < 4 ? index * 0.065 : (index % 2) * 0.075;

  return (
    <motion.li
      ref={cardRef}
      layout="position"
      initial={
        prefersReduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              y: 44,
              rotateX: 12,
              scale: 0.93,
              transformPerspective: 1100,
            }
      }
      whileInView={{
        opacity: 1,
        y: 0,
        rotateX: 0,
        scale: 1,
        transformPerspective: 1100,
      }}
      viewport={{ once: true, amount: 0.1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      whileHover={prefersReduced ? undefined : { y: -7 }}
      transition={{
        duration: prefersReduced ? 0.2 : 0.56,
        delay: prefersReduced ? 0 : staggerDelay,
        ease: EASE_EXPO,
        layout: { duration: 0.34, ease: EASE_EXPO },
        y: { type: "spring", stiffness: 360, damping: 26 },
      }}
      className={produs.gata ? `${styles.card} ${styles.done}` : styles.card}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      data-testid="item"
      data-id={produs.id}
    >
      <div className={styles.cardSurface}>
        <div className={styles.glowBorder} aria-hidden="true" />
        <div className={styles.specularLayer} aria-hidden="true" />
        <div className={styles.ambientGlowLayer} aria-hidden="true" />

        <div className={styles.mediaWrap}>
          <div className={styles.imageClip}>
            <Link to={`/produse/${produs.id}`} className={styles.imageBox}>
              {produs.imagine ? (
                <motion.img
                  src={produs.imagine}
                  alt={produs.titlu}
                  className={styles.image}
                  loading="lazy"
                  initial={
                    prefersReduced
                      ? false
                      : { opacity: 0.72, scale: 1.12 }
                  }
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{
                    duration: 0.72,
                    delay: prefersReduced ? 0 : staggerDelay + 0.05,
                    ease: EASE_EXPO,
                  }}
                />
              ) : (
                <div className={styles.imagePlaceholder}>Fără imagine</div>
              )}
            </Link>
          </div>

          <div className={styles.topOverlays}>
            <span className={`badge badge-${etichetaKey} ${styles.imageBadge}`}>
              {ETICHETE_LABEL[produs.eticheta] ?? produs.eticheta}
            </span>
            {produs.categorie_nume && (
              <span className={styles.categorieBadge}>
                {produs.categorie_nume}
              </span>
            )}
            <span className={styles.ecoOverlay} title="Emisii CO₂ economisite prin reutilizare">
              <IconLeaf size={12} />
              <span>−{eco.co2Kg} kg CO₂</span>
            </span>
          </div>

          <div className={styles.bottomOverlays}>
            {esteRezervat && (
              <span className={styles.reservedBadge}>
                <IconClock size={12} />
                <span>{timpRezervare}</span>
              </span>
            )}

            <div className={styles.overlayBtns}>
              {onQuickView && (
                <motion.button
                  type="button"
                  className={styles.overlayActionBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickView(produs);
                  }}
                  aria-label={`Previzualizare rapidă ${produs.titlu}`}
                  title="Previzualizare rapidă"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.88 }}
                >
                  <IconEye size={16} />
                </motion.button>
              )}

              <motion.button
                type="button"
                className={
                  isFavorite
                    ? `${styles.heartBtn} ${styles.heartActive}`
                    : styles.heartBtn
                }
                onClick={handleFavoriteClick}
                aria-label={isFavorite ? "Scoate de la favorite" : "Adaugă la favorite"}
                title={isFavorite ? "La favorite" : "Salvează la favorite"}
                whileHover={{ scale: 1.12 }}
                whileTap={{ scale: 0.86 }}
              >
                <motion.span
                  key={isFavorite ? "fav" : "unfav"}
                  className={styles.iconFlex}
                  initial={prefersReduced ? false : { scale: 0.55 }}
                  animate={
                    prefersReduced
                      ? { scale: 1 }
                      : isFavorite
                        ? { scale: [0.55, 1.32, 1] }
                        : { scale: 1 }
                  }
                  transition={
                    isFavorite
                      ? { duration: 0.38, ease: EASE_EXPO }
                      : SPRING_SNAPPY
                  }
                >
                  <IconHeart size={16} filled={isFavorite} />
                </motion.span>

                <AnimatePresence>
                  {burstId > 0 && (
                    <span
                      key={burstId}
                      className={styles.heartBurstLayer}
                      aria-hidden="true"
                    >
                      {HEART_PARTICLES.map((p) => (
                        <motion.span
                          key={p.id}
                          className={`${styles.heartParticle} ${styles[`particle_${p.tone}`]}`}
                          style={{ width: p.size, height: p.size }}
                          initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                          animate={{
                            x: p.dx,
                            y: p.dy,
                            scale: [0.3, 1.25, 0],
                            opacity: [1, 1, 0],
                          }}
                          exit={{ opacity: 0 }}
                          transition={{
                            duration: 0.48,
                            ease: EASE_EXPO,
                          }}
                        />
                      ))}
                    </span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        </div>

        <div className={styles.content}>
          <div className={styles.topRow}>
            <div className={styles.titleBlock}>
              <Link
                to={`/produse/${produs.id}`}
                className={styles.title}
                data-testid="item-link"
              >
                {produs.titlu}
              </Link>

              <div className={styles.metaRow}>
                <span className={styles.statusPill}>
                  {produs.gata
                    ? "Indisponibil"
                    : esteRezervat
                      ? "Rezervat 24h"
                      : "Disponibil"}
                </span>
                {produs.zona && (
                  <span className={styles.location}>
                    <IconMapPin size={13} />
                    <span>{produs.zona}</span>
                  </span>
                )}
              </div>
            </div>

            <div className={styles.price}>
              {produs.pret ?? (produs.eticheta === "Donatie" ? "Gratuit" : "-")}
            </div>
          </div>

          {produs.descriere && (
            <p className={styles.desc}>{produs.descriere}</p>
          )}

          <div className={styles.bottomRow}>
            <div className={styles.primaryActions}>
              {!produs.gata ? (
                <motion.button
                  type="button"
                  className={
                    tocmaiAdaugat
                      ? `${styles.cartBtn} ${styles.cartFlash}`
                      : inCos
                        ? styles.inCartBtn
                        : styles.cartBtn
                  }
                  onClick={handleAdaugaClick}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {tocmaiAdaugat ? <IconCheck size={15} /> : <IconCart size={15} />}
                  <span>
                    {tocmaiAdaugat
                      ? "Adăugat!"
                      : inCos
                        ? "+ Încă unul"
                        : "Adaugă în coș"}
                  </span>
                </motion.button>
              ) : (
                <span className={styles.doneTag}>Finalizat</span>
              )}

              {onToggleCompara && (
                <motion.button
                  type="button"
                  className={
                    inCompara
                      ? `${styles.compareBtn} ${styles.compareActive}`
                      : styles.compareBtn
                  }
                  onClick={() => onToggleCompara(produs)}
                  title={inCompara ? "Scoate din comparație" : "Compară cu alte produse"}
                  whileTap={{ scale: 0.94 }}
                >
                  <IconCompare size={14} />
                  <span>{inCompara ? "Comparat" : "Compară"}</span>
                </motion.button>
              )}
            </div>

            <div className={styles.adminActions}>
              <label
                className={styles.toggleLabel}
                title={produs.gata ? "Marchează disponibil" : "Marchează indisponibil"}
              >
                <input
                  type="checkbox"
                  checked={Boolean(produs.gata)}
                  onChange={() => onToggle(produs.id)}
                  aria-label={`Marchează ${produs.titlu}`}
                  data-testid="item-toggle"
                />
                <span>{produs.gata ? "Indisp." : "Activ"}</span>
              </label>

              <button
                type="button"
                className={styles.deleteIconBtn}
                onClick={() => onDelete(produs.id)}
                aria-label={`Șterge ${produs.titlu}`}
                title="Șterge anunțul"
                data-testid="item-delete"
              >
                <IconTrash size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {flyTokens.length > 0 &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            {flyTokens.map((token) => (
              <motion.div
                key={token.id}
                className={styles.flyToken}
                aria-hidden="true"
                initial={{
                  x: token.startX - 24,
                  y: token.startY - 24,
                  scale: 0.65,
                  rotate: -14,
                  opacity: 0.96,
                }}
                animate={{
                  x: [token.startX - 24, token.midX - 24, token.endX - 24],
                  y: [token.startY - 24, token.midY - 24, token.endY - 24],
                  scale: [0.65, 1.15, 0.3],
                  rotate: [-14, 14, 28],
                  opacity: [0.96, 1, 0.15],
                }}
                transition={{
                  duration: 0.64,
                  times: [0, 0.46, 1],
                  ease: [0.22, 1, 0.36, 1],
                }}
                onAnimationComplete={() => {
                  setFlyTokens((prev) =>
                    prev.filter((item) => item.id !== token.id)
                  );
                }}
              >
                {produs.imagine ? (
                  <img
                    src={produs.imagine}
                    alt=""
                    className={styles.flyTokenImg}
                  />
                ) : (
                  <IconCart size={20} />
                )}
              </motion.div>
            ))}
          </>,
          document.body
        )}
    </motion.li>
  );
}
