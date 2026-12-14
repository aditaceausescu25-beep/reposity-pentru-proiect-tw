import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { fetchProduse } from "../api.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  EASE_EXPO,
  calculeazaImpactEco,
  detecteazaJudet,
  extragePret,
} from "../constants.js";
import {
  IconArrowRight,
  IconCart,
  IconCheck,
  IconClock,
  IconEye,
  IconGrid,
  IconLeaf,
  IconMapPin,
  IconPackage,
  IconPlus,
  IconShield,
} from "../components/Icons.jsx";
import RomaniaRelief3D from "../components/RomaniaRelief3D.jsx";
import styles from "./DesprePage.module.css";

const CATEGORII_CALCULATOR = [
  {
    id: "bicicleta",
    titlu: "Bicicletă",
    co2: 38,
    apa: 1800,
    ron: 750,
  },
  {
    id: "electronice",
    titlu: "Monitor / Laptop",
    co2: 46,
    apa: 2400,
    ron: 900,
  },
  {
    id: "espressor",
    titlu: "Espressor cafea",
    co2: 32,
    apa: 1100,
    ron: 450,
  },
  {
    id: "mobilier",
    titlu: "Bibliotecă / Mobilier",
    co2: 28,
    apa: 1600,
    ron: 850,
  },
  {
    id: "chitara",
    titlu: "Chitară acustică",
    co2: 22,
    apa: 950,
    ron: 500,
  },
  {
    id: "oale",
    titlu: "Set oale inox",
    co2: 15,
    apa: 650,
    ron: 280,
  },
  {
    id: "carti",
    titlu: "Cărți & Culegeri",
    co2: 6,
    apa: 320,
    ron: 90,
  },
];

const SELECTIE_INITIALA = {
  bicicleta: 1,
  electronice: 0,
  espressor: 1,
  mobilier: 0,
  chitara: 0,
  oale: 0,
  carti: 0,
};

const SELECTIE_GOALA = Object.fromEntries(
  CATEGORII_CALCULATOR.map((c) => [c.id, 0])
);

const PRAG_ANUAL_CO2 = 250;
const CO2_PER_ARBORE = 21;

const PASI_FLUX = [
  {
    nr: "01",
    titlu: "Explorezi în Tarabe 3D",
    descriere:
      "Parcurgi obiectele reale din cartier pe aleea 3D, în catalogul filtrabil sau pe harta județelor din România.",
    to: "/produse",
    cta: "Deschide târgul",
    icon: IconGrid,
  },
  {
    nr: "02",
    titlu: "Inspectezi 360° & Negociezi",
    descriere:
      "Rotești piesa în scena 3D, verifici fotografiile reale, propui un schimb (troc) sau un alt preț și scrii direct proprietarului.",
    to: "/conversatii",
    cta: "Vezi conversațiile",
    icon: IconEye,
  },
  {
    nr: "03",
    titlu: "Rezervi 24h sau Comanzi",
    descriere:
      "Blochezi gratuit anunțul pentru 24 de ore cu oră de întâlnire sau finalizezi rapid comanda prin coș și checkout.",
    to: "/cos",
    cta: "Mergi la coș",
    icon: IconCart,
  },
  {
    nr: "04",
    titlu: "Predai în cartier, 0% comision",
    descriere:
      "Întâlnire directă între vecini, fără taxe ascunse. În profilul tău rămân istoricul comenzilor și impactul total de CO₂ evitat.",
    to: "/cont",
    cta: "Deschide vitrina ta",
    icon: IconShield,
  },
];

