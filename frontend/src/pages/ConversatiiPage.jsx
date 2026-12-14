import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import MascotPhone3D from "../components/MascotPhone3D.jsx";
import SafeMidpointMap from "../components/SafeMidpointMap.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconClock,
  IconClose,
  IconMapPin,
  IconMessage,
  IconRecycle,
  IconSearch,
  IconSparkles,
} from "../components/Icons.jsx";
import { EASE_EXPO, SPRING_SNAPPY, urlProdus } from "../constants.js";
import { curataNumeParticipant } from "../utils/barterChains.js";
import styles from "./ConversatiiPage.module.css";

const SUGESTII_RAPIDE = [
  "Mai este valabil?",
  "Ne putem întâlni azi?",
  "Acceptați un schimb?",
];

const SUGESTII_SCHIMB_3 = [
  "Confirm schimbul, stabilim predarea?",
  "Ne putem vedea în weekend?",
  "Puteți da detalii despre starea obiectelor?",
];

const STATUS_SCHIMB_LABEL = {
  confirmat: "Confirmat",
  asteptare: "În așteptare",
  contraoferta: "Propunere nouă",
};

function extrageParticipantiCurati(chain) {
  const brut = Array.isArray(chain?.participanti) ? chain.participanti : [];
  const p0 = brut[0] || { rol: "A", nume: "Tu", titlu: "Obiectul tău", status: "confirmat" };
  const p1 = brut[1] || { rol: "B", nume: "", titlu: "Obiectul partenerului", status: "asteptare" };
  const p2 = brut[2] || { rol: "C", nume: "", titlu: "Obiectul dorit", status: "asteptare" };

  const nume0 = curataNumeParticipant(p0, 0, []);
  const nume1 = curataNumeParticipant(p1, 1, ["Tu", nume0]);
  const nume2 = curataNumeParticipant(p2, 2, ["Tu", nume0, nume1]);

  return [
    { ...p0, rol: p0.rol || "A", nume: nume0 },
    { ...p1, rol: p1.rol || "B", nume: nume1 },
    { ...p2, rol: p2.rol || "C", nume: nume2 },
  ];
}

function getInitialReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function formatOraTelefon() {
  return new Date().toLocaleTimeString("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function obtineInitiale(nume) {
  const parti = String(nume ?? "TL")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !["și", "si", "&"].includes(w.toLowerCase()));
  if (parti.length === 0) return "TL";
  if (parti.length === 1) return parti[0].slice(0, 2).toUpperCase();
  return `${parti[0][0]}${parti[1][0]}`.toUpperCase();
}

function clasaAvatar(id) {
  const str = String(id ?? "");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 3;
  }
  if (hash === 1) return styles.avatarSage;
  if (hash === 2) return styles.avatarAmber;
  return styles.avatarTerracotta;
}

