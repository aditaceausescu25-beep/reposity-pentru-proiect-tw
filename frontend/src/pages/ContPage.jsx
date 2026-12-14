import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  anuleazaRezervareProdus,
  createProdus,
  deleteProdus,
  fetchCategorii,
  fetchProduse,
  fetchProduseComunitate,
  schimbaParola,
  updateProdus,
} from "../api.js";
import {
  EASE_EXPO,
  ETICHETE,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  extragePretBaza,
  formatTimpRamas,
  obtinePretAfisat,
  rotunjesteRon,
  urlProdus,
} from "../constants.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { readUserStorage, writeUserStorage } from "../utils/userStorage.js";
import {
  IconArrowRight,
  IconCard,
  IconCart,
  IconCheck,
  IconClock,
  IconClose,
  IconEdit,
  IconEye,
  IconHeart,
  IconLeaf,
  IconMapPin,
  IconPackage,
  IconPlus,
  IconRecycle,
  IconSearch,
  IconShield,
  IconTrash,
} from "../components/Icons.jsx";
import AccountShowcase3D from "../components/AccountShowcase3D.jsx";
import ProdusForm from "../components/ProdusForm.jsx";
import styles from "./ContPage.module.css";

const PROFIL_STORAGE_KEY = "marketplace_profil";
const ANUNTURI_PER_PAGE = 12;
const EMPTY_ITEMS = [];

function getPaginationItems(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const items = [0];
  let start = Math.max(1, currentPage - 1);
  let end = Math.min(totalPages - 2, currentPage + 1);

  if (currentPage <= 1) {
    end = 2;
  } else if (currentPage >= totalPages - 2) {
    start = totalPages - 3;
  }

  if (start > 1) items.push("ellipsis-left");
  for (let i = start; i <= end; i++) {
    items.push(i);
  }
  if (end < totalPages - 2) items.push("ellipsis-right");
  items.push(totalPages - 1);
  return items;
}
function construiesteProfilDefault(user) {
  return {
    nume:
      typeof user?.nume === "string" && user.nume.trim()
        ? user.nume.trim()
        : "Membru Târg Local",
    oras: "București",
    telefon: "",
    adresa: "",
    bio: "Colector & vecin activ în economia circulară.",
  };
}

function incarcaProfil(user, profilServer) {
  const def = construiesteProfilDefault(user);
  const parsed = readUserStorage(PROFIL_STORAGE_KEY, user?.id, null);
  const local = parsed && typeof parsed === "object" ? parsed : {};
  const server =
    profilServer && typeof profilServer === "object" ? profilServer : null;

  const numeSursa =
    typeof server?.nume === "string" && server.nume.trim()
      ? server.nume
      : typeof local.nume === "string" && local.nume.trim()
        ? local.nume
        : def.nume;
  const orasSursa =
    typeof server?.oras === "string" && server.oras.trim()
      ? server.oras
      : typeof local.oras === "string" && local.oras.trim()
        ? local.oras
        : def.oras;
  const telefonSursa =
    typeof server?.telefon === "string"
      ? server.telefon
      : typeof local.telefon === "string"
        ? local.telefon
        : "";
  const adresaSursa =
    typeof server?.adresa === "string"
      ? server.adresa
      : typeof local.adresa === "string"
        ? local.adresa
        : "";
  const bioSursa =
    typeof server?.bio === "string" && server.bio.trim()
      ? server.bio
      : typeof local.bio === "string"
        ? local.bio
        : def.bio;

  const ratingVal = Number(server?.rating ?? local.rating);
  const ratingSursa =
    Number.isFinite(ratingVal) && ratingVal > 0 ? ratingVal : null;
  const predariVal = Number(server?.predariReusite ?? local.predariReusite);
  const predariSursa =
    Number.isFinite(predariVal) && predariVal > 0 ? predariVal : 0;

  return {
    nume: numeSursa,
    oras: orasSursa,
    telefon: telefonSursa,
    adresa: adresaSursa,
    bio: bioSursa,
    rating: ratingSursa,
    predariReusite: predariSursa,
  };
}

function obtineInitiale(nume) {
  const parti = String(nume ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parti.length >= 2) {
    return `${parti[0][0]}${parti[1][0]}`.toUpperCase();
  }
  if (parti.length === 1 && parti[0].length >= 2) {
    return parti[0].slice(0, 2).toUpperCase();
  }
  if (parti.length === 1) {
    return parti[0][0].toUpperCase();
  }
  return "TL";
}

function resolveShowcaseCollection({
  requestedMode,
  produseComandate,
  produseFavorite,
  produseRezervate,
  produse,
  loading,
}) {
  const map = {
    comenzi: {
      items: produseComandate,
      label: "Produse din comenzi",
      emptyIntro: "Nu ai comenzi încă",
      fallbackLabel: "produsele din comenzile tale",
    },
    favorite: {
      items: produseFavorite,
      label: "Colecția de favorite",
      emptyIntro: "Nu ai produse la favorite încă",
      fallbackLabel: "produsele tale favorite",
    },
    rezervari: {
      items: produseRezervate,
      label: "Rezervări active (24h)",
      emptyIntro: "Nu ai rezervări active momentan",
      fallbackLabel: "rezervările tale active",
    },
    anunturi: {
      items: produse,
      label: "Anunțurile tale",
      emptyIntro: "Nu ai anunțuri publicate încă",
      fallbackLabel: "anunțurile active",
    },
  };

  const cerut = map[requestedMode] ?? map.anunturi;
  if (cerut.items.length > 0) {
    return {
      showcaseItems: cerut.items,
      showcaseLabel: cerut.label,
      showcaseMode: requestedMode,
      fallbackNotice: "",
    };
  }

  const fallbackOrder = ["favorite", "anunturi", "rezervari", "comenzi"];
  for (const key of fallbackOrder) {
    if (map[key].items.length > 0) {
      return {
        showcaseItems: map[key].items,
        showcaseLabel: map[key].label,
        showcaseMode: key,
        fallbackNotice: loading
          ? ""
          : `${cerut.emptyIntro} — în vitrină sunt afișate ${map[key].fallbackLabel}.`,
      };
    }
  }

  return {
    showcaseItems: EMPTY_ITEMS,
    showcaseLabel: cerut.label,
    showcaseMode: requestedMode,
    fallbackNotice: "",
  };
}

function idMatch(a, b) {
  return a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
}

