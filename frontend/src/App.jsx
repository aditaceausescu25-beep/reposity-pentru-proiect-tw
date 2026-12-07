import { useEffect, useRef, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import Layout from "./components/Layout.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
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

const CONVERSATII_INITIALE = [
  {
    id: "conv-1",
    produsId: 1,
    produsTitlu: "Bicicletă pentru copii",
    produsPret: "Gratuit",
    produsZona: "Sector 3, Dristor",
    vanzator: "Andreea M.",
    necitite: 1,
    mesaje: [
      {
        id: "m-101",
        expeditor: "eu",
        text: "Bună! Mai este disponibilă bicicleta pentru copii?",
        ora: "10:14",
      },
      {
        id: "m-102",
        expeditor: "vanzator",
        text: "Bună! Da, este încă disponibilă și în stare excelentă. Ne putem vedea azi după 17:30 la metrou Dristor.",
        ora: "10:18",
      },
    ],
  },
  {
    id: "conv-6",
    produsId: 6,
    produsTitlu: "Chitară acustică Yamaha",
    produsPret: "400 RON",
    produsZona: "Iași, Copou",
    vanzator: "Vlad Popescu",
    necitite: 0,
    mesaje: [
      {
        id: "m-201",
        expeditor: "eu",
        text: "Salut! Se poate proba înainte de predare? Vine și cu husă?",
        ora: "Ieri, 18:40",
      },
      {
        id: "m-202",
        expeditor: "vanzator",
        text: "Sigur că se poate proba! Corzile sunt schimbate săptămâna trecută și ofer și husa cadou.",
        ora: "Ieri, 18:52",
      },
    ],
  },
  {
    id: "conv-8",
    produsId: 8,
    produsTitlu: "Espressor cafea cu capsule",
    produsPret: "200 RON",
    produsZona: "Sibiu, Centru",
    vanzator: "Ioana D.",
    necitite: 0,
    mesaje: [
      {
        id: "m-301",
        expeditor: "eu",
        text: "Bună! Acceptați și 180 RON cu ridicare personală mâine?",
        ora: "Ieri, 14:10",
      },
      {
        id: "m-302",
        expeditor: "vanzator",
        text: "Da, e în regulă 180 RON dacă îl ridicați din centru. Îl păstrez pentru dumneavoastră!",
        ora: "Ieri, 14:25",
      },
    ],
  },
];

function oraCurenta() {
  return new Date().toLocaleTimeString("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function incarcaDinStorage(cheie, fallback) {
  try {
    const salvat = localStorage.getItem(cheie);
    return salvat ? JSON.parse(salvat) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [cos, setCos] = useState(() => incarcaDinStorage("marketplace_cos", []));
  const [favorite, setFavorite] = useState(() =>
    incarcaDinStorage("marketplace_favorite", [])
  );
  const [comenzi, setComenzi] = useState(() =>
    incarcaDinStorage("marketplace_comenzi", [])
  );
  const [conversatii, setConversatii] = useState(() =>
    incarcaDinStorage("marketplace_conversatii", CONVERSATII_INITIALE)
  );
  const [compara, setCompara] = useState([]);
  const [notificareCos, setNotificareCos] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem("marketplace_cos", JSON.stringify(cos));
    } catch {
      // ignoră eroarea de storage
    }
  }, [cos]);

  useEffect(() => {
    try {
      localStorage.setItem("marketplace_favorite", JSON.stringify(favorite));
    } catch {
      // ignoră eroarea de storage
    }
  }, [favorite]);

  useEffect(() => {
    try {
      localStorage.setItem("marketplace_comenzi", JSON.stringify(comenzi));
    } catch {
      // ignoră eroarea de storage
    }
  }, [comenzi]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "marketplace_conversatii",
        JSON.stringify(conversatii)
      );
    } catch {
      // ignoră eroarea de storage
    }
  }, [conversatii]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function adaugaInCos(produs) {
    if (produs.gata) return;

    setCos((prev) => {
      const exista = prev.find((item) => item.id === produs.id);
      if (exista) {
        return prev.map((item) =>
          item.id === produs.id
            ? { ...item, cantitate: item.cantitate + 1 }
            : item
        );
      }
      return [...prev, { ...produs, cantitate: 1 }];
    });

    setNotificareCos({ id: Date.now(), titlu: produs.titlu });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setNotificareCos(null);
    }, 3000);
  }

  function actualizeazaCantitate(id, delta) {
    setCos((prev) =>
      prev
        .map((item) =>
          item.id === id
            ? { ...item, cantitate: item.cantitate + delta }
            : item
        )
        .filter((item) => item.cantitate > 0)
    );
  }

  function scoateDinCos(id) {
    setCos((prev) => prev.filter((item) => item.id !== id));
  }

  function golesteCos() {
    setCos([]);
  }

  function toggleFavorite(id, e) {
    if (e) e.stopPropagation();
    setFavorite((prev) =>
      prev.includes(id) ? prev.filter((favId) => favId !== id) : [...prev, id]
    );
  }

  function scoateDinFavorite(id) {
    setFavorite((prev) => prev.filter((favId) => favId !== id));
  }

  function toggleCompara(produs) {
    setCompara((prev) => {
      const exista = prev.some((item) => item.id === produs.id);
      if (exista) return prev.filter((item) => item.id !== produs.id);
      if (prev.length >= 3) return [...prev.slice(1), produs];
      return [...prev, produs];
    });
  }

  function scoateDinCompara(id) {
    setCompara((prev) => prev.filter((item) => item.id !== id));
  }

  function golesteCompara() {
    setCompara([]);
  }

  function salveazaComanda(comandaNoua) {
    setComenzi((prev) => [comandaNoua, ...prev]);
  }

  function adaugaMesajConversatie({
    convId,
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
    const curat = String(text ?? "").trim();
    if (!curat) return null;
    const esteTriunghi =
      Boolean(barterChain) ||
      (typeof convId === "string" && convId.startsWith("conv-triunghi-"));
    const targetId =
      convId ||
      (barterChain?.id
        ? `conv-triunghi-${barterChain.id}`
        : `conv-${produsId ?? Date.now()}`);
    const mesajNou = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expeditor,
      text: curat,
      ora: oraCurenta(),
      ...(autorMesaj ? { autorMesaj } : {}),
    };

    setConversatii((prev) => {
      const exista = prev.find((c) => {
        if (c.id === targetId) return true;
        if (esteTriunghi) return false;
        return (
          !c.barterChain &&
          produsId !== undefined &&
          produsId !== null &&
          String(c.produsId) === String(produsId)
        );
      });

      if (exista) {
        const actualizata = {
          ...exista,
          ...(barterChain ? { barterChain } : {}),
          necitite: expeditor === "vanzator" ? (exista.necitite || 0) + 1 : 0,
          mesaje: [...exista.mesaje, mesajNou],
        };
        return [actualizata, ...prev.filter((c) => c.id !== exista.id)];
      }

      const noua = {
        id: targetId,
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

    return targetId;
  }

  function actualizeazaTriunghiConversatie(convId, updater) {
    setConversatii((prev) =>
      prev.map((c) => {
        if (c.id !== convId || !c.barterChain) return c;
        const nextChain =
          typeof updater === "function"
            ? updater(c.barterChain)
            : { ...c.barterChain, ...updater };
        return { ...c, barterChain: nextChain };
      })
    );
  }

  function marcheazaConversatieCitita(convId) {
    setConversatii((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, necitite: 0 } : c))
    );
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
            onInchideNotificare={() => setNotificareCos(null)}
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
                onAdaugaInCos={adaugaInCos}
                favorite={favorite}
                compara={compara}
                onToggleFavorite={toggleFavorite}
                onToggleCompara={toggleCompara}
                onTrimiteMesajConversatie={adaugaMesajConversatie}
              />
            }
          />
          <Route
            path="/conversatii"
            element={
              <ConversatiiPage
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
                cos={cos}
                onGolesteCos={golesteCos}
                onSalveazaComanda={salveazaComanda}
              />
            }
          />
          <Route
            path="/cont"
            element={
              <ContPage
                comenzi={comenzi}
                favorite={favorite}
                onToggleFavorite={toggleFavorite}
                onAdaugaInCos={adaugaInCos}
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