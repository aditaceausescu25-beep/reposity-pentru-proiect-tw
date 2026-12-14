import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import MarketStalls3D from "../components/MarketStalls3D.jsx";
import ProdusForm from "../components/ProdusForm.jsx";
import QuickViewDrawer from "../components/QuickViewDrawer.jsx";
import BarterTriangleModal from "../components/BarterTriangleModal.jsx";
import {
  IconClose,
  IconMapPin,
  IconPlus,
  IconRecycle,
  IconSearch,
} from "../components/Icons.jsx";
import { VelocityMarquee } from "../components/MotionPrimitives.jsx";
import {
  createProdus,
  deleteProdus,
  fetchCategorii,
  fetchProduse,
  fetchProduseComunitate,
  updateProdus,
} from "../api.js";
import {
  construiesteMesajLant,
  creeazaStareTriunghi,
  detecteazaLanturiSchimb,
  salveazaPropunereLantInStorage,
} from "../utils/barterChains.js";
import {
  EASE_EXPO,
  ETICHETE,
  ETICHETE_LABEL,
  calculeazaImpactEco,
  calculeazaPretDinamic,
  detecteazaJudet,
  extragePret,
  normalizeazaJudet,
  urlProdus,
} from "../constants.js";
import styles from "./ProdusePage.module.css";

const JUDETE_NUME = {
  alba: "Alba",
  arad: "Arad",
  arges: "Argeș",
  bacau: "Bacău",
  bihor: "Bihor",
  bistritanasaud: "Bistrița-Năsăud",
  botosani: "Botoșani",
  braila: "Brăila",
  brasov: "Brașov",
  bucuresti: "București",
  buzau: "Buzău",
  calarasi: "Călărași",
  carasseverin: "Caraș-Severin",
  cluj: "Cluj",
  constanta: "Constanța",
  covasna: "Covasna",
  dambovita: "Dâmbovița",
  dolj: "Dolj",
  galati: "Galați",
  giurgiu: "Giurgiu",
  gorj: "Gorj",
  harghita: "Harghita",
  hunedoara: "Hunedoara",
  ialomita: "Ialomița",
  iasi: "Iași",
  ilfov: "Ilfov",
  maramures: "Maramureș",
  mehedinti: "Mehedinți",
  mures: "Mureș",
  neamt: "Neamț",
  olt: "Olt",
  prahova: "Prahova",
  salaj: "Sălaj",
  satumare: "Satu Mare",
  sibiu: "Sibiu",
  suceava: "Suceava",
  teleorman: "Teleorman",
  timis: "Timiș",
  tulcea: "Tulcea",
  valcea: "Vâlcea",
  vaslui: "Vaslui",
  vrancea: "Vrancea",
};

const CATEGORII_FILTRU = [
  { value: "toate", label: "Toate" },
  ...ETICHETE,
];

function formatNumeJudet(key, fallbackRaw = "") {
  if (!key) return "";
  if (JUDETE_NUME[key]) return JUDETE_NUME[key];
  const src = fallbackRaw.trim() || key;
  return src.charAt(0).toUpperCase() + src.slice(1);
}