export default function ContPage({
  profil: profilServer = null,
  onUpdateProfil,
  comenzi = [],
  favorite = [],
  onToggleFavorite,
  onScoateDinFavorite,
  onAdaugaInCos,
  onScoateDinCos,
  onScoateDinCompara,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const showcaseColRef = useRef(null);
  const manageColRef = useRef(null);
  const profilNoticeTimerRef = useRef(null);

  const [profilState, setProfilState] = useState({ userId: null, data: null });
  const profil = useMemo(() => {
    if (user?.id && profilState.userId === user.id && profilState.data) {
      return profilState.data;
    }
    return incarcaProfil(user, profilServer);
  }, [user, profilServer, profilState]);

  const [editeazaProfil, setEditeazaProfil] = useState(false);
  const [profilDraft, setProfilDraft] = useState(() =>
    incarcaProfil(user, profilServer)
  );
  const [profilEroare, setProfilEroare] = useState("");
  const [profilSalvatMsg, setProfilSalvatMsg] = useState(false);
  const [salveazaProfilBusy, setSalveazaProfilBusy] = useState(false);
  const [parolaVeche, setParolaVeche] = useState("");
  const [parolaNoua, setParolaNoua] = useState("");
  const [parolaConfirm, setParolaConfirm] = useState("");
  const [parolaEroare, setParolaEroare] = useState("");
  const [parolaSucces, setParolaSucces] = useState("");
  const [schimbaParolaBusy, setSchimbaParolaBusy] = useState(false);

  const [tab, setTab] = useState("comenzi");
  const [requestedShowcaseMode, setRequestedShowcaseMode] = useState("comenzi");
  const [focusedId, setFocusedId] = useState(null);

  const [produse, setProduse] = useState([]);
  const [produseComunitate, setProduseComunitate] = useState([]);
  const [categorii, setCategorii] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acum, setAcum] = useState(() => Date.now());
  const [eroareActiune, setEroareActiune] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [anuntFiltru, setAnuntFiltru] = useState("toate");
  const [anuntCautare, setAnuntCautare] = useState("");
  const [anuntPage, setAnuntPage] = useState(0);
  const [arataFormNou, setArataFormNou] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({
    titlu: "",
    eticheta: "Vanzare",
    pret: "",
    zona: "",
    descriere: "",
  });
  const [editEroare, setEditEroare] = useState("");
  const [salveazaEdit, setSalveazaEdit] = useState(false);

  useEffect(() => {
    let ignore = false;
    Promise.all([fetchProduse(), fetchProduseComunitate(), fetchCategorii()])
      .then(([data, dataComunitate, dateCategorii]) => {
        if (!ignore) {
          if (Array.isArray(data)) setProduse(data);
          if (Array.isArray(dataComunitate)) setProduseComunitate(dataComunitate);
          if (Array.isArray(dateCategorii)) setCategorii(dateCategorii);
        }
      })
      .catch(() => {
        // păstrăm lista goală dacă serverul nu răspunde
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setAcum(Date.now());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (profilNoticeTimerRef.current) {
        clearTimeout(profilNoticeTimerRef.current);
      }
    };
  }, []);

  const produseCatalog = useMemo(
    () => [...produse, ...produseComunitate],
    [produse, produseComunitate]
  );

  const propriiIdSet = useMemo(
    () => new Set(produse.map((p) => String(p.id))),
    [produse]
  );

  function linkProdusCont(prodSauItem, hash = "") {
    if (!prodSauItem) return "/produse";
    const estePropriu =
      prodSauItem.esteAlMeu === true ||
      propriiIdSet.has(String(prodSauItem.id));
    return urlProdus(prodSauItem, { fortaComunitate: !estePropriu, hash });
  }

  const produseComandate = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const comanda of comenzi) {
      const items = Array.isArray(comanda?.produse) ? comanda.produse : [];
      for (const item of items) {
        const key = String(item.id);
        if (seen.has(key)) continue;
        seen.add(key);
        const existent = produseCatalog.find((p) => idMatch(p.id, item.id));
        if (existent) {
          list.push(existent);
        } else {
          list.push({
            id: item.id,
            titlu: item.titlu || "Produs comandat",
            eticheta: item.eticheta || "Vanzare",
            pret: item.pret ?? "Gratuit",
            zona: comanda.adresaCompleta || "Predare locală",
            descriere: `Inclus în comanda #${comanda.numar} din ${comanda.data}.`,
            gata: true,
          });
        }
      }
    }
    return list;
  }, [comenzi, produseCatalog]);

  const produseFavorite = useMemo(
    () =>
      produseCatalog.filter((p) =>
        favorite.some((favId) => idMatch(favId, p.id))
      ),
    [produseCatalog, favorite]
  );

  const produseRezervate = useMemo(() => {
    const propriiRez = produse.filter(
      (p) => !p.gata && Boolean(formatTimpRamas(p.rezervare?.expiraLa, acum))
    );
    const comunitateRez = produseComunitate.filter(
      (p) =>
        !p.gata &&
        Boolean(formatTimpRamas(p.rezervare?.expiraLa, acum)) &&
        Number(p.rezervare?.userId) === Number(user?.id)
    );
    return [...propriiRez, ...comunitateRez];
  }, [produse, produseComunitate, acum, user?.id]);

  const co2Personal = useMemo(
    () => comenzi.reduce((sum, c) => sum + (Number(c.co2Economisit) || 0), 0),
    [comenzi]
  );

  const nrAnunturiActive = useMemo(
    () => produse.filter((p) => !p.gata).length,
    [produse]
  );
  const nrAnunturiFinalizate = produse.length - nrAnunturiActive;

  const anunturiFiltrate = useMemo(() => {
    const q = anuntCautare.trim().toLowerCase();
    return produse.filter((p) => {
      if (anuntFiltru === "active" && p.gata) return false;
      if (anuntFiltru === "finalizate" && !p.gata) return false;
      if (!q) return true;
      return (
        (p.titlu ?? "").toLowerCase().includes(q) ||
        (p.zona ?? "").toLowerCase().includes(q) ||
        (p.descriere ?? "").toLowerCase().includes(q) ||
        (p.pret ?? "").toLowerCase().includes(q)
      );
    });
  }, [produse, anuntFiltru, anuntCautare]);

  const totalAnuntPages = Math.max(
    1,
    Math.ceil(anunturiFiltrate.length / ANUNTURI_PER_PAGE)
  );
  const safeAnuntPage = Math.max(0, Math.min(anuntPage, totalAnuntPages - 1));
  const anuntPageStart = safeAnuntPage * ANUNTURI_PER_PAGE;
  const anuntPageEnd = Math.min(
    anunturiFiltrate.length,
    anuntPageStart + ANUNTURI_PER_PAGE
  );
  const anunturiPaginate = useMemo(
    () => anunturiFiltrate.slice(anuntPageStart, anuntPageEnd),
    [anunturiFiltrate, anuntPageStart, anuntPageEnd]
  );
  const anuntPaginationItems = useMemo(
    () => getPaginationItems(safeAnuntPage, totalAnuntPages),
    [safeAnuntPage, totalAnuntPages]
  );

  const availableModes = useMemo(
    () => [
      { id: "comenzi", label: "Comenzi", count: produseComandate.length },
      { id: "favorite", label: "Favorite", count: produseFavorite.length },
      { id: "rezervari", label: "Rezervări", count: produseRezervate.length },
      { id: "anunturi", label: "Anunțuri", count: produse.length },
    ],
    [produseComandate.length, produseFavorite.length, produseRezervate.length, produse.length]
  );

  const { showcaseItems, showcaseLabel, showcaseMode, fallbackNotice } =
    resolveShowcaseCollection({
      requestedMode: requestedShowcaseMode,
      produseComandate,
      produseFavorite,
      produseRezervate,
      produse,
      loading,
    });

  function resetParolaForm() {
    setParolaVeche("");
    setParolaNoua("");
    setParolaConfirm("");
    setParolaEroare("");
    setParolaSucces("");
  }

  function deschideEditareProfil() {
    setProfilDraft(profil);
    setProfilEroare("");
    resetParolaForm();
    setEditeazaProfil(true);
  }

  function anuleazaEditareProfil() {
    setProfilEroare("");
    resetParolaForm();
    setEditeazaProfil(false);
  }

  async function handleSchimbaParola(e) {
    e.preventDefault();
    setParolaSucces("");
    if (!parolaVeche) {
      setParolaEroare("Introdu parola actuală.");
      return;
    }
    if (parolaNoua.length < 8) {
      setParolaEroare("Parola nouă trebuie să aibă cel puțin 8 caractere.");
      return;
    }
    if (parolaNoua !== parolaConfirm) {
      setParolaEroare("Confirmarea parolei noi nu coincide.");
      return;
    }
    if (parolaNoua === parolaVeche) {
      setParolaEroare("Parola nouă trebuie să fie diferită de cea actuală.");
      return;
    }

    setParolaEroare("");
    setSchimbaParolaBusy(true);
    try {
      await schimbaParola(parolaVeche, parolaNoua);
      setParolaVeche("");
      setParolaNoua("");
      setParolaConfirm("");
      setParolaSucces("Parola a fost actualizată cu succes.");
    } catch (err) {
      setParolaEroare(
        err?.message || "Nu am putut actualiza parola. Verifică parola actuală."
      );
    } finally {
      setSchimbaParolaBusy(false);
    }
  }

  async function salveazaProfil(e) {
    e.preventDefault();
    const numeCurat = profilDraft.nume.trim();
    if (!numeCurat) {
      setProfilEroare("Numele afișat este obligatoriu.");
      return;
    }

    const actualizat = {
      nume: numeCurat,
      oras: profilDraft.oras.trim() || "București",
      telefon: profilDraft.telefon.trim(),
      adresa: profilDraft.adresa.trim(),
      bio: profilDraft.bio.trim(),
    };

    setProfilEroare("");
    setSalveazaProfilBusy(true);
    try {
      const salvatServer = onUpdateProfil
        ? await onUpdateProfil(actualizat)
        : null;
      const profilFinal =
        salvatServer && typeof salvatServer === "object"
          ? incarcaProfil(user, {
              rating: profilServer?.rating ?? profil.rating,
              predariReusite: profilServer?.predariReusite ?? profil.predariReusite,
              ...actualizat,
              ...salvatServer,
            })
          : {
              ...actualizat,
              rating: profilServer?.rating ?? profil.rating,
              predariReusite: profilServer?.predariReusite ?? profil.predariReusite,
            };

      if (user?.id) {
        writeUserStorage(PROFIL_STORAGE_KEY, user.id, profilFinal);
        setProfilState({ userId: user.id, data: profilFinal });
      }

      setEditeazaProfil(false);
      setProfilSalvatMsg(true);
      if (profilNoticeTimerRef.current) {
        clearTimeout(profilNoticeTimerRef.current);
      }
      profilNoticeTimerRef.current = setTimeout(() => {
        setProfilSalvatMsg(false);
      }, 2600);
    } catch (err) {
      setProfilEroare(
        err?.message || "Nu am putut salva profilul în cont. Încearcă din nou."
      );
    } finally {
      setSalveazaProfilBusy(false);
    }
  }

  function handleSelectTab(nextTab) {
    setTab(nextTab);
    setRequestedShowcaseMode(nextTab);
    setEroareActiune("");
    setConfirmDeleteId(null);
  }

  function handleSelectShowcaseMode(modeId) {
    setRequestedShowcaseMode(modeId);
    setFocusedId(null);
  }

  function handleFocusInShowcase(produsId, modeId) {
    setRequestedShowcaseMode(modeId);
    setFocusedId(produsId);
    if (typeof window !== "undefined" && window.innerWidth < 1140 && showcaseColRef.current) {
      showcaseColRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function gasesteProdus(prodOrId) {
    if (prodOrId && typeof prodOrId === "object") {
      return produseCatalog.find((p) => idMatch(p.id, prodOrId.id)) || prodOrId;
    }
    return produseCatalog.find((p) => idMatch(p.id, prodOrId)) || null;
  }

  function pornesteEditare(produs) {
    setEditId(produs.id);
    setConfirmDeleteId(null);
    setEditEroare("");
    const etichetaInit = produs.eticheta ?? "Vanzare";
    const pretNum = extragePretBaza(produs);
    setEditForm({
      titlu: produs.titlu ?? "",
      eticheta: etichetaInit,
      pret:
        etichetaInit === "Vanzare"
          ? pretNum > 0
            ? String(pretNum)
            : ""
          : etichetaInit === "Donatie"
            ? "Gratuit"
            : "Schimb",
      zona: produs.zona ?? "",
      descriere: produs.descriere ?? "",
    });
  }

  function handleEditFromShowcase(prodOrId) {
    const prod = gasesteProdus(prodOrId);
    if (!prod) return;
    setTab("anunturi");
    setAnuntFiltru("toate");
    setAnuntCautare("");
    const idxInAll = produse.findIndex((p) => idMatch(p.id, prod.id));
    setAnuntPage(idxInAll >= 0 ? Math.floor(idxInAll / ANUNTURI_PER_PAGE) : 0);
    setArataFormNou(false);
    setFocusedId(prod.id);
    pornesteEditare(prod);
    if (manageColRef.current) {
      manageColRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function salveazaModificari(e) {
    e.preventDefault();
    if (editId === null) return;
    const titluCurat = editForm.titlu.trim();
    if (!titluCurat) {
      setEditEroare("Titlul anunțului este obligatoriu.");
      return;
    }

    let pretNumeric = 0;
    if (editForm.eticheta === "Vanzare" && String(editForm.pret).trim() !== "") {
      const parsed = Number(String(editForm.pret).replace(",", "."));
      if (Number.isNaN(parsed) || parsed < 0) {
        setEditEroare("Prețul trebuie să fie un număr pozitiv (cel puțin 0 RON).");
        return;
      }
      pretNumeric = rotunjesteRon(parsed);
    }

    const pretText =
      editForm.eticheta === "Donatie"
        ? "Gratuit"
        : editForm.eticheta === "Schimb"
          ? "Schimb"
          : `${pretNumeric} RON`;

    setEditEroare("");
    setSalveazaEdit(true);

    try {
      const actualizat = await updateProdus(editId, {
        titlu: titluCurat,
        eticheta: editForm.eticheta,
        pret: pretText,
        pretNumeric,
        zona: editForm.zona.trim() || "București",
        descriere: editForm.descriere.trim(),
      });
      setProduse((prev) =>
        prev.map((p) => (idMatch(p.id, editId) ? actualizat : p))
      );
      setEditId(null);
      setEroareActiune("");
    } catch (err) {
      setEditEroare(
        err?.message || "Nu s-au putut salva modificările. Verifică serverul local."
      );
    } finally {
      setSalveazaEdit(false);
    }
  }

  async function handleToggleGata(prodOrId) {
    const prod = gasesteProdus(prodOrId);
    if (!prod) return;
    setBusyId(prod.id);
    setEroareActiune("");
    try {
      const actualizat = await updateProdus(prod.id, { gata: !prod.gata });
      setProduse((prev) =>
        prev.map((p) => (idMatch(p.id, prod.id) ? actualizat : p))
      );
      if (actualizat.gata) {
        onScoateDinCos?.(prod.id);
      }
    } catch (err) {
      setEroareActiune(
        err?.message || "Nu am putut actualiza statusul anunțului."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelRezervare(prodOrId) {
    const prod = gasesteProdus(prodOrId);
    if (!prod) return;
    setBusyId(prod.id);
    setEroareActiune("");
    try {
      const actualizat = await anuleazaRezervareProdus(prod.id);
      const estePropriu = produse.some((p) => idMatch(p.id, prod.id));
      if (estePropriu) {
        setProduse((prev) =>
          prev.map((p) => (idMatch(p.id, prod.id) ? actualizat : p))
        );
      } else {
        setProduseComunitate((prev) =>
          prev.map((p) => (idMatch(p.id, prod.id) ? actualizat : p))
        );
      }
    } catch (err) {
      setEroareActiune(
        err?.message || "Nu am putut anula rezervarea. Încearcă din nou."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateAnunt(produsNou) {
    const creat = await createProdus(produsNou);
    setProduse((prev) => [creat, ...prev]);
    setAnuntFiltru("toate");
    setAnuntCautare("");
    setAnuntPage(0);
    setRequestedShowcaseMode("anunturi");
    setFocusedId(creat.id);
    setArataFormNou(false);
    return creat;
  }

  function handleChangeAnuntPage(nextPage) {
    const clamped = Math.max(0, Math.min(totalAnuntPages - 1, nextPage));
    setAnuntPage(clamped);
    setConfirmDeleteId(null);
    if (manageColRef.current) {
      const rect = manageColRef.current.getBoundingClientRect();
      if (rect.top < 80) {
        manageColRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  async function confirmaStergereAnunt(id) {
    setBusyId(id);
    setEroareActiune("");
    try {
      await deleteProdus(id);
      setProduse((prev) => prev.filter((p) => !idMatch(p.id, id)));
      onScoateDinCos?.(id);
      onScoateDinFavorite?.(id);
      onScoateDinCompara?.(id);
      if (idMatch(focusedId, id)) setFocusedId(null);
      if (idMatch(editId, id)) setEditId(null);
      setConfirmDeleteId(null);
    } catch (err) {
      setEroareActiune(
        err?.message || "Nu am putut șterge anunțul. Verifică serverul local."
      );
    } finally {
      setBusyId(null);
    }
  }

  const TABS = [
    { id: "comenzi", label: "Comenzi", count: comenzi.length, icon: IconPackage },
    { id: "favorite", label: "Favorite", count: loading ? favorite.length : produseFavorite.length, icon: IconHeart },
    { id: "rezervari", label: "Rezervări", count: produseRezervate.length, icon: IconClock },
    { id: "anunturi", label: "Anunțurile mele", count: produse.length, icon: IconEdit },
  ];

  const initiale = obtineInitiale(profil.nume);
  const favoriteCountAfisat = loading ? favorite.length : produseFavorite.length;
  const ratingProfilNum = Number(profilServer?.rating ?? profil.rating);
  const areRatingProfil =
    Number.isFinite(ratingProfilNum) && ratingProfilNum > 0;
  const predariProfil = Math.max(
    0,
    Number(profilServer?.predariReusite ?? profil.predariReusite) || 0
  );

  return (
    <section className={styles.page}>
      <header className={`panel ${styles.profileBand}`}>
        <div className={styles.profileTop}>
          <div className={styles.profileIdentity}>
            <div className={styles.avatar} aria-hidden="true">
              {initiale}
            </div>
            <div className={styles.identityBody}>
              <div className={styles.nameRow}>
                <h1 className={styles.profileName}>{profil.nume}</h1>
                <span className={styles.memberBadge}>
                  <IconShield size={13} />
                  <span>Membru activ</span>
                </span>
                {(areRatingProfil || predariProfil > 0) && (
                  <span className={`${styles.trustBadge} ${styles.tabular}`}>
                    {areRatingProfil
                      ? `★ ${ratingProfilNum.toFixed(1)} · ${predariProfil} predări`
                      : `${predariProfil} predări`}
                  </span>
                )}
              </div>

              <div className={styles.profileMeta}>
                <span className={styles.metaItem}>
                  <IconMapPin size={14} />
                  <span>
                    {[profil.oras, profil.adresa].filter(Boolean).join(" • ") || "România"}
                  </span>
                </span>
                {profil.telefon && (
                  <span className={`${styles.metaItem} ${styles.tabular}`}>
                    <span>Tel: {profil.telefon}</span>
                  </span>
                )}
              </div>

              {profil.bio && <p className={styles.profileBio}>{profil.bio}</p>}

              <p className={styles.checkoutHint}>
                Numele, telefonul, orașul și adresa se precompletează automat la Checkout.
              </p>
            </div>
          </div>

          <div className={styles.profileActions}>
            {profilSalvatMsg && (
              <span className={styles.savedNotice} role="status">
                <IconCheck size={14} />
                <span>Profil salvat</span>
              </span>
            )}
            <button
              type="button"
              className={editeazaProfil ? styles.secondaryBtn : styles.editProfileBtn}
              onClick={editeazaProfil ? anuleazaEditareProfil : deschideEditareProfil}
              aria-expanded={editeazaProfil}
            >
              {editeazaProfil ? <IconClose size={15} /> : <IconEdit size={15} />}
              <span>{editeazaProfil ? "Închide editarea" : "Editează profilul"}</span>
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {editeazaProfil && (
            <motion.div
              className={styles.profileEditPanel}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_EXPO }}
            >
              <form
                className={styles.profileForm}
                onSubmit={salveazaProfil}
                noValidate
              >
                <div className={styles.profileFormGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Nume complet</span>
                    <input
                      type="text"
                      value={profilDraft.nume}
                      onChange={(e) =>
                        setProfilDraft((prev) => ({ ...prev, nume: e.target.value }))
                      }
                      placeholder="Ex: Andrei Popescu"
                      maxLength={80}
                    />
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Oraș / Cartier</span>
                    <input
                      type="text"
                      value={profilDraft.oras}
                      onChange={(e) =>
                        setProfilDraft((prev) => ({ ...prev, oras: e.target.value }))
                      }
                      placeholder="Ex: București, Sector 3"
                      maxLength={80}
                    />
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Telefon</span>
                    <input
                      type="tel"
                      value={profilDraft.telefon}
                      onChange={(e) =>
                        setProfilDraft((prev) => ({ ...prev, telefon: e.target.value }))
                      }
                      placeholder="Ex: 0722 000 000"
                      maxLength={24}
                    />
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Adresă predare / livrare</span>
                    <input
                      type="text"
                      value={profilDraft.adresa}
                      onChange={(e) =>
                        setProfilDraft((prev) => ({ ...prev, adresa: e.target.value }))
                      }
                      placeholder="Ex: Str. Exemplului nr. 12"
                      maxLength={140}
                    />
                  </label>
                </div>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Descriere scurtă (Bio)</span>
                  <input
                    type="text"
                    value={profilDraft.bio}
                    onChange={(e) =>
                      setProfilDraft((prev) => ({ ...prev, bio: e.target.value }))
                    }
                    placeholder="Câteva cuvinte despre obiectele pe care le cauți sau le oferi..."
                    maxLength={160}
                  />
                </label>

                {profilEroare && <p className="error">{profilEroare}</p>}

                <div className={styles.profileFormFoot}>
                  <span className={styles.profileFormNote}>
                    Datele sunt salvate în contul tău și folosite automat la precompletarea formularului de Checkout.
                  </span>
                  <div className={styles.inlineBtns}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={anuleazaEditareProfil}
                      disabled={salveazaProfilBusy}
                    >
                      Anulează
                    </button>
                    <button
                      type="submit"
                      className={`btn ${styles.actionBtn}`}
                      disabled={salveazaProfilBusy}
                    >
                      <IconCheck size={15} />
                      <span>
                        {salveazaProfilBusy ? "Se salvează..." : "Salvează profilul"}
                      </span>
                    </button>
                  </div>
                </div>
              </form>

              <form
                className={styles.passwordSection}
                onSubmit={handleSchimbaParola}
                noValidate
              >
                <div className={styles.passwordHeader}>
                  <span className={styles.passwordTitle}>
                    Schimbă parola (opțional)
                  </span>
                </div>
                <div className={styles.passwordGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Parola actuală</span>
                    <input
                      type="password"
                      value={parolaVeche}
                      onChange={(e) => setParolaVeche(e.target.value)}
                      placeholder="Parola curentă"
                      autoComplete="current-password"
                    />
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Parola nouă</span>
                    <input
                      type="password"
                      value={parolaNoua}
                      onChange={(e) => setParolaNoua(e.target.value)}
                      placeholder="Minim 8 caractere"
                      autoComplete="new-password"
                    />
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Confirmă parola nouă</span>
                    <input
                      type="password"
                      value={parolaConfirm}
                      onChange={(e) => setParolaConfirm(e.target.value)}
                      placeholder="Repetă parola nouă"
                      autoComplete="new-password"
                    />
                  </label>
                </div>

                {parolaEroare && (
                  <p className="error" role="alert">
                    {parolaEroare}
                  </p>
                )}
                {parolaSucces && (
                  <p className={styles.passwordSuccess} role="status">
                    <IconCheck size={14} />
                    <span>{parolaSucces}</span>
                  </p>
                )}

                <div className={styles.passwordFoot}>
                  <button
                    type="submit"
                    className={styles.secondaryBtn}
                    disabled={schimbaParolaBusy}
                  >
                    {schimbaParolaBusy ? "Se actualizează..." : "Actualizează parola"}
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        <div className={styles.metricsGrid}>
          <button
            type="button"
            className={`${styles.metricCard} ${tab === "comenzi" ? styles.metricCardActive : ""}`}
            onClick={() => handleSelectTab("comenzi")}
          >
            <span className={styles.metricLabel}>
              <IconPackage size={15} />
              <span>Comenzi</span>
            </span>
            <strong className={styles.metricValue}>{comenzi.length}</strong>
          </button>

          <button
            type="button"
            className={`${styles.metricCard} ${tab === "favorite" ? styles.metricCardActive : ""}`}
            onClick={() => handleSelectTab("favorite")}
          >
            <span className={styles.metricLabel}>
              <IconHeart size={15} />
              <span>Favorite</span>
            </span>
            <strong className={styles.metricValue}>{favoriteCountAfisat}</strong>
          </button>

          <button
            type="button"
            className={`${styles.metricCard} ${tab === "rezervari" ? styles.metricCardActive : ""}`}
            onClick={() => handleSelectTab("rezervari")}
          >
            <span className={styles.metricLabel}>
              <IconClock size={15} />
              <span>Rezervări active</span>
            </span>
            <strong className={styles.metricValue}>{produseRezervate.length}</strong>
          </button>

          <div className={`${styles.metricCard} ${styles.metricCardEco}`}>
            <span className={styles.metricLabel}>
              <IconLeaf size={15} />
              <span>CO₂ economisit</span>
            </span>
            <strong className={`${styles.metricValue} ${styles.metricValueEco}`}>
              {co2Personal} <span className={styles.metricUnit}>kg</span>
            </strong>
          </div>
        </div>
      </header>

      <div className={styles.splitLayout}>
        <div className={styles.showcaseCol} ref={showcaseColRef}>
          <AccountShowcase3D
            items={showcaseItems}
            collectionLabel={showcaseLabel}
            fallbackNotice={fallbackNotice}
            activeMode={showcaseMode}
            availableModes={availableModes}
            onSelectMode={handleSelectShowcaseMode}
            focusedId={focusedId}
            onFocusChange={setFocusedId}
            favorite={favorite}
            onOpenProdus={(prod) => navigate(linkProdusCont(prod))}
            onAdaugaInCos={onAdaugaInCos}
            onToggleFavorite={onToggleFavorite}
            onToggleGata={handleToggleGata}
            onEditProdus={handleEditFromShowcase}
            onAnuleazaRezervare={handleCancelRezervare}
          />
        </div>

        <div className={styles.manageCol} ref={manageColRef}>
          <div className={styles.tabsBar} role="tablist" aria-label="Secțiuni administrare cont">
            {TABS.map((t) => {
              const IconComp = t.icon;
              const isActive = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                  onClick={() => handleSelectTab(t.id)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="cont-tab-pill"
                      className={styles.tabPillBg}
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  <span className={styles.tabInner}>
                    <IconComp size={15} filled={t.id === "favorite" && isActive} />
                    <span>{t.label}</span>
                    <span className={styles.tabCount}>{t.count}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {eroareActiune && (
            <p className="error" role="alert">
              {eroareActiune}
            </p>
          )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              role="tabpanel"
              className={`panel ${styles.tabPanel}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_EXPO }}
            >
              {tab === "comenzi" && (
                <>
                  <div className={styles.panelHeader}>
                    <div>
                      <h2 className={styles.panelTitle}>Istoric comenzi</h2>
                      <p className={styles.panelSub}>
                        Chitanțele comenzilor plasate și acces rapid la obiecte în vitrină.
                      </p>
                    </div>
                  </div>

                  {comenzi.length === 0 ? (
                    <div className={styles.emptyState}>
                      <span className={styles.emptyIcon} aria-hidden="true">
                        <IconPackage size={24} />
                      </span>
                      <h3>Nicio comandă înregistrată încă</h3>
                      <p className="info">
                        Explorează obiectele locale din comunitate și finalizează prima ta comandă.
                      </p>
                      <Link to="/produse" className={`btn ${styles.btnLink}`}>
                        <span>Explorează anunțurile</span>
                        <IconArrowRight size={15} />
                      </Link>
                    </div>
                  ) : (
                    <ul className={styles.itemList}>
                      {comenzi.map((c) => (
                        <li key={c.numar} className={styles.receiptCard}>
                          <div className={styles.receiptHead}>
                            <div>
                              <span className={styles.receiptEyebrow}>Chitanță comandă</span>
                              <strong className={`${styles.receiptNum} ${styles.tabular}`}>
                                Comanda #{c.numar}
                              </strong>
                            </div>
                            <div className={styles.receiptHeadRight}>
                              <span className={`${styles.receiptDate} ${styles.tabular}`}>
                                {c.data}
                              </span>
                              <span className={styles.paymentPill}>
                                {c.platitCuCard ? <IconCard size={13} /> : <IconCheck size={13} />}
                                <span>
                                  {c.platitCuCard ? "Plătită cu cardul" : "Fără plată card"}
                                </span>
                              </span>
                            </div>
                          </div>

                          <div className={styles.receiptMeta}>
                            <IconMapPin size={14} />
                            <span>
                              {[c.nume, c.adresaCompleta].filter(Boolean).join(" • ")}
                            </span>
                          </div>

                          <ul className={styles.receiptItems}>
                            {(c.produse || []).map((item) => {
                              const focused = idMatch(focusedId, item.id);
                              return (
                                <li
                                  key={`${c.numar}-${item.id}`}
                                  className={
                                    focused
                                      ? `${styles.receiptItemRow} ${styles.receiptItemFocused}`
                                      : styles.receiptItemRow
                                  }
                                >
                                  <div className={styles.receiptItemInfo}>
                                    <Link
                                      to={linkProdusCont(item)}
                                      className={styles.itemTitleLink}
                                    >
                                      {item.titlu}
                                    </Link>
                                    <span className={`${styles.receiptQty} ${styles.tabular}`}>
                                      × {item.cantitate} • {item.pret ?? "Gratuit"}
                                    </span>
                                  </div>
                                  <div className={styles.receiptItemActions}>
                                    {item.id && (
                                      <Link
                                        to={linkProdusCont(item, "#recenzii")}
                                        className={styles.reviewOrderLink}
                                      >
                                        Lasă o recenzie →
                                      </Link>
                                    )}
                                    <button
                                      type="button"
                                      className={
                                        focused
                                          ? `${styles.showcaseBtn} ${styles.showcaseBtnActive}`
                                          : styles.showcaseBtn
                                      }
                                      onClick={() => handleFocusInShowcase(item.id, "comenzi")}
                                    >
                                      <IconEye size={14} />
                                      <span>În vitrină</span>
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>

                          <div className={styles.receiptFoot}>
                            <span className={`${styles.ecoTag} ${styles.tabular}`}>
                              <IconLeaf size={14} />
                              <span>−{c.co2Economisit || 0} kg CO₂</span>
                            </span>
                            <strong className={`${styles.receiptTotal} ${styles.tabular}`}>
                              Total: {c.total} RON
                            </strong>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {tab === "favorite" && (
                <>
                  <div className={styles.panelHeader}>
                    <div>
                      <h2 className={styles.panelTitle}>Obiecte salvate</h2>
                      <p className={styles.panelSub}>
                        Inspecție rapidă 3D sau adăugare directă în coșul tău.
                      </p>
                    </div>
                  </div>

                  {loading ? (
                    <p className="info">Se încarcă produsele favorite...</p>
                  ) : produseFavorite.length === 0 ? (
                    <div className={styles.emptyState}>
                      <span className={styles.emptyIcon} aria-hidden="true">
                        <IconHeart size={24} />
                      </span>
                      <h3>Lista de favorite este goală</h3>
                      <p className="info">
                        Salvează anunțurile care te interesează pentru a le compara și revedea ușor.
                      </p>
                      <Link to="/produse" className={`btn ${styles.btnLink}`}>
                        <span>Descoperă produse</span>
                        <IconArrowRight size={15} />
                      </Link>
                    </div>
                  ) : (
                    <ul className={styles.itemList}>
                      {produseFavorite.map((p) => {
                        const focused = idMatch(focusedId, p.id);
                        return (
                          <li
                            key={p.id}
                            className={
                              focused
                                ? `${styles.itemCard} ${styles.cardFocused}`
                                : styles.itemCard
                            }
                          >
                            <div className={styles.favCardLayout}>
                              {p.imagine && (
                                <Link
                                  to={linkProdusCont(p)}
                                  className={styles.thumbWrap}
                                  aria-label={`Deschide ${p.titlu}`}
                                >
                                  <img
                                    src={p.imagine}
                                    alt={p.titlu}
                                    className={styles.thumbImg}
                                    loading="lazy"
                                  />
                                </Link>
                              )}

                              <div className={styles.cardBody}>
                                <div className={styles.cardTopRow}>
                                  <div className={styles.badgeRow}>
                                    <span
                                      className={`badge badge-${String(p.eticheta || "vanzare").toLowerCase()}`}
                                    >
                                      {ETICHETE_LABEL[p.eticheta] ?? p.eticheta}
                                    </span>
                                    {p.gata && (
                                      <span className={styles.statusClosed}>Finalizat</span>
                                    )}
                                  </div>
                                  <strong className={`${styles.priceVal} ${styles.tabular}`}>
                                    {obtinePretAfisat(p)}
                                  </strong>
                                </div>

                                <Link to={linkProdusCont(p)} className={styles.itemTitleLink}>
                                  {p.titlu}
                                </Link>

                                <div className={styles.metaLine}>
                                  <span className={styles.metaChip}>
                                    <IconMapPin size={13} />
                                    <span>{p.zona ?? "Local"}</span>
                                  </span>
                                  <span className={`${styles.ecoChip} ${styles.tabular}`}>
                                    <IconLeaf size={13} />
                                    <span>−{calculeazaImpactEco(p).co2Kg} kg CO₂</span>
                                  </span>
                                </div>

                                <div className={styles.cardActions}>
                                  <button
                                    type="button"
                                    className={
                                      focused
                                        ? `${styles.showcaseBtn} ${styles.showcaseBtnActive}`
                                        : styles.showcaseBtn
                                    }
                                    onClick={() => handleFocusInShowcase(p.id, "favorite")}
                                  >
                                    <IconEye size={14} />
                                    <span>În vitrină</span>
                                  </button>

                                  {!p.gata && (
                                    <button
                                      type="button"
                                      className={`btn ${styles.smallPrimaryBtn}`}
                                      onClick={() => onAdaugaInCos && onAdaugaInCos(p)}
                                    >
                                      <IconCart size={14} />
                                      <span>În coș</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    className={`btn-danger ${styles.compactDanger}`}
                                    onClick={() => onToggleFavorite && onToggleFavorite(p.id)}
                                  >
                                    <IconClose size={13} />
                                    <span>Scoate</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}

              {tab === "rezervari" && (
                <>
                  <div className={styles.panelHeader}>
                    <div>
                      <h2 className={styles.panelTitle}>Rezervări active (24h)</h2>
                      <p className={styles.panelSub}>
                        Întâlnirile programate pentru predare directă în comunitate.
                      </p>
                    </div>
                  </div>

                  {produseRezervate.length === 0 ? (
                    <div className={styles.emptyState}>
                      <span className={styles.emptyIcon} aria-hidden="true">
                        <IconClock size={24} />
                      </span>
                      <h3>Nicio rezervare activă</h3>
                      <p className="info">
                        Poți rezerva un obiect pentru 24 de ore direct din pagina lui de detaliu.
                      </p>
                      <Link to="/produse" className={`btn ${styles.btnLink}`}>
                        <span>Vezi anunțurile disponibile</span>
                        <IconArrowRight size={15} />
                      </Link>
                    </div>
                  ) : (
                    <ul className={styles.itemList}>
                      {produseRezervate.map((p) => {
                        const focused = idMatch(focusedId, p.id);
                        const ramas = formatTimpRamas(p.rezervare?.expiraLa, acum);
                        const isBusy = idMatch(busyId, p.id);
                        return (
                          <li
                            key={p.id}
                            className={
                              focused
                                ? `${styles.itemCard} ${styles.cardFocused}`
                                : styles.itemCard
                            }
                          >
                            <div className={styles.cardBody}>
                              <div className={styles.cardTopRow}>
                                <span className={`${styles.timerBadge} ${styles.tabular}`}>
                                  <IconClock size={13} />
                                  <span>{ramas} rămase</span>
                                </span>
                                <strong className={`${styles.priceVal} ${styles.tabular}`}>
                                  {obtinePretAfisat(p)}
                                </strong>
                              </div>

                              <Link to={linkProdusCont(p)} className={styles.itemTitleLink}>
                                {p.titlu}
                              </Link>

                              <div className={styles.metaLine}>
                                {p.rezervare?.interval && (
                                  <span className={styles.metaChip}>
                                    <span>Interval: {p.rezervare.interval}</span>
                                  </span>
                                )}
                                {(p.rezervare?.loc || p.rezervare?.locatie) && (
                                  <span className={styles.metaChip}>
                                    <IconMapPin size={13} />
                                    <span>{p.rezervare?.loc || p.rezervare?.locatie}</span>
                                  </span>
                                )}
                              </div>

                              <div className={styles.cardActions}>
                                <button
                                  type="button"
                                  className={
                                    focused
                                      ? `${styles.showcaseBtn} ${styles.showcaseBtnActive}`
                                      : styles.showcaseBtn
                                  }
                                  onClick={() => handleFocusInShowcase(p.id, "rezervari")}
                                >
                                  <IconEye size={14} />
                                  <span>În vitrină</span>
                                </button>

                                <Link
                                  to={linkProdusCont(p)}
                                  className={styles.secondaryBtn}
                                >
                                  <span>Vezi anunțul</span>
                                  <IconArrowRight size={14} />
                                </Link>

                                <button
                                  type="button"
                                  className={`btn-danger ${styles.compactDanger}`}
                                  disabled={isBusy}
                                  onClick={() => handleCancelRezervare(p)}
                                >
                                  <IconClose size={13} />
                                    <span>{isBusy ? "Se anulează..." : "Anulează rezervarea"}</span>
                                  </button>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </>
                )}

                {tab === "anunturi" && (
                <>
                  <div className={styles.anuntToolbar}>
                    <div
                      className={styles.miniFilterGroup}
                      role="group"
                      aria-label="Filtrare anunțuri"
                    >
                      {[
                        { id: "toate", label: "Toate", count: produse.length },
                        { id: "active", label: "Active", count: nrAnunturiActive },
                        { id: "finalizate", label: "Finalizate", count: nrAnunturiFinalizate },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={
                            anuntFiltru === f.id
                              ? `${styles.miniFilterBtn} ${styles.miniFilterActive}`
                              : styles.miniFilterBtn
                          }
                          onClick={() => {
                            setAnuntFiltru(f.id);
                            setAnuntPage(0);
                          }}
                          aria-pressed={anuntFiltru === f.id}
                        >
                          <span>{f.label}</span>
                          <span className={styles.miniFilterCount}>{f.count}</span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className={
                        arataFormNou
                          ? styles.secondaryBtn
                          : `btn ${styles.publishToggleBtn}`
                      }
                      onClick={() => {
                        setArataFormNou((prev) => !prev);
                        setEditId(null);
                      }}
                      aria-expanded={arataFormNou}
                    >
                      {arataFormNou ? <IconClose size={15} /> : <IconPlus size={15} />}
                      <span>{arataFormNou ? "Închide formularul" : "Publică anunț"}</span>
                    </button>
                  </div>

                  {produse.length > 0 && (
                    <div className={styles.anuntSearchRow}>
                      <div className={styles.anuntSearchWrap}>
                        <IconSearch size={15} className={styles.anuntSearchIcon} />
                        <input
                          type="text"
                          className={styles.anuntSearchInput}
                          value={anuntCautare}
                          onChange={(e) => {
                            setAnuntCautare(e.target.value);
                            setAnuntPage(0);
                          }}
                          placeholder="Caută rapid în anunțurile tale după titlu, zonă sau preț..."
                          aria-label="Caută în anunțurile tale"
                        />
                        {anuntCautare && (
                          <button
                            type="button"
                            className={styles.anuntSearchClear}
                            onClick={() => {
                              setAnuntCautare("");
                              setAnuntPage(0);
                            }}
                            aria-label="Șterge căutarea în anunțuri"
                          >
                            <IconClose size={13} />
                          </button>
                        )}
                      </div>
                      {anunturiFiltrate.length > ANUNTURI_PER_PAGE && (
                        <span className={`${styles.anuntRangeMeta} ${styles.tabular}`}>
                          {anuntPageStart + 1}–{anuntPageEnd} din {anunturiFiltrate.length}
                        </span>
                      )}
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {arataFormNou && (
                      <motion.div
                        className={styles.newFormWrap}
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: EASE_EXPO }}
                      >
                        <div className={styles.newFormHead}>
                          <h3>Publică un anunț nou</h3>
                          <p>Obiectul va apărea imediat și în Vitrina 3D din stânga.</p>
                        </div>
                        <ProdusForm
                          categorii={categorii}
                          onSubmit={handleCreateAnunt}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {loading ? (
                    <p className="info">Se încarcă anunțurile...</p>
                  ) : anunturiFiltrate.length === 0 ? (
                    <div className={styles.emptyState}>
                      <span className={styles.emptyIcon} aria-hidden="true">
                        <IconEdit size={24} />
                      </span>
                      <h3>
                        {anuntCautare.trim()
                          ? "Niciun anunț nu corespunde căutării"
                          : anuntFiltru === "active"
                            ? "Niciun anunț activ"
                            : anuntFiltru === "finalizate"
                              ? "Niciun anunț finalizat"
                              : "Nu ai niciun anunț publicat"}
                      </h3>
                      <p className="info">
                        {anuntCautare.trim()
                          ? "Încearcă un alt termen sau șterge filtrul de căutare."
                          : anuntFiltru === "toate"
                            ? "Publică primul tău obiect pentru vânzare, schimb sau donație."
                            : "Schimbă filtrul de mai sus pentru a vedea celelalte anunțuri."}
                      </p>
                      {anuntCautare.trim() && (
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => {
                            setAnuntCautare("");
                            setAnuntPage(0);
                          }}
                        >
                          <IconClose size={13} />
                          <span>Șterge căutarea</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                    <ul className={styles.itemList}>
                      {anunturiPaginate.map((p) => {
                        const focused = idMatch(focusedId, p.id);
                        const isEditing = idMatch(editId, p.id);
                        const isConfirmingDelete = idMatch(confirmDeleteId, p.id);
                        const isBusy = idMatch(busyId, p.id);

                        return (
                          <li
                            key={p.id}
                            className={
                              focused || isEditing
                                ? `${styles.itemCard} ${styles.cardFocused}`
                                : styles.itemCard
                            }
                          >
                            {isEditing ? (
                              <form
                                className={styles.editForm}
                                onSubmit={salveazaModificari}
                                noValidate
                              >
                                <div className={styles.editFormTitle}>
                                  <strong>Editare anunț</strong>
                                  <span>Modificările se reflectă instant în vitrină.</span>
                                </div>

                                <div className={styles.editGrid}>
                                  <label className={styles.field}>
                                    <span className={styles.fieldLabel}>Titlu</span>
                                    <input
                                      type="text"
                                      value={editForm.titlu}
                                      onChange={(e) =>
                                        setEditForm((prev) => ({
                                          ...prev,
                                          titlu: e.target.value,
                                        }))
                                      }
                                      placeholder="Titlul obiectului"
                                      maxLength={100}
                                    />
                                  </label>

                                  <label className={styles.field}>
                                    <span className={styles.fieldLabel}>Categorie</span>
                                    <select
                                      value={editForm.eticheta}
                                      onChange={(e) => {
                                        const nextEticheta = e.target.value;
                                        setEditForm((prev) => {
                                          let nextPret;
                                          if (nextEticheta === "Donatie") {
                                            nextPret = "Gratuit";
                                          } else if (nextEticheta === "Schimb") {
                                            nextPret = "Schimb";
                                          } else {
                                            const m = String(prev.pret).match(
                                              /(\d+(?:[.,]\d+)?)/
                                            );
                                            nextPret = m
                                              ? m[1].replace(",", ".")
                                              : "";
                                          }
                                          return {
                                            ...prev,
                                            eticheta: nextEticheta,
                                            pret: nextPret,
                                          };
                                        });
                                      }}
                                    >
                                      {ETICHETE.map((et) => (
                                        <option key={et.value} value={et.value}>
                                          {et.label}
                                        </option>
                                      ))}
                                    </select>
                                  </label>

                                  <label className={styles.field}>
                                    <span className={styles.fieldLabel}>
                                      {editForm.eticheta === "Vanzare"
                                        ? "Preț (RON)"
                                        : "Preț"}
                                    </span>
                                    {editForm.eticheta === "Vanzare" ? (
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        maxLength={50}
                                        value={editForm.pret}
                                        onChange={(e) =>
                                          setEditForm((prev) => ({
                                            ...prev,
                                            pret: e.target.value,
                                          }))
                                        }
                                        placeholder="Ex: 150"
                                      />
                                    ) : (
                                      <input
                                        type="text"
                                        maxLength={50}
                                        value={
                                          editForm.eticheta === "Donatie"
                                            ? "Gratuit"
                                            : "Schimb"
                                        }
                                        readOnly
                                      />
                                    )}
                                  </label>

                                  <label className={styles.field}>
                                    <span className={styles.fieldLabel}>Zonă</span>
                                    <input
                                      type="text"
                                      maxLength={120}
                                      value={editForm.zona}
                                      onChange={(e) =>
                                        setEditForm((prev) => ({
                                          ...prev,
                                          zona: e.target.value,
                                        }))
                                      }
                                      placeholder="Oraș / Cartier"
                                    />
                                  </label>
                                </div>

                                <label className={styles.field}>
                                  <span className={styles.fieldLabel}>Descriere</span>
                                  <textarea
                                    rows={2}
                                    value={editForm.descriere}
                                    onChange={(e) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        descriere: e.target.value,
                                      }))
                                    }
                                    placeholder="Stare, dimensiuni, detalii predare..."
                                  />
                                </label>

                                {editEroare && <p className="error">{editEroare}</p>}

                                <div className={styles.inlineBtns}>
                                  <button
                                    type="submit"
                                    className={`btn ${styles.actionBtn}`}
                                    disabled={salveazaEdit}
                                  >
                                    <IconCheck size={14} />
                                    <span>{salveazaEdit ? "Se salvează..." : "Salvează"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.secondaryBtn}
                                    onClick={() => {
                                      setEditId(null);
                                      setEditEroare("");
                                    }}
                                  >
                                    Anulează
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className={styles.cardBody}>
                                <div className={styles.cardTopRow}>
                                  <div className={styles.badgeRow}>
                                    <span
                                      className={`badge badge-${String(p.eticheta || "vanzare").toLowerCase()}`}
                                    >
                                      {ETICHETE_LABEL[p.eticheta] ?? p.eticheta}
                                    </span>
                                    <span
                                      className={
                                        p.gata ? styles.statusClosed : styles.statusActive
                                      }
                                    >
                                      {p.gata ? "Finalizat" : "Activ"}
                                    </span>
                                  </div>
                                  <strong className={`${styles.priceVal} ${styles.tabular}`}>
                                    {obtinePretAfisat(p)}
                                  </strong>
                                </div>

                                <Link to={urlProdus(p)} className={styles.itemTitleLink}>
                                  {p.titlu}
                                </Link>

                                <div className={styles.metaLine}>
                                  <span className={styles.metaChip}>
                                    <IconMapPin size={13} />
                                    <span>{p.zona ?? "Local"}</span>
                                  </span>
                                  <span className={`${styles.ecoChip} ${styles.tabular}`}>
                                    <IconLeaf size={13} />
                                    <span>−{calculeazaImpactEco(p).co2Kg} kg CO₂</span>
                                  </span>
                                </div>

                                {isConfirmingDelete ? (
                                  <div className={styles.deleteConfirmBar} role="alert">
                                    <span className={styles.deleteConfirmText}>
                                      Confirmă ștergerea definitivă?
                                    </span>
                                    <div className={styles.inlineBtns}>
                                      <button
                                        type="button"
                                        className={styles.dangerSolidBtn}
                                        disabled={isBusy}
                                        onClick={() => confirmaStergereAnunt(p.id)}
                                      >
                                        <IconTrash size={13} />
                                        <span>{isBusy ? "Se șterge..." : "Confirmă ștergerea"}</span>
                                      </button>
                                      <button
                                        type="button"
                                        className={styles.secondaryBtn}
                                        disabled={isBusy}
                                        onClick={() => setConfirmDeleteId(null)}
                                      >
                                        Anulează
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className={styles.cardActions}>
                                    <button
                                      type="button"
                                      className={
                                        focused
                                          ? `${styles.showcaseBtn} ${styles.showcaseBtnActive}`
                                          : styles.showcaseBtn
                                      }
                                      onClick={() => handleFocusInShowcase(p.id, "anunturi")}
                                    >
                                      <IconEye size={14} />
                                      <span>În vitrină</span>
                                    </button>

                                    <button
                                      type="button"
                                      className={styles.secondaryBtn}
                                      disabled={isBusy}
                                      onClick={() => handleToggleGata(p)}
                                    >
                                      {p.gata ? <IconRecycle size={14} /> : <IconCheck size={14} />}
                                      <span>{p.gata ? "Reactivează" : "Finalizat"}</span>
                                    </button>

                                    <button
                                      type="button"
                                      className={styles.secondaryBtn}
                                      onClick={() => pornesteEditare(p)}
                                    >
                                      <IconEdit size={14} />
                                      <span>Editează</span>
                                    </button>

                                    <button
                                      type="button"
                                      className={`btn-danger ${styles.compactDanger}`}
                                      onClick={() => setConfirmDeleteId(p.id)}
                                    >
                                      <IconTrash size={14} />
                                      <span>Șterge</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    {totalAnuntPages > 1 && (
                      <nav
                        className={styles.paginationBar}
                        aria-label="Paginare anunțurile mele"
                      >
                        <span className={`${styles.paginationMeta} ${styles.tabular}`}>
                          Afișate {anuntPageStart + 1}–{anuntPageEnd} din{" "}
                          {anunturiFiltrate.length}
                        </span>

                        <div className={styles.paginationControls}>
                          <button
                            type="button"
                            className={styles.pageNavBtn}
                            onClick={() => handleChangeAnuntPage(safeAnuntPage - 1)}
                            disabled={safeAnuntPage <= 0}
                            aria-label="Pagina anterioară"
                          >
                            ‹
                          </button>

                          <div className={styles.pageNumbers}>
                            {anuntPaginationItems.map((item) =>
                              typeof item === "string" ? (
                                <span
                                  key={item}
                                  className={styles.pageEllipsis}
                                  aria-hidden="true"
                                >
                                  …
                                </span>
                              ) : (
                                <button
                                  key={item}
                                  type="button"
                                  className={
                                    item === safeAnuntPage
                                      ? `${styles.pageBtn} ${styles.pageBtnActive}`
                                      : styles.pageBtn
                                  }
                                  onClick={() => handleChangeAnuntPage(item)}
                                  aria-current={
                                    item === safeAnuntPage ? "page" : undefined
                                  }
                                  aria-label={`Pagina ${item + 1}`}
                                >
                                  {item + 1}
                                </button>
                              )
                            )}
                          </div>

                          <button
                            type="button"
                            className={styles.pageNavBtn}
                            onClick={() => handleChangeAnuntPage(safeAnuntPage + 1)}
                            disabled={safeAnuntPage >= totalAnuntPages - 1}
                            aria-label="Pagina următoare"
                          >
                            ›
                          </button>
                        </div>
                      </nav>
                    )}
                    </>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
