import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { fetchProduse, fetchProduseComunitate } from "../api.js";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  extragePret,
  obtinePretAfisat,
  rotunjesteRon,
  urlProdus,
} from "../constants.js";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconHeart,
  IconLeaf,
  IconMapPin,
  IconPackage,
  IconPlus,
  IconShield,
  IconTrash,
} from "../components/Icons.jsx";
import CartScene3D from "../components/CartScene3D.jsx";
import Receipt3D from "../components/Receipt3D.jsx";
import styles from "./CosPage.module.css";

function badgeClassPentruEticheta(eticheta) {
  if (eticheta === "Donatie") return "badge badge-donatie";
  if (eticheta === "Schimb") return "badge badge-schimb";
  return "badge badge-vanzare";
}

function extrageOrasZona(zona) {
  const curat = String(zona ?? "").trim();
  if (!curat) return "Local";
  const prima = curat.split(",")[0].trim();
  if (/^sector\s*[1-6]/i.test(prima)) return "București";
  return prima || "Local";
}

export default function CosPage({
  cos,
  favorite = [],
  onToggleFavorite,
  onAdaugaInCos,
  onActualizeazaCantitate,
  onScoateDinCos,
  onGolesteCos,
}) {
  const navigate = useNavigate();
  const [highlightedId, setHighlightedId] = useState(null);
  const [sugestii, setSugestii] = useState([]);
  const [seIncarcaSugestii, setSeIncarcaSugestii] = useState(false);
  const cardRefs = useRef(new Map());

  const esteGol = cos.length === 0;

  // Încarcă 4 sugestii disponibile din târg când coșul este gol
  useEffect(() => {
    if (!esteGol) return undefined;
    let anulat = false;
    const startTimer = setTimeout(() => {
      if (!anulat) setSeIncarcaSugestii(true);
    }, 0);

    fetchProduseComunitate()
      .catch(() => [])
      .then(async (listaComunitate) => {
        const disponibileCom = Array.isArray(listaComunitate)
          ? listaComunitate.filter((p) => !p.gata)
          : [];
        if (disponibileCom.length > 0) return disponibileCom;
        const listaProprie = await fetchProduse();
        return Array.isArray(listaProprie)
          ? listaProprie.filter((p) => !p.gata)
          : [];
      })
      .then((disponibile) => {
        if (anulat) return;
        setSugestii(disponibile.slice(0, 4));
        setSeIncarcaSugestii(false);
      })
      .catch(() => {
        if (anulat) return;
        setSugestii([]);
        setSeIncarcaSugestii(false);
      });

    return () => {
      anulat = true;
      clearTimeout(startTimer);
    };
  }, [esteGol]);

  const totalProduse = useMemo(
    () => cos.reduce((sum, item) => sum + item.cantitate, 0),
    [cos]
  );

  const totalPret = useMemo(
    () =>
      rotunjesteRon(
        cos.reduce((sum, item) => sum + extragePret(item) * item.cantitate, 0)
      ),
    [cos]
  );

  const totalCo2 = useMemo(
    () =>
      cos.reduce(
        (sum, item) => sum + calculeazaImpactEco(item).co2Kg * item.cantitate,
        0
      ),
    [cos]
  );

  const zoneUniceCount = useMemo(() => {
    const set = new Set(cos.map((item) => extrageOrasZona(item.zona)));
    return set.size;
  }, [cos]);

  const handleHoverItem = useCallback((id) => {
    setHighlightedId(id);
  }, []);

  const handleSelectItem = useCallback((id) => {
    setHighlightedId(id);
    if (id === null) return;
    const node = cardRefs.current.get(String(id));
    if (node && typeof node.scrollIntoView === "function") {
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, []);

  const handleGolesteCos = useCallback(() => {
    setHighlightedId(null);
    onGolesteCos?.();
  }, [onGolesteCos]);

  // Un singur arbore JSX — <CartScene3D /> rămâne montat permanent (zero remount WebGL)
  return (
    <div className={styles.page}>
      <header className={styles.showroomHeader}>
        <div className={styles.headerLeft}>
          <Link to="/produse" className={styles.backBreadcrumb}>
            <IconArrowLeft size={14} />
            <span>Înapoi la târg</span>
          </Link>
          <h1 className={styles.pageTitle}>Coșul tău</h1>
        </div>

        <div className={styles.headerPills}>
          {esteGol ? (
            <span className={styles.metricPill}>
              <IconPackage size={13} />
              <span>0 articole</span>
            </span>
          ) : (
            <>
              <span className={styles.metricPill}>
                <IconPackage size={13} />
                <span>
                  {totalProduse} {totalProduse === 1 ? "articol" : "articole"}
                </span>
              </span>
              <span className={styles.metricPill}>
                <IconMapPin size={13} />
                <span>
                  {zoneUniceCount}{" "}
                  {zoneUniceCount === 1 ? "zonă locală" : "zone locale"}
                </span>
              </span>
              <span className={`${styles.metricPill} ${styles.metricPillEco}`}>
                <IconLeaf size={13} />
                <span>−{totalCo2} kg CO₂</span>
              </span>
            </>
          )}
        </div>
      </header>

      <div className={`${styles.grid} ${esteGol ? styles.gridEmpty : ""}`}>
        <div className={styles.mainColumn}>
          <motion.div
            className={styles.stageShowcase}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE_EXPO }}
          >
            <CartScene3D
              cos={cos}
              highlightedId={highlightedId}
              onHoverItem={handleHoverItem}
              onSelectItem={handleSelectItem}
            />
          </motion.div>

          {!esteGol && (
            <section
              className={styles.listSection}
              aria-label="Produsele din coș"
            >
              <div className={styles.listHeader}>
                <h2 className={styles.listHeading}>Obiecte în coș</h2>
                <span className={styles.listCount}>
                  {cos.length}{" "}
                  {cos.length === 1 ? "anunț distinct" : "anunțuri distincte"}
                </span>
              </div>

              <ul className={styles.items}>
                <AnimatePresence initial={false}>
                  {cos.map((item) => {
                    const pretUnitar = rotunjesteRon(extragePret(item));
                    const subtotal = rotunjesteRon(pretUnitar * item.cantitate);
                    const ecoItem = calculeazaImpactEco(item);
                    const itemCo2 = ecoItem.co2Kg * item.cantitate;
                    const isHighlighted =
                      highlightedId !== null &&
                      String(highlightedId) === String(item.id);
                    const isFav = favorite.some(
                      (favId) => String(favId) === String(item.id)
                    );

                    return (
                      <motion.li
                        key={item.id}
                        ref={(el) => {
                          if (el) {
                            cardRefs.current.set(String(item.id), el);
                          } else {
                            cardRefs.current.delete(String(item.id));
                          }
                        }}
                        layout="position"
                        className={`${styles.itemCard} ${
                          isHighlighted ? styles.itemCardHighlighted : ""
                        }`}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -24, scale: 0.97 }}
                        transition={{ duration: 0.28, ease: EASE_EXPO }}
                        onMouseEnter={() => handleHoverItem(item.id)}
                        onMouseLeave={() => handleHoverItem(null)}
                        onFocus={() => handleHoverItem(item.id)}
                        onBlur={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget)) {
                            handleHoverItem(null);
                          }
                        }}
                      >
                        <Link
                          to={urlProdus(item)}
                          className={styles.thumbLink}
                        >
                          {item.imagine ? (
                            <img
                              src={item.imagine}
                              alt={item.titlu}
                              className={styles.thumb}
                            />
                          ) : (
                            <div className={styles.thumbFallback}>
                              <IconPackage size={24} />
                            </div>
                          )}
                        </Link>

                        <div className={styles.itemInfo}>
                          <div className={styles.itemBadgesRow}>
                            <span
                              className={badgeClassPentruEticheta(
                                item.eticheta
                              )}
                            >
                              {ETICHETE_LABEL[item.eticheta] ?? item.eticheta}
                            </span>
                            <span className={styles.itemEcoBadge}>
                              <IconLeaf size={12} />
                              <span>−{itemCo2} kg CO₂</span>
                            </span>
                          </div>

                          <Link
                            to={urlProdus(item)}
                            className={styles.itemTitle}
                          >
                            {item.titlu}
                          </Link>

                          <span className={styles.itemZone}>
                            <IconMapPin size={13} />
                            <span>
                              {item.zona ?? "Locație nespecificată"}
                            </span>
                          </span>

                          <div className={styles.priceRow}>
                            {item.cantitate > 1 && pretUnitar > 0 ? (
                              <>
                                <strong className={styles.itemSubtotal}>
                                  {subtotal} RON
                                </strong>
                                <span className={styles.itemUnitNote}>
                                  ({pretUnitar} RON / buc)
                                </span>
                              </>
                            ) : (
                              <strong className={styles.itemSubtotal}>
                                {subtotal > 0
                                  ? `${subtotal} RON`
                                  : obtinePretAfisat(item)}
                              </strong>
                            )}
                          </div>
                        </div>

                        <div className={styles.itemControls}>
                          <div className={styles.qtyGroup}>
                            <button
                              type="button"
                              onClick={() =>
                                onActualizeazaCantitate(item.id, -1)
                              }
                              aria-label={`Scade cantitatea pentru ${item.titlu}`}
                            >
                              −
                            </button>
                            <motion.span
                              key={item.cantitate}
                              initial={{ scale: 0.72 }}
                              animate={{ scale: 1 }}
                              transition={SPRING_SNAPPY}
                            >
                              {item.cantitate}
                            </motion.span>
                            <button
                              type="button"
                              onClick={() =>
                                onActualizeazaCantitate(item.id, 1)
                              }
                              aria-label={`Crește cantitatea pentru ${item.titlu}`}
                            >
                              +
                            </button>
                          </div>

                          <div className={styles.itemActionButtons}>
                            {onToggleFavorite && (
                              <button
                                type="button"
                                className={`${styles.favBtn} ${
                                  isFav ? styles.favBtnActive : ""
                                }`}
                                onClick={(e) => onToggleFavorite(item.id, e)}
                                aria-pressed={isFav}
                              >
                                <IconHeart size={13} filled={isFav} />
                                <span>
                                  {isFav
                                    ? "În favorite"
                                    : "Salvează la favorite"}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              className={`btn-danger ${styles.removeBtn}`}
                              onClick={() => onScoateDinCos(item.id)}
                            >
                              <IconTrash size={13} />
                              <span>Elimină</span>
                            </button>
                          </div>
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>

              <div className={styles.trustStrip}>
                <span>
                  <IconCheck size={14} />
                  <span>Predare locală verificată</span>
                </span>
                <span>
                  <IconShield size={14} />
                  <span>0% comision platformă</span>
                </span>
                <span>
                  <IconLeaf size={14} />
                  <span>Impact calculat pe baza categoriei fiecărui obiect</span>
                </span>
              </div>
            </section>
          )}
        </div>

        <div
          className={
            esteGol ? styles.emptyAsideColumn : styles.receiptColumn
          }
        >
          {esteGol ? (
            <motion.div
              className={`panel ${styles.emptyCopyPanel}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: EASE_EXPO }}
            >
              <span className={styles.emptyEyebrow}>Showroom Târg Local</span>
              <h2 className={styles.emptyHeading}>
                Căruciorul tău Boutique este pregătit
              </h2>
              <p className={styles.emptyLead}>
                Alege obiecte din comunitatea locală și urmărește cum fiecare
                model 3D aterizează direct în cărucior, sincronizat live cu
                bonul fiscal și certificatul tău circular.
              </p>

              <ul className={styles.emptyBenefits}>
                <li>
                  <IconShield size={14} />
                  <span>0% comision pentru vânzări, schimburi și donații</span>
                </li>
                <li>
                  <IconMapPin size={14} />
                  <span>Predare directă locală sau livrare organizată</span>
                </li>
                <li>
                  <IconLeaf size={14} />
                  <span>
                    Certificat circular cu impactul tău CO₂ în timp real
                  </span>
                </li>
              </ul>

              <Link to="/produse" className={`btn ${styles.exploreCta}`}>
                <span>Explorează târgul</span>
                <IconArrowRight size={15} />
              </Link>
            </motion.div>
          ) : (
            <Receipt3D
              cos={cos}
              totalProduse={totalProduse}
              totalPret={totalPret}
              totalCo2={totalCo2}
              highlightedId={highlightedId}
              onHoverItem={handleHoverItem}
              onSelectItem={handleSelectItem}
              onCheckout={() => navigate("/checkout")}
              onGolesteCos={handleGolesteCos}
            />
          )}
        </div>
      </div>

      {/* Sugestii rapide din târg cu adăugare directă în căruciorul 3D live */}
      {esteGol && (seIncarcaSugestii || sugestii.length > 0) && (
        <section
          className={styles.suggestionsSection}
          aria-label="Sugestii rapide din târg"
        >
          <div className={styles.suggestionsHeader}>
            <div>
              <span className={styles.sectionEyebrow}>Selecție rapidă</span>
              <h2 className={styles.sectionHeading}>
                Sugestii rapide din târg
              </h2>
            </div>
            <Link to="/produse" className={styles.viewAllLink}>
              <span>Vezi tot catalogul</span>
              <IconArrowRight size={14} />
            </Link>
          </div>

          {seIncarcaSugestii && sugestii.length === 0 ? (
            <div className={styles.suggestionsGrid}>
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className={styles.suggestionSkeleton} />
              ))}
            </div>
          ) : (
            <ul className={styles.suggestionsGrid}>
              {sugestii.map((prod) => {
                const eco = calculeazaImpactEco(prod);
                return (
                  <li key={prod.id} className={styles.suggestionCard}>
                    <Link
                      to={urlProdus(prod)}
                      className={styles.suggestionThumbWrap}
                    >
                      {prod.imagine && (
                        <img
                          src={prod.imagine}
                          alt={prod.titlu}
                          className={styles.suggestionThumb}
                          loading="lazy"
                        />
                      )}
                      <span
                        className={`${badgeClassPentruEticheta(
                          prod.eticheta
                        )} ${styles.suggestionBadge}`}
                      >
                        {ETICHETE_LABEL[prod.eticheta] ?? prod.eticheta}
                      </span>
                    </Link>

                    <div className={styles.suggestionBody}>
                      <Link
                        to={urlProdus(prod)}
                        className={styles.suggestionTitle}
                      >
                        {prod.titlu}
                      </Link>
                      <div className={styles.suggestionMeta}>
                        <span className={styles.suggestionZone}>
                          <IconMapPin size={12} />
                          <span>{prod.zona ?? "Comunitate locală"}</span>
                        </span>
                        <span className={styles.suggestionEco}>
                          <IconLeaf size={12} />
                          <span>−{eco.co2Kg} kg</span>
                        </span>
                      </div>
                      <div className={styles.suggestionFooter}>
                        <strong className={styles.suggestionPrice}>
                          {obtinePretAfisat(prod)}
                        </strong>
                        <button
                          type="button"
                          className={styles.quickAddBtn}
                          onClick={() => onAdaugaInCos?.(prod)}
                        >
                          <IconPlus size={14} />
                          <span>Adaugă în coș</span>
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
