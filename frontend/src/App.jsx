import { useEffect, useMemo, useRef, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import Layout from "./components/Layout.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import { useAuth } from "./auth/AuthContext.jsx";
import {
  addFavorite,
  createComanda,
  deleteNotificare,
  fetchComenzi,
  fetchConversatii,
  fetchFavorite,
  fetchNotificari,
  fetchProfil,
  markConversatieCitita,
  markNotificareCitita,
  markToateNotificarileCitite,
  removeFavorite,
  sendMesajConversatie,
  updateProfil,
  updateTriunghiConversatie,
} from "./api.js";
import { readUserStorage, writeUserStorage } from "./utils/userStorage.js";
import { calculeazaPretDinamic } from "./constants.js";
import StartPage from "./pages/StartPage.jsx";
import ProdusePage from "./pages/ProdusePage.jsx";
import ProdusDetaliuPage from "./pages/ProdusDetaliuPage.jsx";
import CosPage from "./pages/CosPage.jsx";
import CheckoutPage from "./pages/CheckoutPage.jsx";
import ContPage from "./pages/ContPage.jsx";
import ConversatiiPage from "./pages/ConversatiiPage.jsx";
import DesprePage from "./pages/DesprePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

function oraCurenta() {
  return new Date().toLocaleTimeString("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function citesteListaUser(cheie, userId) {
  const stored = readUserStorage(cheie, userId, []);
  return Array.isArray(stored) ? stored : [];
}

function normalizeazaComanda(comanda) {
  if (!comanda || typeof comanda !== "object") return comanda;
  const idStr = String(comanda.id ?? comanda.numar ?? "").trim();
  const idFinal = idStr || `CMD-${Date.now()}`;
  const adresaFinala = comanda.adresaCompleta || comanda.adresa || "";
  const metodaPlata =
    typeof comanda.metodaPlata === "string" && comanda.metodaPlata.trim()
      ? comanda.metodaPlata.trim()
      : comanda.platitCuCard
        ? "Card 3D"
        : "Predare personală";
  const platitCuCard =
    typeof comanda.platitCuCard === "boolean"
      ? comanda.platitCuCard
      : /card/i.test(metodaPlata);

  return {
    ...comanda,
    id: idFinal,
    numar: comanda.numar ?? idFinal,
    adresa: comanda.adresa || adresaFinala,
    adresaCompleta: adresaFinala,
    metodaPlata,
    platitCuCard,
    produse: Array.isArray(comanda.produse) ? comanda.produse : [],
  };
}

function normalizeazaNotificare(notificare) {
  if (!notificare || typeof notificare !== "object") return notificare;
  return {
    ...notificare,
    created_at:
      notificare.created_at ??
      notificare.createdAt ??
      notificare.data ??
      null,
  };
}

function parsePeerIdValid(value, activeUserId) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  if (activeUserId && n === Number(activeUserId)) return null;
  return n;
}

export default function App() {
  const { user, updateUser } = useAuth();
  const activeUserId = user?.id ?? null;

  const [cosState, setCosState] = useState({ userId: null, items: [] });
  const [favState, setFavState] = useState({ userId: null, items: [] });
  const [comenziState, setComenziState] = useState({ userId: null, items: [] });
  const [convState, setConvState] = useState({ userId: null, items: [] });
  const [profilState, setProfilState] = useState({ userId: null, data: null });
  const [notificariState, setNotificariState] = useState({
    userId: null,
    items: [],
  });
  const [comparaState, setComparaState] = useState({ userId: null, items: [] });
  const [notificareState, setNotificareState] = useState({
    userId: null,
    item: null,
  });
  const timerRef = useRef(null);
  const userIdRef = useRef(activeUserId);
  const convItemsRef = useRef([]);
  const favItemsRef = useRef([]);
  const convSyncQueueRef = useRef(Promise.resolve());
  const pendingConvOpsRef = useRef(0);

  const cos = useMemo(() => {
    if (!activeUserId) return [];
    if (cosState.userId === activeUserId) return cosState.items;
    return citesteListaUser("marketplace_cos", activeUserId);
  }, [activeUserId, cosState]);

  const favorite = useMemo(() => {
    if (!activeUserId) return [];
    if (favState.userId === activeUserId) return favState.items;
    return citesteListaUser("marketplace_favorite", activeUserId);
  }, [activeUserId, favState]);

  const comenzi = useMemo(() => {
    if (!activeUserId) return [];
    const lista =
      comenziState.userId === activeUserId
        ? comenziState.items
        : citesteListaUser("marketplace_comenzi", activeUserId);
    return lista.map(normalizeazaComanda);
  }, [activeUserId, comenziState]);

  const profil = useMemo(() => {
    if (!activeUserId) return null;
    if (profilState.userId === activeUserId) return profilState.data;
    const cached = readUserStorage("marketplace_profil", activeUserId, null);
    return cached && typeof cached === "object" ? cached : null;
  }, [activeUserId, profilState]);

  const notificari =
    activeUserId && notificariState.userId === activeUserId
      ? notificariState.items
      : [];

  const compara =
    activeUserId && comparaState.userId === activeUserId
      ? comparaState.items
      : [];

  const notificareCos =
    activeUserId && notificareState.userId === activeUserId
      ? notificareState.item
      : null;

  const conversatii =
    activeUserId && convState.userId === activeUserId ? convState.items : [];

  useEffect(() => {
    userIdRef.current = activeUserId;
    convItemsRef.current =
      activeUserId && convState.userId === activeUserId ? convState.items : [];
    favItemsRef.current = favorite;
  }, [activeUserId, convState, favorite]);

  useEffect(() => {
    if (!activeUserId) return undefined;
    let ignore = false;

    Promise.allSettled([
      fetchConversatii(),
      fetchFavorite(),
      fetchComenzi(),
      fetchProfil(),
      fetchNotificari(),
    ]).then(([convRes, favRes, comenziRes, profilRes, notifRes]) => {
      if (ignore || userIdRef.current !== activeUserId) return;

      if (convRes.status === "fulfilled") {
        const items = Array.isArray(convRes.value) ? convRes.value : [];
        convItemsRef.current = items;
        setConvState({ userId: activeUserId, items });
      } else {
        convItemsRef.current = [];
        setConvState({ userId: activeUserId, items: [] });
      }

      if (favRes.status === "fulfilled" && Array.isArray(favRes.value)) {
        favItemsRef.current = favRes.value;
        setFavState({ userId: activeUserId, items: favRes.value });
        writeUserStorage("marketplace_favorite", activeUserId, favRes.value);
      }

      if (comenziRes.status === "fulfilled" && Array.isArray(comenziRes.value)) {
        const normComenzi = comenziRes.value.map(normalizeazaComanda);
        setComenziState({ userId: activeUserId, items: normComenzi });
        writeUserStorage("marketplace_comenzi", activeUserId, normComenzi);
      }

      if (
        profilRes.status === "fulfilled" &&
        profilRes.value &&
        typeof profilRes.value === "object"
      ) {
        setProfilState({ userId: activeUserId, data: profilRes.value });
        writeUserStorage("marketplace_profil", activeUserId, profilRes.value);
      }

      if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value)) {
        setNotificariState({
          userId: activeUserId,
          items: notifRes.value.map(normalizeazaNotificare),
        });
      }
    });

    return () => {
      ignore = true;
    };
  }, [activeUserId]);

  useEffect(() => {
    if (!activeUserId) return undefined;
    let ignore = false;

    const refreshLive = () => {
      if (document.hidden || userIdRef.current !== activeUserId) return;
      Promise.allSettled([fetchConversatii(), fetchNotificari()]).then(
        ([convRes, notifRes]) => {
          if (ignore || userIdRef.current !== activeUserId) return;
          if (
            convRes.status === "fulfilled" &&
            Array.isArray(convRes.value) &&
            pendingConvOpsRef.current === 0
          ) {
            convItemsRef.current = convRes.value;
            setConvState({ userId: activeUserId, items: convRes.value });
          }
          if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value)) {
            setNotificariState({
              userId: activeUserId,
              items: notifRes.value.map(normalizeazaNotificare),
            });
          }
        }
      );
    };

    const intervalId = window.setInterval(refreshLive, 8000);
    const handleVisibility = () => {
      if (!document.hidden) refreshLive();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      ignore = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [activeUserId]);

  useEffect(() => {
    if (cosState.userId !== null) {
      writeUserStorage("marketplace_cos", cosState.userId, cosState.items);
    }
  }, [cosState]);

  useEffect(() => {
    if (favState.userId !== null) {
      writeUserStorage("marketplace_favorite", favState.userId, favState.items);
    }
  }, [favState]);

  useEffect(() => {
    if (comenziState.userId !== null) {
      writeUserStorage(
        "marketplace_comenzi",
        comenziState.userId,
        comenziState.items
      );
    }
  }, [comenziState]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function updateCosUser(updater) {
    const uid = userIdRef.current;
    if (!uid) return;
    setCosState((prev) => {
      const base =
        prev.userId === uid
          ? prev.items
          : citesteListaUser("marketplace_cos", uid);
      return { userId: uid, items: updater(base) };
    });
  }

  function updateFavoriteUser(updater) {
    const uid = userIdRef.current;
    if (!uid) return;
    setFavState((prev) => {
      const base =
        prev.userId === uid
          ? prev.items
          : citesteListaUser("marketplace_favorite", uid);
      return { userId: uid, items: updater(base) };
    });
  }

  function updateComenziUser(updater) {
    const uid = userIdRef.current;
    if (!uid) return;
    setComenziState((prev) => {
      const base =
        prev.userId === uid
          ? prev.items
          : citesteListaUser("marketplace_comenzi", uid);
      return { userId: uid, items: updater(base) };
    });
  }

  function updateComparaUser(updater) {
    const uid = userIdRef.current;
    if (!uid) return;
    setComparaState((prev) => {
      const base = prev.userId === uid ? prev.items : [];
      return { userId: uid, items: updater(base) };
    });
  }

  function adaugaInCos(produs) {
    const uid = userIdRef.current;
    if (!uid || produs.gata) return;

    const pd = calculeazaPretDinamic(produs);
    const pretNorm = pd ? pd.pretAfisat : produs.pret;
    const pretNumericNorm = pd ? pd.pretCurent : produs.pretNumeric;

    updateCosUser((prev) => {
      const exista = prev.find((item) => String(item.id) === String(produs.id));
      if (exista) {
        return prev.map((item) =>
          String(item.id) === String(produs.id)
            ? {
                ...item,
                pret: pretNorm,
                pretNumeric: pretNumericNorm,
                cantitate: item.cantitate + 1,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          ...produs,
          pret: pretNorm,
          pretNumeric: pretNumericNorm,
          cantitate: 1,
        },
      ];
    });

    const notifId = Date.now();
    setNotificareState({ userId: uid, item: { id: notifId, titlu: produs.titlu } });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setNotificareState((prev) =>
        prev.item?.id === notifId ? { userId: prev.userId, item: null } : prev
      );
    }, 3000);
  }

  function actualizeazaCantitate(id, delta) {
    updateCosUser((prev) =>
      prev
        .map((item) =>
          String(item.id) === String(id)
            ? { ...item, cantitate: item.cantitate + delta }
            : item
        )
        .filter((item) => item.cantitate > 0)
    );
  }

  function scoateDinCos(id) {
    updateCosUser((prev) =>
      prev.filter((item) => String(item.id) !== String(id))
    );
  }

  function golesteCos() {
    updateCosUser(() => []);
  }

  function toggleFavorite(id, e) {
    if (e) e.stopPropagation();
    const uid = userIdRef.current;
    if (!uid) return;
    const existaDeja = favItemsRef.current.some(
      (favId) => String(favId) === String(id)
    );
    updateFavoriteUser((prev) => {
      const next = prev.some((favId) => String(favId) === String(id))
        ? prev.filter((favId) => String(favId) !== String(id))
        : [...prev, id];
      favItemsRef.current = next;
      return next;
    });

    if (existaDeja) {
      removeFavorite(id).catch(() => {});
    } else {
      addFavorite(id)
        .then((idsServer) => {
          if (userIdRef.current === uid && Array.isArray(idsServer)) {
            favItemsRef.current = idsServer;
            setFavState({ userId: uid, items: idsServer });
          }
        })
        .catch(() => {});
    }
  }

  function scoateDinFavorite(id) {
    const uid = userIdRef.current;
    if (!uid) return;
    updateFavoriteUser((prev) => {
      const next = prev.filter((favId) => String(favId) !== String(id));
      favItemsRef.current = next;
      return next;
    });
    removeFavorite(id).catch(() => {});
  }

  function toggleCompara(produs) {
    updateComparaUser((prev) => {
      const exista = prev.some((item) => String(item.id) === String(produs.id));
      if (exista) {
        return prev.filter((item) => String(item.id) !== String(produs.id));
      }
      if (prev.length >= 3) return [...prev.slice(1), produs];
      return [...prev, produs];
    });
  }

  function scoateDinCompara(id) {
    updateComparaUser((prev) =>
      prev.filter((item) => String(item.id) !== String(id))
    );
  }

  function golesteCompara() {
    updateComparaUser(() => []);
  }

  async function salveazaComanda(comandaNoua) {
    const uid = userIdRef.current;
    if (!uid) return null;
    const comandaNorm = normalizeazaComanda(comandaNoua);

    const salvata = await createComanda({
      id: comandaNorm.id,
      data: comandaNorm.data,
      total: comandaNorm.total,
      co2Economisit: comandaNorm.co2Economisit,
      metodaPlata: comandaNorm.metodaPlata,
      adresa: comandaNorm.adresa,
      telefon: comandaNorm.telefon,
      produse: comandaNorm.produse,
    });

    if (userIdRef.current !== uid) return salvata;

    const merged =
      salvata && typeof salvata === "object"
        ? normalizeazaComanda({
            ...comandaNorm,
            ...salvata,
            nume: comandaNorm.nume,
            adresaCompleta: salvata.adresa || comandaNorm.adresaCompleta,
            platitCuCard: comandaNorm.platitCuCard,
          })
        : comandaNorm;

    updateComenziUser((prev) => {
      const next = [
        merged,
        ...prev.filter((c) => String(c.id) !== String(merged.id)),
      ];
      writeUserStorage("marketplace_comenzi", uid, next);
      return next;
    });

    fetchNotificari()
      .then((listaNotif) => {
        if (userIdRef.current === uid && Array.isArray(listaNotif)) {
          setNotificariState({
            userId: uid,
            items: listaNotif.map(normalizeazaNotificare),
          });
        }
      })
      .catch(() => {});

    return merged;
  }

  async function salveazaProfil(profilNou) {
    const uid = userIdRef.current;
    if (!uid) return null;
    setProfilState({ userId: uid, data: profilNou });
    writeUserStorage("marketplace_profil", uid, profilNou);

    const salvat = await updateProfil(profilNou);
    if (userIdRef.current === uid && salvat && typeof salvat === "object") {
      setProfilState({ userId: uid, data: salvat });
      writeUserStorage("marketplace_profil", uid, salvat);
      if (salvat.nume) {
        updateUser?.({ nume: salvat.nume });
      }
    }
    return salvat;
  }

  function handleMarkNotificareCitita(id) {
    const uid = userIdRef.current;
    if (!uid) return;
    setNotificariState((prev) => {
      const base = prev.userId === uid ? prev.items : [];
      return {
        userId: uid,
        items: base.map((n) =>
          String(n.id) === String(id) ? { ...n, citita: true } : n
        ),
      };
    });
    markNotificareCitita(id).catch(() => {});
  }

  function handleMarkToateNotificarileCitite() {
    const uid = userIdRef.current;
    if (!uid) return;
    setNotificariState((prev) => {
      const base = prev.userId === uid ? prev.items : [];
      return {
        userId: uid,
        items: base.map((n) => ({ ...n, citita: true })),
      };
    });
    markToateNotificarileCitite().catch(() => {});
  }

  function handleDeleteNotificare(id) {
    const uid = userIdRef.current;
    if (!uid) return;
    setNotificariState((prev) => {
      const base = prev.userId === uid ? prev.items : [];
      return {
        userId: uid,
        items: base.filter((n) => String(n.id) !== String(id)),
      };
    });
    deleteNotificare(id).catch(() => {});
  }

  function updateConversatiiUser(updater) {
    const activeUserId = userIdRef.current;
    if (!activeUserId) return;
    const nextItems = updater(convItemsRef.current);
    convItemsRef.current = nextItems;
    setConvState({ userId: activeUserId, items: nextItems });
  }

  function enqueueConvSync(activeUserId, task) {
    pendingConvOpsRef.current += 1;
    convSyncQueueRef.current = convSyncQueueRef.current
      .then(() => {
        if (userIdRef.current !== activeUserId) return null;
        return task();
      })
      .catch(() => null)
      .finally(() => {
        pendingConvOpsRef.current = Math.max(0, pendingConvOpsRef.current - 1);
      });
  }

  function adaugaMesajConversatie({
    convId,
    peerUserId,
    produsId,
    produsTitlu,
    produsPret,
    produsZona,
    vanzator,
    text,
    expeditor = "eu",
    autorMesaj,
    barterChain,
  }) {
    const activeUserId = userIdRef.current;
    if (!activeUserId) return null;
    const curat = String(text ?? "").trim();
    if (!curat) return null;
    const validPeerId = parsePeerIdValid(peerUserId, activeUserId);
    const esteTriunghi =
      Boolean(barterChain) ||
      (typeof convId === "string" && convId.startsWith("conv-triunghi-"));
    const targetId =
      convId ||
      (barterChain?.id
        ? `conv-triunghi-${barterChain.id}`
        : validPeerId
          ? `conv-p2p-${produsId ?? "chat"}-${Math.min(activeUserId, validPeerId)}-${Math.max(activeUserId, validPeerId)}`
          : `conv-${produsId ?? Date.now()}`);
    const ora = oraCurenta();
    const mesajNou = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expeditor,
      text: curat,
      ora,
      ...(autorMesaj ? { autorMesaj } : {}),
    };

    updateConversatiiUser((prev) => {
      const exista = prev.find((c) => {
        if (c.id === targetId) return true;
        if (esteTriunghi) return false;
        if (validPeerId) {
          return (
            !c.barterChain &&
            produsId !== undefined &&
            produsId !== null &&
            String(c.produsId) === String(produsId) &&
            Number(c.peerUserId) === validPeerId
          );
        }
        return (
          !c.barterChain &&
          !c.peerUserId &&
          produsId !== undefined &&
          produsId !== null &&
          String(c.produsId) === String(produsId)
        );
      });

      if (exista) {
        const actualizata = {
          ...exista,
          ...(validPeerId ? { peerUserId: validPeerId } : {}),
          ...(barterChain ? { barterChain } : {}),
          necitite: expeditor === "vanzator" ? (exista.necitite || 0) + 1 : 0,
          mesaje: [...exista.mesaje, mesajNou],
        };
        return [actualizata, ...prev.filter((c) => c.id !== exista.id)];
      }

      const noua = {
        id: targetId,
        peerUserId: validPeerId ?? null,
        produsId: produsId ?? null,
        produsTitlu: produsTitlu || "Anunț Târg Local",
        produsPret: produsPret || "Disponibil",
        produsZona: produsZona || "Comunitate locală",
        vanzator:
          vanzator ||
          (barterChain
            ? "Triunghi de Schimb (3 persoane)"
            : "Vecin Târg Local"),
        necitite: 0,
        ...(barterChain ? { barterChain } : {}),
        mesaje: [mesajNou],
      };
      return [noua, ...prev];
    });

    enqueueConvSync(activeUserId, () =>
      sendMesajConversatie({
        convId: targetId,
        ...(validPeerId ? { peerUserId: validPeerId } : {}),
        produsId,
        produsTitlu,
        produsPret,
        produsZona,
        vanzator,
        text: curat,
        expeditor,
        autorMesaj,
        barterChain,
        mesajId: mesajNou.id,
        ora,
      }).then((salvata) => {
        if (
          !salvata ||
          typeof salvata !== "object" ||
          !salvata.id ||
          userIdRef.current !== activeUserId
        ) {
          return salvata;
        }
        updateConversatiiUser((prev) => {
          const idxLocal = prev.findIndex(
            (c) => c.id === targetId || c.id === salvata.id
          );
          if (idxLocal === -1) return [salvata, ...prev];
          const localConv = prev[idxLocal];
          const serverIds = new Set((salvata.mesaje || []).map((m) => m.id));
          const extraLocale = (localConv.mesaje || []).filter(
            (m) => !serverIds.has(m.id)
          );
          const combinata = {
            ...localConv,
            ...salvata,
            mesaje: [...(salvata.mesaje || []), ...extraLocale],
          };
          const rest = prev.filter(
            (c) => c.id !== targetId && c.id !== salvata.id
          );
          return [combinata, ...rest];
        });
        return salvata;
      })
    );

    return targetId;
  }

  function actualizeazaTriunghiConversatie(convId, updater) {
    const activeUserId = userIdRef.current;
    if (!activeUserId) return;
    const target = convItemsRef.current.find((c) => c.id === convId);
    if (!target?.barterChain) return;

    const nextChain =
      typeof updater === "function"
        ? updater(target.barterChain)
        : { ...target.barterChain, ...updater };

    updateConversatiiUser((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, barterChain: nextChain } : c))
    );

    enqueueConvSync(activeUserId, () =>
      updateTriunghiConversatie(convId, nextChain)
    );
  }

  function marcheazaConversatieCitita(convId) {
    const activeUserId = userIdRef.current;
    if (!activeUserId) return;
    updateConversatiiUser((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, necitite: 0 } : c))
    );
    enqueueConvSync(activeUserId, () => markConversatieCitita(convId));
  }

  const numarProduseCos = cos.reduce((sum, item) => sum + item.cantitate, 0);
  const numarNecititeConversatii = conversatii.reduce(
    (sum, c) => sum + (c.necitite || 0),
    0
  );

  return (
    <MotionConfig reducedMotion="user">
      <Routes>
      <Route
        element={
          <Layout
            numarProduseCos={numarProduseCos}
            numarNecititeConversatii={numarNecititeConversatii}
            notificareCos={notificareCos}
            onInchideNotificare={() =>
              setNotificareState({ userId: activeUserId, item: null })
            }
            notificari={notificari}
            onMarkNotificareCitita={handleMarkNotificareCitita}
            onMarkToateNotificarileCitite={handleMarkToateNotificarileCitite}
            onDeleteNotificare={handleDeleteNotificare}
            compara={compara}
            onScoateDinCompara={scoateDinCompara}
            onGolesteCompara={golesteCompara}
            onAdaugaInCos={adaugaInCos}
          />
        }
      >
        {/* Rute publice */}
        <Route path="/" element={<StartPage />} />
        <Route path="/despre" element={<DesprePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Rute private: doar pentru utilizatori autentificați */}
        <Route element={<ProtectedRoute />}>
          <Route
            path="/produse"
            element={
              <ProdusePage
                cos={cos}
                favorite={favorite}
                compara={compara}
                onToggleFavorite={toggleFavorite}
                onScoateDinFavorite={scoateDinFavorite}
                onToggleCompara={toggleCompara}
                onScoateDinCompara={scoateDinCompara}
                onAdaugaInCos={adaugaInCos}
                onScoateDinCos={scoateDinCos}
                onTrimiteMesajConversatie={adaugaMesajConversatie}
              />
            }
          />
          <Route
            path="/produse/:id"
            element={
              <ProdusDetaliuPage
                profil={profil}
                onAdaugaInCos={adaugaInCos}
                onScoateDinCos={scoateDinCos}
                favorite={favorite}
                compara={compara}
                onToggleFavorite={toggleFavorite}
                onScoateDinFavorite={scoateDinFavorite}
                onToggleCompara={toggleCompara}
                onScoateDinCompara={scoateDinCompara}
                onTrimiteMesajConversatie={adaugaMesajConversatie}
              />
            }
          />
          <Route
            path="/conversatii"
            element={
              <ConversatiiPage
                profil={profil}
                conversatii={conversatii}
                onTrimiteMesaj={adaugaMesajConversatie}
                onMarcheazaCitita={marcheazaConversatieCitita}
                onActualizeazaTriunghi={actualizeazaTriunghiConversatie}
              />
            }
          />
          <Route
            path="/cos"
            element={
              <CosPage
                cos={cos}
                favorite={favorite}
                onToggleFavorite={toggleFavorite}
                onAdaugaInCos={adaugaInCos}
                onActualizeazaCantitate={actualizeazaCantitate}
                onScoateDinCos={scoateDinCos}
                onGolesteCos={golesteCos}
              />
            }
          />
          <Route
            path="/checkout"
            element={
              <CheckoutPage
                profil={profil}
                cos={cos}
                onScoateDinCos={scoateDinCos}
                onGolesteCos={golesteCos}
                onSalveazaComanda={salveazaComanda}
              />
            }
          />
          <Route
            path="/cont"
            element={
              <ContPage
                profil={profil}
                onUpdateProfil={salveazaProfil}
                comenzi={comenzi}
                favorite={favorite}
                onToggleFavorite={toggleFavorite}
                onScoateDinFavorite={scoateDinFavorite}
                onAdaugaInCos={adaugaInCos}
                onScoateDinCos={scoateDinCos}
                onScoateDinCompara={scoateDinCompara}
              />
            }
          />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </MotionConfig>
  );
}