import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  extragePret,
  obtinePretAfisat,
  rotunjesteRon,
} from "../constants.js";
import {
  IconArrowRight,
  IconCard,
  IconCheck,
  IconLeaf,
  IconMapPin,
  IconShield,
  IconTrash,
} from "./Icons.jsx";
import styles from "./Receipt3D.module.css";

function getPrefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function formatDataOraRo(date) {
  const pad = (n) => String(n).padStart(2, "0");
  const zi = pad(date.getDate());
  const luna = pad(date.getMonth() + 1);
  const an = date.getFullYear();
  const ora = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${zi}.${luna}.${an} • ${ora}:${min}`;
}

function buildSawtoothPath(width, height, teeth, flip = false) {
  const step = width / teeth;
  if (!flip) {
    let d = `M 0 ${height}`;
    for (let i = 0; i < teeth; i += 1) {
      const midX = (i + 0.5) * step;
      const endX = (i + 1) * step;
      d += ` L ${midX.toFixed(2)} 0 L ${endX.toFixed(2)} ${height}`;
    }
    d += ` Z`;
    return d;
  }
  let d = `M 0 0`;
  for (let i = 0; i < teeth; i += 1) {
    const midX = (i + 0.5) * step;
    const endX = (i + 1) * step;
    d += ` L ${midX.toFixed(2)} ${height} L ${endX.toFixed(2)} 0`;
  }
  d += ` Z`;
  return d;
}

function generateBarcodeBars(seedText) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = (hash >>> 0) || 1337;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const bars = [];
  let cursor = 6;
  const addBar = (w, tall = false) => {
    bars.push({ x: cursor, w, tall });
    cursor += w;
  };

  addBar(2.2, true);
  cursor += 2;
  addBar(2.2, true);
  cursor += 3.2;

  for (let i = 0; i < 18; i += 1) {
    const w = nextRand() > 0.62 ? 3.2 : nextRand() > 0.3 ? 1.8 : 1.1;
    const gap = nextRand() > 0.58 ? 3.0 : 1.6;
    addBar(w, false);
    cursor += gap;
  }

  cursor += 1.2;
  addBar(1.8, true);
  cursor += 2;
  addBar(1.8, true);
  cursor += 3.2;

  for (let i = 0; i < 18; i += 1) {
    const w = nextRand() > 0.62 ? 3.2 : nextRand() > 0.3 ? 1.8 : 1.1;
    const gap = nextRand() > 0.58 ? 3.0 : 1.6;
    addBar(w, false);
    cursor += gap;
  }

  cursor += 1.2;
  addBar(2.2, true);
  cursor += 2;
  addBar(2.2, true);

  return { bars, viewWidth: Math.ceil(cursor + 6) };
}

function extrageOrasZona(zona) {
  const curat = String(zona ?? "").trim();
  if (!curat) return "Comunitate locală";
  const primaParte = curat.split(",")[0].trim();
  if (/^sector\s*[1-6]/i.test(primaParte)) return "București";
  return primaParte || "Comunitate locală";
}

function IconFlipPaper({ size = 13, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M17 2.5 21 6.5 17 10.5" />
      <path d="M3 11.5V9.5a3 3 0 0 1 3-3h15" />
      <path d="M7 21.5 3 17.5 7 13.5" />
      <path d="M21 12.5v2a3 3 0 0 1-3 3H3" />
    </svg>
  );
}

function IconCopy({ size = 13, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

const TOP_TEETH_PATH = buildSawtoothPath(320, 9, 32, false);
const BOTTOM_TEETH_PATH = buildSawtoothPath(320, 10, 32, true);
const GAUGE_RADIUS = 39;
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS;
const MILESTONE_CO2_KG = 50;

export default function Receipt3D({
  cos = [],
  totalProduse = 0,
  totalPret = 0,
  totalCo2 = 0,
  highlightedId = null,
  onHoverItem,
  onSelectItem,
  onCheckout,
  onGolesteCos,
}) {
  const [timestamp] = useState(() => formatDataOraRo(new Date()));
  const [reducedMotion, setReducedMotion] = useState(() =>
    getPrefersReducedMotion()
  );
  const [isFlipped, setIsFlipped] = useState(false);
  const [isTearing, setIsTearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [flashedItemId, setFlashedItemId] = useState(null);
  const [isFeeding, setIsFeeding] = useState(false);

  const paperTiltRef = useRef(null);
  const reducedMotionRef = useRef(reducedMotion);
  const isFlippedRef = useRef(isFlipped);
  const prevQtyMapRef = useRef(null);
  const prevReprintSigRef = useRef(null);
  const tearTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const feedTimerRef = useRef(null);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    isFlippedRef.current = isFlipped;
  }, [isFlipped]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event) => setReducedMotion(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    return () => {
      if (tearTimerRef.current) clearTimeout(tearTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (feedTimerRef.current) clearTimeout(feedTimerRef.current);
    };
  }, []);

  // Thermal print feed highlight pentru ultimul produs adăugat/modificat
  useEffect(() => {
    const nextMap = new Map(cos.map((item) => [item.id, item.cantitate]));
    const prevMap = prevQtyMapRef.current;
    prevQtyMapRef.current = nextMap;

    if (!prevMap) return undefined;

    let changedId = null;
    for (const item of cos) {
      const prevQty = prevMap.get(item.id);
      if (prevQty === undefined || prevQty !== item.cantitate) {
        changedId = item.id;
        break;
      }
    }

    if (changedId === null) return undefined;

    const startTimer = setTimeout(() => {
      setFlashedItemId(changedId);
    }, 0);
    const clearTimer = setTimeout(() => {
      setFlashedItemId(null);
    }, 860);

    return () => {
      clearTimeout(startTimer);
      clearTimeout(clearTimer);
    };
  }, [cos]);

  const reprintSignature = `${totalProduse}-${totalPret}-${cos.length}`;

  // Puls discret de avans hârtie fără remount-ul .flipStage (păstrează flip-ul și gauge-ul SVG)
  useEffect(() => {
    if (prevReprintSigRef.current === null) {
      prevReprintSigRef.current = reprintSignature;
      return undefined;
    }
    if (prevReprintSigRef.current === reprintSignature) return undefined;
    prevReprintSigRef.current = reprintSignature;
    if (reducedMotionRef.current) return undefined;

    const startTimer = setTimeout(() => {
      setIsFeeding(true);
    }, 0);
    if (feedTimerRef.current) clearTimeout(feedTimerRef.current);
    feedTimerRef.current = setTimeout(() => {
      setIsFeeding(false);
    }, 340);

    return () => {
      clearTimeout(startTimer);
    };
  }, [reprintSignature]);

  const { barcodeData, serialCode, bonNumber, certCode } = useMemo(() => {
    const idsPart = cos.map((c) => `${c.id}:${c.cantitate}`).join("|");
    const seed = `TL-${totalProduse}-${totalPret}-${totalCo2}-${idsPart}`;
    const numA = String(
      1000 + ((totalProduse * 137 + Math.round(totalPret)) % 8999)
    );
    const numB = String(
      1000 + ((Math.round(totalCo2) * 53 + cos.length * 19) % 8999)
    );
    const seq = String(
      1000 +
        ((totalProduse * 41 + Math.round(totalPret) * 7 + cos.length * 13) %
          8999)
    );
    const certSeq = String(
      1000 +
        ((Math.round(totalCo2) * 73 + totalProduse * 29 + cos.length * 17) %
          8999)
    );
    return {
      barcodeData: generateBarcodeBars(seed),
      serialCode: `594 0268 ${numA} ${numB}`,
      bonNumber: `BF-${seq}`,
      certCode: `CERT-TL-${certSeq}`,
    };
  }, [cos, totalProduse, totalPret, totalCo2]);

  // Rezumat categorii și zone locale de predare
  const { categoryBreakdown, zoneGroups } = useMemo(() => {
    const catCounts = new Map();
    const zoneCounts = new Map();

    for (const item of cos) {
      const qty = Math.max(1, Number(item.cantitate) || 1);
      const label = ETICHETE_LABEL[item.eticheta] ?? item.eticheta ?? "Vânzare";
      catCounts.set(label, (catCounts.get(label) || 0) + qty);

      const zona = extrageOrasZona(item.zona);
      zoneCounts.set(zona, (zoneCounts.get(zona) || 0) + qty);
    }

    return {
      categoryBreakdown: Array.from(catCounts.entries()).map(([label, qty]) => ({
        label,
        qty,
      })),
      zoneGroups: Array.from(zoneCounts.entries()).map(([zona, qty]) => ({
        zona,
        qty,
      })),
    };
  }, [cos]);

  // Calcule eco dinamice live pentru Verso („Certificat Circular”)
  const ecoMetrics = useMemo(() => {
    const co2 = Math.max(0, Number(totalCo2) || 0);
    const progress = Math.min(1, co2 / MILESTONE_CO2_KG);
    const percentMilestone = Math.min(
      100,
      Math.round((co2 / MILESTONE_CO2_KG) * 100)
    );
    const kmEvitati = Math.max(1, Math.round(co2 / 0.21));
    const apaLitri = Math.round(co2 * 28).toLocaleString("ro-RO");

    const treeDays = Math.max(1, Math.round((co2 / 21) * 365));
    const absorbtieCopac =
      treeDays < 60
        ? `${treeDays} ${treeDays === 1 ? "zi" : "zile"}`
        : `${Math.max(2, Math.round((co2 / 21) * 12))} luni`;

    let tierLabel = "Impact de cartier";
    if (co2 >= 45) {
      tierLabel = "Impact circular major";
    } else if (co2 >= 20) {
      tierLabel = "Gest circular solid";
    }

    return {
      progress,
      percentMilestone,
      kmEvitati,
      apaLitri,
      absorbtieCopac,
      tierLabel,
    };
  }, [totalCo2]);

  const strokeDashoffset =
    GAUGE_CIRCUMFERENCE * (1 - Math.max(0.04, ecoMetrics.progress));

  const totalPretRotunjit = rotunjesteRon(totalPret);

  const paymentRuleText =
    totalPretRotunjit > 1
      ? "Plată Card 3D sau predare directă în pasul următor"
      : "Eco-Pass 0 RON — fără plată cu cardul";

  // Tilt 3D subtil pe AMBELE fețe (oglindind --ry pe verso ca să se simtă natural)
  const handlePointerMove = (event) => {
    if (reducedMotionRef.current) return;
    if (event.pointerType && event.pointerType !== "mouse") return;
    const el = paperTiltRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / Math.max(1, rect.width);
    const py = (event.clientY - rect.top) / Math.max(1, rect.height);
    const clampedX = Math.max(0, Math.min(1, px));
    const clampedY = Math.max(0, Math.min(1, py));

    const rawRotY = (clampedX - 0.5) * 8.5;
    const rotY = isFlippedRef.current ? -rawRotY : rawRotY;
    const rotX = (0.5 - clampedY) * 6.5;
    const glareX = isFlippedRef.current
      ? (1 - clampedX) * 100
      : clampedX * 100;

    el.style.setProperty("--rx", `${rotX.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${rotY.toFixed(2)}deg`);
    el.style.setProperty("--glare-x", `${glareX.toFixed(1)}%`);
    el.style.setProperty("--glare-y", `${(clampedY * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-opacity", "1");
  };

  const handlePointerLeave = () => {
    const el = paperTiltRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--glare-opacity", "0");
  };

  const handleToggleFlip = () => {
    setIsFlipped((prev) => !prev);
  };

  const handleCheckoutClick = () => {
    if (isTearing) return;
    if (reducedMotion) {
      onCheckout?.();
      return;
    }

    setIsTearing(true);
    if (isFlipped) {
      setIsFlipped(false);
    }

    if (tearTimerRef.current) clearTimeout(tearTimerRef.current);
    tearTimerRef.current = setTimeout(() => {
      onCheckout?.();
    }, 360);
  };

  const handleCopySummary = async () => {
    const lines = [
      `TÂRG LOCAL • SUMAR COMANDĂ CIRCULARĂ`,
      `Certificat: ${certCode} | Bon: ${bonNumber}`,
      `Data: ${timestamp}`,
      `----------------------------------------`,
      ...cos.map((item) => {
        const pretU = extragePret(item);
        const sub = rotunjesteRon(pretU * item.cantitate);
        return `• ${item.titlu} ×${item.cantitate} — ${
          sub > 0 ? `${sub} RON` : obtinePretAfisat(item)
        } (${extrageOrasZona(item.zona)})`;
      }),
      `----------------------------------------`,
      `Total de plată: ${totalPretRotunjit} RON (0% comision)`,
      `Impact eco: −${totalCo2} kg CO₂ (${ecoMetrics.kmEvitati} km evitați, ${ecoMetrics.apaLitri} L apă)`,
      `Zone predare: ${zoneGroups.map((z) => `${z.zona} (${z.qty})`).join(" · ")}`,
    ];

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(lines.join("\n"));
      }
      setCopiedSummary(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedSummary(false);
      }, 2200);
    } catch {
      setCopiedSummary(false);
    }
  };

  return (
    <aside
      className={styles.receiptWrap}
      aria-label="Bon fiscal 3D și certificat circular"
    >
      {/* 1. Carcasa imprimantei Boutique POS cu comutator Bon / Verso · Eco */}
      <div className={styles.printerHead}>
        <div className={styles.printerTopBevel}>
          <div className={styles.printerStatus}>
            <motion.span
              key={`led-${reprintSignature}`}
              className={styles.statusLed}
              initial={reducedMotion ? false : { scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={SPRING_SNAPPY}
              aria-hidden="true"
            />
            <span className={styles.statusText}>Bon live</span>
          </div>

          <div
            className={styles.flipSegmented}
            role="group"
            aria-label="Comută fața bonului fiscal"
          >
            <button
              type="button"
              className={`${styles.flipSegBtn} ${
                !isFlipped ? styles.flipSegActive : ""
              }`}
              onClick={() => setIsFlipped(false)}
              aria-pressed={!isFlipped}
            >
              Bon
            </button>
            <button
              type="button"
              className={`${styles.flipSegBtn} ${
                isFlipped ? styles.flipSegActive : ""
              }`}
              onClick={() => setIsFlipped(true)}
              aria-pressed={isFlipped}
            >
              <IconFlipPaper size={12} />
              <span>Verso · Eco</span>
            </button>
          </div>
        </div>

        <div className={styles.printerSlot} aria-hidden="true">
          <div className={styles.printerBlade} />
          <div className={styles.printerSlotLip} />
        </div>
      </div>

      {/* 2. Scena 3D a bonului fiscal cu 180° Flip Verso + Tear-Off la checkout */}
      <div className={styles.paperStage}>
        <motion.div
          className={styles.paperUnroll}
          initial={
            reducedMotion
              ? { opacity: 1 }
              : {
                  opacity: 0,
                  y: -26,
                  rotateX: -18,
                }
          }
          animate={
            isTearing
              ? {
                  opacity: 0.14,
                  y: 34,
                  rotateZ: -1.8,
                  rotateX: 4,
                }
              : {
                  opacity: 1,
                  y: 0,
                  rotateZ: 0,
                  rotateX: 0,
                }
          }
          transition={{
            duration: isTearing ? 0.34 : 0.6,
            ease: EASE_EXPO,
          }}
        >
          <div
            ref={paperTiltRef}
            className={styles.paperTiltCard}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
          >
            <div
              className={`${styles.paperFeedPulse} ${
                isFeeding && !reducedMotion ? styles.paperFeedActive : ""
              }`}
            >
              <div
                className={`${styles.flipStage} ${
                  isFlipped ? styles.flipStageFlipped : ""
                } ${reducedMotion ? styles.flipStageReduced : ""}`}
              >
                {/* ================= FAȚA 1: BON FISCAL ================= */}
                <div
                  className={`${styles.faceFront} ${
                    isFlipped ? styles.faceHidden : ""
                  }`}
                  aria-hidden={isFlipped ? true : undefined}
                >
                  <svg
                    className={styles.serratedTop}
                    viewBox="0 0 320 9"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d={TOP_TEETH_PATH} fill="currentColor" />
                  </svg>

                  <div className={styles.paperBody}>
                    <div className={styles.paperGlare} aria-hidden="true" />
                    <div className={styles.slotCastShadow} aria-hidden="true" />
                    <div className={styles.topPerforation} aria-hidden="true" />

                    {isTearing && (
                      <div className={styles.readyStamp} aria-hidden="true">
                        PREGĂTIT
                      </div>
                    )}

                    <header className={styles.receiptHeader}>
                      <span className={styles.brandMark}>
                        TÂRG LOCAL • BON FISCAL CIRCULAR
                      </span>
                      <div className={styles.metaRow}>
                        <span>{timestamp}</span>
                        <span>NR. {bonNumber}</span>
                      </div>
                    </header>

                    <div className={styles.dashedRule} aria-hidden="true" />

                    {/* Lista interactivă a produselor (Sync 3-way + Thermal Flash) */}
                    <ul
                      className={styles.lineItems}
                      aria-label="Produse de pe bonul fiscal"
                    >
                      {cos.map((item) => {
                        const pretUnitar = extragePret(item);
                        const subtotal = rotunjesteRon(pretUnitar * item.cantitate);
                        const pretFormatat =
                          subtotal > 0 ? `${subtotal} RON` : obtinePretAfisat(item);
                        const isHighlighted =
                          highlightedId !== null &&
                          String(highlightedId) === String(item.id);
                        const isFlashed =
                          flashedItemId !== null &&
                          String(flashedItemId) === String(item.id);

                        return (
                          <li key={item.id} className={styles.lineItemWrap}>
                            <button
                              type="button"
                              tabIndex={isFlipped ? -1 : 0}
                              className={`${styles.lineItemBtn} ${
                                isHighlighted ? styles.lineItemHighlighted : ""
                              } ${isFlashed ? styles.lineItemThermalFlash : ""}`}
                              onMouseEnter={() => onHoverItem?.(item.id)}
                              onMouseLeave={() => onHoverItem?.(null)}
                              onFocus={() => onHoverItem?.(item.id)}
                              onBlur={() => onHoverItem?.(null)}
                              onClick={() => onSelectItem?.(item.id)}
                            >
                              <span className={styles.lineItemName}>
                                {item.titlu}{" "}
                                <span className={styles.lineItemQty}>
                                  ×{item.cantitate}
                                </span>
                              </span>
                              <span className={styles.lineItemPrice}>
                                {pretFormatat}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>

                    {/* Breakdown categorii & zone locale */}
                    {(categoryBreakdown.length > 1 || zoneGroups.length > 0) && (
                      <div className={styles.breakdownStrip}>
                        {categoryBreakdown.length > 1 && (
                          <span className={styles.breakdownMeta}>
                            {categoryBreakdown
                              .map((c) => `${c.label} (${c.qty})`)
                              .join(" · ")}
                          </span>
                        )}
                        <span className={styles.breakdownZones}>
                          {zoneGroups.length}{" "}
                          {zoneGroups.length === 1
                            ? "zonă locală"
                            : "zone locale"}
                        </span>
                      </div>
                    )}

                    <div className={styles.dashedRule} aria-hidden="true" />

                    <div className={styles.summaryLine}>
                      <span>Livrare / Predare</span>
                      <span className={styles.dottedLeader} aria-hidden="true" />
                      <strong className={styles.freeTag}>GRATUIT</strong>
                    </div>

                    <div className={styles.ecoLine}>
                      <span className={styles.ecoLabel}>
                        <IconLeaf size={13} />
                        <span>IMPACT ECO</span>
                      </span>
                      <motion.strong
                        key={`eco-${totalCo2}`}
                        initial={reducedMotion ? false : { scale: 0.88 }}
                        animate={{ scale: 1 }}
                        transition={SPRING_SNAPPY}
                        className={styles.ecoValue}
                      >
                        −{totalCo2} kg CO₂
                      </motion.strong>
                    </div>

                    <div className={styles.doubleRule} aria-hidden="true" />

                    <div className={styles.totalLine}>
                      <div className={styles.totalTitleGroup}>
                        <span className={styles.totalLabel}>TOTAL DE PLATĂ</span>
                        <span className={styles.totalSubCount}>
                          {totalProduse}{" "}
                          {totalProduse === 1 ? "articol" : "articole"}
                        </span>
                      </div>
                      <motion.strong
                        key={`tot-${totalPretRotunjit}`}
                        initial={reducedMotion ? false : { scale: 0.88 }}
                        animate={{ scale: 1 }}
                        transition={SPRING_SNAPPY}
                        className={styles.totalAmount}
                      >
                        {totalPretRotunjit} RON
                      </motion.strong>
                    </div>

                    {/* Regula transparentă de checkout */}
                    <div className={styles.paymentRuleNote}>
                      <IconCard size={13} />
                      <span>{paymentRuleText}</span>
                    </div>

                    <div className={styles.dashedRule} aria-hidden="true" />

                    <div className={styles.barcodeBlock}>
                      <svg
                        className={styles.barcodeSvg}
                        viewBox={`0 0 ${barcodeData.viewWidth} 44`}
                        role="img"
                        aria-label={`Cod de bare bon fiscal ${serialCode}`}
                      >
                        {barcodeData.bars.map((bar, idx) => (
                          <rect
                            key={idx}
                            x={bar.x}
                            y={2}
                            width={bar.w}
                            height={bar.tall ? 40 : 33}
                            fill="currentColor"
                          />
                        ))}
                      </svg>
                      <span className={styles.barcodeCode}>{serialCode}</span>
                    </div>

                    <p className={styles.thankYouMsg}>
                      Mulțumim că alegi economia circulară!
                    </p>

                    {/* Colț îndoit tactil (Dog-ear triunghiular) */}
                    <button
                      type="button"
                      tabIndex={isFlipped ? -1 : 0}
                      className={styles.dogEarBtn}
                      onClick={handleToggleFlip}
                      aria-label="Întoarce bonul pentru a vedea Certificatul Circular"
                    >
                      <span className={styles.dogEarLabel}>Întoarce ↻</span>
                      <span className={styles.dogEarCorner} aria-hidden="true" />
                    </button>
                  </div>

                  <svg
                    className={styles.serratedBottom}
                    viewBox="0 0 320 12"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d={BOTTOM_TEETH_PATH}
                      transform="translate(0 1.5)"
                      fill="rgba(20, 17, 15, 0.14)"
                    />
                    <path d={BOTTOM_TEETH_PATH} fill="currentColor" />
                  </svg>
                </div>

                {/* ================= FAȚA 2: VERSO — CERTIFICAT CIRCULAR ================= */}
                <div
                  className={`${styles.faceBack} ${
                    !isFlipped ? styles.faceHidden : ""
                  }`}
                  aria-hidden={!isFlipped ? true : undefined}
                >
                  <svg
                    className={styles.serratedTopKraft}
                    viewBox="0 0 320 9"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d={TOP_TEETH_PATH} fill="currentColor" />
                  </svg>

                  <div className={styles.kraftBody}>
                    <div className={styles.paperGlare} aria-hidden="true" />
                    <div className={styles.slotCastShadow} aria-hidden="true" />
                    <div className={styles.topPerforation} aria-hidden="true" />

                    <header className={styles.certHeader}>
                      <span className={styles.certBrand}>
                        CERTIFICAT CIRCULAR • TÂRG LOCAL
                      </span>
                      <div className={styles.metaRow}>
                        <span>{certCode}</span>
                        <span>{timestamp}</span>
                      </div>
                    </header>

                    <div className={styles.dashedRule} aria-hidden="true" />

                    {/* Gauge circular SVG 1.75px / craft strokes */}
                    <div className={styles.gaugeSection}>
                      <div className={styles.gaugeVisual}>
                        <svg
                          viewBox="0 0 96 96"
                          className={styles.gaugeSvg}
                          aria-hidden="true"
                        >
                          <circle
                            cx="48"
                            cy="48"
                            r={GAUGE_RADIUS}
                            className={styles.gaugeTrack}
                          />
                          <motion.circle
                            cx="48"
                            cy="48"
                            r={GAUGE_RADIUS}
                            className={styles.gaugeProgress}
                            strokeDasharray={GAUGE_CIRCUMFERENCE}
                            initial={
                              reducedMotion
                                ? { strokeDashoffset }
                                : { strokeDashoffset: GAUGE_CIRCUMFERENCE }
                            }
                            animate={{ strokeDashoffset }}
                            transition={{ duration: 0.85, ease: EASE_EXPO }}
                          />
                        </svg>
                        <div className={styles.gaugeCenter}>
                          <strong>−{totalCo2} kg</strong>
                          <span>CO₂</span>
                        </div>
                      </div>

                      <div className={styles.gaugeInfo}>
                        <span className={styles.tierBadge}>
                          <IconLeaf size={12} />
                          <span>{ecoMetrics.tierLabel}</span>
                        </span>
                        <p className={styles.milestoneText}>
                          {ecoMetrics.percentMilestone}% din pragul comunitar de{" "}
                          {MILESTONE_CO2_KG} kg CO₂
                        </p>
                      </div>
                    </div>

                    {/* 3 Echivalențe dinamice live */}
                    <div className={styles.equivalencesGrid}>
                      <div className={styles.eqCell}>
                        <span className={styles.eqLabel}>Km evitați auto</span>
                        <strong className={styles.eqVal}>
                          {ecoMetrics.kmEvitati} km
                        </strong>
                      </div>
                      <div className={styles.eqCell}>
                        <span className={styles.eqLabel}>Apă salvată</span>
                        <strong className={styles.eqVal}>
                          {ecoMetrics.apaLitri} L
                        </strong>
                      </div>
                      <div className={styles.eqCell}>
                        <span className={styles.eqLabel}>Copac matur</span>
                        <strong className={styles.eqVal}>
                          {ecoMetrics.absorbtieCopac}
                        </strong>
                      </div>
                    </div>

                    <div className={styles.dashedRule} aria-hidden="true" />

                    {/* Sumar predare locală */}
                    <div className={styles.pickupSummary}>
                      <div className={styles.pickupHeader}>
                        <IconMapPin size={13} />
                        <span>Predare locală • 0% comision</span>
                      </div>
                      <p className={styles.pickupZonesList}>
                        {zoneGroups
                          .map((z) => `${z.zona} (${z.qty})`)
                          .join(" · ")}
                      </p>
                    </div>

                    {/* 3 Garanții Târg Local */}
                    <ul className={styles.guaranteesList}>
                      <li>
                        <IconShield size={12} />
                        <span>Predare directă între vecini, fără intermediari</span>
                      </li>
                      <li>
                        <IconCheck size={12} />
                        <span>0% comision pentru vânzări, schimburi și donații</span>
                      </li>
                      <li>
                        <IconCheck size={12} />
                        <span>Obiecte verificate vizual înainte de predare</span>
                      </li>
                    </ul>

                    {/* Acțiune practică + ștampilă craft */}
                    <div className={styles.versoFooterRow}>
                      <button
                        type="button"
                        tabIndex={isFlipped ? 0 : -1}
                        className={styles.copyBtn}
                        onClick={handleCopySummary}
                      >
                        {copiedSummary ? (
                          <>
                            <IconCheck size={13} />
                            <span>Copiat ✓</span>
                          </>
                        ) : (
                          <>
                            <IconCopy size={13} />
                            <span>Copiază sumarul</span>
                          </>
                        )}
                      </button>

                      {/* Ștampilă SVG rotită în cerneală olive/bronz */}
                      <svg
                        viewBox="0 0 112 112"
                        className={styles.craftStamp}
                        aria-hidden="true"
                      >
                        <circle
                          cx="56"
                          cy="56"
                          r="49"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeDasharray="4 2.5"
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r="41"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.2"
                        />
                        <text
                          x="56"
                          y="45"
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="800"
                          letterSpacing="1.2"
                          fill="currentColor"
                        >
                          VERIFICAT
                        </text>
                        <text
                          x="56"
                          y="58"
                          textAnchor="middle"
                          fontSize="7.4"
                          fontWeight="800"
                          letterSpacing="1.1"
                          fill="currentColor"
                        >
                          CIRCULAR
                        </text>
                        <line
                          x1="28"
                          y1="65"
                          x2="84"
                          y2="65"
                          stroke="currentColor"
                          strokeWidth="1"
                        />
                        <text
                          x="56"
                          y="76"
                          textAnchor="middle"
                          fontSize="6.5"
                          fontWeight="700"
                          letterSpacing="0.8"
                          fill="currentColor"
                        >
                          0% COMISION
                        </text>
                      </svg>
                    </div>

                    {/* Colț îndoit tactil (Dog-ear triunghiular) și pe Verso */}
                    <button
                      type="button"
                      tabIndex={isFlipped ? 0 : -1}
                      className={styles.dogEarBtn}
                      onClick={handleToggleFlip}
                      aria-label="Întoarce înapoi la bonul fiscal"
                    >
                      <span className={styles.dogEarLabel}>Întoarce ↻</span>
                      <span className={styles.dogEarCorner} aria-hidden="true" />
                    </button>
                  </div>

                  <svg
                    className={styles.serratedBottomKraft}
                    viewBox="0 0 320 12"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d={BOTTOM_TEETH_PATH}
                      transform="translate(0 1.5)"
                      fill="rgba(20, 17, 15, 0.14)"
                    />
                    <path d={BOTTOM_TEETH_PATH} fill="currentColor" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* 3. Acțiuni integrate sub bon + confirmare în 2 pași la golirea coșului */}
      <div className={styles.actionsDock}>
        <button
          type="button"
          className={`btn ${styles.checkoutBtn}`}
          onClick={handleCheckoutClick}
          disabled={isTearing}
        >
          <span>
            {isTearing ? "Se pregătește bonul..." : "Continuă spre checkout"}
          </span>
          <IconArrowRight size={15} />
        </button>

        {!confirmClear ? (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={() => setConfirmClear(true)}
            disabled={isTearing}
          >
            <IconTrash size={14} />
            <span>Golește coșul</span>
          </button>
        ) : (
          <div
            className={styles.confirmClearBox}
            role="alertdialog"
            aria-label="Confirmare golire coș"
          >
            <span className={styles.confirmClearText}>Sigur golești coșul?</span>
            <div className={styles.confirmClearActions}>
              <button
                type="button"
                className={styles.confirmYesBtn}
                onClick={() => {
                  setConfirmClear(false);
                  onGolesteCos?.();
                }}
              >
                Da, golește
              </button>
              <button
                type="button"
                className={styles.confirmNoBtn}
                onClick={() => setConfirmClear(false)}
              >
                Anulează
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