const INTREBARI_FAQ = [
  {
    id: "comision",
    intrebare: "De ce este 0% comision pe Târg Local?",
    raspuns:
      "Târg Local este construit ca o infrastructură civică pentru circulația obiectelor utile în comunități locale. Nu percepem procent din vânzări, nici taxe de listare sau promovare forțată — întreaga valoare rămâne la oamenii care oferă o a doua viață obiectelor.",
  },
  {
    id: "rezervare",
    intrebare: "Cum funcționează rezervarea gratuită de 24 de ore?",
    raspuns:
      "Pe pagina oricărui produs disponibil poți activa o rezervare temporară de 24 de ore, alegând intervalul și locul preferat pentru întâlnire. Pe durata celor 24 de ore anunțul apare marcat ca rezervat, iar cronometrul rămâne vizibil transparent pentru toată lumea.",
  },
  {
    id: "troc",
    intrebare: "Cum pot propune un schimb (troc) sau un alt preț?",
    raspuns:
      "Direct din pagina de detaliu a produsului, în secțiunea de oferte și schimburi, poți trimite o contraofertă de preț sau poți propune unul dintre obiectele tale la schimb. Mesajele rapide se sincronizează automat în pagina Conversații ca să poți continua discuția ușor.",
  },
  {
    id: "checkout",
    intrebare: "Când este necesară plata cu cardul la checkout?",
    raspuns:
      "Plata cu cardul în pasul final de checkout este activată exclusiv pentru comenzile cu valoare totală mai mare de 1 RON. Pentru donații, predări gratuite sau schimburi cu total ≤ 1 RON nu se solicită date bancare — confirmarea se face instant prin Eco-Pass, direct pentru predarea locală.",
  },
  {
    id: "co2",
    intrebare: "Cum este estimat impactul de CO₂ pentru fiecare obiect?",
    raspuns:
      "Fiecare anunț este încadrat automat pe categorie (mobilitate, electronice, electrocasnice, mobilier, bucătărie, lectură sau modă circulară) folosind valori medii conservatoare de emisii din ciclul de fabricație evitate prin reutilizare. Astfel, cifrele afișate în catalog, pe profil și în calculator sunt transparente și comparabile.",
  },
];