function normalizeazaTextCautare(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function pretEfectivProdus(produs, acum) {
  const pd = calculeazaPretDinamic(produs, acum);
  return pd ? pd.pretCurent : extragePret(produs);
}

function useNumarAnimat(tinta, durata = 750) {
  const [valoare, setValoare] = useState(0);
  const startRef = useRef(0);

  useEffect(() => {
    const deLa = startRef.current;
    if (deLa === tinta) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let frameId = 0;
    let startTime = 0;

    function pas(now) {
      if (reduceMotion) {
        startRef.current = tinta;
        setValoare(tinta);
        return;
      }
      if (!startTime) startTime = now;
      const progres = Math.min((now - startTime) / durata, 1);
      const eased = 1 - Math.pow(1 - progres, 3);
      const curent = Math.round(deLa + (tinta - deLa) * eased);
      setValoare(curent);
      startRef.current = curent;
      if (progres < 1) {
        frameId = requestAnimationFrame(pas);
      }
    }

    frameId = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(frameId);
  }, [tinta, durata]);

  return valoare;
}

export default function ProdusePage({
  cos,
  favorite,
  compara,
  onToggleFavorite,
  onScoateDinFavorite,
  onToggleCompara,
  onScoateDinCompara,
  onAdaugaInCos,
  onScoateDinCos,
  onTrimiteMesajConversatie,
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [produseMele, setProduseMele] = useState([]);
  const [produseComunitate, setProduseComunitate] = useState([]);
  const [scope, setScope] = useState("mele"); // "mele" | "comunitate"
  const [comunitateIncarcata, setComunitateIncarcata] = useState(false);
  const [loadingComunitate, setLoadingComunitate] = useState(false);
  const [categorii, setCategorii] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modulBara, setModulBara] = useState("adauga"); // "adauga" | "cauta"
  const [termenCautare, setTermenCautare] = useState("");
  const [categorieFiltru, setCategorieFiltru] = useState("toate");
  const [sortare, setSortare] = useState("nou");
  const [quickViewId, setQuickViewId] = useState(null);
  const [triunghiDeschis, setTriunghiDeschis] = useState(false);
  const [acum, setAcum] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setAcum(Date.now());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const judetParamRaw = searchParams.get("judet") ?? "";
  const judetFiltru = normalizeazaJudet(judetParamRaw);
  const judetNumeAfisat = formatNumeJudet(judetFiltru, judetParamRaw);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const [dateProduse, dateCategorii] = await Promise.all([
          fetchProduse(),
          fetchCategorii(),
        ]);
        if (!ignore) {
          setProduseMele(Array.isArray(dateProduse) ? dateProduse : []);
          setCategorii(Array.isArray(dateCategorii) ? dateCategorii : []);
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, []);

  const produse = scope === "comunitate" ? produseComunitate : produseMele;

  async function handleChangeScope(nextScope) {
    setScope(nextScope);
    setError(null);
    if (nextScope === "comunitate" && !comunitateIncarcata) {
      setLoadingComunitate(true);
      try {
        const dateCom = await fetchProduseComunitate();
        setProduseComunitate(Array.isArray(dateCom) ? dateCom : []);
        setComunitateIncarcata(true);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingComunitate(false);
      }
    }
  }

  async function handleAdd(produs) {
    const creat = await createProdus(produs);
    setProduseMele((prev) => [creat, ...prev]);
    setScope("mele");
    if (categorieFiltru !== "toate" && creat?.eticheta !== categorieFiltru) {
      setCategorieFiltru("toate");
    }
  }

  async function handleToggle(id) {
    const produs = produseMele.find((p) => String(p.id) === String(id));
    if (!produs || produs.esteAlMeu === false) return;
    try {
      const actualizat = await updateProdus(id, { gata: !produs.gata });
      setProduseMele((prev) =>
        prev.map((p) => (String(p.id) === String(id) ? actualizat : p))
      );
      if (actualizat.gata) {
        onScoateDinCos?.(id);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    const produs = produseMele.find((p) => String(p.id) === String(id));
    if (!produs || produs.esteAlMeu === false) return;
    try {
      await deleteProdus(id);
      setProduseMele((prev) => prev.filter((p) => String(p.id) !== String(id)));
      onScoateDinCos?.(id);
      onScoateDinFavorite?.(id);
      onScoateDinCompara?.(id);
    } catch (err) {
      setError(err.message);
    }
  }

  const orasePopulare = useMemo(() => {
    const counts = {};
    for (const p of produse) {
      const brut = String(p.zona ?? "").split(",")[0].trim();
      const eticheta = /sector\s*[1-6]/i.test(brut) ? "București" : brut;
      if (!eticheta) continue;
      counts[eticheta] = (counts[eticheta] || 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([nume]) => nume);
  }, [produse]);

  const categoriiMap = useMemo(() => {
    const map = new Map();
    for (const c of categorii) {
      map.set(Number(c.id), c.nume ?? "");
    }
    return map;
  }, [categorii]);

  const produseBaza = useMemo(() => {
    const cuvinte = normalizeazaTextCautare(termenCautare)
      .split(/\s+/)
      .filter(Boolean);
    return produse.filter((p) => {
      if (judetFiltru) {
        const judetProdus = detecteazaJudet(p.zona);
        if (!judetProdus || judetProdus !== judetFiltru) {
          return false;
        }
      }
      if (cuvinte.length === 0) return true;
      const categorieText =
        p.categorie_nume ??
        (p.categorie_id !== null && p.categorie_id !== undefined
          ? categoriiMap.get(Number(p.categorie_id)) ?? ""
          : "");
      const etichetaText = `${p.eticheta ?? ""} ${ETICHETE_LABEL[p.eticheta] ?? ""}`;
      const haystack = normalizeazaTextCautare(
        `${p.titlu ?? ""} ${p.descriere ?? ""} ${p.zona ?? ""} ${categorieText} ${etichetaText}`
      );
      return cuvinte.every((cuv) => haystack.includes(cuv));
    });
  }, [produse, termenCautare, judetFiltru, categoriiMap]);

  const countsCategorii = useMemo(() => {
    const counts = { toate: produseBaza.length, Vanzare: 0, Schimb: 0, Donatie: 0 };
    for (const p of produseBaza) {
      if (p.eticheta && Object.prototype.hasOwnProperty.call(counts, p.eticheta)) {
        counts[p.eticheta] += 1;
      }
    }
    return counts;
  }, [produseBaza]);

  const produseAfisate = useMemo(() => {
    const filtrate =
      categorieFiltru === "toate"
        ? [...produseBaza]
        : produseBaza.filter((p) => p.eticheta === categorieFiltru);

    if (sortare === "pret-asc") {
      filtrate.sort(
        (a, b) => pretEfectivProdus(a, acum) - pretEfectivProdus(b, acum)
      );
    } else if (sortare === "pret-desc") {
      filtrate.sort(
        (a, b) => pretEfectivProdus(b, acum) - pretEfectivProdus(a, acum)
      );
    } else {
      filtrate.sort((a, b) => {
        const tsA = Date.parse(a.created_at || "");
        const tsB = Date.parse(b.created_at || "");
        if (Number.isFinite(tsA) && Number.isFinite(tsB) && tsA !== tsB) {
          return tsB - tsA;
        }
        const idA = Number(a.id);
        const idB = Number(b.id);
        if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
          return idB - idA;
        }
        return 0;
      });
    }
    return filtrate;
  }, [produseBaza, categorieFiltru, sortare, acum]);

  const lanturiSchimb = useMemo(() => {
    if (categorieFiltru !== "Schimb") return [];
    return detecteazaLanturiSchimb(produse, null, 6);
  }, [produse, categorieFiltru]);

  const produsQuickView = useMemo(() => {
    if (!quickViewId) return null;
    const found = produse.find((p) => p.id === quickViewId);
    if (!found) return null;
    const pd = calculeazaPretDinamic(found, acum);
    return pd ? { ...found, pret: pd.pretAfisat, pretNumeric: pd.pretCurent } : found;
  }, [quickViewId, produse, acum]);

  const numarAntiRisipa = useMemo(
    () => produse.filter((p) => !p.gata && Boolean(calculeazaPretDinamic(p, acum))).length,
    [produse, acum]
  );

  const active = produse.filter((p) => !p.gata).length;
  const totalCo2Comunitate = produse.reduce(
    (sum, p) => sum + calculeazaImpactEco(p).co2Kg,
    0
  );
  const co2Animat = useNumarAnimat(totalCo2Comunitate, 850);

  const marqueeItems = useMemo(() => {
    return [
      `−${co2Animat} kg CO₂ salvați`,
      `${active} tarabe active acum`,
      ...(numarAntiRisipa > 0
        ? [`${numarAntiRisipa} oferte Anti-Risipă active`]
        : []),
      "0% comision între vecini",
      "Vânzare • Schimb • Donație",
      ...orasePopulare,
      "Predare directă în cartier",
    ];
  }, [co2Animat, active, numarAntiRisipa, orasePopulare]);

  function handleTogglePublish() {
    setModulBara((prev) => (prev === "adauga" ? "cauta" : "adauga"));
  }

  function handleResetCautare() {
    setTermenCautare("");
  }

  function handleClearJudet() {
    const next = new URLSearchParams(searchParams);
    next.delete("judet");
    setSearchParams(next, { replace: true });
  }

  function handleResetFiltre() {
    setTermenCautare("");
    setCategorieFiltru("toate");
    setSortare("nou");
    if (judetFiltru) {
      const next = new URLSearchParams(searchParams);
      next.delete("judet");
      setSearchParams(next, { replace: true });
    }
  }

  function handleOpenProdus(prod) {
    if (!prod) return;
    navigate(urlProdus(prod, { fortaComunitate: scope === "comunitate" }));
  }

  return (
    <div className={styles.page}>
      {/* Bandă mobilă cu detalii ale târgului sus */}
      <VelocityMarquee
        items={marqueeItems}
        baseVelocity={26}
        className={styles.marqueeStrip}
      />

      {/* Bară amplă full-width: Titlu galerie + Căutare + Publică anunț */}
      <section className={styles.commandStrip} aria-label="Căutare și publicare">
        <div className={styles.topControlRow}>
          <div className={styles.galleryHeading}>
            <h1 className={styles.galleryTitle}>Galeria Tarabelor 3D</h1>
            <span className={styles.galleryCount}>
              {produseAfisate.length}{" "}
              {produseAfisate.length === 1 ? "tarabă" : "tarabe"}
            </span>
          </div>

          <div className={styles.searchWrap}>
            <IconSearch size={17} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Caută obiecte, cartiere sau descrieri..."
              aria-label="Caută obiecte, cartiere sau descrieri"
              value={termenCautare}
              onChange={(e) => setTermenCautare(e.target.value)}
            />
            {termenCautare && (
              <button
                type="button"
                className={styles.clearSearch}
                onClick={handleResetCautare}
                aria-label="Șterge căutarea"
              >
                <IconClose size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            className={
              modulBara === "adauga"
                ? `btn ${styles.publishBtn} ${styles.publishBtnOpen}`
                : `btn ${styles.publishBtn}`
            }
            onClick={handleTogglePublish}
            aria-expanded={modulBara === "adauga"}
          >
            {modulBara === "adauga" ? (
              <IconClose size={16} />
            ) : (
              <IconPlus size={16} />
            )}
            <span>
              {modulBara === "adauga" ? "Închide formularul" : "Publică anunț"}
            </span>
          </button>
        </div>

        {/* Rând discret de filtre: Anunțurile mele | Comunitate + 4 categorii + chip județ */}
        <div className={styles.filterRow}>
          <div className={styles.filtersLeft}>
            <div
              className={styles.scopeGroup}
              role="tablist"
              aria-label="Sursă anunțuri"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scope === "mele"}
                className={
                  scope === "mele"
                    ? `${styles.scopePill} ${styles.scopePillActive}`
                    : styles.scopePill
                }
                onClick={() => handleChangeScope("mele")}
              >
                Anunțurile mele
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === "comunitate"}
                className={
                  scope === "comunitate"
                    ? `${styles.scopePill} ${styles.scopePillActive}`
                    : styles.scopePill
                }
                onClick={() => handleChangeScope("comunitate")}
              >
                Comunitate
              </button>
            </div>

            <span className={styles.filterDivider} aria-hidden="true" />

            <div
              className={styles.categoryGroup}
              role="group"
              aria-label="Filtrare după categorie"
            >
              {CATEGORII_FILTRU.map((cat) => {
                const isActive = categorieFiltru === cat.value;
                const count = countsCategorii[cat.value] ?? 0;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    className={
                      isActive
                        ? `${styles.categoryPill} ${styles.categoryPillActive}`
                        : styles.categoryPill
                    }
                    onClick={() => setCategorieFiltru(cat.value)}
                    aria-pressed={isActive}
                  >
                    <span>{cat.label}</span>
                    <span className={styles.categoryCount}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.activeFiltersRight}>
            {categorieFiltru === "Schimb" && lanturiSchimb.length > 0 && (
              <button
                type="button"
                className={styles.barterChip}
                onClick={() => setTriunghiDeschis(true)}
              >
                <IconRecycle size={14} className={styles.barterChipIcon} />
                <span>Schimb în 3 ({lanturiSchimb.length})</span>
              </button>
            )}

            {judetFiltru && (
              <button
                type="button"
                className={styles.countyChip}
                onClick={handleClearJudet}
                aria-label={`Elimină filtrul pentru județul ${judetNumeAfisat}`}
                title="Elimină filtrul de județ"
              >
                <IconMapPin size={13} className={styles.countyChipPin} />
                <span>Județ: {judetNumeAfisat}</span>
                <IconClose size={13} className={styles.countyChipClose} />
              </button>
            )}

            <select
              className={styles.sortSelect}
              value={sortare}
              onChange={(e) => setSortare(e.target.value)}
              aria-label="Sortează anunțurile"
            >
              <option value="nou">Cele mai noi</option>
              <option value="pret-asc">Preț crescător</option>
              <option value="pret-desc">Preț descrescător</option>
            </select>
          </div>
        </div>

        {/* Panou colapsabil: Publică anunț (păstrează data-testid="form" în ProdusForm) */}
        <AnimatePresence initial={false}>
          {modulBara === "adauga" && (
            <motion.div
              key="publish-panel"
              className={styles.collapsePanel}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: EASE_EXPO }}
            >
              <div className={styles.publishPanelInner}>
                <div className={styles.publishHeader}>
                  <h2 className={styles.publishTitle}>
                    Deschide o tarabă nouă în Târg Local
                  </h2>
                  <button
                    type="button"
                    className={styles.closePanelBtn}
                    onClick={() => setModulBara("cauta")}
                  >
                    <IconClose size={13} />
                    <span>Ascunde</span>
                  </button>
                </div>
                <ProdusForm categorii={categorii} onSubmit={handleAdd} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Scena Principală Split ~70% Tarabe 3D / ~30% Panou lateral detalii */}
      <section className={styles.resultsSection} aria-label="Tarabele Târg Local">
        {(loading || loadingComunitate) && (
          <div className={styles.skeletonWrap} aria-busy="true">
            <p className="info" data-testid="loading">
              {loadingComunitate
                ? "Se încarcă anunțurile din comunitate..."
                : "Se încarcă anunțurile și tarabele 3D..."}
            </p>
            <div className={styles.skeletonStage} aria-hidden="true" />
          </div>
        )}

        {error && (
          <p className="error" data-testid="error">
            {error}
          </p>
        )}

        {!loading && !loadingComunitate && (
          <MarketStalls3D
            produse={produseAfisate}
            favorite={favorite}
            cos={cos}
            compara={compara}
            filterKey={`${scope}|${termenCautare}|${categorieFiltru}|${judetFiltru}|${sortare}`}
            onOpenProdus={handleOpenProdus}
            onQuickView={(prod) => setQuickViewId(prod.id)}
            onAdaugaInCos={onAdaugaInCos}
            onToggleFavorite={onToggleFavorite}
            onToggleCompara={onToggleCompara}
            onToggleProdus={scope === "mele" ? handleToggle : undefined}
            onDeleteProdus={scope === "mele" ? handleDelete : undefined}
            onResetFiltre={handleResetFiltre}
          />
        )}
      </section>

      <QuickViewDrawer
        produs={produsQuickView}
        onInchide={() => setQuickViewId(null)}
        onAdaugaInCos={onAdaugaInCos}
        isFavorite={
          produsQuickView ? favorite.includes(produsQuickView.id) : false
        }
        onToggleFavorite={onToggleFavorite}
        inCompara={
          produsQuickView
            ? compara.some((item) => item.id === produsQuickView.id)
            : false
        }
        onToggleCompara={onToggleCompara}
        acum={acum}
      />

      <BarterTriangleModal
        deschis={triunghiDeschis}
        lanturi={lanturiSchimb}
        toateProdusele={produse}
        onInchide={() => setTriunghiDeschis(false)}
        onPropuneLant={(lant, numePropunator, notaExtra) => {
          const produsTinta = lant?.noduri?.[0];
          const barterChain = creeazaStareTriunghi(
            lant,
            numePropunator,
            notaExtra
          );
          if (onTrimiteMesajConversatie && produsTinta) {
            return onTrimiteMesajConversatie({
              produsId: produsTinta.id,
              produsTitlu: produsTinta.titlu,
              produsPret: produsTinta.pret,
              produsZona: produsTinta.zona,
              vanzator: `Grup Schimb ${produsTinta.zona?.split(",")[0] || "local"}`,
              text: construiesteMesajLant(lant, numePropunator, notaExtra),
              barterChain,
            });
          }
          return salveazaPropunereLantInStorage(lant, numePropunator, notaExtra);
        }}
      />
    </div>
  );
}
