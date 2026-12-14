import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { fetchProduse } from "../api.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { EASE_EXPO, ETICHETE_LABEL } from "../constants.js";
import {
  IconArrowRight,
  IconCart,
  IconClose,
  IconGrid,
  IconMoon,
  IconPackage,
  IconSearch,
  IconSparkles,
  IconSun,
} from "./Icons.jsx";
import styles from "./CommandPalette.module.css";

export default function CommandPalette({
  deschis,
  onInchide,
  tema,
  onSchimbaTema,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [produseState, setProduseState] = useState({ userId: null, items: [] });
  const [indexActiv, setIndexActiv] = useState(0);

  const activeUserId = user?.id ?? null;
  const produseActive = useMemo(
    () => (activeUserId && produseState.userId === activeUserId ? produseState.items : []),
    [activeUserId, produseState]
  );

  useEffect(() => {
    if (!deschis) return;

    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    function handleWindowKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        setQuery("");
        setIndexActiv(0);
        onInchide();
      }
    }
    window.addEventListener("keydown", handleWindowKeyDown);

    let ignore = false;
    if (activeUserId) {
      fetchProduse()
        .then((lista) => {
          if (!ignore && Array.isArray(lista)) {
            setProduseState({ userId: activeUserId, items: lista });
          }
        })
        .catch(() => {
          // opțional dacă API-ul e oprit
        });
    }

    return () => {
      ignore = true;
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleWindowKeyDown);
    };
  }, [deschis, activeUserId, onInchide]);

  const actiuniRapide = useMemo(() => {
    const publice = [
      {
        id: "nav-despre",
        tip: "actiune",
        titlu: "Despre Târg Local",
        subtitlu: "Economie circulară în comunitate",
        icon: IconSparkles,
        executa: () => navigate("/despre"),
      },
      {
        id: "toggle-tema",
        tip: "actiune",
        titlu:
          tema === "dark"
            ? "Comută la tema luminoasă"
            : "Comută la tema întunecată",
        subtitlu: "Aspect vizual light / dark",
        icon: tema === "dark" ? IconSun : IconMoon,
        executa: () => onSchimbaTema(),
      },
    ];

    if (!activeUserId) {
      return [
        publice[0],
        {
          id: "nav-login",
          tip: "actiune",
          titlu: "Autentificare",
          subtitlu: "Intră în contul tău Târg Local",
          icon: IconArrowRight,
          executa: () => navigate("/login"),
        },
        {
          id: "nav-register",
          tip: "actiune",
          titlu: "Cont nou",
          subtitlu: "Creează un cont gratuit în comunitate",
          icon: IconGrid,
          executa: () => navigate("/register"),
        },
        publice[1],
      ];
    }

    return [
      {
        id: "nav-home",
        tip: "actiune",
        titlu: "Explorează anunțurile",
        subtitlu: "Catalogul de produse & hartă",
        icon: IconGrid,
        executa: () => navigate("/produse"),
      },
      {
        id: "nav-conversatii",
        tip: "actiune",
        titlu: "Conversații cu vânzătorii",
        subtitlu: "Omuleț 3D & telefon cu mesaje salvate",
        icon: IconPackage,
        executa: () => navigate("/conversatii"),
      },
      {
        id: "nav-cos",
        tip: "actiune",
        titlu: "Deschide coșul meu",
        subtitlu: "Verifică produsele și finalizează",
        icon: IconCart,
        executa: () => navigate("/cos"),
      },
      {
        id: "nav-cont",
        tip: "actiune",
        titlu: "Contul meu & impact CO₂",
        subtitlu: "Comenzi, favorite, rezervări",
        icon: IconPackage,
        executa: () => navigate("/cont"),
      },
      ...publice,
    ];
  }, [activeUserId, navigate, onSchimbaTema, tema]);

  const rezultate = useMemo(() => {
    const q = query.trim().toLowerCase();

    const produsePotrivite = produseActive
      .filter((p) => {
        if (!q) return true;
        return (
          (p.titlu ?? "").toLowerCase().includes(q) ||
          (p.zona ?? "").toLowerCase().includes(q) ||
          (p.eticheta ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 6 : 4)
      .map((p) => ({
        id: `prod-${p.id}`,
        tip: "produs",
        titlu: p.titlu,
        subtitlu: `${p.zona ?? "Local"} • ${ETICHETE_LABEL[p.eticheta] ?? p.eticheta}`,
        pret: p.pret ?? "Gratuit",
        imagine: p.imagine,
        executa: () => navigate(`/produse/${p.id}`),
      }));

    const actiuniPotrivite = actiuniRapide.filter((a) => {
      if (!q) return true;
      return (
        a.titlu.toLowerCase().includes(q) ||
        a.subtitlu.toLowerCase().includes(q)
      );
    });

    return [...produsePotrivite, ...actiuniPotrivite];
  }, [actiuniRapide, navigate, produseActive, query]);

  const indexSigur =
    rezultate.length === 0 ? 0 : Math.min(indexActiv, rezultate.length - 1);

  function inchideCurat() {
    setQuery("");
    setIndexActiv(0);
    onInchide();
  }

  function executaItem(item) {
    if (!item) return;
    inchideCurat();
    item.executa();
  }

  function handleKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      inchideCurat();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (rezultate.length > 0) {
        setIndexActiv((prev) => (prev + 1) % rezultate.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (rezultate.length > 0) {
        setIndexActiv((prev) => (prev - 1 + rezultate.length) % rezultate.length);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      executaItem(rezultate[indexSigur]);
    }
  }

  return (
    <AnimatePresence>
      {deschis && (
        <motion.div
          className={styles.backdrop}
          onClick={inchideCurat}
          role="dialog"
          aria-modal="true"
          aria-label="Căutare rapidă și comenzi"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className={styles.panel}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.22, ease: EASE_EXPO }}
          >
            <div className={styles.searchHeader}>
              <IconSearch size={18} className={styles.searchIcon} />
              <input
                ref={inputRef}
                type="text"
                className={styles.input}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIndexActiv(0);
                }}
                placeholder="Caută un produs, o zonă sau o acțiune rapidă..."
                aria-label="Caută un produs sau o comandă"
                aria-activedescendant={
                  rezultate[indexSigur] ? `cmd-opt-${rezultate[indexSigur].id}` : undefined
                }
              />
              <button
                type="button"
                className={styles.closeBtn}
                onClick={inchideCurat}
                aria-label="Închide căutarea rapidă"
              >
                <IconClose size={15} />
              </button>
            </div>

            <div className={styles.results}>
              {rezultate.length === 0 ? (
                <p className={styles.emptyMsg}>
                  Nu am găsit rezultate pentru „{query}”.
                </p>
              ) : (
                <ul className={styles.list} role="listbox">
                  {rezultate.map((item, idx) => {
                    const esteActiv = idx === indexSigur;
                    const IconComp = item.icon;
                    return (
                      <li
                        key={item.id}
                        id={`cmd-opt-${item.id}`}
                        role="option"
                        aria-selected={esteActiv}
                      >
                        <button
                          type="button"
                          className={
                            esteActiv
                              ? `${styles.row} ${styles.rowActive}`
                              : styles.row
                          }
                          onMouseEnter={() => setIndexActiv(idx)}
                          onClick={() => executaItem(item)}
                        >
                          {item.tip === "produs" ? (
                            item.imagine ? (
                              <img
                                src={item.imagine}
                                alt=""
                                className={styles.thumb}
                              />
                            ) : (
                              <span className={styles.iconBox}>
                                <IconPackage size={16} />
                              </span>
                            )
                          ) : (
                            <span className={styles.iconBox}>
                              <IconComp size={16} />
                            </span>
                          )}

                          <div className={styles.rowText}>
                            <strong>{item.titlu}</strong>
                            <span>{item.subtitlu}</span>
                          </div>

                          <div className={styles.rowRight}>
                            {item.pret && (
                              <span className={styles.rowPrice}>{item.pret}</span>
                            )}
                            <IconArrowRight size={14} className={styles.rowArrow} />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className={styles.footer}>
              <span>
                <kbd>↑</kbd> <kbd>↓</kbd> navigare
              </span>
              <span>
                <kbd>Enter</kbd> deschide
              </span>
              <span>
                <kbd>Esc</kbd> închide
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
