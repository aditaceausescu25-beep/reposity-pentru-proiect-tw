import { useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from "framer-motion";
import {
  adaugaComentariuProdus,
  anuleazaRezervareProdus,
  deleteProdus,
  fetchCategorii,
  fetchProdus,
  fetchProdusComunitate,
  fetchProduse,
  fetchProduseComunitate,
  raspundeOfertaProdus,
  rezervaProdus,
  trimiteOfertaProdus,
  updateProdus,
} from "../api.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { readUserStorage } from "../utils/userStorage.js";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  calculeazaPretDinamic,
  estimeazaSpecificatii3D,
  formatTimpRamas,
  obtineGalerie,
  obtinePretAfisat,
  urlProdus,
} from "../constants.js";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCart,
  IconCheck,
  IconClock,
  IconClose,
  IconCompare,
  IconEdit,
  IconHeart,
  IconLeaf,
  IconMapPin,
  IconMaximize,
  IconMessage,
  IconRecycle,
  IconShare,
  IconShield,
  IconStar,
  IconTrash,
} from "../components/Icons.jsx";
import { ScrollReveal } from "../components/MotionPrimitives.jsx";
import ProductStage3D from "../components/ProductStage3D.jsx";
import ProdusForm from "../components/ProdusForm.jsx";
import Reviews3DWall from "../components/Reviews3DWall.jsx";
import BarterTriangleModal from "../components/BarterTriangleModal.jsx";
import SafeMidpointMap from "../components/SafeMidpointMap.jsx";
import CircularPassportCard from "../components/CircularPassportCard.jsx";
import {
  construiesteMesajLant,
  creeazaStareTriunghi,
  detecteazaLanturiCuOfertaPrimita,
  detecteazaLanturiSchimb,
} from "../utils/barterChains.js";
import styles from "./ProdusDetaliuPage.module.css";

const DECISION_CONTAINER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.065,
      delayChildren: 0.14,
    },
  },
};

const DECISION_ITEM = {
  hidden: { opacity: 0, y: 18 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.46,
      ease: EASE_EXPO,
    },
  },
};

const MESAJE_RAPIDE = [
  "Bună! Mai este disponibil?",
  "Ne putem întâlni astăzi pentru predare?",
  "Se poate vedea înainte?",
];

const INTERVALE_ORARE = [
  "Astăzi, 17:00 – 19:00",
  "Mâine, 10:00 – 13:00",
  "Mâine, 17:00 – 20:00",
  "În weekend (flexibil)",
];

function comentariiImplicite(produs) {
  const zona = produs.zona && produs.zona !== "Nespecificat" ? produs.zona : "zonă";
  const esteDonatie = produs.eticheta === "Donatie";
  const esteSchimb = produs.eticheta === "Schimb";

  const seturi = [
    [
      {
        id: `def-${produs.id}-1`,
        autor: "Elena M.",
        data: "acum 3 ore",
        rating: 5,
        text: esteDonatie
          ? `Super inițiativă să oferiți "${produs.titlu}" în comunitate! Arată foarte îngrijit în poze.`
          : esteSchimb
            ? `Arată excelent! Am câteva lucruri în stare foarte bună dacă mai e valabil pentru schimb în ${zona}.`
            : `Am mai luat de la membri din ${zona} și experiența a fost mereu impecabilă. Prețul pentru "${produs.titlu}" este chiar corect.`,
        util: 4,
      },
      {
        id: `def-${produs.id}-2`,
        autor: "Radu Ionescu",
        data: "ieri",
        rating: 5,
        text: "Se poate ridica și după ora 18:00? Pare exact ce căutam și apreciez descrierea clară.",
        util: 2,
      },
      {
        id: `def-${produs.id}-3`,
        autor: "Ioana D.",
        data: "acum 2 zile",
        rating: 4,
        text: "Foarte frumos prezentat anunțul! Recomand comunitatea Târg Local pentru predarea rapidă.",
        util: 3,
      },
    ],
    [
      {
        id: `def-${produs.id}-1`,
        autor: "Mihai Popa",
        data: "acum 5 ore",
        rating: 5,
        text: "Arată mult mai bine decât mă așteptam pentru un produs din comunitate. Se vede că a fost păstrat cu grijă.",
        util: 5,
      },
      {
        id: `def-${produs.id}-2`,
        autor: "Andreea S.",
        data: "ieri",
        rating: 5,
        text: `Am verificat zona (${zona}), e foarte ușor de ajuns. Sper să mai fie disponibil până diseară!`,
        util: 2,
      },
      {
        id: `def-${produs.id}-3`,
        autor: "Cristian V.",
        data: "acum 3 zile",
        rating: 4,
        text: "Îmi place mult ideea de a da o a doua viață lucrurilor bune. Mult succes cu anunțul!",
        util: 1,
      },
    ],
  ];

  const index = Number(produs.id) % seturi.length;
  return seturi[Number.isNaN(index) ? 0 : index];
}

function parseValoareContra(raw) {
  const curat = String(raw ?? "").trim();
  if (!curat) return null;
  const num = Number(curat);
  return Number.isFinite(num) ? num : -1;
}

function obtineInitiale(nume) {
  const parti = String(nume ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parti.length === 0) return "TL";
  if (parti.length === 1) return parti[0].slice(0, 2).toUpperCase();
  return `${parti[0][0]}${parti[parti.length - 1][0]}`.toUpperCase();
}

function acumTimestamp() {
  return Date.now();
}