function AnimatedMetric({ value, decimals = 0 }) {
  const prefersReduced = useReducedMotion();
  const motionVal = useMotionValue(value);
  const springVal = useSpring(motionVal, {
    stiffness: 220,
    damping: 30,
    mass: 0.6,
  });
  const display = useTransform(springVal, (latest) => {
    if (decimals > 0) {
      return Number(latest).toLocaleString("ro-RO", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    }
    return Math.round(latest).toLocaleString("ro-RO");
  });

  useEffect(() => {
    if (prefersReduced) {
      motionVal.jump(value);
    } else {
      motionVal.set(value);
    }
  }, [value, prefersReduced, motionVal]);

  if (prefersReduced) {
    return (
      <span>
        {decimals > 0
          ? Number(value).toLocaleString("ro-RO", {
              minimumFractionDigits: decimals,
              maximumFractionDigits: decimals,
            })
          : Math.round(value).toLocaleString("ro-RO")}
      </span>
    );
  }

  return <motion.span>{display}</motion.span>;
}

export default function DesprePage() {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { user, verificare } = useAuth();
  const activeUserId = user?.id ?? null;

  const [produseState, setProduseState] = useState({
    userId: null,
    items: [],
    error: false,
  });

  const [cantitati, setCantitati] = useState(SELECTIE_INITIALA);
  const [openFaqId, setOpenFaqId] = useState(INTREBARI_FAQ[0].id);

  useEffect(() => {
    if (!activeUserId) return undefined;
    let ignore = false;

    fetchProduse()
      .then((data) => {
        if (ignore) return;
        setProduseState({
          userId: activeUserId,
          items: Array.isArray(data) ? data : [],
          error: false,
        });
      })
      .catch(() => {
        if (ignore) return;
        setProduseState({
          userId: activeUserId,
          items: [],
          error: true,
        });
      });

    return () => {
      ignore = true;
    };
  }, [activeUserId]);

  const areDateCurent = Boolean(
    activeUserId && produseState.userId === activeUserId
  );
  const produse = useMemo(
    () => (areDateCurent ? produseState.items : []),
    [areDateCurent, produseState.items]
  );
  const loadingStats = Boolean(verificare || (activeUserId && !areDateCurent));
  const statsError = Boolean(areDateCurent && produseState.error);
  const esteNeautentificat = !verificare && !activeUserId;

  const stats = useMemo(() => {
    const total = produse.length;
    const active = produse.filter((p) => !p.gata).length;
    const judeteActive = new Set(
      produse.map((p) => detecteazaJudet(p.zona)).filter(Boolean)
    ).size;
    const totalCo2 = produse.reduce(
      (sum, p) => sum + calculeazaImpactEco(p).co2Kg,
      0
    );
    const valoareSalvata = Math.round(
      produse.reduce((sum, p) => sum + extragePret(p), 0)
    );

    return { total, active, judeteActive, totalCo2, valoareSalvata };
  }, [produse]);

  const calcTotals = useMemo(() => {
    return CATEGORII_CALCULATOR.reduce(
      (acc, cat) => {
        const qty = cantitati[cat.id] ?? 0;
        if (qty <= 0) return acc;
        return {
          obiecte: acc.obiecte + qty,
          co2: acc.co2 + qty * cat.co2,
          apa: acc.apa + qty * cat.apa,
          ron: acc.ron + qty * cat.ron,
        };
      },
      { obiecte: 0, co2: 0, apa: 0, ron: 0 }
    );
  }, [cantitati]);

  const arboriEchivalent = calcTotals.co2 / CO2_PER_ARBORE;
  const progressRatio = Math.min(1, calcTotals.co2 / PRAG_ANUAL_CO2);
  const progressPct = Math.round(progressRatio * 100);

  function modificaCantitate(id, delta) {
    setCantitati((prev) => {
      const curent = prev[id] ?? 0;
      const urmator = Math.max(0, Math.min(20, curent + delta));
      if (urmator === curent) return prev;
      return { ...prev, [id]: urmator };
    });
  }

  function reseteazaCalculator() {
    setCantitati(SELECTIE_GOALA);
  }

  function toggleFaq(id) {
    setOpenFaqId((prev) => (prev === id ? null : id));
  }

  const statItems = [
    {
      id: "anunturi",
      eticheta: "Anunțuri în circulație",
      valoare: loadingStats ? "—" : stats.total.toLocaleString("ro-RO"),
      subnota: loadingStats
        ? "Se sincronizează…"
        : statsError
          ? "Server local indisponibil"
          : `${stats.active} disponibile acum`,
      icon: IconPackage,
      tone: "neutral",
    },
    {
      id: "judete",
      eticheta: "Județe active",
      valoare: loadingStats ? "—" : stats.judeteActive.toLocaleString("ro-RO"),
      subnota: "rețea locală verificată",
      icon: IconMapPin,
      tone: "bronze",
    },
    {
      id: "co2",
      eticheta: "CO₂ evitat împreună",
      valoare: loadingStats
        ? "—"
        : `−${stats.totalCo2.toLocaleString("ro-RO")} kg`,
      subnota: "calculat per obiect",
      icon: IconLeaf,
      tone: "sage",
    },
    {
      id: "valoare",
      eticheta: "Valoare salvată",
      valoare: loadingStats
        ? "—"
        : `~${stats.valoareSalvata.toLocaleString("ro-RO")} RON`,
      subnota: "0% comision platformă",
      icon: IconShield,
      tone: "bronze",
    },
  ];

  return (
    <div className={styles.page}>
      {/* Secțiunea 1 — Hero Editorial Amplu (46% Manifest / 54% RomaniaRelief3D) */}
      <section className={styles.hero} aria-labelledby="despre-hero-title">
        <motion.div
          className={styles.heroManifest}
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.56, ease: EASE_EXPO }}
        >
          <span className={styles.eyebrow}>
            <IconLeaf size={14} className={styles.eyebrowIcon} />
            <span>Economie circulară în România</span>
          </span>

          <h1 id="despre-hero-title" className={styles.heroTitle}>
            Obiecte reale, a doua viață — direct între vecini.
          </h1>

          <p className={styles.heroLead}>
            Târg Local reunește anunțuri reale din comunități din toată România —
            vânzări corecte, schimburi directe și donații utile. Inspectezi
            obiectele în 3D, discuți fără intermediari și predai în cartier, cu
            0% comision.
          </p>

          <div className={styles.heroActions}>
            <Link to="/produse" className={`btn ${styles.ctaPrimary}`}>
              <span>Explorează tarabele 3D</span>
              <IconArrowRight size={15} />
            </Link>
            <Link to="/cont" className={styles.ctaSecondary}>
              <span>Deschide vitrina ta</span>
            </Link>
          </div>

          <ul className={styles.heroPrinciples} aria-label="Principii Târg Local">
            <li>
              <IconCheck size={14} className={styles.principleIcon} />
              <span>0% comision</span>
            </li>
            <li>
              <IconClock size={14} className={styles.principleIcon} />
              <span>Rezervare 24h gratuită</span>
            </li>
            <li>
              <IconMapPin size={14} className={styles.principleIcon} />
              <span>Predare în cartier</span>
            </li>
          </ul>
        </motion.div>

        <motion.div
          className={styles.heroVisual}
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.62, delay: 0.08, ease: EASE_EXPO }}
        >
          <RomaniaRelief3D
            produse={produse}
            onExploreProduse={(countyKey) => {
              if (typeof countyKey === "string" && countyKey.trim()) {
                navigate(`/produse?judet=${encodeURIComponent(countyKey.trim())}`);
              } else {
                navigate("/produse");
              }
            }}
          />
        </motion.div>
      </section>

      {/* Secțiunea 2 — Bandă de 4 Cifre LIVE din baza de date */}
      <section className={styles.statsSection} aria-label="Indicatori live Târg Local">
        <div className={styles.statsBarHeader}>
          <span className={styles.liveBadge}>
            <span className={styles.liveDot} aria-hidden="true" />
            <span>Date live din registrul de anunțuri</span>
          </span>
          <span className={styles.statsCaption}>
            {esteNeautentificat
              ? "Disponibil după autentificare"
              : "Actualizat automat din baza comunității"}
          </span>
        </div>

        {esteNeautentificat ? (
          <div className={styles.statCell}>
            <p className="info">
              Autentifică-te pentru a vedea indicatorii live ai contului tău.
            </p>
            <Link to="/login" className={styles.stepLink}>
              <span>Autentificare</span>
              <IconArrowRight size={14} className={styles.stepArrow} />
            </Link>
          </div>
        ) : (
          <div className={styles.statsGrid}>
            {statItems.map((item) => {
              const IconComp = item.icon;
              return (
                <article key={item.id} className={styles.statCell}>
                  <div className={styles.statHead}>
                    <span className={styles.statLabel}>{item.eticheta}</span>
                    <span
                      className={
                        item.tone === "sage"
                          ? `${styles.statIcon} ${styles.statIconSage}`
                          : item.tone === "bronze"
                            ? `${styles.statIcon} ${styles.statIconBronze}`
                            : styles.statIcon
                      }
                    >
                      <IconComp size={16} />
                    </span>
                  </div>
                  <strong className={styles.statValue}>{item.valoare}</strong>
                  <span className={styles.statSub}>{item.subnota}</span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Secțiunea 3 — Calculator Interactiv de Impact */}
      <section
        className={styles.sectionBlock}
        aria-labelledby="calculator-impact-title"
      >
        <header className={styles.sectionHeader}>
          <span className={styles.sectionEyebrow}>Simulator de impact</span>
          <h2 id="calculator-impact-title" className={styles.sectionTitle}>
            Cât economisești prin reutilizare?
          </h2>
          <p className={styles.sectionSubtitle}>
            Alege obiectele pe care le-ai prelua local în loc să le cumperi noi.
            Estimarea combină emisiile de fabricație evitate, apa salvată și
            diferența medie față de prețul de magazin.
          </p>
        </header>

        <div className={styles.calcGrid}>
          <div className={styles.calcListPanel}>
            <div className={styles.calcListTop}>
              <div className={styles.calcListHeading}>
                <h3>Categorii de obiecte</h3>
                <span className={styles.calcListMeta}>
                  {calcTotals.obiecte}{" "}
                  {calcTotals.obiecte === 1 ? "selectat" : "selectate"}
                </span>
              </div>
              <button
                type="button"
                className={styles.resetBtn}
                onClick={reseteazaCalculator}
                disabled={calcTotals.obiecte === 0}
              >
                Resetează
              </button>
            </div>

            <ul className={styles.calcRows}>
              {CATEGORII_CALCULATOR.map((cat) => {
                const qty = cantitati[cat.id] ?? 0;
                const isActive = qty > 0;

                return (
                  <li
                    key={cat.id}
                    className={
                      isActive
                        ? `${styles.calcRow} ${styles.calcRowActive}`
                        : styles.calcRow
                    }
                  >
                    <div className={styles.calcRowInfo}>
                      <span className={styles.calcRowTitle}>{cat.titlu}</span>
                      <span className={styles.calcRowSpecs}>
                        {cat.co2} kg CO₂ · {cat.apa.toLocaleString("ro-RO")} L
                        apă · {cat.ron.toLocaleString("ro-RO")} RON
                      </span>
                    </div>

                    <div
                      className={styles.stepper}
                      role="group"
                      aria-label={`Cantitate pentru ${cat.titlu}`}
                    >
                      <button
                        type="button"
                        className={styles.stepBtn}
                        onClick={() => modificaCantitate(cat.id, -1)}
                        disabled={qty === 0}
                        aria-label={`Scade cantitatea pentru ${cat.titlu}`}
                      >
                        −
                      </button>
                      <span
                        className={styles.stepCount}
                        aria-live="polite"
                      >
                        {qty}
                      </span>
                      <button
                        type="button"
                        className={styles.stepBtn}
                        onClick={() => modificaCantitate(cat.id, 1)}
                        disabled={qty >= 20}
                        aria-label={`Crește cantitatea pentru ${cat.titlu}`}
                      >
                        +
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <aside
            className={styles.calcSummaryPanel}
            aria-label="Rezultat estimat al economiei prin reutilizare"
          >
            <div className={styles.calcSummaryBody}>
              <div className={styles.calcSummaryTop}>
                <span className={styles.calcSummaryEyebrow}>
                  Total estimat salvat
                </span>
                <span className={styles.calcSummaryPill}>
                  {calcTotals.obiecte}{" "}
                  {calcTotals.obiecte === 1 ? "obiect" : "obiecte"}
                </span>
              </div>

              <div className={styles.calcPrimaryMetric}>
                <div className={styles.calcPrimaryRow}>
                  <strong className={styles.calcBigNumber}>
                    <AnimatedMetric value={calcTotals.co2} />
                  </strong>
                  <span className={styles.calcBigUnit}>kg CO₂ evitați</span>
                </div>
                <p className={styles.calcTreesLine}>
                  <IconLeaf size={15} className={styles.calcLeafIcon} />
                  <span>
                    Echivalent cu{" "}
                    <strong className={styles.calcInlineNum}>
                      <AnimatedMetric value={arboriEchivalent} decimals={1} />
                    </strong>{" "}
                    arbori maturi / an
                  </span>
                </p>
              </div>

              <div className={styles.calcSecondaryGrid}>
                <div className={styles.calcSecondaryCell}>
                  <span className={styles.calcSecondaryLabel}>
                    Litri de apă salvați
                  </span>
                  <strong className={styles.calcSecondaryValue}>
                    <AnimatedMetric value={calcTotals.apa} /> L
                  </strong>
                </div>
                <div className={styles.calcSecondaryCell}>
                  <span className={styles.calcSecondaryLabel}>
                    RON economisiți față de nou
                  </span>
                  <strong className={styles.calcSecondaryValue}>
                    <AnimatedMetric value={calcTotals.ron} /> RON
                  </strong>
                </div>
              </div>

              <div className={styles.calcProgressBlock}>
                <div className={styles.calcProgressMeta}>
                  <span>Prag circular anual ({PRAG_ANUAL_CO2} kg CO₂)</span>
                  <strong className={styles.calcProgressPct}>
                    {progressPct}%
                  </strong>
                </div>
                <div
                  className={styles.calcProgressTrack}
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progres către pragul anual de 250 kg CO₂ evitați"
                >
                  <motion.span
                    className={styles.calcProgressFill}
                    initial={false}
                    animate={{ scaleX: progressRatio }}
                    transition={
                      prefersReduced
                        ? { duration: 0.01 }
                        : { duration: 0.45, ease: EASE_EXPO }
                    }
                  />
                </div>
              </div>
            </div>

            <div className={styles.calcSummaryFooter}>
              <Link to="/produse" className={styles.calcCta}>
                <span>Găsește aceste obiecte în târg</span>
                <IconArrowRight size={15} />
              </Link>
            </div>
          </aside>
        </div>
      </section>

      {/* Secțiunea 4 — Fluxul Real în 4 Pași (01 → 04) */}
      <section className={styles.sectionBlock} aria-labelledby="flux-pasi-title">
        <header className={styles.sectionHeader}>
          <span className={styles.sectionEyebrow}>Fluxul real</span>
          <h2 id="flux-pasi-title" className={styles.sectionTitle}>
            De la descoperire la predare, în patru pași
          </h2>
        </header>

        <ol className={styles.stepsGrid}>
          {PASI_FLUX.map((pas) => {
            const StepIcon = pas.icon;
            return (
              <li key={pas.nr} className={styles.stepCard}>
                <div className={styles.stepTop}>
                  <span className={styles.stepNumber}>{pas.nr}</span>
                  <span className={styles.stepIconBox}>
                    <StepIcon size={17} />
                  </span>
                </div>

                <div className={styles.stepBody}>
                  <h3 className={styles.stepTitle}>{pas.titlu}</h3>
                  <p className={styles.stepDesc}>{pas.descriere}</p>
                </div>

                <Link to={pas.to} className={styles.stepLink}>
                  <span>{pas.cta}</span>
                  <IconArrowRight size={14} className={styles.stepArrow} />
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Secțiunea 5 — Întrebări Frecvente (FAQ Acordeon Minimalist) */}
      <section className={styles.faqSection} aria-labelledby="faq-title">
        <div className={styles.faqIntro}>
          <span className={styles.sectionEyebrow}>Întrebări frecvente</span>
          <h2 id="faq-title" className={styles.sectionTitle}>
            Reguli clare, fără litere mici
          </h2>
          <p className={styles.sectionSubtitle}>
            Cum funcționează comisioanele, rezervarea de 24 de ore, trocul,
            checkout-ul și estimarea impactului de mediu.
          </p>
        </div>

        <div className={styles.faqList}>
          {INTREBARI_FAQ.map((item, idx) => {
            const isOpen = openFaqId === item.id;
            const triggerId = `faq-trigger-${item.id}`;
            const panelId = `faq-panel-${item.id}`;
            const numar = String(idx + 1).padStart(2, "0");

            return (
              <div
                key={item.id}
                className={
                  isOpen
                    ? `${styles.faqItem} ${styles.faqItemOpen}`
                    : styles.faqItem
                }
              >
                <h3 className={styles.faqHeading}>
                  <button
                    type="button"
                    id={triggerId}
                    className={styles.faqTrigger}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleFaq(item.id)}
                  >
                    <span className={styles.faqIndex}>{numar}</span>
                    <span className={styles.faqQuestion}>{item.intrebare}</span>
                    <span
                      className={
                        isOpen
                          ? `${styles.faqIcon} ${styles.faqIconOpen}`
                          : styles.faqIcon
                      }
                      aria-hidden="true"
                    >
                      <IconPlus size={18} />
                    </span>
                  </button>
                </h3>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className={styles.faqPanel}
                      initial={
                        prefersReduced ? false : { opacity: 0, height: 0 }
                      }
                      animate={{ opacity: 1, height: "auto" }}
                      exit={
                        prefersReduced ? undefined : { opacity: 0, height: 0 }
                      }
                      transition={{ duration: 0.3, ease: EASE_EXPO }}
                    >
                      <p className={styles.faqAnswer}>{item.raspuns}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