function normalizeazaText(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function genereazaRaspunsVanzator(mesajUtilizator, conv) {
  const norm = normalizeazaText(mesajUtilizator);
  const titlu = conv?.produsTitlu || "produsul";
  const zona = conv?.produsZona || "comunitatea locală";
  const pret = conv?.produsPret || "cel afișat";

  if (/valabil|disponibil|mai ai|mai este/.test(norm)) {
    return `Da, „${titlu}” este încă disponibil! Putem stabili predarea personală în ${zona}.`;
  }
  if (/azi|maine|intaln|vedem|ora|ridic|predare/.test(norm)) {
    return `Perfect! Eu pot astăzi după ora 17:30 sau mâine dimineață în ${zona}. Ce oră îți convine cel mai bine?`;
  }
  if (/schimb|troc|la schimb/.test(norm)) {
    return "Sigur, sunt deschis(ă) la un schimb util în comunitate! Spune-mi ce obiect propui și ne înțelegem imediat.";
  }
  if (/pret|negoci|ron|lei|reduc|ultim/.test(norm)) {
    return `Pentru predare directă în ${zona} putem discuta ușor prețul (${pret}). Când ai putea trece să îl vezi?`;
  }
  if (/stare|defect|poze|detali|functioneaza|nou/.test(norm)) {
    return `Este foarte bine îngrijit, fără defecte ascunse. Îl poți testa liniștit la întâlnire înainte să îl iei!`;
  }
  if (/multumesc|mersi|super|ok|perfect|bine|ne vedem|vin/.test(norm)) {
    return `Cu mare drag! Îmi scrii aici când pornești spre ${zona}. Abia aștept să îi dăm o a doua viață!`;
  }

  const variante = [
    `Mulțumesc pentru mesaj! Cu drag îți ofer detalii despre „${titlu}” — ne putem vedea în ${zona} când îți este comod.`,
    `Am primit mesajul! Sunt activ(ă) în comunitate și îl pot păstra pentru tine dacă vrei să îl vezi în ${zona}.`,
    `Sună foarte bine! Spune-mi ce interval orar preferi în ${zona} și stabilim predarea.`,
  ];
  const idx = (conv?.mesaje?.length || 0) % variante.length;
  return variante[idx];
}

function planificaRaspunsuriTriunghi(
  mesajUtilizator,
  chain,
  esteContraOferta = false
) {
  const [part0, part1, part2] = extrageParticipantiCurati(chain);

  // Direcție logică 0 → 1 → 2 → 0:
  // - Tu (part0) predai part0.titlu → part1 (primește part0.titlu)
  // - part1 predă part1.titlu → part2 (primește part1.titlu)
  // - part2 îți predă part2.titlu → Tu (primești part2.titlu)
  if (chain?.finalizat && !esteContraOferta) {
    return {
      autorB: part1.nume,
      textB: `Super, am notat! Vin cu „${part1.titlu}” pentru ${part2.nume} și abia aștept să preiau „${part0.titlu}”.`,
      statusB: "confirmat",
      autorC: part2.nume,
      textC: `Confirm și eu — aduc „${part2.titlu}” pentru tine și preiau „${part1.titlu}” de la ${part1.nume}!`,
      statusC: "confirmat",
    };
  }

  const norm = normalizeazaText(mesajUtilizator);
  const cereDetalii =
    !esteContraOferta &&
    /stare|defect|poze|detali|marime|functioneaza|alt obiect|altceva|cum arata|intreb/.test(
      norm
    );
  const semnalConfirmare =
    esteContraOferta ||
    /confirm|accept|predare|ne vedem|weekend|perfect|de acord|stabilim|ok|super|maine|azi|ora|loc/.test(
      norm
    );

  // Dacă utilizatorul cere detalii/clarificări înainte de confirmare
  if (cereDetalii && !semnalConfirmare && part1.status !== "contraoferta") {
    return {
      autorB: part1.nume,
      textB: `„${part1.titlu}” este foarte bine îngrijit, fără defecte. Ca să preiau „${part0.titlu}” de la tine, aș prefera să ne vedem seara sau în weekend — e în regulă pentru voi?`,
      statusB: "contraoferta",
      autorC: part2.nume,
      textC: `Și „${part2.titlu}” arată excelent și se poate proba la predare. Eu sunt gata să preiau „${part1.titlu}” de la ${part1.nume} și să ți-l predau ție!`,
      statusC: part2.status === "confirmat" ? "confirmat" : "asteptare",
    };
  }

  if (esteContraOferta) {
    const notaMentionata = chain?.notaExtra ? ` (${chain.notaExtra})` : "";
    return {
      autorB: part1.nume,
      textB: `Am văzut oferta actualizată${notaMentionata}! Îmi convine să primesc „${part0.titlu}” și să predau „${part1.titlu}” către ${part2.nume}, confirm!`,
      statusB: "confirmat",
      autorC: part2.nume,
      textC: `Perfect, îmi convine și mie să primesc „${part1.titlu}” de la ${part1.nume} și să îți predau „${part2.titlu}”! Stabilim locul și ora?`,
      statusC: "confirmat",
    };
  }

  return {
    autorB: part1.nume,
    textB: `Îmi convine! Sunt de acord să primesc „${part0.titlu}” de la tine și să predau „${part1.titlu}” către ${part2.nume}. Confirm!`,
    statusB: "confirmat",
    autorC: part2.nume,
    textC: `Și mie îmi convine să primesc „${part1.titlu}” de la ${part1.nume} și să îți predau „${part2.titlu}”! Putem stabili predarea.`,
    statusC: "confirmat",
  };
}

export default function ConversatiiPage({
  profil = null,
  conversatii = [],
  onTrimiteMesaj,
  onMarcheazaCitita,
  onActualizeazaTriunghi,
}) {
  const { user } = useAuth();
  const location = useLocation();
  const prefersReduced = useReducedMotion();

  const [phoneReady, setPhoneReady] = useState(() => getInitialReducedMotion());
  const [mascotPhase, setMascotPhase] = useState(() =>
    getInitialReducedMotion() ? "idle" : "salut"
  );
  const [replayKey, setReplayKey] = useState(0);
  const [reactKey, setReactKey] = useState(0);

  const [cautare, setCautare] = useState("");
  const [convActivaId, setConvActivaId] = useState(
    () => location.state?.convId ?? null
  );
  const [mesajInput, setMesajInput] = useState("");
  const [typingByConv, setTypingByConv] = useState({});
  const [contraDeschis, setContraDeschis] = useState(false);
  const [contraRol, setContraRol] = useState("B");
  const [contraText, setContraText] = useState("");
  const [midpointDeschis, setMidpointDeschis] = useState(false);
  const [oraTelefon, setOraTelefon] = useState(() => formatOraTelefon());

  const messagesRef = useRef(null);
  const inputRef = useRef(null);
  const replyTimersRef = useRef(new Map());
  const autoRepliedChainsRef = useRef(new Set());
  const activeConvIdRef = useRef(convActivaId);

  const clearConvTimers = useCallback((convId) => {
    const existing = replyTimersRef.current.get(convId);
    if (!existing) return;
    existing.forEach((id) => window.clearTimeout(id));
    replyTimersRef.current.delete(convId);
  }, []);

  const addConvTimer = useCallback((convId, timerId) => {
    const existing = replyTimersRef.current.get(convId) || [];
    existing.push(timerId);
    replyTimersRef.current.set(convId, existing);
  }, []);

  const removeConvTimer = useCallback((convId, timerId) => {
    const existing = replyTimersRef.current.get(convId);
    if (!existing) return;
    const next = existing.filter((id) => id !== timerId);
    if (next.length === 0) {
      replyTimersRef.current.delete(convId);
    } else {
      replyTimersRef.current.set(convId, next);
    }
  }, []);

  useEffect(() => {
    activeConvIdRef.current = convActivaId;
  }, [convActivaId]);

  // Live clock for phone status bar
  useEffect(() => {
    const interval = window.setInterval(() => {
      setOraTelefon(formatOraTelefon());
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  // Clean up all pending auto-reply timers on unmount
  useEffect(() => {
    const timersMap = replyTimersRef.current;
    return () => {
      timersMap.forEach((list) => list.forEach((id) => window.clearTimeout(id)));
      timersMap.clear();
    };
  }, []);

  const convActiva = useMemo(
    () => conversatii.find((c) => c.id === convActivaId) || null,
    [conversatii, convActivaId]
  );

  const convActivaKey = convActiva?.id ?? null;
  const convActivaNecitite = convActiva?.necitite || 0;

  useEffect(() => {
    if (convActivaKey && convActivaNecitite > 0) {
      onMarcheazaCitita?.(convActivaKey);
    }
  }, [convActivaKey, convActivaNecitite, onMarcheazaCitita]);

  const esteChatReal = Boolean(convActiva?.peerUserId);

  const totalNecitite = useMemo(
    () => conversatii.reduce((sum, c) => sum + (c.necitite || 0), 0),
    [conversatii]
  );

  const conversatiiFiltrate = useMemo(() => {
    const q = normalizeazaText(cautare).trim();
    if (!q) return conversatii;
    return conversatii.filter((c) => {
      const ultimul = c.mesaje?.[c.mesaje.length - 1]?.text ?? "";
      const chainText = c.barterChain
        ? extrageParticipantiCurati(c.barterChain)
            .map((p) => `${p.nume} ${p.titlu}`)
            .join(" ")
        : "";
      const hay = normalizeazaText(
        `${c.vanzator} ${c.produsTitlu} ${c.produsZona} ${c.produsPret} ${ultimul} ${chainText}`
      );
      return hay.includes(q);
    });
  }, [conversatii, cautare]);

  const esteScrie = Boolean(
    convActiva && Object.prototype.hasOwnProperty.call(typingByConv, convActiva.id)
  );
  const typingAuthor =
    convActiva && Object.prototype.hasOwnProperty.call(typingByConv, convActiva.id)
      ? typingByConv[convActiva.id]
      : "";
  const nrMesajeActive = convActiva?.mesaje?.length ?? 0;

  // Auto-scroll smoothly to latest message inside the phone thread
  useEffect(() => {
    const el = messagesRef.current;
    if (!el || !convActiva) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [convActiva, nrMesajeActive, esteScrie, prefersReduced]);

  const handlePhaseChange = useCallback((phase) => {
    setMascotPhase(phase);
  }, []);

  const handleAnimationDone = useCallback(() => {
    setPhoneReady(true);
  }, []);

  const handleReplay = useCallback(() => {
    setPhoneReady(false);
    setMascotPhase("salut");
    setReplayKey((k) => k + 1);
  }, []);

  function deschideConversatie(conv) {
    setConvActivaId(conv.id);
    setMesajInput("");
    setContraDeschis(false);
    setContraText("");
    setContraRol("B");
    setMidpointDeschis(false);
    onMarcheazaCitita?.(conv.id);
    setReactKey((k) => k + 1);
  }

  function inapoiLaInbox() {
    setConvActivaId(null);
    setContraDeschis(false);
    setContraText("");
    setMidpointDeschis(false);
  }

  const programeazaRaspunsuriTriunghi = useCallback(
    (
      targetConvId,
      targetProdusId,
      textCurat,
      chainSnapshot,
      esteContraOferta = false
    ) => {
      clearConvTimers(targetConvId);

      const plan = planificaRaspunsuriTriunghi(
        textCurat,
        chainSnapshot,
        esteContraOferta
      );

      setTypingByConv((prev) => ({ ...prev, [targetConvId]: plan.autorB }));

      const timerB = window.setTimeout(() => {
        removeConvTimer(targetConvId, timerB);
        onTrimiteMesaj?.({
          convId: targetConvId,
          produsId: targetProdusId,
          text: plan.textB,
          expeditor: "vanzator",
          autorMesaj: plan.autorB,
        });
        onActualizeazaTriunghi?.(targetConvId, (prevChain) => {
          const participanti = (prevChain.participanti || []).map((p) =>
            p.rol === "B" ? { ...p, status: plan.statusB } : p
          );
          return {
            ...prevChain,
            participanti,
            finalizat: participanti.every((p) => p.status === "confirmat"),
          };
        });
        setTypingByConv((prev) => ({ ...prev, [targetConvId]: plan.autorC }));
        if (activeConvIdRef.current === targetConvId) {
          onMarcheazaCitita?.(targetConvId);
        }
        setReactKey((k) => k + 1);
      }, 900);

      const timerC = window.setTimeout(() => {
        removeConvTimer(targetConvId, timerC);
        onTrimiteMesaj?.({
          convId: targetConvId,
          produsId: targetProdusId,
          text: plan.textC,
          expeditor: "vanzator",
          autorMesaj: plan.autorC,
        });
        onActualizeazaTriunghi?.(targetConvId, (prevChain) => {
          const participanti = (prevChain.participanti || []).map((p) =>
            p.rol === "C" ? { ...p, status: plan.statusC } : p
          );
          return {
            ...prevChain,
            participanti,
            finalizat: participanti.every((p) => p.status === "confirmat"),
          };
        });
        if (activeConvIdRef.current === targetConvId) {
          onMarcheazaCitita?.(targetConvId);
        }
        setTypingByConv((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, targetConvId)) {
            return prev;
          }
          const next = { ...prev };
          delete next[targetConvId];
          return next;
        });
        setReactKey((k) => k + 1);
      }, 2100);

      addConvTimer(targetConvId, timerB);
      addConvTimer(targetConvId, timerC);
    },
    [
      addConvTimer,
      clearConvTimers,
      onActualizeazaTriunghi,
      onMarcheazaCitita,
      onTrimiteMesaj,
      removeConvTimer,
    ]
  );

  // Declanșează automat un prim răspuns realist de la B și C o singură dată la deschiderea unei propuneri noi de Triunghi
  useEffect(() => {
    if (!convActiva?.barterChain) return;
    const convId = convActiva.id;
    if (autoRepliedChainsRef.current.has(convId)) return;
    const mesaje = convActiva.mesaje || [];
    const participanti = convActiva.barterChain.participanti || [];
    const nodB = participanti.find((p) => p.rol === "B");
    const nodC = participanti.find((p) => p.rol === "C");
    const estePropunereNoua =
      mesaje.length === 1 &&
      mesaje[0]?.expeditor === "eu" &&
      nodB?.status === "asteptare" &&
      nodC?.status === "asteptare";

    if (!estePropunereNoua) return;
    autoRepliedChainsRef.current.add(convId);

    const startTimer = window.setTimeout(() => {
      removeConvTimer(convId, startTimer);
      programeazaRaspunsuriTriunghi(
        convId,
        convActiva.produsId,
        mesaje[0]?.text || "Propunere Triunghi de Schimb",
        convActiva.barterChain,
        false
      );
    }, 380);
    addConvTimer(convId, startTimer);
  }, [addConvTimer, convActiva, programeazaRaspunsuriTriunghi, removeConvTimer]);

  function trimiteMesajCurent(textBrut) {
    if (!convActiva) return;
    const textCurat = String(textBrut ?? "").trim();
    if (!textCurat) return;

    const snapshotConv = convActiva;
    const targetConvId = snapshotConv.id;
    const targetProdusId = snapshotConv.produsId;
    const esteP2PReal = Boolean(snapshotConv.peerUserId);

    onTrimiteMesaj?.({
      convId: targetConvId,
      ...(esteP2PReal ? { peerUserId: snapshotConv.peerUserId } : {}),
      produsId: targetProdusId,
      text: textCurat,
      expeditor: "eu",
      ...(esteP2PReal && user?.nume ? { autorMesaj: user.nume } : {}),
    });

    setMesajInput("");
    setReactKey((k) => k + 1);

    if (esteP2PReal) {
      return;
    }

    if (snapshotConv.barterChain) {
      autoRepliedChainsRef.current.add(targetConvId);
      programeazaRaspunsuriTriunghi(
        targetConvId,
        targetProdusId,
        textCurat,
        snapshotConv.barterChain,
        false
      );
      return;
    }

    clearConvTimers(targetConvId);
    setTypingByConv((prev) => ({ ...prev, [targetConvId]: "" }));

    const timerId = window.setTimeout(() => {
      removeConvTimer(targetConvId, timerId);
      const raspuns = genereazaRaspunsVanzator(textCurat, snapshotConv);
      onTrimiteMesaj?.({
        convId: targetConvId,
        produsId: targetProdusId,
        text: raspuns,
        expeditor: "vanzator",
      });
      if (activeConvIdRef.current === targetConvId) {
        onMarcheazaCitita?.(targetConvId);
      }
      setTypingByConv((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, targetConvId)) {
          return prev;
        }
        const next = { ...prev };
        delete next[targetConvId];
        return next;
      });
      setReactKey((k) => k + 1);
    }, 1100);

    addConvTimer(targetConvId, timerId);
  }

  function handleTrimiteContraOferta(e) {
    e.preventDefault();
    if (!convActiva?.barterChain) return;
    const val = contraText.trim();
    if (!val) return;

    const targetConvId = convActiva.id;
    const targetProdusId = convActiva.produsId;
    const rolTinta = contraRol;
    const esteDiferentaRon = /^(\+|-)?\s*\d+\s*(ron|lei)\b/i.test(val);
    const participantiCurati = extrageParticipantiCurati(convActiva.barterChain);
    const tintaParticipant = participantiCurati.find(
      (p) => p.rol === rolTinta
    );

    const aplicaContra = (baseChain) => ({
      ...baseChain,
      notaExtra: esteDiferentaRon ? val : baseChain.notaExtra,
      participanti: (baseChain.participanti || []).map((p) => {
        if (p.rol !== rolTinta) return p;
        return {
          ...p,
          ...(esteDiferentaRon ? {} : { titlu: val }),
          status: "asteptare",
        };
      }),
      finalizat: false,
    });

    const nextChainSnapshot = aplicaContra(convActiva.barterChain);
    autoRepliedChainsRef.current.add(targetConvId);
    onActualizeazaTriunghi?.(targetConvId, (prevChain) =>
      aplicaContra(prevChain)
    );

    const numeTinta = tintaParticipant?.nume || "partener";
    const mesajContra = esteDiferentaRon
      ? `Propun o ajustare pentru ${numeTinta}: diferență de ${val} ca să închidem schimbul în 3.`
      : `Propun o ajustare pentru ${numeTinta}: putem folosi „${val}” în schimbul nostru?`;

    onTrimiteMesaj?.({
      convId: targetConvId,
      produsId: targetProdusId,
      text: mesajContra,
      expeditor: "eu",
    });

    setContraText("");
    setContraDeschis(false);
    setReactKey((k) => k + 1);

    programeazaRaspunsuriTriunghi(
      targetConvId,
      targetProdusId,
      mesajContra,
      nextChainSnapshot,
      true
    );
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    trimiteMesajCurent(mesajInput);
    inputRef.current?.focus();
  }

  const participantiActivi = useMemo(
    () =>
      convActiva?.barterChain
        ? extrageParticipantiCurati(convActiva.barterChain)
        : [],
    [convActiva]
  );

  const titluChatActiv = useMemo(() => {
    if (!convActiva) return "";
    if (convActiva.barterChain && participantiActivi.length >= 3) {
      return `${participantiActivi[1].nume} și ${participantiActivi[2].nume}`;
    }
    return convActiva.vanzator;
  }, [convActiva, participantiActivi]);

  const mascotCaption = useMemo(() => {
    if (mascotPhase === "salut") {
      return "Salut! Mascota Târg Local te întâmpină și pregătește telefonul...";
    }
    if (mascotPhase === "deschidere") {
      return "Ridic telefonul 3D și deschid mesajele tale salvate!";
    }
    if (esteScrie && convActiva) {
      if (convActiva.barterChain && typingAuthor) {
        return `${typingAuthor} răspunde în schimbul în 3...`;
      }
      return `${convActiva.vanzator} îți scrie un răspuns chiar acum...`;
    }
    if (convActiva?.barterChain) {
      return convActiva.barterChain.finalizat
        ? "Toți 3 au confirmat schimbul! Puteți stabili predarea."
        : `Coordonezi un schimb în 3 persoane pentru „${convActiva.produsTitlu}”.`;
    }
    if (convActiva?.peerUserId) {
      return `Mesagerie reală cu ${convActiva.vanzator} despre „${convActiva.produsTitlu}” — mesajele noi apar automat.`;
    }
    if (convActiva) {
      return `Vorbești acum cu ${convActiva.vanzator} despre „${convActiva.produsTitlu}”.`;
    }
    return "Alege o conversație din telefon pentru a intra în chat și a răspunde live.";
  }, [mascotPhase, esteScrie, convActiva, typingAuthor]);

  const badgeLabel = useMemo(() => {
    if (mascotPhase === "salut") return "Salut 3D";
    if (mascotPhase === "deschidere") return "Zoom telefon";
    if (esteScrie) return "Scrie...";
    return convActiva ? "Chat activ" : `${conversatii.length} salvate`;
  }, [mascotPhase, esteScrie, convActiva, conversatii.length]);

  const phoneRevealDone = Boolean(prefersReduced || phoneReady);

  return (
    <section className={styles.page} aria-label="Hub de conversații">
      <header className={styles.heroHeader}>
        <div className={styles.heroTitleGroup}>
          <span className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            <span>Mesagerie Comunitară • Scenă 3D</span>
          </span>
          <h1 className={styles.title}>
            Conversațiile tale <em>locale</em>
          </h1>
          <p className={styles.subtitle}>
            Omulețul Târg Local îți deschide telefonul cu toate discuțiile salvate cu vecinii din comunitate.
          </p>
        </div>

        <div className={styles.headerMeta}>
          <span className={styles.statChip}>
            <span className={styles.statDot} aria-hidden="true" />
            <span>
              {conversatii.length}{" "}
              {conversatii.length === 1 ? "conversație" : "conversații"}
            </span>
          </span>

          {totalNecitite > 0 && (
            <span className={`${styles.statChip} ${styles.statChipUnread}`}>
              <span
                className={`${styles.statDot} ${styles.statDotUnread}`}
                aria-hidden="true"
              />
              <span>
                {totalNecitite} {totalNecitite === 1 ? "necitit" : "necitite"}
              </span>
            </span>
          )}
        </div>
      </header>

      <div className={styles.stageGrid}>
        {/* Left Column: 3D Mascot Stage */}
        <div className={styles.mascotCol}>
          <div className={styles.mascotCanvasWrap}>
            <MascotPhone3D
              replayKey={replayKey}
              reactKey={reactKey}
              unreadCount={totalNecitite}
              caption={mascotCaption}
              badgeLabel={badgeLabel}
              onPhaseChange={handlePhaseChange}
              onAnimationDone={handleAnimationDone}
              onReplay={handleReplay}
            />
          </div>

          <div className={styles.mascotTipRow}>
            <span className={styles.mascotTipText}>
              <IconSparkles size={15} />
              <span>
                <strong>Sfat:</strong> Mișcă cursorul sau apasă pe omulețul 3D — toate mesajele se salvează automat pe contul tău.
              </span>
            </span>
            <Link to="/produse" className={styles.exploreLink}>
              <span>Anunțuri</span>
              <IconArrowRight size={13} />
            </Link>
          </div>
        </div>

        {/* Right Column: Large Interactive 3D Phone */}
        <div className={styles.phoneCol}>
          <motion.div
            className={styles.phoneStageWrap}
            initial={
              prefersReduced
                ? false
                : { opacity: 0.45, scale: 0.88, y: 26, rotateY: -12 }
            }
            animate={
              phoneRevealDone
                ? { opacity: 1, scale: 1, y: 0, rotateY: 0 }
                : { opacity: 0.62, scale: 0.91, y: 18, rotateY: -9 }
            }
            transition={{ duration: 0.72, ease: EASE_EXPO }}
          >
            <div className={styles.phoneChassis}>
              <span className={styles.hardwareBtnLeftTop} aria-hidden="true" />
              <span className={styles.hardwareBtnLeftBottom} aria-hidden="true" />
              <span className={styles.hardwareBtnRight} aria-hidden="true" />

              <div className={styles.phoneScreen}>
                <div className={styles.oledSheen} aria-hidden="true" />

                {/* Phone Status Bar + Dynamic Island */}
                <div className={styles.statusBar}>
                  <span className={styles.statusTime}>{oraTelefon}</span>

                  <div
                    className={
                      esteScrie || totalNecitite > 0
                        ? `${styles.dynamicIsland} ${styles.dynamicIslandActive}`
                        : styles.dynamicIsland
                    }
                    aria-hidden="true"
                  >
                    <span className={styles.islandCamera} />
                    {esteScrie ? (
                      <>
                        <span className={styles.islandDot} />
                        <span className={styles.islandStatusText}>Scrie...</span>
                      </>
                    ) : totalNecitite > 0 ? (
                      <>
                        <span className={styles.islandDot} />
                        <span className={styles.islandStatusText}>
                          {totalNecitite} noi
                        </span>
                      </>
                    ) : null}
                  </div>

                  <div className={styles.statusIcons} aria-hidden="true">
                    <svg width="14" height="11" viewBox="0 0 16 12" fill="currentColor">
                      <rect x="1" y="8" width="2.5" height="4" rx="0.8" />
                      <rect x="5" y="5.5" width="2.5" height="6.5" rx="0.8" />
                      <rect x="9" y="3" width="2.5" height="9" rx="0.8" />
                      <rect x="13" y="0.5" width="2.5" height="11.5" rx="0.8" />
                    </svg>
                    <svg
                      width="13"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    >
                      <path d="M5 12.5a10 10 0 0 1 14 0" />
                      <path d="M8.5 16a5.5 5.5 0 0 1 7 0" />
                      <circle cx="12" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
                    </svg>
                    <svg width="20" height="11" viewBox="0 0 24 12" fill="none">
                      <rect
                        x="1"
                        y="1.5"
                        width="19"
                        height="9"
                        rx="2.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                      <rect x="3.2" y="3.5" width="13.5" height="5" rx="1.2" fill="currentColor" />
                      <rect x="21" y="4" width="2" height="4" rx="1" fill="currentColor" />
                    </svg>
                  </div>
                </div>

                {/* Screen Viewport with Slide Transition between Inbox & Chat */}
                <div className={styles.screenViewport}>
                  <AnimatePresence mode="wait" initial={false}>
                    {!convActiva ? (
                      <motion.div
                        key="inbox"
                        className={styles.screenView}
                        initial={prefersReduced ? false : { x: -34, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { x: -34, opacity: 0 }}
                        transition={{ duration: 0.28, ease: EASE_EXPO }}
                      >
                        <div className={styles.inboxHeader}>
                          <div className={styles.inboxTopRow}>
                            <h2 className={styles.inboxTitle}>Conversații salvate</h2>
                            <span className={styles.inboxCountBadge}>
                              {conversatii.length} total
                            </span>
                          </div>

                          <div className={styles.searchWrap}>
                            <span className={styles.searchIcon}>
                              <IconSearch size={15} />
                            </span>
                            <input
                              type="text"
                              value={cautare}
                              onChange={(e) => setCautare(e.target.value)}
                              className={styles.searchInput}
                              placeholder="Caută după produs sau vânzător..."
                              aria-label="Caută conversații după produs sau vânzător"
                            />
                            {cautare && (
                              <button
                                type="button"
                                className={styles.clearSearchBtn}
                                onClick={() => setCautare("")}
                                aria-label="Șterge căutarea"
                              >
                                <IconClose size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className={styles.convList} data-lenis-prevent>
                          {conversatiiFiltrate.length === 0 ? (
                            <div className={styles.emptyInbox}>
                              <span className={styles.emptyIconWrap}>
                                <IconMessage size={22} />
                              </span>
                              <h3>
                                {conversatii.length === 0
                                  ? "Încă nu ai conversații"
                                  : "Nicio conversație găsită"}
                              </h3>
                              <p>
                                {conversatii.length === 0
                                  ? "Deschide un anunț din Târg Local și trimite primul mesaj către un vecin."
                                  : "Încearcă un alt nume de vânzător sau titlu de produs."}
                              </p>
                              {conversatii.length === 0 ? (
                                <Link to="/produse" className="btn">
                                  Explorează anunțurile
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  className={styles.quickChip}
                                  onClick={() => setCautare("")}
                                >
                                  Arată toate conversațiile
                                </button>
                              )}
                            </div>
                          ) : (
                            conversatiiFiltrate.map((conv) => {
                              const ultimul =
                                conv.mesaje?.[conv.mesaje.length - 1] ?? null;
                              const areNecitite = (conv.necitite || 0) > 0;
                              const prefixUltimul =
                                ultimul?.expeditor === "eu"
                                  ? "Tu: "
                                  : ultimul?.autorMesaj
                                    ? `${ultimul.autorMesaj.split(" ")[0]}: `
                                    : "";
                              const chain = conv.barterChain ?? null;
                              const participantiInbox = chain
                                ? extrageParticipantiCurati(chain)
                                : [];
                              const titluInbox =
                                chain && participantiInbox.length >= 3
                                  ? `${participantiInbox[1].nume} și ${participantiInbox[2].nume}`
                                  : conv.vanzator;
                              const nrConfirmati = chain
                                ? participantiInbox.filter(
                                    (p) => p.status === "confirmat"
                                  ).length
                                : 0;

                              return (
                                <button
                                  key={conv.id}
                                  type="button"
                                  className={
                                    areNecitite
                                      ? `${styles.convItem} ${styles.convItemUnread}`
                                      : styles.convItem
                                  }
                                  onClick={() => deschideConversatie(conv)}
                                >
                                  <span
                                    className={`${styles.avatar} ${clasaAvatar(conv.id)}`}
                                    aria-hidden="true"
                                  >
                                    {obtineInitiale(titluInbox)}
                                    <span className={styles.avatarOnline} />
                                  </span>

                                  <span className={styles.convBody}>
                                    <span className={styles.convRowTop}>
                                      <span className={styles.convSellerGroup}>
                                        <span className={styles.convSeller}>
                                          {titluInbox}
                                        </span>
                                        {Boolean(conv.peerUserId) && (
                                          <span className={styles.realChatPill}>
                                            Chat real
                                          </span>
                                        )}
                                      </span>
                                      <span className={styles.convTime}>
                                        {ultimul?.ora || "Acum"}
                                      </span>
                                    </span>

                                    <span className={styles.convProductLine}>
                                      <span className={styles.convProductTitle}>
                                        {conv.produsTitlu}
                                      </span>
                                      {chain ? (
                                        <span
                                          className={
                                            chain.finalizat
                                              ? `${styles.chainInboxPill} ${styles.chainInboxPillDone}`
                                              : styles.chainInboxPill
                                          }
                                        >
                                          {chain.finalizat
                                            ? "Confirmat 3/3 ✓"
                                            : `Schimb în 3 · ${nrConfirmati}/3`}
                                        </span>
                                      ) : (
                                        <span className={styles.convPricePill}>
                                          {conv.produsPret}
                                        </span>
                                      )}
                                    </span>

                                    <span className={styles.convZone}>
                                      <IconMapPin size={12} />
                                      <span>{conv.produsZona}</span>
                                    </span>

                                    <span className={styles.convRowBottom}>
                                      <span
                                        className={
                                          areNecitite
                                            ? `${styles.convPreview} ${styles.convPreviewUnread}`
                                            : styles.convPreview
                                        }
                                      >
                                        {ultimul
                                          ? `${prefixUltimul}${ultimul.text}`
                                          : "Începe conversația..."}
                                      </span>

                                      {areNecitite && (
                                        <span
                                          className={styles.unreadBadge}
                                          aria-label={`${conv.necitite} mesaje necitite`}
                                        >
                                          {conv.necitite}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`chat-${convActiva.id}`}
                        className={styles.screenView}
                        initial={prefersReduced ? false : { x: 42, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { x: 42, opacity: 0 }}
                        transition={{ duration: 0.28, ease: EASE_EXPO }}
                      >
                        {/* Chat Header */}
                        <div className={styles.chatHeader}>
                          <button
                            type="button"
                            className={styles.backBtn}
                            onClick={inapoiLaInbox}
                          >
                            <IconArrowLeft size={14} />
                            <span>Înapoi</span>
                          </button>

                          <span
                            className={`${styles.avatar} ${styles.avatarSmall} ${clasaAvatar(convActiva.id)}`}
                            aria-hidden="true"
                          >
                            {obtineInitiale(titluChatActiv)}
                            <span className={styles.avatarOnline} />
                          </span>

                          <div className={styles.chatPersonInfo}>
                            <div className={styles.chatSellerRow}>
                              <span className={styles.chatSellerName}>
                                {titluChatActiv}
                              </span>
                              {esteChatReal && (
                                <span className={styles.realChatBadge}>
                                  Chat real
                                </span>
                              )}
                            </div>
                            <span className={styles.chatOnlineStatus}>
                              <span className={styles.chatOnlineDot} aria-hidden="true" />
                              <span>
                                {esteScrie
                                  ? typingAuthor
                                    ? `${typingAuthor} scrie...`
                                    : "scrie..."
                                  : esteChatReal
                                    ? "Mesagerie directă în timp real"
                                    : convActiva.barterChain
                                      ? "Schimb în 3 persoane"
                                      : "Activ în comunitate"}
                              </span>
                            </span>
                          </div>

                          <button
                            type="button"
                            className={
                              midpointDeschis
                                ? `${styles.midpointToggleBtn} ${styles.midpointToggleBtnActive}`
                                : styles.midpointToggleBtn
                            }
                            onClick={() => setMidpointDeschis((prev) => !prev)}
                            aria-expanded={midpointDeschis}
                            title="Calculează un punct de întâlnire la jumătatea drumului"
                          >
                            <IconMapPin size={13} />
                            <span>Întâlnire</span>
                          </button>
                        </div>

                        {midpointDeschis && (
                          <div
                            className={styles.midpointPanel}
                            data-lenis-prevent
                          >
                            <SafeMidpointMap
                              zonaAnunt={convActiva.produsZona}
                              zonaInitialaUtilizator={profil?.oras || ""}
                              compact
                              onSelectMidpoint={(pt) => {
                                trimiteMesajCurent(
                                  `Propun punct de întâlnire la jumătatea drumului: ${pt.label} (~${pt.distantaKm} km între noi).`
                                );
                                setMidpointDeschis(false);
                              }}
                            />
                          </div>
                        )}

                        {/* Linked Product Quick Strip sau Bandă Aerisită Schimb în 3 */}
                        {convActiva.barterChain ? (
                          <div
                            className={
                              convActiva.barterChain.finalizat
                                ? `${styles.barterStrip} ${styles.barterStripDone}`
                                : styles.barterStrip
                            }
                          >
                            <div className={styles.barterStripTop}>
                              <span
                                className={
                                  convActiva.barterChain.finalizat
                                    ? `${styles.barterStripTitle} ${styles.barterStripTitleDone}`
                                    : styles.barterStripTitle
                                }
                              >
                                <IconRecycle size={13} />
                                <span>
                                  {convActiva.barterChain.finalizat
                                    ? "Toți 3 au confirmat ✓"
                                    : "Schimb în 3 persoane"}
                                </span>
                              </span>

                              <button
                                type="button"
                                className={
                                  contraDeschis
                                    ? `${styles.counterToggleBtn} ${styles.counterToggleBtnActive}`
                                    : styles.counterToggleBtn
                                }
                                onClick={() => setContraDeschis((prev) => !prev)}
                                aria-expanded={contraDeschis}
                              >
                                {contraDeschis ? "Închide" : "Schimbă oferta"}
                              </button>
                            </div>

                            <div className={styles.barterPeopleRow}>
                              {participantiActivi.map((p, idx) => {
                                const esteOk = p.status === "confirmat";
                                const esteContra = p.status === "contraoferta";
                                const chipClass = esteOk
                                  ? `${styles.personChip} ${styles.personChipOk}`
                                  : esteContra
                                    ? `${styles.personChip} ${styles.personChipCounter}`
                                    : `${styles.personChip} ${styles.personChipWait}`;
                                const statusText =
                                  STATUS_SCHIMB_LABEL[p.status] || "În așteptare";
                                const tooltip =
                                  idx === 0
                                    ? `${p.nume} (${statusText}): predai „${p.titlu}” → primești „${participantiActivi[2]?.titlu || ""}”`
                                    : idx === 1
                                      ? `${p.nume} (${statusText}): predă „${p.titlu}” → primește „${participantiActivi[0]?.titlu || ""}”`
                                      : `${p.nume} (${statusText}): îți predă „${p.titlu}” → primește „${participantiActivi[1]?.titlu || ""}”`;
                                return (
                                  <span
                                    key={p.rol}
                                    className={chipClass}
                                    title={tooltip}
                                  >
                                    <span
                                      className={styles.personChipIcon}
                                      aria-hidden="true"
                                    >
                                      {esteOk ? (
                                        <IconCheck size={11} />
                                      ) : esteContra ? (
                                        <IconRecycle size={11} />
                                      ) : (
                                        <IconClock size={11} />
                                      )}
                                    </span>
                                    <span className={styles.personChipName}>
                                      {p.nume}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>

                            {participantiActivi.length >= 3 && (
                              <p
                                className={styles.barterSummaryLine}
                                title={`Tu dai ${participantiActivi[0].titlu} → Primești ${participantiActivi[2].titlu}`}
                              >
                                <span>Tu dai </span>
                                <strong>{participantiActivi[0].titlu}</strong>
                                <span className={styles.barterSummaryArrow} aria-hidden="true">
                                  {" "}→{" "}
                                </span>
                                <span>Primești </span>
                                <strong>{participantiActivi[2].titlu}</strong>
                              </p>
                            )}

                            {contraDeschis && (
                              <form
                                className={styles.counterForm}
                                onSubmit={handleTrimiteContraOferta}
                              >
                                <select
                                  className={styles.counterSelect}
                                  value={contraRol}
                                  onChange={(e) => setContraRol(e.target.value)}
                                  aria-label="Persoana vizată de ajustarea ofertei"
                                >
                                  {participantiActivi
                                    .filter((p) => p.rol !== "A")
                                    .map((p) => (
                                      <option key={p.rol} value={p.rol}>
                                        {p.nume}
                                      </option>
                                    ))}
                                </select>
                                <input
                                  type="text"
                                  className={styles.counterInput}
                                  value={contraText}
                                  onChange={(e) => setContraText(e.target.value)}
                                  placeholder="Propune alt obiect sau diferență (ex: +50 RON)"
                                  aria-label="Propune alt obiect sau diferență în RON"
                                />
                                <button
                                  type="submit"
                                  className={styles.counterSendBtn}
                                  disabled={!contraText.trim()}
                                >
                                  Trimite
                                </button>
                              </form>
                            )}
                          </div>
                        ) : (
                          <div className={styles.productBanner}>
                            <div className={styles.productBannerMeta}>
                              <span className={styles.productBannerTitle}>
                                {convActiva.produsTitlu}
                              </span>
                              <span className={styles.productBannerSub}>
                                {convActiva.produsPret} • {convActiva.produsZona}
                              </span>
                            </div>
                            {convActiva.produsId !== null &&
                              convActiva.produsId !== undefined && (
                                <Link
                                  to={urlProdus(convActiva.produsId, {
                                    fortaComunitate: true,
                                  })}
                                  className={styles.productQuickLink}
                                >
                                  <span>Vezi produsul</span>
                                  <IconArrowRight size={12} />
                                </Link>
                              )}
                          </div>
                        )}

                        {/* Messages Thread */}
                        <div
                          ref={messagesRef}
                          className={styles.messagesArea}
                          data-lenis-prevent
                          role="log"
                          aria-live="polite"
                          aria-label={`Conversație cu ${titluChatActiv}`}
                        >
                          <span className={styles.threadNotice}>
                            {esteChatReal
                              ? "Chat real între conturi · sincronizat în MariaDB"
                              : convActiva.barterChain
                                ? "Discuție de grup · Schimb în 3 persoane"
                                : "Conversație salvată în Târg Local"}
                          </span>

                          {(convActiva.mesaje || []).map((msg) => {
                            const esteEu = msg.expeditor === "eu";
                            return (
                              <motion.div
                                key={msg.id}
                                className={
                                  esteEu
                                    ? `${styles.msgRow} ${styles.msgRowMe}`
                                    : `${styles.msgRow} ${styles.msgRowSeller}`
                                }
                                initial={
                                  prefersReduced
                                    ? false
                                    : { opacity: 0, y: 10, scale: 0.96 }
                                }
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={SPRING_SNAPPY}
                              >
                                {!esteEu && msg.autorMesaj && (
                                  <span className={styles.msgAuthor}>
                                    {msg.autorMesaj}
                                  </span>
                                )}
                                <div
                                  className={
                                    esteEu
                                      ? `${styles.bubble} ${styles.bubbleMe}`
                                      : `${styles.bubble} ${styles.bubbleSeller}`
                                  }
                                >
                                  {msg.text}
                                </div>
                                <span className={styles.msgMeta}>
                                  <span>{msg.ora}</span>
                                  {esteEu && (
                                    <span className={styles.msgCheck} aria-label="Trimis">
                                      <IconCheck size={12} />
                                    </span>
                                  )}
                                </span>
                              </motion.div>
                            );
                          })}

                          <AnimatePresence>
                            {esteScrie && (
                              <motion.div
                                key="typing-indicator"
                                className={`${styles.msgRow} ${styles.msgRowSeller}`}
                                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 4 }}
                                transition={{ duration: 0.2 }}
                              >
                                <div className={styles.typingBubble}>
                                  <span className={styles.typingDots} aria-hidden="true">
                                    <span className={styles.typingDot} />
                                    <span className={styles.typingDot} />
                                    <span className={styles.typingDot} />
                                  </span>
                                  <span>
                                    {convActiva.barterChain && typingAuthor
                                      ? `${typingAuthor} scrie...`
                                      : "scrie..."}
                                  </span>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Quick 1-click replies */}
                        <div className={styles.quickBar} aria-label="Sugestii rapide">
                          {(convActiva.barterChain
                            ? SUGESTII_SCHIMB_3
                            : SUGESTII_RAPIDE
                          ).map((sugestie) => (
                            <button
                              key={sugestie}
                              type="button"
                              className={styles.quickChip}
                              onClick={() => trimiteMesajCurent(sugestie)}
                            >
                              {sugestie}
                            </button>
                          ))}
                        </div>

                        {/* Real message composer */}
                        <form
                          className={styles.composerForm}
                          onSubmit={handleFormSubmit}
                        >
                          <input
                            ref={inputRef}
                            type="text"
                            value={mesajInput}
                            onChange={(e) => setMesajInput(e.target.value)}
                            className={styles.composerInput}
                            placeholder="Scrie un mesaj..."
                            aria-label="Scrie un mesaj"
                          />
                          <button
                            type="submit"
                            className={styles.sendBtn}
                            disabled={!mesajInput.trim()}
                            aria-label="Trimite mesajul"
                          >
                            <span className={styles.sendBtnText}>Trimite</span>
                            <IconArrowRight size={14} />
                          </button>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Brief translucent unlock sheen during the 1.35s 3D phone reveal (click skips) */}
                  <AnimatePresence>
                    {!phoneRevealDone && (
                      <motion.button
                        type="button"
                        key="unlock-veil"
                        className={styles.phoneUnlockBanner}
                        onClick={() => setPhoneReady(true)}
                        initial={{ opacity: 0.92 }}
                        animate={{ opacity: 0.92 }}
                        exit={{ opacity: 0, scale: 1.04 }}
                        transition={{ duration: 0.36, ease: EASE_EXPO }}
                        aria-label="Deschide imediat telefonul cu conversații"
                      >
                        <span className={styles.unlockPulse}>
                          <IconMessage size={24} />
                        </span>
                        <span className={styles.unlockTitle}>
                          Se deschide telefonul Târg Local...
                        </span>
                        <span className={styles.unlockSub}>
                          Apasă aici dacă vrei să intri instant
                        </span>
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                {/* Bottom Phone Home Indicator */}
                <div className={styles.homeIndicatorWrap} aria-hidden="true">
                  <span className={styles.homeIndicator} />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