export default function ProdusDetaliuPage({
  onAdaugaInCos,
  onScoateDinCos,
  favorite = [],
  compara = [],
  onToggleFavorite,
  onScoateDinFavorite,
  onToggleCompara,
  onScoateDinCompara,
  onTrimiteMesajConversatie,
  profil,
}) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const esteSursaComunitate = searchParams.get("sursa") === "comunitate";
  const targetKey = `${id}|${esteSursaComunitate ? "com" : "own"}`;
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [produs, setProdus] = useState(null);
  const [categorii, setCategorii] = useState([]);
  const [produseMele, setProduseMele] = useState([]);
  const [produseComunitate, setProduseComunitate] = useState([]);
  const [loadedId, setLoadedId] = useState(null);
  const [error, setError] = useState(null);
  const [editare, setEditare] = useState(false);

  const [tabActiv, setTabActiv] = useState("poveste");
  const [fotoIndex, setFotoIndex] = useState(0);
  const [lightboxDeschis, setLightboxDeschis] = useState(false);
  const [copiatLink, setCopiatLink] = useState(false);
  const copiatTimerRef = useRef(null);
  const [adaugatRecent, setAdaugatRecent] = useState(false);
  const [acum, setAcum] = useState(() => Date.now());

  const [mesajDeschis, setMesajDeschis] = useState(false);
  const [textMesaj, setTextMesaj] = useState("");
  const [mesajTrimis, setMesajTrimis] = useState(false);
  const [ultimaConvId, setUltimaConvId] = useState(null);

  const [rezervaDeschis, setRezervaDeschis] = useState(false);
  const [numeRezervare, setNumeRezervare] = useState("");
  const [intervalRezervare, setIntervalRezervare] = useState(INTERVALE_ORARE[0]);
  const [locIntalnire, setLocIntalnire] = useState("");
  const [notaRezervare, setNotaRezervare] = useState("");
  const [arataMidpoint, setArataMidpoint] = useState(false);
  const [midpointSelectat, setMidpointSelectat] = useState(null);
  const [eroareRezervare, setEroareRezervare] = useState("");
  const [salveazaRezervare, setSalveazaRezervare] = useState(false);

  const [ofertaActiuneId, setOfertaActiuneId] = useState(null);
  const [contraOfertaDeschisaId, setContraOfertaDeschisaId] = useState(null);
  const [valoareContraInput, setValoareContraInput] = useState("");
  const [notaContraInput, setNotaContraInput] = useState("");
  const [eroareActiuneOferta, setEroareActiuneOferta] = useState("");
  const [chatAcceptatOferta, setChatAcceptatOferta] = useState(null);

  const [schimbDeschis, setSchimbDeschis] = useState(false);
  const [triunghiDeschis, setTriunghiDeschis] = useState(false);
  const [ofertaPentruTriunghi, setOfertaPentruTriunghi] = useState(null);
  const [autorSchimb, setAutorSchimb] = useState("");
  const [produsOferitSelect, setProdusOferitSelect] = useState("");
  const [produsOferitText, setProdusOferitText] = useState("");
  const [diferentaSchimb, setDiferentaSchimb] = useState("");
  const [eroareSchimb, setEroareSchimb] = useState("");
  const [trimiteSchimb, setTrimiteSchimb] = useState(false);

  const [autorOferta, setAutorOferta] = useState("");
  const [valoareOferta, setValoareOferta] = useState("");
  const [eroareOferta, setEroareOferta] = useState("");
  const [trimiteOferta, setTrimiteOferta] = useState(false);

  const [autorComentariu, setAutorComentariu] = useState("");
  const [textComentariu, setTextComentariu] = useState("");
  const [ratingComentariu, setRatingComentariu] = useState(5);
  const [eroareComentariu, setEroareComentariu] = useState("");
  const [trimiteComentariu, setTrimiteComentariu] = useState(false);
  const [voturiUtile, setVoturiUtile] = useState({});

  const [arataMiniBar, setArataMiniBar] = useState(false);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    function handleScroll() {
      setArataMiniBar(window.scrollY > 440);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setAcum(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (copiatTimerRef.current) {
        clearTimeout(copiatTimerRef.current);
        copiatTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    if (copiatTimerRef.current) {
      clearTimeout(copiatTimerRef.current);
      copiatTimerRef.current = null;
    }
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (window.location.hash !== "#recenzii") {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    }

    const incarcaProdus = esteSursaComunitate
      ? fetchProdusComunitate(id)
      : fetchProdus(id);

    Promise.all([incarcaProdus, fetchCategorii()])
      .then(([data, dateCategorii]) => {
        if (!ignore) {
          setProdus(data);
          setCategorii(Array.isArray(dateCategorii) ? dateCategorii : []);
          setError(null);
          setEditare(false);
          setTabActiv("poveste");
          setFotoIndex(0);
          setLightboxDeschis(false);
          setCopiatLink(false);
          setAdaugatRecent(false);
          setMesajTrimis(false);
          setMesajDeschis(false);
          setTextMesaj("");
          setUltimaConvId(null);
          setRezervaDeschis(false);
          setNumeRezervare("");
          setIntervalRezervare(INTERVALE_ORARE[0]);
          setLocIntalnire("");
          setNotaRezervare("");
          setArataMidpoint(false);
          setMidpointSelectat(null);
          setEroareRezervare("");
          setOfertaActiuneId(null);
          setContraOfertaDeschisaId(null);
          setValoareContraInput("");
          setNotaContraInput("");
          setEroareActiuneOferta("");
          setChatAcceptatOferta(null);
          setSchimbDeschis(false);
          setAutorSchimb("");
          setProdusOferitSelect("");
          setProdusOferitText("");
          setDiferentaSchimb("");
          setEroareSchimb("");
          setTriunghiDeschis(false);
          setOfertaPentruTriunghi(null);
          setAutorOferta("");
          setValoareOferta("");
          setEroareOferta("");
          setAutorComentariu("");
          setTextComentariu("");
          setRatingComentariu(5);
          setEroareComentariu("");
          setVoturiUtile({});
        }
      })
      .catch((err) => {
        if (!ignore) {
          setProdus(null);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!ignore) setLoadedId(targetKey);
      });

    Promise.allSettled([fetchProduse(), fetchProduseComunitate()]).then(
      ([resMele, resCom]) => {
        if (ignore) return;
        if (resMele.status === "fulfilled" && Array.isArray(resMele.value)) {
          setProduseMele(resMele.value);
        }
        if (resCom.status === "fulfilled" && Array.isArray(resCom.value)) {
          setProduseComunitate(resCom.value);
        }
      }
    );

    return () => {
      ignore = true;
    };
  }, [id, esteSursaComunitate, targetKey]);

  const toateProdusele = useMemo(() => {
    const seen = new Set();
    const combinat = [];
    for (const item of [...produseMele, ...produseComunitate]) {
      if (!item || item.id === undefined || item.id === null) continue;
      const key = String(item.id);
      if (seen.has(key)) continue;
      seen.add(key);
      combinat.push(item);
    }
    return combinat;
  }, [produseMele, produseComunitate]);

  function aplicaProdusActualizat(actualizat) {
    setProdus((prev) => {
      if (!actualizat || !prev || String(prev.id) !== String(actualizat.id)) {
        return actualizat;
      }
      return {
        ...actualizat,
        vanzatorRating:
          actualizat.vanzatorRating !== undefined &&
          actualizat.vanzatorRating !== null
            ? actualizat.vanzatorRating
            : prev.vanzatorRating,
        vanzatorRecenzii:
          actualizat.vanzatorRecenzii !== undefined &&
          actualizat.vanzatorRecenzii !== null
            ? actualizat.vanzatorRecenzii
            : prev.vanzatorRecenzii,
        vanzatorPredari:
          actualizat.vanzatorPredari !== undefined &&
          actualizat.vanzatorPredari !== null
            ? actualizat.vanzatorPredari
            : prev.vanzatorPredari,
      };
    });
  }

  const loading = loadedId !== targetKey;

  useEffect(() => {
    if (loading || !produs || location.hash !== "#recenzii") return;
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const timer = setTimeout(() => {
      const el = document.getElementById("recenzii");
      if (el) {
        el.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start",
        });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [loading, produs, location.hash]);

  const galerie = obtineGalerie(produs);
  const indexSigur = fotoIndex < galerie.length ? fotoIndex : 0;
  const fotoCurenta = galerie[indexSigur];

  useEffect(() => {
    if (!lightboxDeschis || galerie.length === 0) return;

    function handleKey(e) {
      if (e.key === "Escape") setLightboxDeschis(false);
      if (e.key === "ArrowRight") {
        setFotoIndex((prev) => (prev + 1) % galerie.length);
      }
      if (e.key === "ArrowLeft") {
        setFotoIndex((prev) => (prev - 1 + galerie.length) % galerie.length);
      }
    }

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [lightboxDeschis, galerie.length]);

  useEffect(() => {
    if (!schimbDeschis) return;
    function handleEsc(e) {
      if (e.key === "Escape") setSchimbDeschis(false);
    }
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [schimbDeschis]);

  function handleAdauga() {
    if (!produs || produs.gata) return;
    const pd = calculeazaPretDinamic(produs, acum);
    onAdaugaInCos(
      pd ? { ...produs, pret: pd.pretAfisat, pretNumeric: pd.pretCurent } : produs
    );
    setAdaugatRecent(true);
  }

  // „Modifică” din CRUD (Etapa 10)
  async function handleSaveEdit(modificari) {
    const actualizat = await updateProdus(produs.id, modificari);
    aplicaProdusActualizat(actualizat);
    if (actualizat.gata) {
      onScoateDinCos?.(produs.id);
    }
    setEditare(false);
  }

  async function handleDeleteProdus() {
    if (!produs) return;
    if (!window.confirm(`Ștergi „${produs.titlu}”?`)) return;
    try {
      await deleteProdus(produs.id);
      onScoateDinCos?.(produs.id);
      onScoateDinFavorite?.(produs.id);
      onScoateDinCompara?.(produs.id);
      navigate("/produse");
    } catch (err) {
      setError(err.message);
    }
  }

  function handleCopiazaLink() {
    const linkPartajabil =
      produs?.id !== undefined && produs?.id !== null
        ? `${window.location.origin}${urlProdus(produs, { fortaComunitate: true })}`
        : window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(linkPartajabil).catch(() => {});
    }
    setCopiatLink(true);
    if (copiatTimerRef.current) clearTimeout(copiatTimerRef.current);
    copiatTimerRef.current = setTimeout(() => {
      setCopiatLink(false);
      copiatTimerRef.current = null;
    }, 2200);
  }

  function handleTrimiteMesaj(e) {
    e.preventDefault();
    const curat = textMesaj.trim();
    if (!curat) return;
    const esteAlMeuLocal = produs?.esteAlMeu !== false;
    const pd = calculeazaPretDinamic(produs, acum);
    const convId = onTrimiteMesajConversatie?.({
      produsId: produs.id,
      produsTitlu: produs.titlu,
      produsPret: pd ? pd.pretAfisat : produs.pret,
      produsZona: produs.zona,
      vanzator: produs.vanzatorNume || "Vecin Târg Local",
      peerUserId: !esteAlMeuLocal && produs.ownerId ? produs.ownerId : undefined,
      text: curat,
    });
    if (convId) setUltimaConvId(convId);
    setMesajTrimis(true);
    setTextMesaj("");
  }

  async function handleRezerva(e) {
    e.preventDefault();
    const numeFinal = numeRezervare.trim() || user?.nume || "";
    if (!numeFinal) {
      setEroareRezervare("Introdu numele tău pentru rezervare.");
      return;
    }

    setEroareRezervare("");
    setSalveazaRezervare(true);

    const locFinal =
      locIntalnire.trim() || `Punct public în ${produs.zona ?? "zonă"}`;
    const notaFinala =
      notaRezervare.trim() ||
      (numeRezervare.trim() && numeRezervare.trim() !== user?.nume
        ? `Contact: ${numeRezervare.trim()}`
        : "");

    try {
      const actualizat = await rezervaProdus(produs.id, {
        loc: locFinal,
        interval: intervalRezervare,
        nota: notaFinala,
        ...(midpointSelectat ? { midpoint: midpointSelectat } : {}),
      });
      aplicaProdusActualizat(actualizat);
      setAcum(Date.now());
      setRezervaDeschis(false);
      setNumeRezervare("");
      setLocIntalnire("");
      setNotaRezervare("");
      setArataMidpoint(false);
      setMidpointSelectat(null);
    } catch (err) {
      setEroareRezervare(
        err?.message || "Nu am putut salva rezervarea. Încearcă din nou."
      );
    } finally {
      setSalveazaRezervare(false);
    }
  }

  async function handleAnuleazaRezervare() {
    setEroareRezervare("");
    try {
      const actualizat = await anuleazaRezervareProdus(produs.id);
      aplicaProdusActualizat(actualizat);
    } catch (err) {
      setEroareRezervare(
        err?.message || "Nu am putut elibera rezervarea. Încearcă din nou."
      );
    }
  }

  async function handlePropuneSchimb(e) {
    e.preventDefault();
    const ceOfera = produsOferitText.trim() || produsOferitSelect.trim();
    const autorFinal = autorSchimb.trim() || user?.nume || "";
    if (!autorFinal) {
      setEroareSchimb("Introdu numele tău.");
      return;
    }
    if (!ceOfera) {
      setEroareSchimb("Alege un produs sau descrie ce oferi la schimb.");
      return;
    }

    setEroareSchimb("");
    setTrimiteSchimb(true);

    const dif = Number(diferentaSchimb) || 0;

    try {
      const actualizat = await trimiteOfertaProdus(produs.id, {
        tip: "schimb",
        autor: autorFinal,
        produsOferit: ceOfera,
        valoare: dif,
      });
      aplicaProdusActualizat(actualizat);
      setSchimbDeschis(false);
      setAutorSchimb("");
      setProdusOferitSelect("");
      setProdusOferitText("");
      setDiferentaSchimb("");
      setTabActiv("oferte");
    } catch (err) {
      setEroareSchimb(
        err?.message || "Nu am putut trimite propunerea de schimb. Încearcă din nou."
      );
    } finally {
      setTrimiteSchimb(false);
    }
  }

  async function handleTrimiteOferta(e) {
    e.preventDefault();
    const suma = Number(valoareOferta);
    const autorFinal = autorOferta.trim() || user?.nume || "";
    if (!autorFinal) {
      setEroareOferta("Introdu numele tău.");
      return;
    }
    if (!suma || suma <= 0) {
      setEroareOferta("Introdu o sumă pozitivă în RON.");
      return;
    }

    setEroareOferta("");
    setTrimiteOferta(true);

    try {
      const actualizat = await trimiteOfertaProdus(produs.id, {
        tip: "pret",
        autor: autorFinal,
        valoare: suma,
      });
      aplicaProdusActualizat(actualizat);
      setAutorOferta("");
      setValoareOferta("");
    } catch (err) {
      setEroareOferta(
        err?.message || "Nu am putut trimite oferta. Încearcă din nou."
      );
    } finally {
      setTrimiteOferta(false);
    }
  }

  async function handleRaspundeOferta(oferta, actiune) {
    if (!produs || !oferta || produs.gata) return;
    if (
      actiune === "accepta" &&
      Array.isArray(produs.oferte) &&
      produs.oferte.some((o) => o?.status === "acceptata")
    ) {
      return;
    }
    setEroareActiuneOferta("");

    let payload = { actiune };
    if (actiune === "contraoferta") {
      const suma = parseValoareContra(valoareContraInput);
      const notaCurata = notaContraInput.trim();
      if (suma === null && !notaCurata) {
        setEroareActiuneOferta("Introdu o sumă sau o notă pentru contra-ofertă.");
        return;
      }
      if (suma !== null && suma <= 0) {
        setEroareActiuneOferta("Suma pentru contra-ofertă trebuie să fie pozitivă.");
        return;
      }
      payload = {
        actiune: "contraoferta",
        ...(suma !== null ? { valoareContra: suma } : {}),
        ...(notaCurata ? { nota: notaCurata } : {}),
      };
    }

    setOfertaActiuneId(oferta.id);
    try {
      const actualizat = await raspundeOfertaProdus(produs.id, oferta.id, payload);
      aplicaProdusActualizat(actualizat);
      if (actiune === "contraoferta") {
        setContraOfertaDeschisaId(null);
        setValoareContraInput("");
        setNotaContraInput("");
      }
      if (actiune === "accepta") {
        const nowMs = acumTimestamp();
        setAcum(nowMs);
        setContraOfertaDeschisaId(null);
        let convId = null;
        if (
          oferta.autorUserId &&
          Number(oferta.autorUserId) !== Number(user?.id)
        ) {
          const pd = calculeazaPretDinamic(actualizat, nowMs);
          const esteSchimb =
            oferta.tip === "schimb" || Boolean(oferta.produsOferit);
          convId =
            onTrimiteMesajConversatie?.({
              produsId: actualizat.id,
              produsTitlu: actualizat.titlu,
              produsPret: pd ? pd.pretAfisat : actualizat.pret,
              produsZona: actualizat.zona,
              vanzator: oferta.autor || "Cumpărător Târg Local",
              peerUserId: oferta.autorUserId,
              text: esteSchimb
                ? `Am acceptat propunerea ta de schimb (${oferta.produsOferit}) pentru „${actualizat.titlu}” și am rezervat produsul 24h pentru tine! Când ne putem întâlni?`
                : `Am acceptat oferta ta de ${oferta.valoare} RON pentru „${actualizat.titlu}” și am rezervat produsul 24h pentru tine! Când ne putem întâlni?`,
            }) || null;
        }
        setChatAcceptatOferta({
          ofertaId: oferta.id,
          convId,
          autor: oferta.autor || "ofertant",
        });
      }
    } catch (err) {
      setEroareActiuneOferta(
        err?.message || "Nu am putut procesa răspunsul la ofertă."
      );
    } finally {
      setOfertaActiuneId(null);
    }
  }

  function handleDeschideChatOfertant(oferta) {
    if (!produs || !oferta?.autorUserId) return;
    if (chatAcceptatOferta?.ofertaId === oferta.id && chatAcceptatOferta.convId) {
      navigate("/conversatii", { state: { convId: chatAcceptatOferta.convId } });
      return;
    }
    if (user?.id) {
      const low = Math.min(Number(user.id), Number(oferta.autorUserId));
      const high = Math.max(Number(user.id), Number(oferta.autorUserId));
      const fallbackConvId = `conv-p2p-${produs.id}-${low}-${high}`;
      navigate("/conversatii", { state: { convId: fallbackConvId } });
      return;
    }
    navigate("/conversatii");
  }

  async function handleAdaugaComentariu(e) {
    e.preventDefault();
    const autorFinal = autorComentariu.trim() || user?.nume || "";
    if (!autorFinal) {
      setEroareComentariu("Te rugăm să îți scrii numele.");
      return false;
    }
    if (textComentariu.trim().length < 4) {
      setEroareComentariu("Comentariul trebuie să aibă cel puțin 4 caractere.");
      return false;
    }

    setEroareComentariu("");
    setTrimiteComentariu(true);

    try {
      const actualizat = await adaugaComentariuProdus(produs.id, {
        autor: autorFinal,
        rating: ratingComentariu,
        text: textComentariu.trim(),
      });
      aplicaProdusActualizat(actualizat);
      setAutorComentariu("");
      setTextComentariu("");
      setRatingComentariu(5);
      return true;
    } catch (err) {
      setEroareComentariu(
        err?.message || "Nu am putut salva comentariul. Încearcă din nou."
      );
      return false;
    } finally {
      setTrimiteComentariu(false);
    }
  }

  function handleToggleUtil(comentariuId) {
    setVoturiUtile((prev) => ({
      ...prev,
      [comentariuId]: !prev[comentariuId],
    }));
  }

  const lanturiSchimb = useMemo(() => {
    if (!produs || produs.eticheta !== "Schimb") return [];
    const pool = toateProdusele.some((item) => String(item.id) === String(produs.id))
      ? toateProdusele
      : [produs, ...toateProdusele];
    return detecteazaLanturiSchimb(pool, produs.id, 6);
  }, [produs, toateProdusele]);

  const lanturiPentruModal = useMemo(() => {
    if (!produs) return [];
    if (ofertaPentruTriunghi) {
      const pool = toateProdusele.some((item) => String(item.id) === String(produs.id))
        ? toateProdusele
        : [produs, ...toateProdusele];
      return detecteazaLanturiCuOfertaPrimita(
        pool,
        produs,
        ofertaPentruTriunghi,
        5
      );
    }
    return lanturiSchimb;
  }, [produs, toateProdusele, ofertaPentruTriunghi, lanturiSchimb]);

  function handlePropuneLantSchimb(lant, numePropunator, notaExtra = "") {
    if (!produs || !lant) return null;
    const nodA = lant.noduri?.[0] || produs;
    const text = construiesteMesajLant(lant, numePropunator, notaExtra);
    const barterChain = creeazaStareTriunghi(lant, numePropunator, notaExtra);
    return (
      onTrimiteMesajConversatie?.({
        produsId: nodA.id ?? produs.id,
        produsTitlu: nodA.titlu || produs.titlu,
        produsPret: nodA.pret || produs.pret,
        produsZona: nodA.zona || produs.zona,
        vanzator: `Grup Schimb ${(nodA.zona || produs.zona)?.split(",")[0] || "local"}`,
        text,
        barterChain,
      }) ?? null
    );
  }

  if (loading) {
    return (
      <div className={styles.loadingWrap}>
        <div className={styles.spinner} />
        <p className="info" data-testid="loading">
          Se încarcă anunțul...
        </p>
      </div>
    );
  }

  if (error || !produs) {
    return (
      <section className={`panel ${styles.errorCard}`}>
        <p className="error" data-testid="error">
          Produsul nu a putut fi încărcat: {error ?? "Element inexistent"}
        </p>
        <Link to="/produse" className={styles.backLink}>
          ← Înapoi la toate anunțurile
        </Link>
      </section>
    );
  }

  const esteAlMeu = produs?.esteAlMeu !== false;
  const pretDinamic = calculeazaPretDinamic(produs, acum);
  const pretAfisatCurent = pretDinamic
    ? pretDinamic.pretAfisat
    : (produs.pret ?? "-");
  const zonaInitialaUtilizator =
    profil?.oras ||
    readUserStorage("marketplace_profil", user?.id, {})?.oras ||
    "";

  const etichetaKey = (produs.eticheta ?? "vanzare").toLowerCase();
  const etichetaText = ETICHETE_LABEL[produs.eticheta] ?? produs.eticheta;
  const esteFavorit = favorite.includes(produs.id);
  const inCompara = compara.some((item) => item.id === produs.id);
  const eco = calculeazaImpactEco(produs);
  const expiraLaRaw = produs.rezervare?.expiraLa;
  const expiraLaMs =
    typeof expiraLaRaw === "number"
      ? expiraLaRaw
      : expiraLaRaw
        ? Date.parse(expiraLaRaw)
        : 0;
  const timpRezervare = formatTimpRamas(
    Number.isFinite(expiraLaMs) ? expiraLaMs : 0,
    acum
  );
  const esteRezervat = Boolean(timpRezervare) && !produs.gata;
  const poateAnulaRezervarea =
    esteAlMeu ||
    !produs.rezervare?.userId ||
    Number(produs.rezervare.userId) === Number(user?.id);
  const numeVanzator = produs.vanzatorNume || "Membru activ Târg Local";
  const specs3D = estimeazaSpecificatii3D(produs);
  const vanzatorRatingNum = Number(produs.vanzatorRating);
  const areRatingVanzator =
    Number.isFinite(vanzatorRatingNum) && vanzatorRatingNum > 0;
  const vanzatorRecenzii = Number(produs.vanzatorRecenzii) || 0;
  const vanzatorPredari = Number(produs.vanzatorPredari) || 0;
  const textIncredereVanzator = areRatingVanzator
    ? `★ ${vanzatorRatingNum.toFixed(1)} (${vanzatorRecenzii}) · ${vanzatorPredari} predări`
    : vanzatorPredari > 0
      ? `${vanzatorPredari} predări`
      : "Nou în comunitate";

  const oferte = Array.isArray(produs.oferte) ? produs.oferte : [];
  const areOfertaAcceptata = oferte.some((o) => o?.status === "acceptata");
  const comentarii =
    Array.isArray(produs.comentarii) && produs.comentarii.length > 0
      ? produs.comentarii
      : comentariiImplicite(produs);

  const medieRating = (
    comentarii.reduce((sum, c) => sum + (c.rating || 5), 0) / comentarii.length
  ).toFixed(1);

  const produseMeleActive = produseMele.filter(
    (item) => String(item.id) !== String(id) && !item.gata
  );
  const recomandariComunitate = produseComunitate.filter(
    (item) => String(item.id) !== String(id) && !item.gata
  );
  const recomandari = (
    recomandariComunitate.length > 0
      ? recomandariComunitate
      : produseMeleActive
  ).slice(0, 3);

  return (
    <section className={styles.showcase} data-testid="detail">
      <motion.div
        className={styles.scrollProgress}
        style={{ scaleX: scrollScaleX }}
        aria-hidden="true"
      />

      <AnimatePresence>
        {arataMiniBar && !produs.gata && (
          <motion.div
            className={styles.miniBuyBar}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.24, ease: EASE_EXPO }}
          >
            <div className={styles.miniBuyInner}>
              <div className={styles.miniBuyInfo}>
                {produs.imagine && (
                  <img
                    src={produs.imagine}
                    alt=""
                    className={styles.miniBuyThumb}
                  />
                )}
                <div className={styles.miniBuyText}>
                  <strong>{produs.titlu}</strong>
                  <span>{pretDinamic ? pretDinamic.pretAfisat : (produs.pret ?? "Gratuit")}</span>
                </div>
              </div>
              <button
                type="button"
                className={`btn ${styles.miniBuyBtn}`}
                onClick={handleAdauga}
              >
                {adaugatRecent ? <IconCheck size={15} /> : <IconCart size={15} />}
                <span>{adaugatRecent ? "În coș" : "Adaugă în coș"}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.topNav}>
        <Link to="/produse" className={styles.backPill}>
          <IconArrowLeft size={15} />
          <span>Înapoi la anunțuri</span>
        </Link>

        <div className={styles.actionToolbar}>
          {onToggleFavorite && (
            <button
              type="button"
              className={
                esteFavorit
                  ? `${styles.toolBtn} ${styles.toolBtnActive}`
                  : styles.toolBtn
              }
              onClick={(e) => onToggleFavorite(produs.id, e)}
            >
              <IconHeart size={15} filled={esteFavorit} />
              <span>{esteFavorit ? "Salvat" : "Salvează"}</span>
            </button>
          )}
          {onToggleCompara && (
            <button
              type="button"
              className={
                inCompara
                  ? `${styles.toolBtn} ${styles.toolBtnActive}`
                  : styles.toolBtn
              }
              onClick={() => onToggleCompara(produs)}
            >
              <IconCompare size={15} />
              <span>{inCompara ? "În comparație" : "Compară"}</span>
            </button>
          )}
          <button
            type="button"
            className={styles.toolBtn}
            onClick={handleCopiazaLink}
          >
            {copiatLink ? <IconCheck size={15} /> : <IconShare size={15} />}
            <span>{copiatLink ? "Link copiat" : "Distribuie"}</span>
          </button>
          {esteAlMeu ? (
            <>
              <button
                type="button"
                className={
                  editare
                    ? `${styles.toolBtn} ${styles.toolBtnActive}`
                    : styles.toolBtn
                }
                onClick={() => setEditare((prev) => !prev)}
                data-testid="detail-edit"
              >
                <IconEdit size={15} />
                <span>{editare ? "Închide editarea" : "Editează"}</span>
              </button>
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnDanger}`}
                onClick={handleDeleteProdus}
                data-testid="detail-delete"
              >
                <IconTrash size={15} />
                <span>Șterge</span>
              </button>
            </>
          ) : (
            <span className={styles.communityOwnerBadge}>
              <span>Anunț publicat de {produs.vanzatorNume || "Vecin Târg Local"}</span>
              <span className={styles.ownerTrustSep} aria-hidden="true">
                ·
              </span>
              <span className={styles.ownerTrustScore}>{textIncredereVanzator}</span>
            </span>
          )}
          {fotoCurenta && (
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setLightboxDeschis(true)}
              aria-label="Mărește imaginea"
              title="Mărește imaginea"
            >
              <IconMaximize size={15} />
            </button>
          )}
        </div>
      </div>

      {editare && esteAlMeu && (
        <section className={`panel ${styles.editPanel}`} aria-label="Editează produsul">
          <div className={styles.editPanelHead}>
            <h2>Editează anunțul</h2>
            <button
              type="button"
              className={styles.cancelEditBtn}
              onClick={() => setEditare(false)}
            >
              Renunță
            </button>
          </div>
          <ProdusForm
            key={`edit-${produs.id}-${produs.titlu}`}
            categorii={categorii}
            initial={produs}
            onSubmit={handleSaveEdit}
            submitLabel="Salvează"
            resetDupaSalvare={false}
            arataStatus
          />
        </section>
      )}

      <div className={styles.heroGrid}>
        <ProductStage3D
          produs={produs}
          galerie={galerie}
          indexSigur={indexSigur}
          onSelectFoto={setFotoIndex}
          onOpenLightbox={() => setLightboxDeschis(true)}
          etichetaKey={etichetaKey}
          etichetaText={etichetaText}
          eco={eco}
          esteRezervat={esteRezervat}
          timpRezervare={timpRezervare}
        />

        <motion.div
          key={`decision-${produs.id}`}
          className={styles.decisionCard}
          variants={DECISION_CONTAINER}
          initial={prefersReduced ? false : "hidden"}
          animate="show"
        >
          <motion.div className={styles.eyebrowRow} variants={DECISION_ITEM}>
            <span className={styles.eyebrow}>
              Anunț #{produs.id} • {etichetaText} •{" "}
              {produs.categorie_nume ?? "Fără categorie"}
              {produs.created_at
                ? ` • ${new Date(produs.created_at).toLocaleDateString("ro-RO")}`
                : ""}
            </span>
            <a href="#recenzii" className={styles.ratingPill}>
              <IconStar size={14} filled className={styles.starInline} />
              <span>
                {medieRating} ({comentarii.length})
              </span>
            </a>
          </motion.div>

          <motion.h1
            className={
              produs.gata ? `${styles.title} ${styles.titleDone}` : styles.title
            }
            data-testid="detail-title"
            variants={DECISION_ITEM}
          >
            {produs.titlu}
          </motion.h1>

          <motion.div className={styles.priceBanner} variants={DECISION_ITEM}>
            <div className={styles.priceMainCol}>
              <span className={styles.priceLabel}>
                {produs.eticheta === "Donatie" || pretDinamic?.esteDonatieAcum
                  ? "Oferit comunității"
                  : produs.eticheta === "Schimb"
                    ? "Disponibil pentru"
                    : "Preț solicitat"}
              </span>
              <div className={styles.priceValueRow}>
                <div className={styles.priceValue}>{pretAfisatCurent}</div>
                {pretDinamic?.areReducere && (
                  <span className={styles.priceStrike}>
                    {pretDinamic.pretInitial} RON
                  </span>
                )}
              </div>
              {pretDinamic && (
                <p className={styles.antiWasteNote}>
                  {pretDinamic.esteDonatieAcum
                    ? "Devenit Donație Anti-Risipă"
                    : `Preț dinamic Anti-Risipă · scade cu ${pretDinamic.procentScadere}% în ${pretDinamic.zilePanaLaUrmatoareaScadere} ${pretDinamic.zilePanaLaUrmatoareaScadere === 1 ? "zi" : "zile"}`}
                </p>
              )}
            </div>
            <span className={styles.ecoBadge}>
              <IconLeaf size={14} />
              <span>−{eco.co2Kg} kg CO₂</span>
            </span>
          </motion.div>

          <motion.p className={styles.leadDesc} variants={DECISION_ITEM}>
            {produs.descriere ?? "Produs disponibil în comunitatea Târg Local."}
          </motion.p>

          {esteRezervat && (
            <motion.div className={styles.reservedBox} variants={DECISION_ITEM}>
              <div>
                <strong>
                  <IconClock size={14} /> Rezervat temporar ({timpRezervare} rămase)
                </strong>
                <span>
                  De {produs.rezervare.autor || produs.rezervare.nume || "Membru"} •{" "}
                  {produs.rezervare.interval} •{" "}
                  {produs.rezervare.loc || produs.rezervare.locatie}
                </span>
              </div>
              {poateAnulaRezervarea && (
                <button
                  type="button"
                  className={styles.cancelResBtn}
                  onClick={handleAnuleazaRezervare}
                >
                  Eliberează
                </button>
              )}
            </motion.div>
          )}

          {eroareRezervare && !rezervaDeschis && (
            <p className="error" role="alert">
              {eroareRezervare}
            </p>
          )}

          {!produs.gata ? (
            <motion.div className={styles.ctaGroup} variants={DECISION_ITEM}>
              <motion.button
                type="button"
                className={
                  adaugatRecent
                    ? `${styles.ctaPrimary} ${styles.ctaAdded}`
                    : styles.ctaPrimary
                }
                onClick={handleAdauga}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
              >
                <span className={styles.ctaShine} aria-hidden="true" />
                <span className={styles.ctaContent}>
                  {adaugatRecent ? <IconCheck size={17} /> : <IconCart size={17} />}
                  <span>
                    {adaugatRecent
                      ? "Adăugat în coș — mai adaugă unul"
                      : "Adaugă în coș"}
                  </span>
                </span>
              </motion.button>

              <div className={styles.secondaryActions}>
                <button
                  type="button"
                  className={styles.secBtn}
                  onClick={() => setSchimbDeschis(true)}
                >
                  <IconRecycle size={15} />
                  <span>Propune un schimb</span>
                </button>
                <button
                  type="button"
                  className={styles.secBtn}
                  onClick={() => setRezervaDeschis((prev) => !prev)}
                  disabled={esteRezervat}
                >
                  <IconClock size={15} />
                  <span>{esteRezervat ? "Rezervat 24h" : "Rezervă 24h"}</span>
                </button>
              </div>

              {rezervaDeschis && !esteRezervat && (
                <div className={styles.reservePanel}>
                  <form className={styles.reserveForm} onSubmit={handleRezerva}>
                    <strong>Rezervă produsul și propune o întâlnire</strong>
                    <input
                      type="text"
                      value={numeRezervare}
                      onChange={(e) => setNumeRezervare(e.target.value)}
                      placeholder={user?.nume ? `Numele tău (${user.nume})` : "Numele tău"}
                      aria-label="Numele tău pentru rezervare"
                    />
                    <select
                      value={intervalRezervare}
                      onChange={(e) => setIntervalRezervare(e.target.value)}
                      aria-label="Interval orar întâlnire"
                    >
                      {INTERVALE_ORARE.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={locIntalnire}
                      onChange={(e) => {
                        setLocIntalnire(e.target.value);
                        if (midpointSelectat) setMidpointSelectat(null);
                      }}
                      placeholder={`Punct public (ex: Metrou ${produs.zona ?? "Centru"})`}
                      aria-label="Punct de întâlnire"
                    />
                    <button
                      type="button"
                      className={styles.midpointToggleBtn}
                      onClick={() => setArataMidpoint((prev) => !prev)}
                      aria-expanded={arataMidpoint}
                    >
                      <IconMapPin size={14} />
                      <span>
                        {arataMidpoint
                          ? "Ascunde harta punctului de mijloc"
                          : "Calculează punct de întâlnire la jumătatea drumului"}
                      </span>
                    </button>
                    <input
                      type="text"
                      value={notaRezervare}
                      onChange={(e) => setNotaRezervare(e.target.value)}
                      placeholder="Notă opțională pentru întâlnire..."
                      aria-label="Notă opțională pentru rezervare"
                    />
                    {eroareRezervare && <p className="error">{eroareRezervare}</p>}
                    <button
                      type="submit"
                      className="btn"
                      disabled={salveazaRezervare}
                    >
                      {salveazaRezervare
                        ? "Se rezervă..."
                        : "Confirmă rezervarea 24h"}
                    </button>
                  </form>

                  {arataMidpoint && (
                    <div className={styles.midpointWrap}>
                      <SafeMidpointMap
                        zonaAnunt={produs.zona}
                        zonaInitialaUtilizator={zonaInitialaUtilizator}
                        compact
                        onSelectMidpoint={(pt) => {
                          setLocIntalnire(pt.label);
                          setMidpointSelectat(pt);
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {adaugatRecent && (
                <Link to="/cos" className={styles.goCartBtn}>
                  Deschide coșul și finalizează →
                </Link>
              )}
            </motion.div>
          ) : (
            <motion.div className={styles.soldBanner} variants={DECISION_ITEM}>
              Acest produs și-a găsit deja un nou proprietar.
            </motion.div>
          )}

          <motion.div className={styles.trustStrip} variants={DECISION_ITEM}>
            <div className={styles.trustItem}>
              <IconLeaf size={17} className={styles.trustIconSage} />
              <div>
                <strong>{eco.categorie}</strong>
                <small>Economie circulară</small>
              </div>
            </div>
            <div className={styles.trustItem}>
              <IconMapPin size={17} className={styles.trustIconAccent} />
              <div>
                <strong>Predare directă</strong>
                <small>{produs.zona ?? "Local"}</small>
              </div>
            </div>
            <div className={styles.trustItem}>
              <IconShield size={17} className={styles.trustIconSage} />
              <div>
                <strong>0% comision</strong>
                <small>Direct cu vecinii</small>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>

      <div className={styles.contentGrid}>
        <div className={styles.mainFlow}>
          <ScrollReveal>
            <div className={`panel ${styles.detailsPanel}`}>
            <div className={styles.tabsHeader} role="tablist">
              {[
                { id: "poveste", label: "Povestea produsului" },
                { id: "oferte", label: `Oferte & Schimburi (${oferte.length})` },
                { id: "predare", label: "Predare & Impact" },
              ].map((t) => {
                const isActive = tabActiv === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={
                      isActive
                        ? `${styles.tabBtn} ${styles.tabActive}`
                        : styles.tabBtn
                    }
                    onClick={() => setTabActiv(t.id)}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="detail-tab-pill"
                        className={styles.tabPillBg}
                        transition={SPRING_SNAPPY}
                      />
                    )}
                    <span className={styles.tabBtnLabel}>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tabActiv}
                className={styles.tabBody}
                role="tabpanel"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_EXPO }}
              >
                {tabActiv === "poveste" && (
                  <div className={styles.storyStack}>
                    <div className={styles.quoteCard}>
                      <span className={styles.quoteLabel}>
                        De ce își caută un nou proprietar
                      </span>
                      <blockquote>
                        „
                        {produs.motivVanzare && produs.motivVanzare !== "-"
                          ? produs.motivVanzare
                          : "Nu îl mai folosim și vrem să se bucure altcineva de el."}
                        ”
                      </blockquote>
                      <p className={styles.storyFull}>
                        {produs.descriere ?? "Fără descriere suplimentară."}
                      </p>
                    </div>

                    <div className={styles.detailSheetSection}>
                      <span className={styles.detailSheetTitle}>
                        Fișă detaliată
                      </span>
                      <dl className={styles.detailSheetGrid}>
                        <div className={styles.detailSheetItem}>
                          <dt>Stare</dt>
                          <dd>{specs3D.stare}</dd>
                        </div>
                        <div className={styles.detailSheetItem}>
                          <dt>Dimensiuni</dt>
                          <dd className={styles.tabular}>{specs3D.dimensiuni}</dd>
                        </div>
                        <div className={styles.detailSheetItem}>
                          <dt>Material</dt>
                          <dd>{specs3D.material}</dd>
                        </div>
                        <div className={styles.detailSheetItem}>
                          <dt>Greutate estimată</dt>
                          <dd className={styles.tabular}>{specs3D.greutate}</dd>
                        </div>
                        <div className={styles.detailSheetItem}>
                          <dt>Predare</dt>
                          <dd>
                            {produs.zona && produs.zona !== "Nespecificat"
                              ? produs.zona
                              : "Local"}{" "}
                            · predare personală cu verificare pe loc
                          </dd>
                        </div>
                        {produs.motivVanzare && produs.motivVanzare !== "-" && (
                          <div className={styles.detailSheetItem}>
                            <dt>Motiv predare</dt>
                            <dd>{produs.motivVanzare}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  </div>
                )}

                {tabActiv === "oferte" && (
                  <div className={styles.offersTabStack}>
                    <div className={styles.offersLayout}>
                      <div className={styles.offersListWrap}>
                        <h3>Propuneri primite</h3>
                        {oferte.length === 0 ? (
                          <p className="info">
                            Nu există încă oferte sau propuneri de schimb. Fii primul!
                          </p>
                        ) : (
                          <>
                            {eroareActiuneOferta && (
                              <p className="error" role="alert">
                                {eroareActiuneOferta}
                              </p>
                            )}
                            {chatAcceptatOferta && (
                              <div className={styles.offerAcceptedBanner}>
                                <span>
                                  {chatAcceptatOferta.convId ? (
                                    <>
                                      Ofertă acceptată și produs rezervat 24h. Mesajul
                                      de confirmare a fost trimis către{" "}
                                      <strong>{chatAcceptatOferta.autor}</strong>.
                                    </>
                                  ) : (
                                    <>
                                      Oferta de la{" "}
                                      <strong>{chatAcceptatOferta.autor}</strong> a
                                      fost acceptată și produsul a fost rezervat 24h.
                                    </>
                                  )}
                                </span>
                                {chatAcceptatOferta.convId && (
                                  <Link
                                    to="/conversatii"
                                    state={{ convId: chatAcceptatOferta.convId }}
                                    className={styles.offerChatLink}
                                  >
                                    <IconMessage size={13} />
                                    <span>Deschide chat-ul</span>
                                  </Link>
                                )}
                              </div>
                            )}
                            <ul className={styles.offersList}>
                              {oferte.map((o) => {
                                const esteOfertaSchimb =
                                  o.tip === "schimb" || Boolean(o.produsOferit);
                                const statusOferta = o.status || "in_asteptare";
                                const esteFinalizata =
                                  statusOferta === "acceptata" ||
                                  statusOferta === "refuzata";
                                const seProceseaza = ofertaActiuneId === o.id;
                                const contraDeschisa =
                                  contraOfertaDeschisaId === o.id;
                                const areChatReal =
                                  esteAlMeu &&
                                  statusOferta === "acceptata" &&
                                  Boolean(o.autorUserId) &&
                                  Number(o.autorUserId) !== Number(user?.id);

                                let statusLabel = "În așteptare";
                                let statusClass = styles.offerStatusPending;
                                if (statusOferta === "acceptata") {
                                  statusLabel = "Acceptată ✓";
                                  statusClass = styles.offerStatusAccepted;
                                } else if (statusOferta === "refuzata") {
                                  statusLabel = "Refuzată";
                                  statusClass = styles.offerStatusRejected;
                                } else if (statusOferta === "contraoferta") {
                                  statusLabel =
                                    o.valoareContra !== undefined &&
                                    o.valoareContra !== null
                                      ? `Contra-ofertă: ${o.valoareContra} RON`
                                      : "Contra-ofertă";
                                  statusClass = styles.offerStatusCounter;
                                }

                                return (
                                  <li key={o.id} className={styles.offerItem}>
                                    <div className={styles.offerTopRow}>
                                      <div className={styles.offerMeta}>
                                        <div className={styles.offerAuthorRow}>
                                          <span className={styles.offerAuthor}>
                                            {o.autor}
                                          </span>
                                          <span
                                            className={`${styles.offerStatusBadge} ${statusClass}`}
                                          >
                                            {statusLabel}
                                          </span>
                                        </div>
                                        {esteOfertaSchimb && (
                                          <span className={styles.tradeDetail}>
                                            <IconRecycle size={13} /> Oferă:{" "}
                                            <strong>{o.produsOferit}</strong>
                                          </span>
                                        )}
                                        {o.notaProprietar && (
                                          <span className={styles.offerOwnerNote}>
                                            Răspuns: {o.notaProprietar}
                                          </span>
                                        )}
                                      </div>
                                      <div className={styles.offerRight}>
                                        <strong className={styles.offerAmount}>
                                          {esteOfertaSchimb
                                            ? o.valoare > 0
                                              ? `+ ${o.valoare} RON`
                                              : "Schimb direct"
                                            : `${o.valoare} RON`}
                                        </strong>
                                        {esteOfertaSchimb && (
                                          <button
                                            type="button"
                                            className={styles.offerTriangleBtn}
                                            onClick={() => {
                                              setOfertaPentruTriunghi(o);
                                              setTriunghiDeschis(true);
                                            }}
                                          >
                                            <IconRecycle size={13} />
                                            <span>Schimb în 3</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {esteAlMeu && !produs.gata && !esteFinalizata && (
                                      <div className={styles.offerDecisionRow}>
                                        <button
                                          type="button"
                                          className={`${styles.offerActionBtn} ${styles.offerAcceptBtn}`}
                                          disabled={seProceseaza || areOfertaAcceptata}
                                          title={
                                            areOfertaAcceptata
                                              ? "Există deja o ofertă acceptată pentru acest anunț"
                                              : undefined
                                          }
                                          onClick={() =>
                                            handleRaspundeOferta(o, "accepta")
                                          }
                                        >
                                          <IconCheck size={13} />
                                          <span>
                                            {seProceseaza ? "..." : "Acceptă"}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          className={styles.offerActionBtn}
                                          disabled={seProceseaza}
                                          onClick={() => {
                                            setEroareActiuneOferta("");
                                            if (contraDeschisa) {
                                              setContraOfertaDeschisaId(null);
                                            } else {
                                              setContraOfertaDeschisaId(o.id);
                                              setValoareContraInput(
                                                o.valoareContra
                                                  ? String(o.valoareContra)
                                                  : o.valoare > 0
                                                    ? String(o.valoare)
                                                    : ""
                                              );
                                              setNotaContraInput(
                                                o.notaProprietar || ""
                                              );
                                            }
                                          }}
                                        >
                                          <span>Contra-ofertă</span>
                                        </button>
                                        <button
                                          type="button"
                                          className={`${styles.offerActionBtn} ${styles.offerRejectBtn}`}
                                          disabled={seProceseaza}
                                          onClick={() =>
                                            handleRaspundeOferta(o, "refuza")
                                          }
                                        >
                                          <IconClose size={13} />
                                          <span>Refuză</span>
                                        </button>
                                      </div>
                                    )}

                                    {esteAlMeu &&
                                      !produs.gata &&
                                      contraDeschisa &&
                                      !esteFinalizata && (
                                      <div className={styles.counterOfferBox}>
                                        <input
                                          type="number"
                                          min="1"
                                          value={valoareContraInput}
                                          onChange={(e) =>
                                            setValoareContraInput(e.target.value)
                                          }
                                          placeholder="Preț propus (RON)"
                                          aria-label="Preț contra-ofertă în RON"
                                        />
                                        <input
                                          type="text"
                                          value={notaContraInput}
                                          onChange={(e) =>
                                            setNotaContraInput(e.target.value)
                                          }
                                          placeholder="Notă scurtă (opțional)"
                                          aria-label="Notă pentru contra-ofertă"
                                        />
                                        <button
                                          type="button"
                                          className="btn"
                                          disabled={seProceseaza}
                                          onClick={() =>
                                            handleRaspundeOferta(o, "contraoferta")
                                          }
                                        >
                                          Trimite
                                        </button>
                                      </div>
                                    )}

                                    {areChatReal && (
                                      <div className={styles.offerDecisionRow}>
                                        <button
                                          type="button"
                                          className={styles.offerChatBtn}
                                          onClick={() =>
                                            handleDeschideChatOfertant(o)
                                          }
                                        >
                                          <IconMessage size={13} />
                                          <span>Deschide chat cu {o.autor}</span>
                                        </button>
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          </>
                        )}
                      </div>

                      {!produs.gata && (
                        <form
                          className={styles.offerForm}
                          onSubmit={handleTrimiteOferta}
                        >
                          <h3>Propune un preț</h3>
                          <input
                            type="text"
                            value={autorOferta}
                            onChange={(e) => setAutorOferta(e.target.value)}
                            placeholder={user?.nume ? `Numele tău (${user.nume})` : "Numele tău"}
                            aria-label="Numele tău pentru ofertă"
                          />
                          <input
                            type="number"
                            min="1"
                            value={valoareOferta}
                            onChange={(e) => setValoareOferta(e.target.value)}
                            placeholder="Suma propusă (RON)"
                            aria-label="Suma propusă în RON"
                          />
                          {eroareOferta && <p className="error">{eroareOferta}</p>}
                          <button
                            type="submit"
                            className="btn"
                            disabled={trimiteOferta}
                          >
                            {trimiteOferta ? "Se trimite..." : "Trimite oferta"}
                          </button>
                          <button
                            type="button"
                            className={styles.secBtn}
                            onClick={() => setSchimbDeschis(true)}
                          >
                            <IconRecycle size={15} />
                            <span>Sau propune un schimb</span>
                          </button>
                        </form>
                      )}
                    </div>

                    {produs.eticheta === "Schimb" && lanturiSchimb.length > 0 && (
                      <div className={styles.barterBanner}>
                        <div className={styles.barterBannerInfo}>
                          <span className={styles.barterBannerIcon} aria-hidden="true">
                            <IconRecycle size={17} />
                          </span>
                          <div className={styles.barterBannerText}>
                            <strong>N-ai găsit un schimb direct?</strong>
                            <p>
                              Am găsit{" "}
                              {lanturiSchimb.length}{" "}
                              {lanturiSchimb.length === 1
                                ? "schimb în 3"
                                : "schimburi în 3"}{" "}
                              pentru acest anunț.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          className={styles.barterTriggerBtn}
                          onClick={() => {
                            setOfertaPentruTriunghi(null);
                            setTriunghiDeschis(true);
                          }}
                        >
                          <span>Vezi schimbul în 3</span>
                          <IconArrowRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {tabActiv === "predare" && (
                  <div className={styles.predareStack}>
                    <div className={styles.safetyGrid}>
                      <div className={styles.safetyItem}>
                        <strong>1. Întâlnire într-un loc public</strong>
                        <p>
                          Recomandăm predarea personală în zona{" "}
                          <strong>{produs.zona ?? "locală"}</strong>, într-un spațiu
                          ușor accesibil.
                        </p>
                      </div>
                      <div className={styles.safetyItem}>
                        <strong>2. Impact ecologic real</strong>
                        <p>
                          Reutilizând acest obiect economisești aproximativ{" "}
                          <strong>{eco.co2Kg} kg CO₂</strong> față de cumpărarea
                          unui produs nou.
                        </p>
                      </div>
                      <div className={styles.safetyItem}>
                        <strong>3. Plată flexibilă</strong>
                        <p>
                          Donațiile și schimburile nu necesită card bancar; pentru
                          vânzări poți achita sigur la finalizare.
                        </p>
                      </div>
                    </div>

                    <CircularPassportCard produs={produs} eco={eco} />
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
            </div>
          </ScrollReveal>

          <div id="recenzii" className={styles.reviewsAnchor}>
            <ScrollReveal delay={0.06}>
              <Reviews3DWall
                comentarii={comentarii}
                medieRating={medieRating}
                autor={autorComentariu}
                onChangeAutor={setAutorComentariu}
                text={textComentariu}
                onChangeText={setTextComentariu}
                rating={ratingComentariu}
                onChangeRating={setRatingComentariu}
                eroare={eroareComentariu}
                trimite={trimiteComentariu}
                onSubmit={handleAdaugaComentariu}
                voturiUtile={voturiUtile}
                onToggleUtil={handleToggleUtil}
              />
            </ScrollReveal>
          </div>
        </div>

        <aside className={styles.sideRail}>
          <div className={`panel ${styles.sellerCard}`}>
            <span className={styles.railLabel}>Despre vânzător</span>
            <div className={styles.sellerTop}>
              <div className={styles.avatar}>
                <span>{obtineInitiale(numeVanzator)}</span>
                <span className={styles.onlineDot} />
              </div>
              <div className={styles.sellerInfo}>
                <strong>{numeVanzator}</strong>
                <span className={styles.sellerTrustLine}>
                  {esteAlMeu ? "Anunțul tău · " : ""}
                  {textIncredereVanzator}
                </span>
              </div>
            </div>

            <button
              type="button"
              className={styles.msgToggleBtn}
              onClick={() => {
                setMesajDeschis((prev) => !prev);
                setMesajTrimis(false);
              }}
            >
              <IconMessage size={15} />
              <span>
                {mesajDeschis
                  ? "Închide fereastra de mesaj"
                  : "Trimite un mesaj vânzătorului"}
              </span>
            </button>

            {mesajDeschis && (
              <div className={styles.msgDrawer}>
                {mesajTrimis ? (
                  <div className={styles.msgSuccessBox}>
                    <p className={styles.msgSuccess}>
                      ✓ Mesajul tău a fost trimis! Vei primi răspuns în curând.
                    </p>
                    <Link
                      to="/conversatii"
                      state={ultimaConvId ? { convId: ultimaConvId } : undefined}
                      className={styles.msgConvLink}
                    >
                      Vezi în Conversații →
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className={styles.quickChips}>
                      {MESAJE_RAPIDE.map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={styles.quickChip}
                          onClick={() => setTextMesaj(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <form
                      className={styles.msgForm}
                      onSubmit={handleTrimiteMesaj}
                    >
                      <input
                        type="text"
                        value={textMesaj}
                        onChange={(e) => setTextMesaj(e.target.value)}
                        placeholder="Scrie mesajul tău..."
                        aria-label="Mesaj pentru vânzător"
                      />
                      <button type="submit" className="btn">
                        Trimite
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}
          </div>

          <div className={`panel ${styles.specsCard}`}>
            <span className={styles.railLabel}>Fișă rapidă anunț</span>
            <dl className={styles.specsList}>
              <div className={styles.specRow}>
                <dt>Status</dt>
                <dd>
                  {produs.gata
                    ? "Indisponibil"
                    : esteRezervat
                      ? "Rezervat 24h"
                      : "Disponibil"}
                </dd>
              </div>
              <div className={styles.specRow}>
                <dt>Categorie</dt>
                <dd>{etichetaText}</dd>
              </div>
              <div className={styles.specRow}>
                <dt>Zonă predare</dt>
                <dd>{produs.zona ?? "Nespecificat"}</dd>
              </div>
              <div className={styles.specRow}>
                <dt>Categorie eco</dt>
                <dd>{eco.categorie}</dd>
              </div>
              <div className={styles.specRow}>
                <dt>Cod anunț</dt>
                <dd>#{produs.id}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {recomandari.length > 0 && (
        <ScrollReveal>
          <div className={styles.relatedSection}>
          <div className={styles.relatedHeader}>
            <h2>Alte descoperiri din comunitate</h2>
            <Link to="/produse" className={styles.seeAllLink}>
              <span>Vezi toate</span>
              <IconArrowRight size={15} />
            </Link>
          </div>
          <div className={styles.relatedGrid}>
            {recomandari.map((item) => (
              <Link
                key={item.id}
                to={urlProdus(item)}
                className={styles.relatedCard}
              >
                <div className={styles.relatedImgWrap}>
                  {item.imagine && (
                    <img
                      src={item.imagine}
                      alt={item.titlu}
                      className={styles.relatedImg}
                    />
                  )}
                </div>
                <div className={styles.relatedBody}>
                  <span className={styles.relatedZone}>
                    {item.zona ?? "Local"}
                  </span>
                  <strong>{item.titlu}</strong>
                  <span className={styles.relatedPrice}>
                    {obtinePretAfisat(item, acum)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          </div>
        </ScrollReveal>
      )}

      <AnimatePresence>
        {schimbDeschis && (
          <motion.div
            className={styles.modalBackdrop}
            onClick={() => setSchimbDeschis(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Propune un schimb"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.form
              className={`panel ${styles.tradeModal}`}
              data-lenis-prevent
              onClick={(e) => e.stopPropagation()}
              onSubmit={handlePropuneSchimb}
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.24, ease: EASE_EXPO }}
            >
              <div className={styles.tradeHeader}>
                <h2 className={styles.tradeTitle}>
                  <IconRecycle size={19} />
                  <span>Propune un schimb</span>
                </h2>
                <button
                  type="button"
                  className={styles.tradeClose}
                  onClick={() => setSchimbDeschis(false)}
                  aria-label="Închide fereastra de schimb"
                >
                  <IconClose size={15} />
                </button>
              </div>
              <p className={styles.tradeIntro}>
                Pentru <strong>{produs.titlu}</strong> — alege un produs existent sau scrie ce oferi la schimb.
              </p>

              <label className={styles.tradeField}>
                Numele tău
                <input
                  type="text"
                  value={autorSchimb}
                  onChange={(e) => setAutorSchimb(e.target.value)}
                  placeholder={user?.nume ? `Numele tău (${user.nume})` : "Ex: Maria Popescu"}
                />
              </label>

              {produseMeleActive.length > 0 && (
                <label className={styles.tradeField}>
                  Alege un produs din listă (opțional)
                  <select
                    value={produsOferitSelect}
                    onChange={(e) => setProdusOferitSelect(e.target.value)}
                  >
                    <option value="">— Sau scrie mai jos produsul tău —</option>
                    {produseMeleActive.map((p) => (
                      <option key={p.id} value={p.titlu}>
                        {p.titlu} ({obtinePretAfisat(p, acum)})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className={styles.tradeField}>
                Ce oferi la schimb
                <input
                  type="text"
                  value={produsOferitText}
                  onChange={(e) => setProdusOferitText(e.target.value)}
                  placeholder="Ex: Căști Bluetooth aproape noi / Cărți SF"
                />
              </label>

              <label className={styles.tradeField}>
                Diferență suplimentară în RON (opțional)
                <input
                  type="number"
                  min="0"
                  value={diferentaSchimb}
                  onChange={(e) => setDiferentaSchimb(e.target.value)}
                  placeholder="0"
                />
              </label>

              {eroareSchimb && <p className="error">{eroareSchimb}</p>}

              <button type="submit" className="btn" disabled={trimiteSchimb}>
                {trimiteSchimb ? "Se trimite propunerea..." : "Trimite propunerea de schimb"}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lightboxDeschis && fotoCurenta && (
          <motion.div
            className={styles.lightbox}
            onClick={() => setLightboxDeschis(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Imagine mărită"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => setLightboxDeschis(false)}
              aria-label="Închide imaginea"
            >
              <IconClose size={18} />
            </button>

            {galerie.length > 1 && (
              <button
                type="button"
                className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setFotoIndex((prev) => (prev - 1 + galerie.length) % galerie.length);
                }}
                aria-label="Imaginea anterioară"
              >
                ‹
              </button>
            )}

            <motion.img
              key={`lb-${indexSigur}-${fotoCurenta.url}`}
              src={fotoCurenta.url}
              alt={produs.titlu}
              className={styles.lightboxImg}
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.24, ease: EASE_EXPO }}
            />

            {galerie.length > 1 && (
              <button
                type="button"
                className={`${styles.lightboxNav} ${styles.lightboxNext}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setFotoIndex((prev) => (prev + 1) % galerie.length);
                }}
                aria-label="Imaginea următoare"
              >
                ›
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <BarterTriangleModal
        deschis={triunghiDeschis}
        lanturi={lanturiPentruModal}
        toateProdusele={toateProdusele}
        ofertaInitiala={ofertaPentruTriunghi}
        onInchide={() => {
          setTriunghiDeschis(false);
          setOfertaPentruTriunghi(null);
        }}
        onPropuneLant={handlePropuneLantSchimb}
      />
    </section>
  );
}