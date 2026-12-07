import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_EXPO, SPRING_SNAPPY } from "../constants.js";
import { IconSparkles, IconStar, IconThumbsUp } from "./Icons.jsx";
import styles from "./Reviews3DWall.module.css";

const RATING_LABELS = {
  1: "De îmbunătățit",
  2: "Acceptabil",
  3: "Bun",
  4: "Foarte bun",
  5: "Excelent",
};

const SPARK_PARTICLES = [
  { id: "p1", x: -26, y: -22, rot: -35, scale: 1 },
  { id: "p2", x: -10, y: -32, rot: 12, scale: 0.85 },
  { id: "p3", x: 14, y: -30, rot: 28, scale: 0.95 },
  { id: "p4", x: 28, y: -18, rot: 45, scale: 0.8 },
  { id: "p5", x: 24, y: 12, rot: 60, scale: 0.75 },
  { id: "p6", x: -24, y: 10, rot: -55, scale: 0.78 },
];

function initiale(nume) {
  return (nume || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function calculeazaOffsetCircular(index, activeIndex, total) {
  if (total <= 1) return 0;
  let diff = index - activeIndex;
  const half = total / 2;
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
}

function IconPaperPlane({ size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.5 3.5 10 14" />
      <path d="m21.5 3.5-7 17.5-4.5-7-7-4.5 18.5-6Z" />
    </svg>
  );
}

function OrigamiPlaneSVG() {
  return (
    <svg
      viewBox="0 0 96 72"
      className={styles.planeSvg}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="planeTopWing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff8ee" />
          <stop offset="100%" stopColor="#f3c8b8" />
        </linearGradient>
        <linearGradient id="planeSideWing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e87a58" />
          <stop offset="100%" stopColor="#c04624" />
        </linearGradient>
        <linearGradient id="planeFold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#9e3518" />
          <stop offset="100%" stopColor="#6c230f" />
        </linearGradient>
      </defs>
      {/* Aripa stângă superioară */}
      <polygon points="88,8 8,32 38,41" fill="url(#planeTopWing)" />
      {/* Pliul interior 3D */}
      <polygon points="88,8 38,41 44,62" fill="url(#planeFold)" />
      {/* Aripa dreaptă frontală */}
      <polygon points="88,8 44,62 62,48" fill="url(#planeSideWing)" />
      {/* Reflex luminos */}
      <polyline
        points="88,8 38,41 8,32"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.85"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export default function Reviews3DWall({
  comentarii = [],
  medieRating = 0,
  autor = "",
  onChangeAutor,
  text = "",
  onChangeText,
  rating = 5,
  onChangeRating,
  eroare = "",
  trimite = false,
  onSubmit,
  voturiUtile = {},
  onToggleUtil,
}) {
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [flightSeq, setFlightSeq] = useState(0);
  const [isFlying, setIsFlying] = useState(false);
  const [landedToast, setLandedToast] = useState(false);
  const [spinMeta, setSpinMeta] = useState({ star: 0, tick: 0 });
  const [burstState, setBurstState] = useState({ id: null, tick: 0 });

  const timersRef = useRef([]);
  const total = comentarii.length;
  const safeActive = total > 0 ? Math.min(activeIndex, total - 1) : 0;
  const numericRating = Number(medieRating) || 0;
  const filledHeaderStars = Math.round(numericRating);

  const clearScheduled = useCallback(() => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearScheduled();
  }, [clearScheduled]);

  function schedule(fn, delay) {
    const id = setTimeout(fn, delay);
    timersRef.current.push(id);
    return id;
  }

  function handlePrev() {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }

  function handleNext() {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }

  function handleStageKeyDown(e) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handlePrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleNext();
    }
  }

  function handleCardMouseMove(e) {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const mx = ((e.clientX - rect.left) / rect.width) * 100;
    const my = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--mx", `${mx.toFixed(1)}%`);
    el.style.setProperty("--my", `${my.toFixed(1)}%`);
  }

  function handleSelectRating(stea) {
    onChangeRating?.(stea);
    setSpinMeta((prev) => ({ star: stea, tick: prev.tick + 1 }));
  }

  function handleUtilClick(comentariuId, dejaVotat) {
    onToggleUtil?.(comentariuId);
    if (!dejaVotat && !prefersReduced) {
      setBurstState((prev) => ({ id: comentariuId, tick: prev.tick + 1 }));
      schedule(() => {
        setBurstState((prev) =>
          prev.id === comentariuId ? { id: null, tick: prev.tick } : prev
        );
      }, 650);
    }
  }

  async function handleFormSubmit(e) {
    if (!onSubmit) return;
    const prevAutor = autor.trim();
    const prevText = text.trim();
    const result = await onSubmit(e);
    const succeeded =
      result === true ||
      (result !== false && prevAutor.length > 0 && prevText.length >= 4);

    if (!succeeded) return;

    clearScheduled();

    if (prefersReduced) {
      setActiveIndex(0);
      setLandedToast(true);
      schedule(() => setLandedToast(false), 2400);
      return;
    }

    setFlightSeq((prev) => prev + 1);
    setIsFlying(true);

    schedule(() => {
      setActiveIndex(0);
      setLandedToast(true);
    }, 520);

    schedule(() => {
      setIsFlying(false);
    }, 1100);

    schedule(() => {
      setLandedToast(false);
    }, 3000);
  }

  return (
    <section
      id="comentarii"
      className={`panel ${styles.wallPanel}`}
      aria-label="Recenzii 3D din comunitate"
    >
      {/* Overlay zbor Avion de Hârtie 3D */}
      <AnimatePresence>
        {isFlying && !prefersReduced && (
          <div
            key={`flight-${flightSeq}`}
            className={styles.flightLayer}
            aria-hidden="true"
          >
            <svg
              className={styles.flightTrailSvg}
              viewBox="0 0 600 520"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient
                  id={`trailGrad-${flightSeq}`}
                  x1="100%"
                  y1="100%"
                  x2="45%"
                  y2="15%"
                >
                  <stop offset="0%" stopColor="var(--amber)" stopOpacity="0.15" />
                  <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="var(--sage)" stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <motion.path
                d="M 485 452 C 565 340, 125 320, 300 155"
                fill="none"
                stroke={`url(#trailGrad-${flightSeq})`}
                strokeWidth="3.5"
                strokeDasharray="8 8"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.95 }}
                animate={{ pathLength: 1, opacity: [0.95, 1, 0] }}
                transition={{ duration: 0.98, ease: EASE_EXPO }}
              />
            </svg>

            <motion.div
              className={styles.paperPlane3D}
              initial={{
                x: 185,
                y: 235,
                scale: 0.55,
                rotateZ: -125,
                rotateY: -22,
                rotateX: 16,
                opacity: 0,
              }}
              animate={{
                x: [185, 220, -45, 0],
                y: [235, 90, -25, -135],
                scale: [0.55, 1.15, 1.05, 0.35],
                rotateZ: [-125, -148, -58, -22],
                rotateY: [-22, 34, -26, 12],
                rotateX: [16, -12, 18, 0],
                opacity: [0, 1, 1, 0],
              }}
              transition={{
                duration: 0.96,
                times: [0, 0.32, 0.7, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <OrigamiPlaneSVG />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Header cu stele 3D aurii animate + medie rating */}
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            <IconSparkles size={13} />
            <span>Perete 3D de impresii</span>
          </span>
          <h2>Recenzii din comunitate ({total})</h2>
          <p className={styles.sub}>
            Explorează impresiile în caruselul 3D sau trimite recenzia ta pe un avion de hârtie
          </p>
        </div>

        <div className={styles.ratingBadge}>
          <div className={styles.stars3DRow} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((s, idx) => (
              <motion.span
                key={s}
                className={
                  s <= filledHeaderStars
                    ? `${styles.headerStar} ${styles.headerStarLit}`
                    : styles.headerStar
                }
                animate={
                  prefersReduced
                    ? undefined
                    : {
                        y: [0, -3, 0],
                        rotateY: [0, 18, 0],
                      }
                }
                transition={
                  prefersReduced
                    ? undefined
                    : {
                        duration: 2.8,
                        repeat: Infinity,
                        delay: idx * 0.18,
                        ease: "easeInOut",
                      }
                }
              >
                <IconStar size={16} filled={s <= filledHeaderStars} />
              </motion.span>
            ))}
          </div>
          <div className={styles.ratingNumbers}>
            <strong>{medieRating}</strong>
            <span>din 5 • {total} {total === 1 ? "impresie" : "impresii"}</span>
          </div>
        </div>
      </div>

      {/* Confirmare aterizare recenzie */}
      <AnimatePresence>
        {landedToast && (
          <motion.div
            className={styles.landedBanner}
            role="status"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.28, ease: EASE_EXPO }}
          >
            <IconSparkles size={15} />
            <span>Recenzia ta a zburat și a aterizat în prim-planul caruselului 3D!</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scena 3D — Carusel de Recenzii */}
      {total === 0 ? (
        <div className={styles.emptyStage}>
          <p>Încă nu există recenzii pentru acest anunț. Fii primul care își lasă impresia mai jos!</p>
        </div>
      ) : (
        <div
          className={styles.carouselShell}
          tabIndex={0}
          role="region"
          aria-roledescription="carusel"
          aria-label="Carusel 3D de recenzii"
          onKeyDown={handleStageKeyDown}
        >
          <div className={styles.carouselFloorGlow} aria-hidden="true" />

          <div className={styles.carouselViewport}>
            {comentarii.map((c, idx) => {
              const diff = calculeazaOffsetCircular(idx, safeActive, total);
              const isCenter = diff === 0;
              const isLeft = diff === -1;
              const isRight = diff === 1;
              const isVisible = Math.abs(diff) <= 1;

              const aVotat = Boolean(voturiUtile[c.id]);
              const totalUtil = (c.util || 0) + (aVotat ? 1 : 0);
              const esteNou = c.data === "chiar acum";
              const showBurst = burstState.id === c.id;

              let targetTransform = {
                x: 0,
                y: 0,
                z: 48,
                rotateY: 0,
                scale: 1,
                opacity: 1,
              };

              if (isLeft) {
                targetTransform = {
                  x: "-62%",
                  y: 12,
                  z: -120,
                  rotateY: 28,
                  scale: 0.84,
                  opacity: 0.72,
                };
              } else if (isRight) {
                targetTransform = {
                  x: "62%",
                  y: 12,
                  z: -120,
                  rotateY: -28,
                  scale: 0.84,
                  opacity: 0.72,
                };
              } else if (!isCenter) {
                targetTransform = {
                  x: diff < 0 ? "-96%" : "96%",
                  y: 22,
                  z: -240,
                  rotateY: diff < 0 ? 42 : -42,
                  scale: 0.7,
                  opacity: 0,
                };
              }

              return (
                <motion.article
                  key={c.id}
                  className={
                    isCenter
                      ? `${styles.reviewCard3D} ${styles.reviewCardActive} ${
                          landedToast && idx === 0 ? styles.reviewCardLanded : ""
                        }`
                      : `${styles.reviewCard3D} ${styles.reviewCardSide}`
                  }
                  style={{
                    zIndex: isCenter ? 6 : isVisible ? 3 : 1,
                    pointerEvents: isVisible ? "auto" : "none",
                  }}
                  initial={false}
                  animate={
                    prefersReduced
                      ? {
                          opacity: isCenter ? 1 : 0,
                          scale: isCenter ? 1 : 0.94,
                          x: 0,
                          y: 0,
                          z: 0,
                          rotateY: 0,
                        }
                      : targetTransform
                  }
                  transition={
                    prefersReduced
                      ? { duration: 0.16 }
                      : {
                          type: "spring",
                          stiffness: 240,
                          damping: 26,
                          mass: 0.9,
                        }
                  }
                  onMouseMove={isCenter ? handleCardMouseMove : undefined}
                  onClick={
                    !isCenter && isVisible
                      ? () => setActiveIndex(idx)
                      : undefined
                  }
                  aria-hidden={!isVisible}
                >
                  <div className={styles.cardSheen} aria-hidden="true" />

                  <div className={styles.cardTopRow}>
                    <div className={styles.authorCluster}>
                      <div className={styles.avatar3D}>{initiale(c.autor)}</div>
                      <div className={styles.authorMeta}>
                        <div className={styles.authorLine}>
                          <strong>{c.autor}</strong>
                          {esteNou && <span className={styles.newPill}>Nou</span>}
                        </div>
                        <span className={styles.cardDate}>{c.data}</span>
                      </div>
                    </div>

                    <div
                      className={styles.cardStars}
                      aria-label={`${c.rating || 5} din 5 stele`}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <IconStar
                          key={s}
                          size={14}
                          filled={s <= (c.rating || 5)}
                        />
                      ))}
                    </div>
                  </div>

                  <p className={styles.cardQuote}>„{c.text}”</p>

                  <div className={styles.cardFooter}>
                    <div className={styles.helpfulWrap}>
                      <button
                        type="button"
                        className={
                          aVotat
                            ? `${styles.helpfulBtn} ${styles.helpfulActive}`
                            : styles.helpfulBtn
                        }
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleUtilClick(c.id, aVotat);
                        }}
                        tabIndex={isCenter ? 0 : -1}
                      >
                        <IconThumbsUp size={13} />
                        <span>Util ({totalUtil})</span>
                      </button>

                      <AnimatePresence>
                        {showBurst && (
                          <span
                            key={`burst-${burstState.tick}`}
                            className={styles.sparkLayer}
                            aria-hidden="true"
                          >
                            {SPARK_PARTICLES.map((p) => (
                              <motion.span
                                key={p.id}
                                className={styles.sparkStar}
                                initial={{ x: 0, y: 0, scale: 0.2, opacity: 1, rotate: 0 }}
                                animate={{
                                  x: p.x,
                                  y: p.y,
                                  scale: [0.2, p.scale, 0],
                                  opacity: [1, 1, 0],
                                  rotate: p.rot,
                                }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.56, ease: EASE_EXPO }}
                              >
                                ★
                              </motion.span>
                            ))}
                          </span>
                        )}
                      </AnimatePresence>
                    </div>

                    {!isCenter && isVisible && (
                      <span className={styles.bringFrontHint}>
                        Click pentru prim-plan
                      </span>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Controale navigare carusel */}
          {total > 1 && (
            <div className={styles.carouselNav}>
              <button
                type="button"
                className={styles.navArrow}
                onClick={handlePrev}
                aria-label="Recenzia anterioară"
              >
                ‹
              </button>

              <div className={styles.dotsRow} role="tablist" aria-label="Selectează recenzia">
                {comentarii.map((c, idx) => {
                  const active = idx === safeActive;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Recenzia ${idx + 1} de la ${c.autor}`}
                      className={
                        active ? `${styles.dot} ${styles.dotActive}` : styles.dot
                      }
                      onClick={() => setActiveIndex(idx)}
                    />
                  );
                })}
              </div>

              <span className={styles.counter}>
                {safeActive + 1} / {total}
              </span>

              <button
                type="button"
                className={styles.navArrow}
                onClick={handleNext}
                aria-label="Recenzia următoare"
              >
                ›
              </button>
            </div>
          )}
        </div>
      )}

      {/* Jos — Formular Interactiv de Recenzie */}
      <form
        className={styles.formCard}
        onSubmit={handleFormSubmit}
        noValidate
      >
        <div className={styles.formHeader}>
          <h3>Lasă o recenzie sau o întrebare</h3>
          <div
            className={styles.starPicker3D}
            role="radiogroup"
            aria-label="Alege nota"
          >
            <span className={styles.ratingWord}>
              {RATING_LABELS[rating] ?? "Excelent"}
            </span>
            <div className={styles.starButtons}>
              {[1, 2, 3, 4, 5].map((stea) => {
                const active = stea <= rating;
                const shouldSpin =
                  !prefersReduced &&
                  spinMeta.tick > 0 &&
                  stea <= spinMeta.star;

                return (
                  <motion.button
                    key={`${stea}-${shouldSpin ? spinMeta.tick : 0}`}
                    type="button"
                    role="radio"
                    aria-checked={stea === rating}
                    aria-label={stea === 1 ? "1 stea" : `${stea} stele`}
                    className={
                      active
                        ? `${styles.starBtn3D} ${styles.starBtn3DActive}`
                        : styles.starBtn3D
                    }
                    onClick={() => handleSelectRating(stea)}
                    initial={
                      shouldSpin ? { rotateY: 0, scale: 0.78 } : false
                    }
                    animate={
                      shouldSpin
                        ? { rotateY: 360, scale: [0.85, 1.28, 1] }
                        : { rotateY: 0, scale: 1 }
                    }
                    whileHover={prefersReduced ? undefined : { scale: 1.18, y: -2 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                    transition={SPRING_SNAPPY}
                  >
                    <IconStar size={20} filled={active} />
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        <div className={styles.formFields}>
          <input
            type="text"
            value={autor}
            onChange={(e) => onChangeAutor?.(e.target.value)}
            placeholder="Numele tău"
            aria-label="Numele tău pentru comentariu"
            className={styles.nameInput}
          />

          <textarea
            rows={3}
            value={text}
            onChange={(e) => onChangeText?.(e.target.value)}
            placeholder="Scrie impresia ta sau o întrebare pentru comunitate..."
            aria-label="Text comentariu"
            className={styles.textInput}
          />
        </div>

        {eroare && <p className="error">{eroare}</p>}

        <div className={styles.formFooter}>
          <span className={styles.flightHint}>
            Recenzia zboară direct în caruselul 3D de sus
          </span>
          <motion.button
            type="submit"
            className={`btn ${styles.submitBtn}`}
            disabled={trimite}
            whileHover={prefersReduced ? undefined : { y: -2 }}
            whileTap={prefersReduced ? undefined : { scale: 0.96 }}
          >
            <IconPaperPlane size={16} />
            <span>{trimite ? "Se trimite..." : "Trimite recenzia"}</span>
          </motion.button>
        </div>
      </form>
    </section>
  );
}
