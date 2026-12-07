import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  EASE_EXPO,
  ETICHETE_LABEL,
  calculeazaImpactEco,
  estimeazaSpecificatii3D,
} from "../constants.js";
import { createProductMesh3D } from "../three/productModels.js";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCart,
  IconCheck,
  IconClock,
  IconClose,
  IconEdit,
  IconEye,
  IconHeart,
  IconLeaf,
  IconPackage,
} from "./Icons.jsx";
import styles from "./AccountShowcase3D.module.css";

const SLOTS_PER_PAGE = 4;

// 4 nișe spațioase (2×2): Sus-stânga, Sus-dreapta, Jos-stânga, Jos-dreapta
const NICHE_SLOTS = [
  { x: -1.18, y: 1.82, shelfTopY: 1.81, ledY: 3.19, plaqueY: 1.75 },
  { x: 1.18, y: 1.82, shelfTopY: 1.81, ledY: 3.19, plaqueY: 1.75 },
  { x: -1.18, y: 0.32, shelfTopY: 0.31, ledY: 1.69, plaqueY: 0.25 },
  { x: 1.18, y: 0.32, shelfTopY: 0.31, ledY: 1.69, plaqueY: 0.25 },
];

const TEXTURE_KEYS = ["map", "bumpMap", "roughnessMap", "emissiveMap"];

function detectWebGLSupport() {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

function getCurrentTheme() {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

function getBadgeClass(eticheta) {
  if (eticheta === "Donatie") return "badge badge-donatie";
  if (eticheta === "Schimb") return "badge badge-schimb";
  return "badge badge-vanzare";
}

function disposeSubtreeSafe(root, protectedMats = null) {
  if (!root) return;
  const geometries = new Set();
  const materials = new Set();

  root.traverse((node) => {
    node.userData = node.userData || {};
    node.userData.disposed = true;
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) {
      const list = Array.isArray(node.material)
        ? node.material
        : [node.material];
      for (const mat of list) {
        if (!protectedMats || !protectedMats.has(mat)) {
          materials.add(mat);
        }
      }
    }
  });

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => {
    for (const key of TEXTURE_KEYS) {
      const tex = mat[key];
      if (tex && !tex.userData?.shared) {
        tex.dispose();
      }
    }
    mat.dispose();
  });
}

// Textură procedurală lemn de nuc + bump + roughness map (pentru cele 3 polițe ale vitrinei)
function createWalnutTextures() {
  const w = 512;
  const h = 256;

  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const ctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  if (ctx && bctx && rctx) {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#5e3e27");
    grad.addColorStop(0.45, "#6b472d");
    grad.addColorStop(1, "#583923");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, w, h);

    // Bază satinată uleiată (~0.45) cu variație fină de luciu pe fibră
    rctx.fillStyle = "#767676";
    rctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 74; i++) {
      const y = (i / 74) * h;
      const wave = Math.sin(i * 0.45) * 7;
      ctx.strokeStyle =
        i % 4 === 0
          ? "rgba(28, 16, 9, 0.36)"
          : i % 3 === 0
            ? "rgba(138, 96, 62, 0.2)"
            : "rgba(44, 26, 15, 0.26)";
      ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.15;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.32, y + wave, w * 0.68, y - wave * 0.8, w, y);
      ctx.stroke();

      bctx.strokeStyle = i % 2 === 0 ? "#9c9c9c" : "#626262";
      bctx.lineWidth = 1.4;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.bezierCurveTo(
        w * 0.32,
        y + wave * 0.7,
        w * 0.68,
        y - wave * 0.7,
        w,
        y
      );
      bctx.stroke();

      // Porii închiși sunt mai mați (~0.68), fibrele dense mai satinate (~0.38)
      rctx.strokeStyle =
        i % 4 === 0 ? "#b0b0b0" : i % 3 === 0 ? "#626262" : "#8e8e8e";
      rctx.lineWidth = i % 5 === 0 ? 2.2 : 1.25;
      rctx.beginPath();
      rctx.moveTo(0, y);
      rctx.bezierCurveTo(w * 0.32, y + wave, w * 0.68, y - wave * 0.8, w, y);
      rctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 1);

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(2, 1);

  return { map, bump, roughness };
}

// Textură procedurală travertin mat cald + bump + roughness map (panou spate showroom)
function createTravertineTextures() {
  const w = 512;
  const h = 512;

  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const ctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  if (ctx && bctx && rctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#ece7dd");
    grad.addColorStop(0.5, "#e5dfd4");
    grad.addColorStop(1, "#dfd8cb");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    bctx.fillStyle = "#828282";
    bctx.fillRect(0, 0, w, h);

    // Piatră șlefuită mat (~0.83) cu vene ușor mai netede și pori mați
    rctx.fillStyle = "#d4d4d4";
    rctx.fillRect(0, 0, w, h);

    // Vene orizontale subtile de travertin
    for (let i = 0; i < 68; i++) {
      const y = (i * 19.7) % h;
      const bandH = 2 + (i % 5);
      ctx.fillStyle =
        i % 3 === 0
          ? "rgba(182, 171, 154, 0.24)"
          : "rgba(255, 252, 246, 0.28)";
      ctx.fillRect(0, y, w, bandH);

      bctx.fillStyle = i % 2 === 0 ? "#8e8e8e" : "#747474";
      bctx.fillRect(0, y, w, bandH);

      rctx.fillStyle = i % 3 === 0 ? "#e2e2e2" : "#c4c4c4";
      rctx.fillRect(0, y, w, bandH);
    }

    // Porozitate minerală fină
    for (let i = 0; i < 900; i++) {
      const x = (i * 137) % w;
      const y = (i * 251) % h;
      const pw = 2 + (i % 9);
      const ph = 1 + (i % 2);
      ctx.fillStyle =
        i % 4 === 0
          ? "rgba(146, 134, 118, 0.16)"
          : "rgba(255, 255, 255, 0.18)";
      ctx.fillRect(x, y, pw, ph);

      bctx.fillStyle = i % 4 === 0 ? "#666666" : "#909090";
      bctx.fillRect(x, y, pw, ph);

      rctx.fillStyle = i % 4 === 0 ? "#f2f2f2" : "#cccccc";
      rctx.fillRect(x, y, pw, ph);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 1);
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1.5, 1);

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(1.5, 1);

  return { map, bump, roughness };
}

// Hartă procedurală roughness pentru bronz/metal periat satinat (NoColorSpace)
function createBrushedMetalRoughnessTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#c4c4c4";
    ctx.fillRect(0, 0, size, size);

    // Striații fine verticale de metal periat
    for (let x = 0; x < size; x++) {
      const n =
        Math.sin(x * 0.71) * 14 +
        Math.cos(x * 1.93 + 0.5) * 9 +
        ((x * 37) % 15) -
        7;
      const v = Math.max(158, Math.min(232, Math.round(194 + n)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, 0, 1, size);
    }

    // Micro-variații discrete de patină pe înălțime
    for (let i = 0; i < 180; i++) {
      const px = (i * 53) % size;
      const py = (i * 97) % size;
      const pw = 1 + (i % 2);
      const ph = 12 + (i % 34);
      const shade = i % 2 === 0 ? 174 : 218;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.28)`;
      ctx.fillRect(px, py, pw, ph);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// Textură procedurală soft vertical-radială caldă pentru grazing LED light-wash
function createLedWashTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // 1. Falloff vertical cald de sub bagheta LED spre baza nișei
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.0, "rgba(255, 232, 188, 1.0)");
    vGrad.addColorStop(0.14, "rgba(255, 223, 170, 0.72)");
    vGrad.addColorStop(0.42, "rgba(255, 214, 152, 0.28)");
    vGrad.addColorStop(0.74, "rgba(255, 206, 140, 0.06)");
    vGrad.addColorStop(1.0, "rgba(255, 200, 132, 0.0)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Mască radial-eliptică moale pe orizontală (fără margini tăiate brusc)
    ctx.globalCompositeOperation = "destination-in";
    const hGrad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.08,
      w * 0.06,
      w * 0.5,
      h * 0.26,
      w * 0.56
    );
    hGrad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    hGrad.addColorStop(0.55, "rgba(255, 255, 255, 0.85)");
    hGrad.addColorStop(0.84, "rgba(255, 255, 255, 0.25)");
    hGrad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Textură radială moale AO de contact sub fiecare obiect pe plinthPad
function createContactAOTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, size * 0.04, cx, cx, cx);
    grad.addColorStop(0.0, "rgba(15, 12, 9, 0.82)");
    grad.addColorStop(0.38, "rgba(18, 14, 11, 0.52)");
    grad.addColorStop(0.72, "rgba(20, 16, 12, 0.14)");
    grad.addColorStop(1.0, "rgba(20, 16, 12, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Textură AO rectangulară moale sub soclul vitrinei (basePlinth)
function createBaseAOTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.0, h / w);
    const grad = ctx.createRadialGradient(0, 0, w * 0.16, 0, 0, w * 0.5);
    grad.addColorStop(0.0, "rgba(12, 9, 7, 0.88)");
    grad.addColorStop(0.52, "rgba(14, 11, 8, 0.52)");
    grad.addColorStop(0.8, "rgba(16, 12, 9, 0.14)");
    grad.addColorStop(1.0, "rgba(16, 12, 9, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(-w * 0.5, -w * 0.5, w, w);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Plăcuță minimalistă din bronz/espresso (320×96) pe cantul poliței
function createPlaqueTexture(produs) {
  const w = 320;
  const h = 96;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Fundal espresso profund
    ctx.fillStyle = "#181615";
    ctx.fillRect(0, 0, w, h);

    // Ramă fină bronz mat
    ctx.strokeStyle = produs?.gata
      ? "rgba(163, 155, 145, 0.45)"
      : "rgba(212, 174, 106, 0.58)";
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // Linia de accent fină sus
    ctx.fillStyle = produs?.gata ? "#7d756b" : "#b89050";
    ctx.fillRect(14, 14, 24, 3);

    // Titlu scurt
    const rawTitle = String(produs?.titlu ?? "Obiect de galerie").trim();
    const shortTitle =
      rawTitle.length > 22 ? `${rawTitle.slice(0, 21)}…` : rawTitle;
    ctx.fillStyle = produs?.gata ? "#cbc4ba" : "#f4f1ec";
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(shortTitle, 16, 40);

    // Preț
    const pretText = String(produs?.pret ?? "Disponibil").slice(0, 18);
    ctx.fillStyle = produs?.gata ? "#a39b91" : "#d4ae6a";
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(pretText, 16, 70);

    // Indicator subtil dacă produsul este finalizat (`gata === true`)
    if (produs?.gata) {
      const badgeW = 88;
      const badgeH = 22;
      const bx = w - badgeW - 14;
      const by = 59;
      ctx.fillStyle = "rgba(163, 155, 145, 0.16)";
      ctx.fillRect(bx, by, badgeW, badgeH);
      ctx.strokeStyle = "rgba(163, 155, 145, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, badgeW, badgeH);

      ctx.fillStyle = "#d9d2c7";
      ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("FINALIZAT", bx + badgeW / 2, by + badgeH / 2 + 0.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export default function AccountShowcase3D({
  items = [],
  collectionLabel = "Vitrina mea",
  fallbackNotice = "",
  activeMode = "anunturi",
  availableModes = [],
  onSelectMode,
  focusedId = null,
  onFocusChange,
  favorite = [],
  onOpenProdus,
  onAdaugaInCos,
  onToggleFavorite,
  onToggleGata,
  onEditProdus,
  onAnuleazaRezervare,
}) {
  const prefersReduced = useReducedMotion();
  const [webglReady] = useState(() => detectWebGLSupport());
  const [manualPage, setManualPage] = useState(0);
  const [hoveredId, setHoveredId] = useState(null);

  const stageRef = useRef(null);
  const canvasHostRef = useRef(null);
  const sceneCtxRef = useRef(null);

  const onFocusChangeRef = useRef(onFocusChange);
  const prefersReducedRef = useRef(prefersReduced);
  const focusedSlotIdxRef = useRef(-1);

  useEffect(() => {
    onFocusChangeRef.current = onFocusChange;
  }, [onFocusChange]);

  useEffect(() => {
    prefersReducedRef.current = Boolean(prefersReduced);
  }, [prefersReduced]);

  const hasItems = items.length > 0;
  const totalPages = Math.max(1, Math.ceil(items.length / SLOTS_PER_PAGE));

  // Dacă `focusedId` este pe altă pagină, sărim automat la pagina lui (stare derivată curată!)
  const focusedGlobalIdx = useMemo(() => {
    if (focusedId === null || focusedId === undefined) return -1;
    return items.findIndex((p) => String(p.id) === String(focusedId));
  }, [items, focusedId]);

  const activePage =
    focusedGlobalIdx >= 0
      ? Math.floor(focusedGlobalIdx / SLOTS_PER_PAGE)
      : Math.min(manualPage, totalPages - 1);

  const activePageRef = useRef(activePage);
  useEffect(() => {
    activePageRef.current = activePage;
  }, [activePage]);

  const handleExitFocus = useCallback(() => {
    setManualPage(activePageRef.current);
    onFocusChangeRef.current?.(null);
  }, []);

  const pageItems = useMemo(() => {
    const start = activePage * SLOTS_PER_PAGE;
    return items.slice(start, start + SLOTS_PER_PAGE);
  }, [items, activePage]);

  const focusedSlotIdx = useMemo(() => {
    if (focusedId === null || focusedId === undefined) return -1;
    return pageItems.findIndex((p) => String(p.id) === String(focusedId));
  }, [pageItems, focusedId]);

  const focusedProd =
    focusedSlotIdx >= 0 ? pageItems[focusedSlotIdx] ?? null : null;

  const hoveredProd = useMemo(() => {
    if (focusedProd || hoveredId === null) return null;
    return pageItems.find((p) => String(p.id) === String(hoveredId)) ?? null;
  }, [focusedProd, hoveredId, pageItems]);

  const isFocusedFavorite = useMemo(() => {
    if (!focusedProd) return false;
    return favorite.some((fid) => String(fid) === String(focusedProd.id));
  }, [favorite, focusedProd]);

  const focusedSpecs = useMemo(
    () => (focusedProd ? estimeazaSpecificatii3D(focusedProd) : null),
    [focusedProd]
  );

  const focusedEco = useMemo(
    () => (focusedProd ? calculeazaImpactEco(focusedProd) : null),
    [focusedProd]
  );

  // Sincronizează `focusedSlotIdx` în contextul 3D (fără a recrea WebGL)
  useEffect(() => {
    focusedSlotIdxRef.current = focusedSlotIdx;
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const prevIdx = ctx.focusedSlotIdx;
    ctx.focusedSlotIdx = focusedSlotIdx;

    if (focusedSlotIdx >= 0 && focusedSlotIdx !== prevIdx) {
      const entry = ctx.slotEntries[focusedSlotIdx];
      const startY = entry ? entry.baseRotY : 0;
      ctx.focusRotY = startY;
      ctx.focusTargetRotY = startY;
      ctx.focusRotX = 0;
      ctx.focusTargetRotX = 0;
      ctx.userDraggedFocused = false;
    }
  }, [focusedSlotIdx]);

  // Tasta Escape revine din modul Zoom la overview (păstrând pagina activă)
  useEffect(() => {
    if (!focusedProd) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        handleExitFocus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusedProd, handleExitFocus]);

  const handleSelectMode = useCallback(
    (modeId) => {
      setManualPage(0);
      setHoveredId(null);
      onFocusChange?.(null);
      onSelectMode?.(modeId);
    },
    [onFocusChange, onSelectMode]
  );

  const handlePageChange = useCallback(
    (nextPage) => {
      const clamped = Math.max(0, Math.min(totalPages - 1, nextPage));
      setManualPage(clamped);
      setHoveredId(null);
      if (focusedProd) {
        onFocusChange?.(null);
      }
    },
    [totalPages, focusedProd, onFocusChange]
  );

  // ===========================================================================
  // EFFECT 1: Un singur WebGLRenderer, Scenă, Vitrină Showroom, Lumini & Buclă 60fps
  // ===========================================================================
  useEffect(() => {
    if (!webglReady || !hasItems) return;
    const container = canvasHostRef.current;
    const stageEl = stageRef.current;
    if (!container || !stageEl) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Mediu PBR subtil RoomEnvironment pentru reflexii realiste pe metal/lemn
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.52;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 45);
    camera.position.set(0, 1.78, 5.25);

    // Iluminare de galerie calmă și echilibrată
    const hemiLight = new THREE.HemisphereLight(0xfffdf8, 0x5c554c, 0.98);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.72);
    keyLight.position.set(3.8, 6.4, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -3.6;
    keyLight.shadow.camera.right = 3.6;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.024;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xeae0d0, 0.42);
    rimLight.position.set(-4.2, 3.6, -3.5);
    scene.add(rimLight);

    // Un singur PointLight dinamic (fără shadow) care glisează lin spre nișa hovered/zoomed
    const focusSpotLight = new THREE.PointLight(0xffebd0, 1.4, 5.2, 1.5);
    focusSpotLight.position.set(0, 2.2, 1.3);
    scene.add(focusSpotLight);

    // Lumină caldă discretă de umplere interioară (fără umbre, rază scurtă) pentru obiectele din nișe
    const interiorFillLight = new THREE.PointLight(0xffe5c0, 0.72, 4.4, 1.65);
    interiorFillLight.position.set(0, 1.75, 0.42);
    scene.add(interiorFillLight);

    // Texturi procedurale ale vitrinei (curățate explicit la unmount)
    const walnutTex = createWalnutTextures();
    const travertineTex = createTravertineTextures();
    const brushedMetalRoughness = createBrushedMetalRoughnessTexture();
    const ledWashTex = createLedWashTexture();
    const contactAoTex = createContactAOTexture();
    const baseAoTex = createBaseAOTexture();

    const cabinetMats = {
      walnut: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: walnutTex.map,
        bumpMap: walnutTex.bump,
        bumpScale: 0.015,
        roughnessMap: walnutTex.roughness,
        roughness: 0.94,
        metalness: 0.04,
        clearcoat: 0.24,
        clearcoatRoughness: 0.36,
        transmission: 0,
      }),
      travertine: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: travertineTex.map,
        bumpMap: travertineTex.bump,
        bumpScale: 0.014,
        roughnessMap: travertineTex.roughness,
        roughness: 0.98,
        metalness: 0.02,
      }),
      bronze: new THREE.MeshStandardMaterial({
        color: 0x3a3027,
        roughnessMap: brushedMetalRoughness,
        roughness: 0.54,
        metalness: 0.78,
      }),
      bronzeTrim: new THREE.MeshStandardMaterial({
        color: 0x8f7148,
        roughnessMap: brushedMetalRoughness,
        roughness: 0.44,
        metalness: 0.84,
      }),
      plinthPad: new THREE.MeshStandardMaterial({
        color: 0x24201d,
        roughness: 0.78,
        metalness: 0.08,
      }),
      reveal: new THREE.MeshStandardMaterial({
        color: 0x2a241f,
        roughness: 0.92,
        metalness: 0.05,
      }),
      glassSide: new THREE.MeshPhysicalMaterial({
        color: 0xebf1f3,
        transmission: 0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        roughness: 0.06,
        metalness: 0.05,
        envMapIntensity: 1.85,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
      baseAo: new THREE.MeshBasicMaterial({
        map: baseAoTex,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
      floor: new THREE.ShadowMaterial({
        opacity: 0.16,
      }),
    };

    const cabinetGroup = new THREE.Group();
    scene.add(cabinetGroup);

    // Podea discretă receptoare de umbre sub vitrină
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      cabinetMats.floor
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, 0.2);
    floorMesh.receiveShadow = true;
    cabinetGroup.add(floorMesh);

    // Umbră AO moale de contact sub soclul vitrinei (`basePlinth`)
    const baseAoMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.32, 1.56),
      cabinetMats.baseAo
    );
    baseAoMesh.rotation.x = -Math.PI / 2;
    baseAoMesh.position.set(0, 0.002, -0.02);
    cabinetGroup.add(baseAoMesh);

    // 1. Panou spate travertin mat (z = -0.52, față la z = -0.49)
    const backPanel = new THREE.Mesh(
      new THREE.BoxGeometry(4.74, 3.06, 0.06),
      cabinetMats.travertine
    );
    backPanel.position.set(0, 1.75, -0.52);
    backPanel.receiveShadow = true;
    cabinetGroup.add(backPanel);

    // Rosturi subtile de tâmplărie (`shadow reveal`) pe panoul din spate (z = -0.489, fără Z-fighting)
    for (const rx of [-1.18, 1.18]) {
      const vReveal = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 2.98, 0.002),
        cabinetMats.reveal
      );
      vReveal.position.set(rx, 1.75, -0.4885);
      cabinetGroup.add(vReveal);
    }
    for (const ry of [0.99, 2.49]) {
      const hReveal = new THREE.Mesh(
        new THREE.BoxGeometry(4.64, 0.006, 0.002),
        cabinetMats.reveal
      );
      hReveal.position.set(0, ry, -0.4885);
      cabinetGroup.add(hReveal);
    }

    // Ramă fină perimetrală din spate pentru adâncime arhitecturală
    const backTrim = new THREE.Mesh(
      new THREE.BoxGeometry(4.82, 3.16, 0.03),
      cabinetMats.bronze
    );
    backTrim.position.set(0, 1.75, -0.56);
    cabinetGroup.add(backTrim);

    // 2. Cele 3 polițe orizontale din lemn de nuc (4.8 × 0.09 × 1.04)
    const shelfYs = [0.25, 1.75, 3.25];
    for (const sy of shelfYs) {
      const shelf = new THREE.Mesh(
        new RoundedBoxGeometry(4.8, 0.09, 1.04, 3, 0.014),
        cabinetMats.walnut
      );
      shelf.position.set(0, sy, 0);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      cabinetGroup.add(shelf);
    }

    // Soclu retras elegant sub polița de bază (y = 0 → 0.205)
    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(4.44, 0.205, 0.88),
      cabinetMats.bronze
    );
    basePlinth.position.set(0, 0.1025, -0.02);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    cabinetGroup.add(basePlinth);

    // 3. Cei 3 montanți verticali din bronz mat / fier închis (central retras la d=0.98 → zero Z-fighting cu polițele)
    const uprightConfigs = [
      { x: -2.35, w: 0.068, h: 3.32, y: 1.66, d: 1.08 },
      { x: 0.0, w: 0.056, h: 3.02, y: 1.75, d: 0.98 },
      { x: 2.35, w: 0.068, h: 3.32, y: 1.66, d: 1.08 },
    ];
    for (const u of uprightConfigs) {
      const post = new THREE.Mesh(
        new RoundedBoxGeometry(u.w, u.h, u.d, 2, 0.01),
        cabinetMats.bronze
      );
      post.position.set(u.x, u.y, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      cabinetGroup.add(post);

      // Baghetă subtilă bronz periat pe muchia frontală a montantului
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(u.w * 0.45, u.h - 0.06, 0.012),
        cabinetMats.bronzeTrim
      );
      strip.position.set(u.x, u.y, u.d * 0.5 + 0.004);
      cabinetGroup.add(strip);
    }

    // 4. 2 panouri laterale din sticlă securizată (clearcoat 1.0, ZERO transmission!) + cant bronz mat frontal
    for (const sx of [-2.35, 2.35]) {
      const glassX = sx + (sx < 0 ? 0.045 : -0.045);
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 2.92, 0.96),
        cabinetMats.glassSide
      );
      glassPane.position.set(glassX, 1.75, 0.0);
      cabinetGroup.add(glassPane);

      // Profil/cant subțire din bronz mat pe marginea verticală frontală a sticlei
      const glassFrontTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 2.92, 0.014),
        cabinetMats.bronzeTrim
      );
      glassFrontTrim.position.set(glassX, 1.75, 0.486);
      cabinetGroup.add(glassFrontTrim);
    }

    // 5. Benzi LED calde + grazing light-wash + pad-uri de prezentare cu inel bronz și AO de contact
    const ledMaterials = [];
    const ledWashMaterials = [];
    const contactAoEntries = [];

    const padRingGeo = new THREE.TorusGeometry(0.482, 0.0055, 8, 48);
    const contactAoGeo = new THREE.PlaneGeometry(1, 1);
    const ledWashGeo = new THREE.PlaneGeometry(2.14, 1.38);

    for (const slot of NICHE_SLOTS) {
      // Canal bronz subțire LED
      const ledHousing = new THREE.Mesh(
        new THREE.BoxGeometry(1.76, 0.018, 0.055),
        cabinetMats.bronze
      );
      ledHousing.position.set(slot.x, slot.ledY + 0.008, 0.22);
      cabinetGroup.add(ledHousing);

      const ledMat = new THREE.MeshStandardMaterial({
        color: 0xfff5e0,
        roughness: 0.25,
        metalness: 0.05,
        emissive: 0xffd79e,
        emissiveIntensity: 0.9,
      });
      ledMaterials.push(ledMat);

      const ledStrip = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.014, 0.036),
        ledMat
      );
      ledStrip.position.set(slot.x, slot.ledY, 0.22);
      cabinetGroup.add(ledStrip);

      // Grazing LED light-wash fin lipit imediat în fața peretelui de travertin (z = -0.486)
      const washMat = new THREE.MeshBasicMaterial({
        map: ledWashTex,
        color: 0xffe4b6,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      ledWashMaterials.push(washMat);

      const washMesh = new THREE.Mesh(ledWashGeo, washMat);
      washMesh.position.set(slot.x, slot.ledY - 0.685, -0.486);
      cabinetGroup.add(washMesh);

      // Pad minimalist de prezentare pe poliță (top exact la shelfTopY: 1.81 / 0.31)
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.48, 0.015, 36),
        cabinetMats.plinthPad
      );
      pad.position.set(slot.x, slot.shelfTopY - 0.0075, 0.02);
      pad.receiveShadow = true;
      cabinetGroup.add(pad);

      // Inel fin de bronz mat la baza fiecărui plinthPad
      const padRing = new THREE.Mesh(padRingGeo, cabinetMats.bronzeTrim);
      padRing.rotation.x = Math.PI / 2;
      padRing.position.set(slot.x, slot.shelfTopY - 0.012, 0.02);
      cabinetGroup.add(padRing);

      // Umbră radială moale AO de contact sub fiecare obiect pe plinthPad
      const aoMat = new THREE.MeshBasicMaterial({
        map: contactAoTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const aoMesh = new THREE.Mesh(contactAoGeo, aoMat);
      aoMesh.rotation.x = -Math.PI / 2;
      aoMesh.position.set(slot.x, slot.shelfTopY + 0.0025, 0.02);
      aoMesh.scale.set(0.62, 0.62, 1);
      cabinetGroup.add(aoMesh);
      contactAoEntries.push({ mesh: aoMesh, mat: aoMat });
    }

    // Container separat strict pentru obiectele 3D + plăcuțe (reconstruit în Effect 2)
    const slotsRoot = new THREE.Group();
    scene.add(slotsRoot);

    const protectedMats = new Set([
      ...Object.values(cabinetMats),
      ...ledMaterials,
      ...ledWashMaterials,
      ...contactAoEntries.map((entry) => entry.mat),
    ]);

    const themeBaseline = {
      hemi: 0.98,
      key: 1.72,
      env: 0.52,
      spotIdle: 1.15,
      spotHover: 3.1,
      spotZoom: 4.4,
      interiorFill: 0.68,
      ledIdle: 0.85,
      ledHover: 1.65,
      ledZoom: 2.05,
      ledDim: 0.24,
      washScale: 0.17,
      aoIdle: 0.52,
    };

    const ctx = {
      scene,
      camera,
      slotsRoot,
      cabinetMats,
      protectedMats,
      ledMaterials,
      ledWashMaterials,
      contactAoEntries,
      slotEntries: [],
      hitTargets: [],
      hoveredSlotIdx: -1,
      focusedSlotIdx: focusedSlotIdxRef.current,
      overviewAngle: 0,
      targetOverviewAngle: 0,
      focusRotY: 0,
      focusTargetRotY: 0,
      focusRotX: 0,
      focusTargetRotX: 0,
      userDraggedFocused: false,
      inView: true,
      isDark: false,
    };
    sceneCtxRef.current = ctx;

    // Adaptare LIVE Light / Dark (Alabaster, Espresso & Bronz Mat / Atelier Noir)
    function applyTheme(theme) {
      const isDark = theme === "dark";
      ctx.isDark = isDark;

      cabinetMats.travertine.color.setHex(isDark ? 0x3b352f : 0xffffff);
      cabinetMats.walnut.color.setHex(isDark ? 0x8f745c : 0xffffff);
      cabinetMats.bronze.color.setHex(isDark ? 0x2a241f : 0x3a3027);
      cabinetMats.bronzeTrim.color.setHex(isDark ? 0xc29b60 : 0x8f7148);
      cabinetMats.plinthPad.color.setHex(isDark ? 0x171412 : 0x24201d);
      cabinetMats.reveal.color.setHex(isDark ? 0x14110f : 0x453d35);
      cabinetMats.glassSide.color.setHex(isDark ? 0xc9d4d8 : 0xebf1f3);
      cabinetMats.baseAo.opacity = isDark ? 0.66 : 0.42;
      cabinetMats.floor.opacity = isDark ? 0.34 : 0.15;

      for (const washMat of ledWashMaterials) {
        washMat.color.setHex(isDark ? 0xffd79b : 0xffe4b6);
      }

      hemiLight.color.setHex(isDark ? 0xfff0dc : 0xfffdf8);
      hemiLight.groundColor.setHex(isDark ? 0x171412 : 0x5c554c);
      rimLight.intensity = isDark ? 0.58 : 0.42;
      renderer.toneMappingExposure = isDark ? 1.12 : 1.03;

      themeBaseline.hemi = isDark ? 0.72 : 1.0;
      themeBaseline.key = isDark ? 1.48 : 1.74;
      themeBaseline.env = isDark ? 0.44 : 0.54;
      themeBaseline.spotIdle = isDark ? 1.55 : 1.05;
      themeBaseline.spotHover = isDark ? 3.9 : 2.85;
      themeBaseline.spotZoom = isDark ? 5.2 : 4.1;
      themeBaseline.interiorFill = isDark ? 1.02 : 0.68;
      themeBaseline.ledIdle = isDark ? 1.25 : 0.85;
      themeBaseline.ledHover = isDark ? 2.15 : 1.6;
      themeBaseline.ledZoom = isDark ? 2.55 : 2.0;
      themeBaseline.ledDim = isDark ? 0.3 : 0.24;
      themeBaseline.washScale = isDark ? 0.19 : 0.16;
      themeBaseline.aoIdle = isDark ? 0.7 : 0.52;
    }

    applyTheme(getCurrentTheme());

    const themeObserver = new MutationObserver(() => {
      applyTheme(getCurrentTheme());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Responsive ResizeObserver
    let overviewCamZ = 5.25;
    let zoomCamZ = 2.08;

    function handleResize() {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      renderer.setSize(w, h, false);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();

      const baseZ = w < 680 ? 6.1 : 5.25;
      const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const minZForWidth = 2.62 / (halfFovTan * Math.max(aspect, 0.72));
      overviewCamZ = Math.min(7.5, Math.max(baseZ, minZForWidth));
      zoomCamZ = w < 520 ? 2.34 : 2.08;
    }

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Pauză randare când vitrina nu e în viewport
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        ctx.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.04 }
    );
    intersectionObserver.observe(stageEl);

    // Raycasting + Drag (Overview înclinare ±0.65 rad | Zoom rotire 360° Y + ±0.55 rad X)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const canvasEl = renderer.domElement;

    let isDragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastX = 0;
    let lastY = 0;
    let totalDragDist = 0;
    let downHitSlotIdx = -1;

    function raycastSlot(clientX, clientY) {
      if (ctx.hitTargets.length === 0) return -1;
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return -1;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(ctx.hitTargets, true);
      if (hits.length === 0) return -1;

      let node = hits[0].object;
      while (node) {
        if (typeof node.userData?.slotIndex === "number") {
          return node.userData.slotIndex;
        }
        node = node.parent;
      }
      return -1;
    }

    function onPointerDown(e) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDragDist = 0;
      downHitSlotIdx = raycastSlot(e.clientX, e.clientY);
      canvasEl.setPointerCapture?.(e.pointerId);
    }

    function onPointerMove(e) {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        totalDragDist = Math.hypot(
          e.clientX - pointerDownX,
          e.clientY - pointerDownY
        );

        if (ctx.focusedSlotIdx >= 0) {
          // Modul Zoom: rotire liberă 360° pe Y și ușor pe X (±0.55 rad)
          ctx.userDraggedFocused = true;
          ctx.focusTargetRotY += dx * 0.011;
          ctx.focusTargetRotX = Math.max(
            -0.55,
            Math.min(0.55, ctx.focusTargetRotX + dy * 0.008)
          );
        } else {
          // Modul Overview: înclinare fină orizontală a camerei (±0.65 rad)
          ctx.targetOverviewAngle = Math.max(
            -0.65,
            Math.min(0.65, ctx.targetOverviewAngle - dx * 0.0038)
          );
        }
        return;
      }

      // Hover detection doar când cursorul este efectiv peste canvas
      if (e.target !== canvasEl) {
        onPointerLeave();
        return;
      }
      const hitIdx = raycastSlot(e.clientX, e.clientY);
      if (hitIdx !== ctx.hoveredSlotIdx) {
        ctx.hoveredSlotIdx = hitIdx;
        if (ctx.focusedSlotIdx >= 0) {
          canvasEl.style.cursor =
            hitIdx === ctx.focusedSlotIdx ? "grab" : "pointer";
        } else {
          canvasEl.style.cursor = hitIdx >= 0 ? "pointer" : "grab";
          if (hitIdx >= 0 && ctx.slotEntries[hitIdx]) {
            setHoveredId(ctx.slotEntries[hitIdx].produs.id);
          } else {
            setHoveredId(null);
          }
        }
      }
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      isDragging = false;
      canvasEl.releasePointerCapture?.(e.pointerId);

      // Click curat (nu drag)
      if (totalDragDist < 7) {
        const upHit = raycastSlot(e.clientX, e.clientY);
        const chosenIdx = upHit >= 0 ? upHit : downHitSlotIdx;

        if (ctx.focusedSlotIdx >= 0) {
          // În modul Zoom: click în afara obiectului focalizat -> revine la overview pe pagina curentă
          if (chosenIdx < 0) {
            setManualPage(activePageRef.current);
            onFocusChangeRef.current?.(null);
          } else if (
            chosenIdx !== ctx.focusedSlotIdx &&
            ctx.slotEntries[chosenIdx]
          ) {
            onFocusChangeRef.current?.(ctx.slotEntries[chosenIdx].produs.id);
          }
        } else if (chosenIdx >= 0 && ctx.slotEntries[chosenIdx]) {
          // În modul Overview: click pe un obiect -> zoom pe el
          setHoveredId(null);
          onFocusChangeRef.current?.(ctx.slotEntries[chosenIdx].produs.id);
        }
      }

      downHitSlotIdx = -1;
    }

    function onPointerLeave() {
      if (ctx.hoveredSlotIdx !== -1) {
        ctx.hoveredSlotIdx = -1;
        canvasEl.style.cursor = "grab";
        setHoveredId(null);
      }
    }

    canvasEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    canvasEl.addEventListener("pointerleave", onPointerLeave);

    // Vectori reutilizabili (zero alocări pe frame)
    const desiredCamPos = new THREE.Vector3(0, 1.78, overviewCamZ);
    const desiredLookAt = new THREE.Vector3(0, 1.72, 0);
    const currentLookAt = new THREE.Vector3(0, 1.72, 0);
    const desiredSpotPos = new THREE.Vector3(0, 2.2, 1.3);

    let rafId = 0;
    let lastTime = performance.now();

    function animate(now) {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;

      if (document.hidden || !ctx.inView) return;

      const reduced = prefersReducedRef.current;
      const camAlpha = reduced ? 1 : 1 - Math.exp(-7.5 * dt);
      const itemAlpha = reduced ? 1 : 1 - Math.exp(-10.0 * dt);
      const lightAlpha = reduced ? 1 : 1 - Math.exp(-6.5 * dt);

      const zoomedEntry =
        ctx.focusedSlotIdx >= 0 ? ctx.slotEntries[ctx.focusedSlotIdx] : null;
      const isZoomed = Boolean(zoomedEntry);

      // 1. Calcul poziție & țintă cameră (în Zoom coborâm ușor lookAt ca obiectul să stea complet deasupra panoului jos)
      if (isZoomed) {
        const slot = NICHE_SLOTS[ctx.focusedSlotIdx];
        desiredCamPos.set(slot.x, slot.y + 0.48, zoomCamZ);
        desiredLookAt.set(slot.x, slot.y + 0.3, 0.05);
      } else {
        ctx.overviewAngle +=
          (ctx.targetOverviewAngle - ctx.overviewAngle) * camAlpha;
        const sinA = Math.sin(ctx.overviewAngle);
        const cosA = Math.cos(ctx.overviewAngle);
        desiredCamPos.set(sinA * overviewCamZ, 1.78, cosA * overviewCamZ);
        desiredLookAt.set(0, 1.72, 0);
      }

      camera.position.lerp(desiredCamPos, camAlpha);
      currentLookAt.lerp(desiredLookAt, camAlpha);
      camera.lookAt(currentLookAt);

      // 2. Efect spotlight de muzeu (reducere ambientală ~35% în Zoom + spot cald pe nișă)
      const ambientFactor = isZoomed ? 0.65 : 1.0;
      hemiLight.intensity +=
        (themeBaseline.hemi * ambientFactor - hemiLight.intensity) * lightAlpha;
      keyLight.intensity +=
        (themeBaseline.key * ambientFactor - keyLight.intensity) * lightAlpha;
      scene.environmentIntensity +=
        (themeBaseline.env * ambientFactor - scene.environmentIntensity) *
        lightAlpha;
      interiorFillLight.intensity +=
        (themeBaseline.interiorFill * (isZoomed ? 0.55 : 1.0) -
          interiorFillLight.intensity) *
        lightAlpha;

      let spotTargetIntensity = themeBaseline.spotIdle;
      if (isZoomed) {
        const slot = NICHE_SLOTS[ctx.focusedSlotIdx];
        desiredSpotPos.set(slot.x, slot.y + 1.06, 1.08);
        spotTargetIntensity = themeBaseline.spotZoom;
      } else if (
        ctx.hoveredSlotIdx >= 0 &&
        ctx.slotEntries[ctx.hoveredSlotIdx]
      ) {
        const slot = NICHE_SLOTS[ctx.hoveredSlotIdx];
        desiredSpotPos.set(slot.x, slot.y + 1.08, 1.02);
        spotTargetIntensity = themeBaseline.spotHover;
      } else {
        desiredSpotPos.set(0, 2.25, 1.55);
      }

      focusSpotLight.position.lerp(desiredSpotPos, lightAlpha);
      focusSpotLight.intensity +=
        (spotTargetIntensity - focusSpotLight.intensity) * lightAlpha;

      // 3. Animare benzi LED & grazing light-wash pe cele 4 nișe
      for (let i = 0; i < NICHE_SLOTS.length; i++) {
        const hasItemInNiche = Boolean(ctx.slotEntries[i]);
        let targetLed = hasItemInNiche
          ? themeBaseline.ledIdle
          : themeBaseline.ledDim;

        if (isZoomed) {
          targetLed =
            i === ctx.focusedSlotIdx
              ? themeBaseline.ledZoom
              : themeBaseline.ledDim;
        } else if (i === ctx.hoveredSlotIdx && hasItemInNiche) {
          targetLed = themeBaseline.ledHover;
        }

        const mat = ledMaterials[i];
        mat.emissiveIntensity +=
          (targetLed - mat.emissiveIntensity) * lightAlpha;

        const washMat = ledWashMaterials[i];
        if (washMat) {
          washMat.opacity = Math.min(
            0.56,
            Math.max(0.03, mat.emissiveIntensity * themeBaseline.washScale)
          );
        }
      }

      // 4. Animare obiecte din nișe (ridicare discretă +0.08 la hover / rotire 360° în Zoom) & AO de contact
      for (let i = 0; i < NICHE_SLOTS.length; i++) {
        const entry = ctx.slotEntries[i];
        const aoEntry = contactAoEntries[i];

        if (!entry) {
          if (aoEntry) {
            aoEntry.mat.opacity += (0 - aoEntry.mat.opacity) * itemAlpha;
          }
          continue;
        }

        const isThisZoomed = i === ctx.focusedSlotIdx;
        const isThisHovered = !isZoomed && i === ctx.hoveredSlotIdx;

        // Ridicare lină pe Y (lift +0.08 la hover sau zoom ca să nu atingă polița la tilt)
        const targetY =
          entry.baseY + (isThisZoomed ? 0.09 : isThisHovered ? 0.08 : 0);
        entry.slotAnchor.position.y +=
          (targetY - entry.slotAnchor.position.y) * itemAlpha;

        if (aoEntry) {
          const liftRatio = Math.max(
            0,
            Math.min(1, (entry.slotAnchor.position.y - entry.baseY) / 0.09)
          );
          const scaleFactor = 1 - liftRatio * 0.22;
          aoEntry.mesh.scale.set(
            entry.aoScaleX * scaleFactor,
            entry.aoScaleZ * scaleFactor,
            1
          );
          const targetAoOpacity =
            themeBaseline.aoIdle * (1 - liftRatio * 0.58);
          aoEntry.mat.opacity +=
            (targetAoOpacity - aoEntry.mat.opacity) * itemAlpha;
        }

        if (isThisZoomed) {
          if (!isDragging && !ctx.userDraggedFocused && !reduced) {
            ctx.focusTargetRotY += dt * 0.24;
          }
          ctx.focusRotY += (ctx.focusTargetRotY - ctx.focusRotY) * itemAlpha;
          ctx.focusRotX += (ctx.focusTargetRotX - ctx.focusRotX) * itemAlpha;
          entry.rotatePivot.rotation.y = ctx.focusRotY;
          entry.rotatePivot.rotation.x = ctx.focusRotX;
        } else {
          // Revine elegant la prezentarea de galerie în overview
          const idleTargetY =
            entry.baseRotY + (isThisHovered && !reduced ? 0.24 : 0);
          entry.rotatePivot.rotation.y +=
            (idleTargetY - entry.rotatePivot.rotation.y) * (itemAlpha * 0.7);
          entry.rotatePivot.rotation.x +=
            (0 - entry.rotatePivot.rotation.x) * itemAlpha;
        }
      }

      renderer.render(scene, camera);
    }

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      canvasEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      canvasEl.removeEventListener("pointerleave", onPointerLeave);

      sceneCtxRef.current = null;
      disposeSubtreeSafe(scene);
      envRT.dispose();
      walnutTex.map.dispose();
      walnutTex.bump.dispose();
      walnutTex.roughness.dispose();
      travertineTex.map.dispose();
      travertineTex.bump.dispose();
      travertineTex.roughness.dispose();
      brushedMetalRoughness.dispose();
      ledWashTex.dispose();
      contactAoTex.dispose();
      baseAoTex.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [webglReady, hasItems]);

  // ===========================================================================
  // EFFECT 2: Reconstruire strictă doar a celor max. 4 sloturi/plăcuțe (fără recreare WebGL!)
  // ===========================================================================
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !webglReady || !hasItems) return;

    const { slotsRoot, protectedMats, cabinetMats, contactAoEntries } = ctx;

    // Eliberăm curat sloturile anterioare (păstrăm cabinetMats + texturile shared din productModels.js)
    const oldChildren = [...slotsRoot.children];
    for (const child of oldChildren) {
      slotsRoot.remove(child);
      disposeSubtreeSafe(child, protectedMats);
    }

    const entries = [];
    const hitTargets = [];

    pageItems.slice(0, SLOTS_PER_PAGE).forEach((produs, idx) => {
      const slot = NICHE_SLOTS[idx];
      const slotGroup = new THREE.Group();
      slotsRoot.add(slotGroup);

      // 1. Model 3D real (createProductMesh3D(prod, 1.02)) aliniat exact pe poliță (y = 1.81 / 0.31)
      const productMesh = createProductMesh3D(produs, 1.02);

      // Estompare subtilă pentru produsele marcate `gata` (păstrând texturile shared intacte)
      if (produs?.gata) {
        const mutedTone = new THREE.Color(0x6d665d);
        productMesh.traverse((node) => {
          if (node.isMesh && node.material) {
            const mats = Array.isArray(node.material)
              ? node.material
              : [node.material];
            for (const m of mats) {
              if (m.color && typeof m.color.lerp === "function") {
                m.color.lerp(mutedTone, 0.28);
              }
            }
          }
        });
      }

      const box = new THREE.Box3().setFromObject(productMesh);
      const minY = Number.isFinite(box.min.y) ? box.min.y : -0.5;
      const maxY = Number.isFinite(box.max.y) ? box.max.y : 0.5;
      const objHeight = Math.max(0.24, maxY - minY);
      const spanX = Number.isFinite(box.max.x - box.min.x)
        ? box.max.x - box.min.x
        : 0.6;
      const spanZ = Number.isFinite(box.max.z - box.min.z)
        ? box.max.z - box.min.z
        : 0.6;
      const aoScaleX = Math.max(0.44, Math.min(0.84, spanX * 1.04));
      const aoScaleZ = Math.max(0.44, Math.min(0.84, spanZ * 1.04));

      const slotAnchor = new THREE.Group();
      slotAnchor.position.set(slot.x, slot.shelfTopY, 0.02);
      slotGroup.add(slotAnchor);

      // Pivot centrat vertical pe mijlocul obiectului pentru rotire 360° & tilt natural
      const rotatePivot = new THREE.Group();
      rotatePivot.position.set(0, objHeight * 0.5, 0);
      const baseRotY = idx % 2 === 0 ? 0.24 : -0.24;
      rotatePivot.rotation.y = baseRotY;
      slotAnchor.add(rotatePivot);

      productMesh.position.y += -minY - objHeight * 0.5;
      rotatePivot.add(productMesh);

      if (contactAoEntries[idx]) {
        contactAoEntries[idx].mesh.scale.set(aoScaleX, aoScaleZ, 1);
      }

      // Inel discret de galerie pe poliță dacă produsul este finalizat (`gata`)
      if (produs?.gata) {
        const gataRingMat = new THREE.MeshBasicMaterial({
          color: 0xa39b91,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
        const gataRing = new THREE.Mesh(
          new THREE.RingGeometry(0.47, 0.51, 40),
          gataRingMat
        );
        gataRing.rotation.x = -Math.PI / 2;
        gataRing.position.set(slot.x, slot.shelfTopY + 0.004, 0.02);
        slotGroup.add(gataRing);
      }

      // 2. Plăcuță minimalistă bronz/espresso pe cantul frontal al poliței (z = 0.54)
      const plaqueTex = createPlaqueTexture(produs);
      const plaqueFaceMat = new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.42,
        metalness: 0.14,
      });

      const plaqueGroup = new THREE.Group();
      plaqueGroup.position.set(slot.x, slot.plaqueY - 0.015, 0.54);
      plaqueGroup.rotation.x = -0.12;
      slotGroup.add(plaqueGroup);

      const plaqueBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.26, 0.02),
        cabinetMats.bronze
      );
      plaqueGroup.add(plaqueBack);

      const plaqueFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.82, 0.246),
        plaqueFaceMat
      );
      plaqueFace.position.z = 0.012;
      plaqueGroup.add(plaqueFace);

      // 3. Hitbox invizibil generos pe întreaga nișă pentru raycasting precis
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.96, 1.32, 0.96),
        hitMat
      );
      hitMesh.position.set(slot.x, slot.y + 0.62, 0.04);
      hitMesh.userData = { slotIndex: idx, produsId: produs.id };
      slotGroup.add(hitMesh);
      hitTargets.push(hitMesh);

      entries.push({
        produs,
        slotAnchor,
        rotatePivot,
        baseY: slot.shelfTopY,
        baseRotY,
        aoScaleX,
        aoScaleZ,
      });
    });

    for (let i = entries.length; i < NICHE_SLOTS.length; i++) {
      if (contactAoEntries[i]) {
        contactAoEntries[i].mat.opacity = 0;
      }
    }

    ctx.slotEntries = entries;
    ctx.hitTargets = hitTargets;
    ctx.hoveredSlotIdx = -1;

    // Dacă există deja un `focusedSlotIdx` activ pe noua pagină, inițializăm rotația lui curat
    const currentFocused = focusedSlotIdxRef.current;
    ctx.focusedSlotIdx = currentFocused;
    if (currentFocused >= 0 && entries[currentFocused]) {
      const startY = entries[currentFocused].baseRotY;
      ctx.focusRotY = startY;
      ctx.focusTargetRotY = startY;
      ctx.focusRotX = 0;
      ctx.focusTargetRotX = 0;
      ctx.userDraggedFocused = false;
    }
  }, [pageItems, webglReady, hasItems]);

  const showCollectionSub =
    collectionLabel &&
    collectionLabel.trim().toLowerCase() !== "vitrina ta 3d" &&
    collectionLabel.trim().toLowerCase() !== "vitrina mea";

  return (
    <section
      className={styles.showcase}
      aria-label="Vitrina ta 3D de showroom"
    >
      {/* Bara superioară a vitrinei */}
      <div className={styles.topBar}>
        <div className={styles.titleGroup}>
          <span className={styles.eyebrow}>Showroom personal</span>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>Vitrina ta 3D</h2>
            {showCollectionSub && (
              <span className={styles.collectionSub}>· {collectionLabel}</span>
            )}
          </div>
        </div>

        <div className={styles.controlsRight}>
          {availableModes.length > 0 && (
            <div
              className={styles.modeSelector}
              role="tablist"
              aria-label="Colecții vitrină"
            >
              {availableModes.map((mode) => {
                const isActive = mode.id === activeMode;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`${styles.modeBtn} ${
                      isActive ? styles.modeBtnActive : ""
                    }`}
                    onClick={() => handleSelectMode(mode.id)}
                  >
                    <span>{mode.label}</span>
                    {typeof mode.count === "number" && (
                      <span className={styles.modeCount}>{mode.count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {items.length > SLOTS_PER_PAGE && (
            <div className={styles.pager} aria-label="Paginare vitrină">
              <button
                type="button"
                className={styles.pagerBtn}
                disabled={activePage <= 0}
                onClick={() => handlePageChange(activePage - 1)}
                aria-label="Pagina anterioară din vitrină"
              >
                <IconArrowLeft size={14} />
              </button>
              <span className={styles.pagerInfo}>
                {activePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                className={styles.pagerBtn}
                disabled={activePage >= totalPages - 1}
                onClick={() => handlePageChange(activePage + 1)}
                aria-label="Pagina următoare din vitrină"
              >
                <IconArrowRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bandă discretă când afișăm un fallback pentru un tab gol */}
      {fallbackNotice && (
        <div className={styles.fallbackNotice} role="status">
          <IconEye size={15} />
          <span>{fallbackNotice}</span>
        </div>
      )}

      {/* 1. Stare goală (0 obiecte total) */}
      {!hasItems ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIconWrap}>
            <IconPackage size={24} />
          </div>
          <h3 className={styles.emptyTitle}>Vitrina așteaptă primele piese</h3>
          <p className={styles.emptyDesc}>
            Nu ai încă obiecte în această selecție. Publică un anunț sau salvează
            piese din Târgul Local pentru a le admira aici în showroom-ul tău 3D.
          </p>
          <Link to="/produse" className={`btn ${styles.emptyCta}`}>
            <span>Explorează Târgul</span>
            <IconArrowRight size={15} />
          </Link>
        </div>
      ) : !webglReady ? (
        /* 2. Fallback fără WebGL — grilă 2×2 elegantă cu aceleași acțiuni rapide */
        <div className={styles.fallbackGridWrap}>
          <div className={styles.fallbackGrid}>
            {pageItems.map((prod) => {
              const isSelected =
                focusedProd && String(focusedProd.id) === String(prod.id);
              const isFav = favorite.some(
                (fid) => String(fid) === String(prod.id)
              );
              const specs = estimeazaSpecificatii3D(prod);
              const eco = calculeazaImpactEco(prod);

              return (
                <article
                  key={prod.id}
                  className={`${styles.fallbackCard} ${
                    isSelected ? styles.fallbackCardFocused : ""
                  }`}
                >
                  <div
                    className={styles.fallbackThumb}
                    onClick={() =>
                      onFocusChange?.(isSelected ? null : prod.id)
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onFocusChange?.(isSelected ? null : prod.id);
                      }
                    }}
                  >
                    {prod.imagine ? (
                      <img
                        src={prod.imagine}
                        alt={prod.titlu}
                        loading="lazy"
                      />
                    ) : (
                      <div className={styles.fallbackThumbPlaceholder}>
                        <IconPackage size={28} />
                      </div>
                    )}
                  </div>

                  <div className={styles.zoomBadges}>
                    <span className={getBadgeClass(prod.eticheta)}>
                      {ETICHETE_LABEL[prod.eticheta] ?? prod.eticheta}
                    </span>
                    {prod.gata && (
                      <span className={styles.statusPill}>Finalizat</span>
                    )}
                    <span className={styles.ecoPill}>
                      <IconLeaf size={12} />
                      {eco.co2Kg} kg CO₂
                    </span>
                  </div>

                  <div className={styles.fallbackHead}>
                    <h3 className={styles.fallbackTitle}>{prod.titlu}</h3>
                    <span className={styles.fallbackPrice}>{prod.pret}</span>
                  </div>

                  <div className={styles.fallbackSpecs}>
                    <span>{specs.greutate}</span>
                    <span>·</span>
                    <span>{specs.dimensiuni}</span>
                    <span>·</span>
                    <span>{specs.material}</span>
                  </div>

                  <div className={styles.fallbackActions}>
                    {onOpenProdus && (
                      <button
                        type="button"
                        className={styles.actionPrimary}
                        onClick={() => onOpenProdus(prod)}
                      >
                        <span>Deschide</span>
                        <IconArrowRight size={14} />
                      </button>
                    )}

                    {!prod.gata && onAdaugaInCos && (
                      <button
                        type="button"
                        className={styles.actionSecondary}
                        onClick={() => onAdaugaInCos(prod)}
                      >
                        <IconCart size={14} />
                        <span>În coș</span>
                      </button>
                    )}

                    {onToggleFavorite && (
                      <button
                        type="button"
                        className={`${styles.actionSecondary} ${
                          isFav ? styles.actionFavoriteActive : ""
                        }`}
                        onClick={() => onToggleFavorite(prod.id)}
                        aria-label={
                          isFav ? "Elimină de la favorite" : "Adaugă la favorite"
                        }
                      >
                        <IconHeart size={14} filled={isFav} />
                      </button>
                    )}

                    {activeMode === "anunturi" && onToggleGata && (
                      <button
                        type="button"
                        className={styles.actionSecondary}
                        onClick={() => onToggleGata(prod)}
                      >
                        <IconCheck size={14} />
                        <span>{prod.gata ? "Disponibil" : "Finalizat"}</span>
                      </button>
                    )}

                    {activeMode === "anunturi" && onEditProdus && (
                      <button
                        type="button"
                        className={styles.actionSecondary}
                        onClick={() => onEditProdus(prod)}
                      >
                        <IconEdit size={14} />
                        <span>Editează</span>
                      </button>
                    )}

                    {activeMode === "rezervari" && onAnuleazaRezervare && (
                      <button
                        type="button"
                        className={styles.actionDanger}
                        onClick={() => onAnuleazaRezervare(prod)}
                      >
                        <IconClock size={14} />
                        <span>Anulează rezervarea</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        /* 3. Scena 3D WebGL Showroom */
        <div className={styles.stageWrap}>
          <div
            ref={stageRef}
            className={`${styles.stage} ${focusedProd ? styles.stageZoomed : ""}`}
          >
            <div ref={canvasHostRef} className={styles.canvasHost} />

            {/* Bară discretă de ghidaj sus peste canvas */}
            <div className={styles.stageTopOverlay}>
              <span className={styles.hintChip}>
                <span className={styles.hintDot} />
                {focusedProd
                  ? "Trage pentru rotire 360° · Esc pentru înapoi"
                  : "Trage orizontal pentru perspectivă · Click pe un obiect"}
              </span>

              {focusedProd && (
                <button
                  type="button"
                  className={styles.backFloatingBtn}
                  onClick={handleExitFocus}
                >
                  <IconArrowLeft size={14} />
                  <span>Înapoi la vitrină</span>
                </button>
              )}
            </div>

            {/* Pill discret la hover în modul Overview */}
            <AnimatePresence>
              {hoveredProd && !focusedProd && (
                <motion.div
                  key={`hover-${hoveredProd.id}`}
                  className={styles.hoverPill}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.2, ease: EASE_EXPO }}
                >
                  <span className={styles.hoverTitle}>{hoveredProd.titlu}</span>
                  <span className={styles.hoverPrice}>{hoveredProd.pret}</span>
                  <span className={styles.hoverCta}>Click pentru inspecție</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Overlay curat în modul Zoom (ancorat jos pe desktop, în flux sub scenă pe mobil) */}
          <AnimatePresence>
            {focusedProd && focusedSpecs && focusedEco && (
              <motion.div
                key={`zoom-${focusedProd.id}`}
                className={styles.zoomOverlay}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.3, ease: EASE_EXPO }}
              >
                <div className={styles.zoomHeader}>
                  <div className={styles.zoomMetaBlock}>
                    <div className={styles.zoomBadges}>
                      <span className={getBadgeClass(focusedProd.eticheta)}>
                        {ETICHETE_LABEL[focusedProd.eticheta] ??
                          focusedProd.eticheta}
                      </span>
                      {focusedProd.gata && (
                        <span className={styles.statusPill}>Finalizat</span>
                      )}
                      <span className={styles.ecoPill}>
                        <IconLeaf size={12} />
                        <span>−{focusedEco.co2Kg} kg CO₂</span>
                      </span>
                    </div>

                    <div className={styles.zoomTitleRow}>
                      <h3 className={styles.zoomTitle}>{focusedProd.titlu}</h3>
                      <span className={styles.zoomPrice}>
                        {focusedProd.pret}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={styles.zoomCloseIcon}
                    onClick={handleExitFocus}
                    aria-label="Înapoi la vitrină"
                    title="Înapoi la vitrină (Esc)"
                  >
                    <IconClose size={15} />
                  </button>
                </div>

                {/* Specificații 3D reale */}
                <div className={styles.specsStrip}>
                  <span className={styles.specItem}>
                    <span className={styles.specLabel}>Greutate:</span>
                    <span className={styles.specValue}>
                      {focusedSpecs.greutate}
                    </span>
                  </span>
                  <span className={styles.specItem}>
                    <span className={styles.specLabel}>Dimensiuni:</span>
                    <span className={styles.specValue}>
                      {focusedSpecs.dimensiuni}
                    </span>
                  </span>
                  <span className={styles.specItem}>
                    <span className={styles.specLabel}>Material:</span>
                    <span className={styles.specValue}>
                      {focusedSpecs.material}
                    </span>
                  </span>
                </div>

                {/* Acțiuni contextuale */}
                <div className={styles.actionRow}>
                  {onOpenProdus && (
                    <button
                      type="button"
                      className={styles.actionPrimary}
                      onClick={() => onOpenProdus(focusedProd)}
                    >
                      <span>Deschide pagina</span>
                      <IconArrowRight size={14} />
                    </button>
                  )}

                  <button
                    type="button"
                    className={styles.actionSecondary}
                    onClick={handleExitFocus}
                  >
                    <IconArrowLeft size={14} />
                    <span>Înapoi la vitrină</span>
                  </button>

                  {!focusedProd.gata && onAdaugaInCos && (
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={() => onAdaugaInCos(focusedProd)}
                    >
                      <IconCart size={14} />
                      <span>În coș</span>
                    </button>
                  )}

                  {onToggleFavorite && (
                    <button
                      type="button"
                      className={`${styles.actionSecondary} ${
                        isFocusedFavorite ? styles.actionFavoriteActive : ""
                      }`}
                      onClick={() => onToggleFavorite(focusedProd.id)}
                      aria-pressed={isFocusedFavorite}
                    >
                      <IconHeart size={14} filled={isFocusedFavorite} />
                      <span>
                        {isFocusedFavorite ? "Salvat" : "Favorite"}
                      </span>
                    </button>
                  )}

                  {activeMode === "anunturi" && onToggleGata && (
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={() => onToggleGata(focusedProd)}
                    >
                      <IconCheck size={14} />
                      <span>
                        {focusedProd.gata
                          ? "Marchează disponibil"
                          : "Marchează finalizat"}
                      </span>
                    </button>
                  )}

                  {activeMode === "anunturi" && onEditProdus && (
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={() => onEditProdus(focusedProd)}
                    >
                      <IconEdit size={14} />
                      <span>Editează</span>
                    </button>
                  )}

                  {activeMode === "rezervari" && onAnuleazaRezervare && (
                    <button
                      type="button"
                      className={styles.actionDanger}
                      onClick={() => onAnuleazaRezervare(focusedProd)}
                    >
                      <IconClock size={14} />
                      <span>Anulează rezervarea</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
