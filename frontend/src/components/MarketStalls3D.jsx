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
  calculeazaPretDinamic,
  estimeazaSpecificatii3D,
  urlProdus,
} from "../constants.js";
import {
  MODEL_LABELS,
  createProductMesh3D,
  detecteazaTipModel3D,
  disposeObject3D,
} from "../three/productModels.js";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCart,
  IconCheck,
  IconCompare,
  IconEye,
  IconHeart,
  IconLeaf,
  IconMapPin,
  IconSparkles,
  IconTrash,
} from "./Icons.jsx";
import styles from "./MarketStalls3D.module.css";

const STALL_SPACING = 3.85;
const COUNTER_TOP_CENTER_Y = 0.925;
const COUNTER_TOP_HEIGHT = 0.09;
const COUNTER_TOP_SURFACE_Y = COUNTER_TOP_CENTER_Y + COUNTER_TOP_HEIGHT * 0.5;
const STALLS_PER_PAGE = 12;
const HOVER_LIFT_HEIGHT = 0.16;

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

function getCategoryHex(eticheta) {
  if (eticheta === "Donatie") return "#365943";
  if (eticheta === "Schimb") return "#8c6228";
  return "#26221f";
}

function getCategoryColorNum(eticheta) {
  if (eticheta === "Donatie") return 0x365943;
  if (eticheta === "Schimb") return 0x8c6228;
  return 0x26221f;
}

function createSeededNoise(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createTravertineFloorTextures() {
  const size = 512;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  if (ctx && bctx && rctx) {
    const rand = createSeededNoise(40219);
    // Rosturi fine arhitecturale între dalele mari de travertin/terrazzo
    ctx.fillStyle = "#c9c1b5";
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#363636";
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = "#ececec";
    rctx.fillRect(0, 0, size, size);

    const rows = 4;
    const cols = 2;
    const rowH = size / rows;
    const colW = size / cols;
    const tileTones = ["#ebe5dc", "#e4ddd3", "#efeae2", "#dfd7cb"];
    const roughTones = ["#a8a8a8", "#b4b4b4", "#a2a2a2", "#b8b8b8"];
    const gap = 3;

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset;
        const y = r * rowH;
        const idx = (r * 3 + c + 6) % tileTones.length;

        ctx.fillStyle = tileTones[idx];
        ctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);

        bctx.fillStyle = "#c6c6c6";
        bctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);

        rctx.fillStyle = roughTones[idx];
        rctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);

        // Vene minerale orizontale fine de travertin
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);
        ctx.clip();
        for (let v = 0; v < 7; v++) {
          const vy = y + 10 + rand() * (rowH - 20);
          ctx.strokeStyle =
            v % 2 === 0
              ? "rgba(148, 137, 121, 0.11)"
              : "rgba(255, 252, 247, 0.18)";
          ctx.lineWidth = 1.2 + rand() * 2.2;
          ctx.beginPath();
          ctx.moveTo(x, vy);
          ctx.bezierCurveTo(
            x + colW * 0.35,
            vy + (rand() - 0.5) * 9,
            x + colW * 0.7,
            vy + (rand() - 0.5) * 9,
            x + colW,
            vy + (rand() - 0.5) * 4
          );
          ctx.stroke();

          bctx.strokeStyle = v % 2 === 0 ? "#b2b2b2" : "#d4d4d4";
          bctx.lineWidth = 1.4;
          bctx.beginPath();
          bctx.moveTo(x, vy);
          bctx.lineTo(x + colW, vy + (rand() - 0.5) * 3);
          bctx.stroke();
        }
        ctx.restore();
      }
    }

    // Micro-granule terrazzo foarte discrete pentru realism tactil
    for (let i = 0; i < 420; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 0.7 + rand() * 1.4;
      const warm = i % 3 === 0;
      ctx.fillStyle = warm
        ? "rgba(138, 123, 104, 0.12)"
        : "rgba(92, 84, 74, 0.08)";
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();

      rctx.fillStyle = i % 2 === 0 ? "#9c9c9c" : "#c8c8c8";
      rctx.fillRect(px, py, rad * 1.3, rad * 1.3);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(22, 4);
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(22, 4);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.needsUpdate = true;

  return { map, bump, roughness };
}

function createPlasterWallTextures() {
  const size = 512;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  if (ctx && bctx) {
    const rand = createSeededNoise(88123);
    ctx.fillStyle = "#f2eee7";
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);

    // Tencuială venețiană mată, cu variații moi de spatulă
    for (let i = 0; i < 65; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 28 + rand() * 75;
      const ry = 18 + rand() * 48;
      const tone = i % 2 === 0 ? "rgba(165, 154, 138, 0.045)" : "rgba(255, 253, 249, 0.06)";
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      bctx.fillStyle = i % 2 === 0 ? "rgba(146,146,146,0.14)" : "rgba(108,108,108,0.14)";
      bctx.beginPath();
      bctx.ellipse(x, y, rx * 0.8, ry * 0.8, rand() * Math.PI, 0, Math.PI * 2);
      bctx.fill();
    }

    for (let i = 0; i < 600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      bctx.fillStyle = i % 2 === 0 ? "#8e8e8e" : "#727272";
      bctx.fillRect(x, y, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(14, 2);
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;

  return { map, bump };
}

function createWalnutWoodTextures(
  baseHex,
  grainRgba,
  darkRgba,
  roughBaseHex = "#a6a6a6"
) {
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
    const rand = createSeededNoise(19457);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, w, h);
    rctx.fillStyle = roughBaseHex;
    rctx.fillRect(0, 0, w, h);

    // Fibră longitudinală organică de nuc afumat / stejar satinat
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * h;
      const waveA = Math.sin(i * 0.42) * 5.5;
      const waveB = Math.cos(i * 0.37) * 5.5;
      ctx.strokeStyle = i % 3 === 0 ? darkRgba : grainRgba;
      ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + waveA, w * 0.66, y - waveB, w, y);
      ctx.stroke();

      bctx.strokeStyle = i % 2 === 0 ? "#9e9e9e" : "#5e5e5e";
      bctx.lineWidth = i % 4 === 0 ? 1.8 : 1.0;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.bezierCurveTo(w * 0.33, y + waveA * 0.8, w * 0.66, y - waveB * 0.8, w, y);
      bctx.stroke();

      rctx.strokeStyle = i % 3 === 0 ? "#cfcfcf" : "#969696";
      rctx.lineWidth = 1.6;
      rctx.beginPath();
      rctx.moveTo(0, y);
      rctx.bezierCurveTo(w * 0.33, y + waveA * 0.7, w * 0.66, y - waveB * 0.7, w, y);
      rctx.stroke();
    }

    // Micro-pori fini de lemn natural
    for (let p = 0; p < 240; p++) {
      const px = rand() * w;
      const py = rand() * h;
      const len = 6 + rand() * 18;
      ctx.fillStyle = darkRgba;
      ctx.fillRect(px, py, len, 1);
      bctx.fillStyle = "#525252";
      bctx.fillRect(px, py, len, 1);
      rctx.fillStyle = "#dcdcdc";
      rctx.fillRect(px, py, len, 1.2);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.needsUpdate = true;

  return { map, bump, roughness };
}

function createLinenAwningTexture(accentHex) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Copertină monocromă elegantă din pânză de in natur
    ctx.fillStyle = "#ece6dc";
    ctx.fillRect(0, 0, w, h);

    // Țesătură fină de in (urzeală + bătătură discretă)
    ctx.fillStyle = "rgba(130, 118, 102, 0.045)";
    for (let x = 0; x < w; x += 4) {
      ctx.fillRect(x, 0, 1, h);
    }
    ctx.fillStyle = "rgba(116, 104, 88, 0.04)";
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = "rgba(255, 252, 246, 0.07)";
    for (let y = 2; y < h; y += 8) {
      ctx.fillRect(0, y, w, 1);
    }

    // Gradient subtil de adâncime a pânzei tensionate
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(24, 22, 21, 0.07)");
    grad.addColorStop(0.76, "rgba(24, 22, 21, 0)");
    grad.addColorStop(1, "rgba(24, 22, 21, 0.12)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bandă discretă de accent exclusiv pe marginea frontală + fir bronz mat
    ctx.fillStyle = "#c49f64";
    ctx.fillRect(0, h - 26, w, 3);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, h - 23, w, 23);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createLinenBumpTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const alt = ((x + y) / 4) % 2 === 0;
        ctx.fillStyle = alt ? "#969696" : "#6c6c6c";
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, "rgba(16, 13, 10, 0.58)");
    grad.addColorStop(0.38, "rgba(16, 13, 10, 0.34)");
    grad.addColorStop(0.72, "rgba(16, 13, 10, 0.09)");
    grad.addColorStop(1, "rgba(16, 13, 10, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  tex.needsUpdate = true;
  return tex;
}

function createPriceTagTexture(produs) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const accent = getCategoryHex(produs?.eticheta);
    ctx.fillStyle = "#181615";
    ctx.fillRect(0, 0, 512, 224);

    // Ramă fină bronz mat & linie minimalistă de galerie
    ctx.strokeStyle = "rgba(212, 174, 106, 0.42)";
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 488, 200);

    ctx.fillStyle = accent;
    ctx.fillRect(12, 12, 488, 44);

    const pd = calculeazaPretDinamic(produs);
    const labelText = (
      ETICHETE_LABEL[produs?.eticheta] ??
      produs?.eticheta ??
      "Vânzare"
    ).toUpperCase();
    ctx.fillStyle = "#f4f1ec";
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const headerText = produs?.gata
      ? `${labelText} • FINALIZAT`
      : pd
        ? `${labelText} • ANTI-RISIPĂ`
        : labelText;
    ctx.fillText(headerText, 256, 35);

    const pretText = String(pd ? pd.pretAfisat : produs?.pret ?? "Disponibil").slice(0, 18);
    ctx.fillStyle = "#f7f4ee";
    ctx.font = '700 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(pretText, 256, 118);

    const titluScurt = String(produs?.titlu ?? "").slice(0, 26);
    ctx.fillStyle = "#b5aca0";
    ctx.font = '500 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      titluScurt + (String(produs?.titlu ?? "").length > 26 ? "…" : ""),
      256,
      178
    );
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function addBox(parent, w, h, d, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSharedMesh(parent, geometry, mat, pos = [0, 0, 0], rot = [0, 0, 0], cast = true, receive = true) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function buildGalleryLampPost(sharedGeos, metalMat, bronzeMat, diffuserMat) {
  const post = new THREE.Group();
  // Soclu cilindric espresso ancorat exact pe podeaua de travertin (y = 0)
  addSharedMesh(post, sharedGeos.lampBase, metalMat, [0, 0.04, 0]);
  addSharedMesh(post, sharedGeos.lampBaseRing, bronzeMat, [0, 0.095, 0]);
  // Tub vertical subțire espresso
  addSharedMesh(post, sharedGeos.lampPole, metalMat, [0, 1.24, 0]);
  // Guler inferior bronz mat -> difuzor cilindric opal cald -> capac cilindric bronz mat
  addSharedMesh(post, sharedGeos.lampCollar, bronzeMat, [0, 2.43, 0]);
  addSharedMesh(post, sharedGeos.lampDiffuser, diffuserMat, [0, 2.56, 0], [0, 0, 0], false, false);
  addSharedMesh(post, sharedGeos.lampCap, bronzeMat, [0, 2.695, 0]);
  return post;
}

export default function MarketStalls3D({
  produse = [],
  favorite = [],
  cos = [],
  compara = [],
  filterKey = "",
  onOpenProdus,
  onQuickView,
  onAdaugaInCos,
  onToggleFavorite,
  onToggleCompara,
  onToggleProdus,
  onDeleteProdus,
  onResetFiltre,
}) {
  const prefersReduced = useReducedMotion();
  const [webglReady] = useState(() => detectWebGLSupport());
  const [hoveredId, setHoveredId] = useState(null);

  const totalPages = Math.max(1, Math.ceil(produse.length / STALLS_PER_PAGE));
  const catalogSignature = useMemo(
    () => `${filterKey}|${produse.length}|${produse.map((p) => p.id).join(",")}`,
    [filterKey, produse]
  );

  const [pageState, setPageState] = useState(() => ({
    sig: catalogSignature,
    page: 0,
  }));
  const rawPage = pageState.sig === catalogSignature ? pageState.page : 0;
  const safePage = Math.max(0, Math.min(rawPage, totalPages - 1));

  const pageStart = safePage * STALLS_PER_PAGE;
  const pageEnd = Math.min(produse.length, pageStart + STALLS_PER_PAGE);
  const pageProduse = useMemo(
    () => produse.slice(pageStart, pageEnd),
    [produse, pageStart, pageEnd]
  );

  // Cheie stabilă derivată strict din produsele efective ale salonului curent (ID, titlu, preț, etichetă, status, imagine)
  const pageIdsKey = useMemo(
    () =>
      pageProduse
        .map(
          (p) =>
            `${p.id ?? ""}:${p.titlu ?? ""}:${p.pret ?? ""}:${p.eticheta ?? ""}:${p.gata ? 1 : 0}:${p.imagine ?? ""}:${p.pretDinamic?.activ ? 1 : 0}`
        )
        .join("|"),
    [pageProduse]
  );

  const pageKey = `${catalogSignature}|p${safePage}`;
  const [activeState, setActiveState] = useState(() => ({
    key: pageKey,
    index: 0,
  }));
  const rawActiveIndex = activeState.key === pageKey ? activeState.index : 0;
  const safeActiveIndex = Math.max(
    0,
    Math.min(rawActiveIndex, Math.max(0, pageProduse.length - 1))
  );

  const stageRef = useRef(null);
  const canvasHostRef = useRef(null);
  const sceneCtxRef = useRef(null);
  const onOpenProdusRef = useRef(onOpenProdus);
  const pageKeyRef = useRef(pageKey);
  const pageProduseRef = useRef(pageProduse);
  const prefersReducedRef = useRef(prefersReduced);
  const pendingJumpIndexRef = useRef(0);

  useEffect(() => {
    onOpenProdusRef.current = onOpenProdus;
  }, [onOpenProdus]);

  useEffect(() => {
    pageKeyRef.current = pageKey;
  }, [pageKey]);

  useEffect(() => {
    pageProduseRef.current = pageProduse;
  }, [pageProduse]);

  useEffect(() => {
    prefersReducedRef.current = prefersReduced;
  }, [prefersReduced]);

  const hasProduse = produse.length > 0;

  // Produsul inspectat: produsul hover-uit 3D sau taraba centrată curentă din salon
  const inspectedProdus = useMemo(() => {
    if (pageProduse.length === 0) return null;
    if (hoveredId !== null) {
      const found = pageProduse.find((p) => String(p.id) === String(hoveredId));
      if (found) return found;
    }
    return pageProduse[safeActiveIndex] ?? pageProduse[0];
  }, [pageProduse, hoveredId, safeActiveIndex]);

  const goToPage = useCallback(
    (nextPage, targetStallIdx = 0) => {
      const clampedPage = Math.max(0, Math.min(totalPages - 1, nextPage));
      const nextCount = Math.min(
        STALLS_PER_PAGE,
        Math.max(0, produse.length - clampedPage * STALLS_PER_PAGE)
      );
      const clampedIdx = Math.max(
        0,
        Math.min(Math.max(0, nextCount - 1), targetStallIdx)
      );
      pendingJumpIndexRef.current = clampedIdx;
      const nextKey = `${catalogSignature}|p${clampedPage}`;
      setPageState({ sig: catalogSignature, page: clampedPage });
      setActiveState({ key: nextKey, index: clampedIdx });
      setHoveredId(null);
    },
    [catalogSignature, produse.length, totalPages]
  );

  const scrollToStallIndex = useCallback(
    (idx) => {
      if (idx < 0) {
        if (safePage > 0) {
          goToPage(safePage - 1, STALLS_PER_PAGE - 1);
        }
        return;
      }
      if (idx >= pageProduse.length) {
        if (safePage < totalPages - 1) {
          goToPage(safePage + 1, 0);
        }
        return;
      }
      setActiveState({ key: pageKeyRef.current, index: idx });
      const ctx = sceneCtxRef.current;
      if (ctx) {
        ctx.targetScrollX = idx * STALL_SPACING;
      }
    },
    [goToPage, pageProduse.length, safePage, totalPages]
  );

  // Effect 1: Inițializare WebGLRenderer, Scenă, Lumini, Pavaj, Controale & Buclă 60fps
  useEffect(() => {
    if (!webglReady || !hasProduse) return;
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
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0xf6f5f2, 0.028);
    scene.fog = fog;

    // Mediu PBR realist pentru reflexii naturale de showroom
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.54;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    camera.position.set(0, 2.35, 6.2);

    // Lumini neutre calde de galerie/showroom (fără lumini neon de joc)
    const hemiLight = new THREE.HemisphereLight(0xfffdf9, 0x5c554c, 1.04);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.82);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -8.5;
    keyLight.shadow.camera.right = 8.5;
    keyLight.shadow.camera.top = 6.5;
    keyLight.shadow.camera.bottom = -3.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.028;
    keyLight.shadow.radius = 2.6;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0xeae1d3, 0.48);
    rimLight.position.set(-7, 5, -5);
    scene.add(rimLight);

    // Spotlight discret de showroom pe produsul inspectat
    const hoverLight = new THREE.PointLight(0xffe7c2, 1.8, 8.2, 1.5);
    hoverLight.position.set(0, 2.55, 1.15);
    scene.add(hoverLight);

    // Podea arhitecturală din plăci mari de travertin/terrazzo 512×512 (map + bump + roughness)
    const travertineTex = createTravertineFloorTextures();
    const groundMat = new THREE.MeshStandardMaterial({
      map: travertineTex.map,
      bumpMap: travertineTex.bump,
      bumpScale: 0.016,
      roughnessMap: travertineTex.roughness,
      color: 0xf0ece5,
      roughness: 0.84,
      metalness: 0.02,
    });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(160, 22), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(24, 0, 1.2);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Perete discret de galerie în fundal (tencuială venețiană mată + pilastri ritmici care prind umbrele)
    const plasterTex = createPlasterWallTextures();
    const wallMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      bumpMap: plasterTex.bump,
      bumpScale: 0.012,
      color: 0xede8df,
      roughness: 0.92,
      metalness: 0.01,
    });
    const pilasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      bumpMap: plasterTex.bump,
      bumpScale: 0.01,
      color: 0xe3dcd1,
      roughness: 0.88,
      metalness: 0.02,
    });
    const wallPlinthMat = new THREE.MeshStandardMaterial({
      color: 0xcbc3b7,
      roughness: 0.78,
      metalness: 0.05,
    });

    const backWallMesh = new THREE.Mesh(new THREE.BoxGeometry(116, 5.6, 0.24), wallMat);
    backWallMesh.position.set(24, 2.8, -2.45);
    backWallMesh.castShadow = false;
    backWallMesh.receiveShadow = true;
    scene.add(backWallMesh);

    // Plintă inferioară + profil orizontal superior pe peretele de galerie
    addBox(scene, 116, 0.2, 0.08, wallPlinthMat, [24, 0.1, -2.31]);
    addBox(scene, 116, 0.08, 0.12, wallPlinthMat, [24, 4.75, -2.29]);

    // Pilastri verticali subțiri ritmici via InstancedMesh (1 singur draw call!)
    const pilasterCount = 24;
    const pilasterGeo = new THREE.BoxGeometry(0.18, 5.2, 0.14);
    const pilasterInstanced = new THREE.InstancedMesh(
      pilasterGeo,
      pilasterMat,
      pilasterCount
    );
    const pilasterMatrix = new THREE.Matrix4();
    for (let k = 0; k < pilasterCount; k++) {
      const px = (k - 4) * STALL_SPACING - STALL_SPACING * 0.5;
      pilasterMatrix.makeTranslation(px, 2.6, -2.26);
      pilasterInstanced.setMatrixAt(k, pilasterMatrix);
    }
    pilasterInstanced.instanceMatrix.needsUpdate = true;
    pilasterInstanced.castShadow = true;
    pilasterInstanced.receiveShadow = true;
    scene.add(pilasterInstanced);

    // Margine discretă din piatră în fața aleii
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xd1c9bd,
      roughness: 0.82,
      metalness: 0.03,
    });
    addBox(scene, 116, 0.06, 0.24, curbMat, [24, 0.03, 3.65]);

    // Texturi PBR stand boutique: nuc afumat (corp + riflaje), stejar/piatră caldă (blat), pânză de in monocromă & AO radial
    const walnutWoodTex = createWalnutWoodTextures(
      "#4f3929",
      "rgba(32, 20, 12, 0.28)",
      "rgba(18, 11, 6, 0.42)",
      "#acacac"
    );
    const topStoneWoodTex = createWalnutWoodTextures(
      "#dcd3c5",
      "rgba(138, 124, 106, 0.14)",
      "rgba(110, 96, 80, 0.2)",
      "#9c9c9c"
    );
    const linenBumpTex = createLinenBumpTexture();
    const awningTextures = {
      Vanzare: createLinenAwningTexture("#26221f"),
      Schimb: createLinenAwningTexture("#8c6228"),
      Donatie: createLinenAwningTexture("#365943"),
    };
    const contactShadowTex = createContactShadowTexture();

    // Marcăm texturile partajate ca `shared: true` pentru a preveni eliberarea lor prematură la schimbarea salonului
    [
      travertineTex.map,
      travertineTex.bump,
      travertineTex.roughness,
      plasterTex.map,
      plasterTex.bump,
      walnutWoodTex.map,
      walnutWoodTex.bump,
      walnutWoodTex.roughness,
      topStoneWoodTex.map,
      topStoneWoodTex.bump,
      topStoneWoodTex.roughness,
      linenBumpTex,
      contactShadowTex,
      ...Object.values(awningTextures),
    ].forEach((tex) => {
      tex.userData = { ...tex.userData, shared: true };
    });

    // Geometrii structurale partajate (create O SINGURĂ DATĂ pentru toate standurile și saloanele)
    const sharedGeos = {
      counterPlinth: new RoundedBoxGeometry(2.56, 0.1, 1.32, 2, 0.012),
      counterBody: new RoundedBoxGeometry(2.48, 0.78, 1.24, 2, 0.016),
      flutedSlat: new RoundedBoxGeometry(0.038, 0.68, 0.024, 1, 0.006),
      counterTop: new RoundedBoxGeometry(2.74, COUNTER_TOP_HEIGHT, 1.52, 2, 0.018),
      accentStrip: new RoundedBoxGeometry(2.42, 0.028, 0.026, 1, 0.006),
      postCollar: new RoundedBoxGeometry(0.082, 0.024, 0.082, 1, 0.005),
      postBack: new RoundedBoxGeometry(0.052, 1.85, 0.052, 2, 0.008),
      postFront: new RoundedBoxGeometry(0.052, 1.69, 0.052, 2, 0.008),
      beamX: new RoundedBoxGeometry(2.572, 0.054, 0.054, 2, 0.008),
      sideRail: new RoundedBoxGeometry(0.044, 0.048, 1.28, 1, 0.007),
      linearLightHousing: new RoundedBoxGeometry(1.54, 0.036, 0.062, 1, 0.006),
      linearLightDiffuser: new THREE.BoxGeometry(1.46, 0.014, 0.04),
      awningRoof: new RoundedBoxGeometry(2.8, 0.046, 1.74, 2, 0.012),
      awningValance: new RoundedBoxGeometry(2.8, 0.13, 0.034, 2, 0.008),
      awningTrim: new THREE.BoxGeometry(2.804, 0.022, 0.038),
      tagBoard: new RoundedBoxGeometry(1.34, 0.52, 0.038, 2, 0.008),
      tagFace: new THREE.PlaneGeometry(1.26, 0.46),
      glowRing: new THREE.RingGeometry(0.56, 0.582, 48),
      productShadowPlane: new THREE.PlaneGeometry(1, 1),
      stallContactShadow: new THREE.PlaneGeometry(3.25, 1.98),
      hitBox: new THREE.BoxGeometry(2.4, 1.95, 1.55),
      lampBase: new THREE.CylinderGeometry(0.12, 0.14, 0.08, 24),
      lampBaseRing: new THREE.CylinderGeometry(0.046, 0.052, 0.03, 20),
      lampPole: new THREE.CylinderGeometry(0.026, 0.03, 2.32, 20),
      lampCollar: new THREE.CylinderGeometry(0.064, 0.04, 0.06, 24),
      lampDiffuser: new THREE.CylinderGeometry(0.058, 0.058, 0.2, 24),
      lampCap: new THREE.CylinderGeometry(0.072, 0.072, 0.07, 24),
    };
    const sharedGeoSet = new Set(Object.values(sharedGeos));

    // Materiale PBR partajate standuri boutique (ZERO transmission > 0)
    const sharedMats = {
      woodWalnut: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: walnutWoodTex.map,
        bumpMap: walnutWoodTex.bump,
        bumpScale: 0.016,
        roughnessMap: walnutWoodTex.roughness,
        roughness: 0.82,
        metalness: 0.04,
        clearcoat: 0.14,
        clearcoatRoughness: 0.44,
      }),
      counterTopMat: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: topStoneWoodTex.map,
        bumpMap: topStoneWoodTex.bump,
        bumpScale: 0.01,
        roughnessMap: topStoneWoodTex.roughness,
        roughness: 0.62,
        metalness: 0.03,
        clearcoat: 0.22,
        clearcoatRoughness: 0.34,
      }),
      espressoMetal: new THREE.MeshStandardMaterial({
        color: 0x221e1b,
        roughness: 0.38,
        metalness: 0.76,
      }),
      matteBronze: new THREE.MeshStandardMaterial({
        color: 0xb69057,
        roughness: 0.34,
        metalness: 0.82,
      }),
      warmDiffuser: new THREE.MeshStandardMaterial({
        color: 0xfff5e0,
        roughness: 0.24,
        metalness: 0.02,
        emissive: 0xffd28a,
        emissiveIntensity: 0.72,
      }),
      awningVanzare: new THREE.MeshPhysicalMaterial({
        map: awningTextures.Vanzare,
        bumpMap: linenBumpTex,
        bumpScale: 0.008,
        roughness: 0.86,
        metalness: 0.02,
        sheen: 0.42,
        sheenRoughness: 0.78,
      }),
      awningSchimb: new THREE.MeshPhysicalMaterial({
        map: awningTextures.Schimb,
        bumpMap: linenBumpTex,
        bumpScale: 0.008,
        roughness: 0.86,
        metalness: 0.02,
        sheen: 0.42,
        sheenRoughness: 0.78,
      }),
      awningDonatie: new THREE.MeshPhysicalMaterial({
        map: awningTextures.Donatie,
        bumpMap: linenBumpTex,
        bumpScale: 0.008,
        roughness: 0.86,
        metalness: 0.02,
        sheen: 0.42,
        sheenRoughness: 0.78,
      }),
      accentVanzare: new THREE.MeshStandardMaterial({
        color: getCategoryColorNum("Vanzare"),
        roughness: 0.42,
        metalness: 0.22,
      }),
      accentSchimb: new THREE.MeshStandardMaterial({
        color: getCategoryColorNum("Schimb"),
        roughness: 0.42,
        metalness: 0.28,
      }),
      accentDonatie: new THREE.MeshStandardMaterial({
        color: getCategoryColorNum("Donatie"),
        roughness: 0.46,
        metalness: 0.16,
      }),
      stallContactShadow: new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
      hitMat: new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    };
    const sharedMatSet = new Set(Object.values(sharedMats));

    const stallsRoot = new THREE.Group();
    scene.add(stallsRoot);

    // Stare mutabilă pentru animație + interacțiune
    const ctx = {
      scene,
      camera,
      stallsRoot,
      sharedGeos,
      sharedGeoSet,
      sharedMats,
      sharedMatSet,
      contactShadowTex,
      stallEntries: [],
      hitTargets: [],
      targetScrollX: 0,
      currentScrollX: 0,
      maxScrollX: 0,
      hoveredStallIdx: -1,
      lastReportedActiveIdx: 0,
      isDark: false,
      inView: true,
      requestRender: () => {},
    };
    sceneCtxRef.current = ctx;

    // Adaptare LIVE la tema light / dark
    function applyTheme(theme) {
      const isDark = theme === "dark";
      ctx.isDark = isDark;
      fog.color.setHex(isDark ? 0x0f0e0d : 0xf6f5f2);
      fog.density = isDark ? 0.038 : 0.024;

      groundMat.color.setHex(isDark ? 0x2b2724 : 0xf0ece5);
      groundMat.roughness = isDark ? 0.78 : 0.84;
      wallMat.color.setHex(isDark ? 0x1b1917 : 0xede8df);
      pilasterMat.color.setHex(isDark ? 0x24211e : 0xe3dcd1);
      wallPlinthMat.color.setHex(isDark ? 0x141210 : 0xcbc3b7);
      curbMat.color.setHex(isDark ? 0x1e1b18 : 0xd1c9bd);

      sharedMats.woodWalnut.color.setHex(isDark ? 0xcab59e : 0xffffff);
      sharedMats.counterTopMat.color.setHex(isDark ? 0x9b9084 : 0xffffff);
      sharedMats.espressoMetal.color.setHex(isDark ? 0x2b2622 : 0x221e1b);
      sharedMats.warmDiffuser.emissiveIntensity = isDark ? 1.38 : 0.72;
      sharedMats.stallContactShadow.opacity = isDark ? 0.58 : 0.46;

      hemiLight.color.setHex(isDark ? 0xfff0dc : 0xfffdf9);
      hemiLight.groundColor.setHex(isDark ? 0x141210 : 0x5c554c);
      hemiLight.intensity = isDark ? 0.72 : 1.06;
      scene.environmentIntensity = isDark ? 0.44 : 0.56;

      keyLight.intensity = isDark ? 1.48 : 1.84;
      rimLight.intensity = isDark ? 0.68 : 0.46;
      renderer.toneMappingExposure = isDark ? 1.14 : 1.04;
    }

    applyTheme(getCurrentTheme());

    const themeObserver = new MutationObserver(() => {
      applyTheme(getCurrentTheme());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Resize responsive
    let camZ = 6.2;
    let camY = 2.3;

    function handleResize() {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      if (w >= 980) {
        camZ = 5.9;
        camY = 2.25;
      } else if (w >= 640) {
        camZ = 6.6;
        camY = 2.38;
      } else {
        camZ = 7.4;
        camY = 2.48;
      }
    }

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Raycaster + Drag orizontal + Click pe produs
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const canvasEl = renderer.domElement;

    let isDragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastDragX = 0;
    let totalDragDist = 0;
    let dragVelocity = 0;
    let downHitStallIdx = -1;

    function raycastStall(clientX, clientY) {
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
        if (typeof node.userData?.stallIndex === "number") {
          return node.userData.stallIndex;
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
      lastDragX = e.clientX;
      totalDragDist = 0;
      dragVelocity = 0;
      downHitStallIdx = raycastStall(e.clientX, e.clientY);
      try {
        canvasEl.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore pointer capture errors
      }
    }

    function onPointerMove(e) {
      if (isDragging) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - pointerDownY;
        lastDragX = e.clientX;
        totalDragDist = Math.hypot(
          e.clientX - pointerDownX,
          dy
        );
        const deltaWorld = -dx * 0.0155;
        dragVelocity = deltaWorld;
        ctx.targetScrollX = Math.max(
          -0.6,
          Math.min(ctx.maxScrollX + 0.6, ctx.targetScrollX + deltaWorld)
        );
        return;
      }

      if (e.target !== canvasEl) {
        onPointerLeave();
        return;
      }

      const hitIdx = raycastStall(e.clientX, e.clientY);
      if (hitIdx !== ctx.hoveredStallIdx) {
        ctx.hoveredStallIdx = hitIdx;
        canvasEl.style.cursor = hitIdx >= 0 ? "pointer" : "grab";
        if (hitIdx >= 0 && ctx.stallEntries[hitIdx]) {
          setHoveredId(ctx.stallEntries[hitIdx].produs.id);
        } else {
          setHoveredId(null);
        }
      }
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      isDragging = false;
      try {
        if (canvasEl.hasPointerCapture?.(e.pointerId)) {
          canvasEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore pointer capture errors
      }

      // Inerție fină și clamp curat în limite
      ctx.targetScrollX = Math.max(
        0,
        Math.min(ctx.maxScrollX, ctx.targetScrollX + dragVelocity * 6.5)
      );

      // Dacă a fost click curat pe un produs 3D -> deschide pagina produsului!
      if (totalDragDist < 8) {
        const upHit = raycastStall(e.clientX, e.clientY);
        const chosenIdx = upHit >= 0 ? upHit : downHitStallIdx;
        if (chosenIdx >= 0 && ctx.stallEntries[chosenIdx]) {
          const prod = ctx.stallEntries[chosenIdx].produs;
          onOpenProdusRef.current?.(prod);
        }
      }
      downHitStallIdx = -1;
    }

    function onPointerLeave() {
      if (ctx.hoveredStallIdx !== -1) {
        ctx.hoveredStallIdx = -1;
        canvasEl.style.cursor = "grab";
        setHoveredId(null);
      }
    }

    // Rotița orizontală (sau Shift + wheel) — fără a bloca scroll-ul vertical normal al paginii!
    function onWheel(e) {
      const horizontalIntent =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
      if (!horizontalIntent) return;
      e.preventDefault();
      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      ctx.targetScrollX = Math.max(
        0,
        Math.min(ctx.maxScrollX, ctx.targetScrollX + rawDelta * 0.012)
      );
    }

    canvasEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    canvasEl.addEventListener("pointerleave", onPointerLeave);
    canvasEl.addEventListener("wheel", onWheel, { passive: false });

    // Oprire completă requestAnimationFrame off-screen / tab ascuns (0% CPU/GPU consumat!)
    let rafId = 0;
    let isDisposed = false;

    function shouldRunLoop() {
      return !isDisposed && !document.hidden && ctx.inView;
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function startLoop() {
      if (rafId || !shouldRunLoop()) return;
      rafId = requestAnimationFrame(animate);
    }

    ctx.requestRender = startLoop;

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        ctx.inView = entries[0]?.isIntersecting ?? true;
        if (ctx.inView) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(stageEl);

    function onVisibilityChange() {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    function animate() {
      rafId = 0;
      if (!shouldRunLoop()) return;

      // Damping fluid al camerei pe alee
      if (!isDragging) {
        ctx.targetScrollX = Math.max(0, Math.min(ctx.maxScrollX, ctx.targetScrollX));
      }
      const reducedMotion = Boolean(prefersReducedRef.current);
      const lerpSpeed = reducedMotion ? 0.25 : 0.1;
      ctx.currentScrollX += (ctx.targetScrollX - ctx.currentScrollX) * lerpSpeed;

      // Actualizare index activ doar când se schimbă taraba din centru
      if (ctx.stallEntries.length > 0) {
        const nearestIdx = Math.max(
          0,
          Math.min(
            ctx.stallEntries.length - 1,
            Math.round(ctx.currentScrollX / STALL_SPACING)
          )
        );
        if (nearestIdx !== ctx.lastReportedActiveIdx) {
          ctx.lastReportedActiveIdx = nearestIdx;
          setActiveState({ key: pageKeyRef.current, index: nearestIdx });
        }
      }

      // Poziție cameră ușor panoramică + lumină cu umbre care urmărește aleea
      camera.position.x = ctx.currentScrollX;
      camera.position.y += (camY - camera.position.y) * 0.08;
      camera.position.z += (camZ - camera.position.z) * 0.08;
      camera.lookAt(ctx.currentScrollX, 1.38, -0.45);

      keyLight.position.set(ctx.currentScrollX + 5.5, 10.5, 6.8);
      keyLight.target.position.set(ctx.currentScrollX, 0.8, -0.2);

      // Animare produse 3D pe standuri (zero levitație în repaus; ridicare lină + rotație doar la hover!)
      let spotlightTargetX = ctx.currentScrollX;
      let spotlightTargetZ = 0.6;
      let spotlightIntensityTarget = ctx.isDark ? 2.2 : 1.5;

      for (let i = 0; i < ctx.stallEntries.length; i++) {
        const entry = ctx.stallEntries[i];
        const isHovered = i === ctx.hoveredStallIdx;
        const distFromCam = Math.abs(entry.worldX - ctx.currentScrollX);

        // Culling ușor de animație pentru standurile îndepărtate
        if (distFromCam > 22) continue;

        const targetLift = isHovered ? HOVER_LIFT_HEIGHT : 0;
        const desiredY = entry.baseY + targetLift;
        entry.productWrap.position.y +=
          (desiredY - entry.productWrap.position.y) * 0.14;

        const targetScale = isHovered ? 1.07 : 1.0;
        const nextScale =
          entry.productWrap.scale.x +
          (targetScale - entry.productWrap.scale.x) * 0.14;
        entry.productWrap.scale.setScalar(nextScale);

        // Umbră AO radială de contact pe blat: se estompează și micșorează lin când obiectul se ridică
        const liftRatio = Math.max(
          0,
          Math.min(1, (entry.productWrap.position.y - entry.baseY) / HOVER_LIFT_HEIGHT)
        );
        const baseShadowOpacity = ctx.isDark ? 0.6 : 0.48;
        entry.productShadowMat.opacity = baseShadowOpacity * (1 - liftRatio * 0.58);
        const shadowScaleFactor = 1 - liftRatio * 0.18;
        entry.productShadowMesh.scale.set(
          entry.shadowW * shadowScaleFactor,
          entry.shadowD * shadowScaleFactor,
          1
        );

        if (isHovered) {
          entry.glowRingMat.opacity += (0.48 - entry.glowRingMat.opacity) * 0.16;
          spotlightTargetX = entry.worldX;
          spotlightTargetZ = entry.worldZ + 0.85;
          spotlightIntensityTarget = ctx.isDark ? 4.4 : 3.2;
        } else {
          const nearRingTarget = distFromCam < 1.8 ? 0.16 : 0.0;
          entry.glowRingMat.opacity +=
            (nearRingTarget - entry.glowRingMat.opacity) * 0.12;
        }
      }

      hoverLight.position.x += (spotlightTargetX - hoverLight.position.x) * 0.12;
      hoverLight.position.z += (spotlightTargetZ - hoverLight.position.z) * 0.12;
      hoverLight.intensity +=
        (spotlightIntensityTarget - hoverLight.intensity) * 0.12;

      renderer.render(scene, camera);

      if (shouldRunLoop()) {
        rafId = requestAnimationFrame(animate);
      }
    }

    startLoop();

    return () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      canvasEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      canvasEl.removeEventListener("pointerleave", onPointerLeave);
      canvasEl.removeEventListener("wheel", onWheel);

      sceneCtxRef.current = null;
      pilasterInstanced.dispose();
      disposeObject3D(scene);
      sharedGeoSet.forEach((g) => g.dispose());
      sharedMatSet.forEach((m) => m.dispose());
      envRT.dispose();
      travertineTex.map.dispose();
      travertineTex.bump.dispose();
      travertineTex.roughness.dispose();
      plasterTex.map.dispose();
      plasterTex.bump.dispose();
      walnutWoodTex.map.dispose();
      walnutWoodTex.bump.dispose();
      walnutWoodTex.roughness.dispose();
      topStoneWoodTex.map.dispose();
      topStoneWoodTex.bump.dispose();
      topStoneWoodTex.roughness.dispose();
      linenBumpTex.dispose();
      contactShadowTex.dispose();
      Object.values(awningTextures).forEach((t) => t.dispose());
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [webglReady, hasProduse]);

  // Effect 2: Reconstrucție curată a standurilor 3D exclusiv când se schimbă `pageIdsKey` (max. 12 standuri/salon!)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !webglReady || !hasProduse) return;

    const currentPageItems = pageIdsKey ? pageProduseRef.current : [];
    const {
      stallsRoot,
      sharedGeos,
      sharedGeoSet,
      sharedMats,
      sharedMatSet,
      contactShadowTex,
    } = ctx;

    // Curățare strictă DOAR a geometriilor/materialelor/texturilor proprii produselor (fără a elibera sharedGeos / sharedMats / texturi shared!)
    const oldChildren = [...stallsRoot.children];
    for (const child of oldChildren) {
      stallsRoot.remove(child);
      const geos = new Set();
      const mats = new Set();
      child.traverse((node) => {
        if (node.userData) {
          node.userData.disposed = true;
        }
        if (node.geometry && !sharedGeoSet.has(node.geometry)) {
          geos.add(node.geometry);
        }
        if (node.material) {
          const list = Array.isArray(node.material)
            ? node.material
            : [node.material];
          for (const m of list) {
            if (!sharedMatSet.has(m)) mats.add(m);
          }
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => {
        for (const key of [
          "map",
          "bumpMap",
          "roughnessMap",
          "emissiveMap",
          "metalnessMap",
          "alphaMap",
          "normalMap",
        ]) {
          const tex = m[key];
          if (tex && !tex.userData?.shared) {
            tex.dispose();
          }
        }
        m.dispose();
      });
    }

    const entries = [];
    const hitTargets = [];
    const flutePositionsX = [-1.13, -1.01, -0.89, -0.77, 0.77, 0.89, 1.01, 1.13];

    currentPageItems.forEach((produs, idx) => {
      const worldX = idx * STALL_SPACING;
      // Ușoară variație ritmică pe Z pentru profunzime arhitecturală
      const worldZ = -0.35 + Math.sin(idx * 0.7) * 0.14;

      const stallGroup = new THREE.Group();
      stallGroup.position.set(worldX, 0, worldZ);
      stallsRoot.add(stallGroup);

      // 0. Umbră AO radială de contact sub baza standului pe podeaua de travertin
      const stallShadow = new THREE.Mesh(
        sharedGeos.stallContactShadow,
        sharedMats.stallContactShadow
      );
      stallShadow.rotation.x = -Math.PI / 2;
      stallShadow.position.set(0, 0.004, 0.02);
      stallGroup.add(stallShadow);

      // 1. Stand minimalist de showroom: soclu espresso, corp din nuc afumat, riflaje verticale discrete, blat cald
      addSharedMesh(stallGroup, sharedGeos.counterPlinth, sharedMats.espressoMetal, [0, 0.05, 0]);
      addSharedMesh(stallGroup, sharedGeos.counterBody, sharedMats.woodWalnut, [0, 0.49, 0]);

      // Panou frontal riflat vertical simetric în stânga și dreapta plăcuței de preț (zero intersecție cu tagBoard)
      for (let f = 0; f < flutePositionsX.length; f++) {
        addSharedMesh(
          stallGroup,
          sharedGeos.flutedSlat,
          sharedMats.woodWalnut,
          [flutePositionsX[f], 0.48, 0.63]
        );
      }

      addSharedMesh(
        stallGroup,
        sharedGeos.counterTop,
        sharedMats.counterTopMat,
        [0, COUNTER_TOP_CENTER_Y, 0.03]
      );

      // Baghetă subțire de accent sub blat în culoarea categoriei
      const accentStripMat =
        produs.eticheta === "Donatie"
          ? sharedMats.accentDonatie
          : produs.eticheta === "Schimb"
            ? sharedMats.accentSchimb
            : sharedMats.accentVanzare;
      addSharedMesh(stallGroup, sharedGeos.accentStrip, accentStripMat, [0, 0.854, 0.632]);

      // 2. Ramă verticală subțire din oțel espresso cu flanșe din bronz mat (fără contrafișe rustice!)
      addSharedMesh(stallGroup, sharedGeos.postCollar, sharedMats.matteBronze, [-1.26, 0.982, -0.62]);
      addSharedMesh(stallGroup, sharedGeos.postCollar, sharedMats.matteBronze, [1.26, 0.982, -0.62]);
      addSharedMesh(stallGroup, sharedGeos.postCollar, sharedMats.matteBronze, [-1.26, 0.982, 0.62]);
      addSharedMesh(stallGroup, sharedGeos.postCollar, sharedMats.matteBronze, [1.26, 0.982, 0.62]);

      addSharedMesh(stallGroup, sharedGeos.postBack, sharedMats.espressoMetal, [-1.26, 1.895, -0.62]);
      addSharedMesh(stallGroup, sharedGeos.postBack, sharedMats.espressoMetal, [1.26, 1.895, -0.62]);
      addSharedMesh(stallGroup, sharedGeos.postFront, sharedMats.espressoMetal, [-1.26, 1.815, 0.62]);
      addSharedMesh(stallGroup, sharedGeos.postFront, sharedMats.espressoMetal, [1.26, 1.815, 0.62]);

      addSharedMesh(stallGroup, sharedGeos.beamX, sharedMats.espressoMetal, [0, 2.815, -0.62]);
      addSharedMesh(stallGroup, sharedGeos.beamX, sharedMats.espressoMetal, [0, 2.655, 0.62]);
      addSharedMesh(stallGroup, sharedGeos.sideRail, sharedMats.espressoMetal, [-1.26, 2.735, 0], [0.128, 0, 0]);
      addSharedMesh(stallGroup, sharedGeos.sideRail, sharedMats.espressoMetal, [1.26, 2.735, 0], [0.128, 0, 0]);

      // Spot liniar cald arhitectural integrat sub grinda frontală (fără bec sferic rustic)
      addSharedMesh(stallGroup, sharedGeos.linearLightHousing, sharedMats.espressoMetal, [0, 2.612, 0.59], [0, 0, 0], false, false);
      addSharedMesh(stallGroup, sharedGeos.linearLightDiffuser, sharedMats.warmDiffuser, [0, 2.593, 0.59], [0, 0, 0], false, false);

      // 3. Copertină monocromă din pânză de in texturată cu bandă discretă de accent pe marginea frontală
      const awningMat =
        produs.eticheta === "Donatie"
          ? sharedMats.awningDonatie
          : produs.eticheta === "Schimb"
            ? sharedMats.awningSchimb
            : sharedMats.awningVanzare;
      addSharedMesh(stallGroup, sharedGeos.awningRoof, awningMat, [0, 2.762, 0.08], [0.128, 0, 0]);
      addSharedMesh(stallGroup, sharedGeos.awningValance, awningMat, [0, 2.595, 0.938]);
      addSharedMesh(stallGroup, sharedGeos.awningTrim, accentStripMat, [0, 2.528, 0.938], [0, 0, 0], false, false);

      // 4. Plăcuță 3D de preț/titlu separată curat de corp & riflaje (zero coliziune pe X/Z)
      const priceTex = createPriceTagTexture(produs);
      const priceMat = new THREE.MeshStandardMaterial({
        map: priceTex,
        roughness: 0.44,
        metalness: 0.06,
      });
      addSharedMesh(stallGroup, sharedGeos.tagBoard, sharedMats.espressoMetal, [0, 0.48, 0.652]);
      addSharedMesh(stallGroup, sharedGeos.tagFace, priceMat, [0, 0.48, 0.673], [0, 0, 0], false, false);

      // 5. Inel ultra-subtil din bronz/accent pe blat (vizibil discret doar la selecție/hover)
      const ringColor =
        produs.eticheta === "Donatie" ? 0x4e7a5e : 0xc49f64;
      const glowRingMat = new THREE.MeshBasicMaterial({
        color: ringColor,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const glowRing = new THREE.Mesh(sharedGeos.glowRing, glowRingMat);
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.set(0, COUNTER_TOP_SURFACE_Y + 0.004, 0.04);
      stallGroup.add(glowRing);

      // 6. Modelul 3D REAL al produsului ancorat EXACT pe fața superioară a blatului (zero levitație!)
      const productWrap = new THREE.Group();
      const productMesh = createProductMesh3D(produs, 1.25);
      productMesh.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(productMesh);
      const bottomOffset = Number.isFinite(box.min.y) ? -box.min.y : 0;
      productMesh.position.y += bottomOffset;
      productWrap.add(productMesh);

      const size = new THREE.Vector3();
      box.getSize(size);
      const shadowW = Number.isFinite(size.x)
        ? Math.min(1.55, Math.max(0.58, size.x * 1.18))
        : 0.85;
      const shadowD = Number.isFinite(size.z)
        ? Math.min(1.15, Math.max(0.58, size.z * 1.18))
        : 0.85;

      // Umbră AO radială moale de contact sub produs pe blat
      const productShadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: ctx.isDark ? 0.6 : 0.48,
        depthWrite: false,
      });
      const productShadowMesh = new THREE.Mesh(
        sharedGeos.productShadowPlane,
        productShadowMat
      );
      productShadowMesh.rotation.x = -Math.PI / 2;
      productShadowMesh.position.set(0, COUNTER_TOP_SURFACE_Y + 0.0025, 0.04);
      productShadowMesh.scale.set(shadowW, shadowD, 1);
      stallGroup.add(productShadowMesh);

      const baseY = COUNTER_TOP_SURFACE_Y;
      productWrap.position.set(0, baseY, 0.04);
      productWrap.rotation.y = (idx % 4) * 0.42 - 0.32;
      stallGroup.add(productWrap);

      // Hitbox generos pentru Raycaster pe produs & stand (geometrie + material partajate)
      const hitMesh = new THREE.Mesh(sharedGeos.hitBox, sharedMats.hitMat);
      hitMesh.position.set(0, COUNTER_TOP_SURFACE_Y + 0.82, 0.08);
      hitMesh.userData = { stallIndex: idx, produsId: produs.id };
      stallGroup.add(hitMesh);
      hitTargets.push(hitMesh);

      entries.push({
        produs,
        stallGroup,
        productWrap,
        glowRingMat,
        productShadowMesh,
        productShadowMat,
        shadowW,
        shadowD,
        worldX,
        worldZ,
        baseY,
      });

      // Stâlp cilindric minimalist de iluminat de galerie între fiecare 2 standuri
      if (idx % 2 === 0) {
        const lamp = buildGalleryLampPost(
          sharedGeos,
          sharedMats.espressoMetal,
          sharedMats.matteBronze,
          sharedMats.warmDiffuser
        );
        lamp.position.set(worldX - STALL_SPACING * 0.5, 0, -1.22);
        stallsRoot.add(lamp);
      }
    });

    // Ultimul stâlp de iluminat la capătul aleii salonului curent
    if (currentPageItems.length > 0) {
      const endLamp = buildGalleryLampPost(
        sharedGeos,
        sharedMats.espressoMetal,
        sharedMats.matteBronze,
        sharedMats.warmDiffuser
      );
      endLamp.position.set(
        (currentPageItems.length - 1) * STALL_SPACING + STALL_SPACING * 0.5,
        0,
        -1.22
      );
      stallsRoot.add(endLamp);
    }

    const landingIdx = Math.max(
      0,
      Math.min(Math.max(0, currentPageItems.length - 1), pendingJumpIndexRef.current)
    );
    pendingJumpIndexRef.current = 0;

    ctx.stallEntries = entries;
    ctx.hitTargets = hitTargets;
    ctx.maxScrollX = Math.max(0, (currentPageItems.length - 1) * STALL_SPACING);
    ctx.targetScrollX = landingIdx * STALL_SPACING;
    ctx.currentScrollX = ctx.targetScrollX;
    ctx.hoveredStallIdx = -1;
    ctx.lastReportedActiveIdx = landingIdx;
    ctx.requestRender();
  }, [pageIdsKey, webglReady, hasProduse]);

  const paginationItems = useMemo(
    () => getPaginationItems(safePage, totalPages),
    [safePage, totalPages]
  );

  // Navigare cu săgețile tastaturii când scena are focus
  function handleStageKeyDown(e) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollToStallIndex(safeActiveIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollToStallIndex(safeActiveIndex - 1);
    } else if (e.key === "Enter" && inspectedProdus) {
      onOpenProdus?.(inspectedProdus);
    }
  }

  // Stare goală prietenoasă (`data-testid="empty"`)
  if (!hasProduse) {
    return (
      <motion.div
        className={`panel ${styles.emptyPanel}`}
        data-testid="empty"
        initial={prefersReduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_EXPO }}
      >
        <img
          src="/illustrations/empty-results.jpg"
          alt=""
          className={styles.emptyIllustration}
          loading="lazy"
        />
        <p className={styles.emptyTitle}>
          Nu am găsit nicio tarabă pentru filtrele selectate.
        </p>
        <p className={styles.emptyHint}>
          Încearcă un alt termen de căutare sau resetează filtrele pentru a
          redeschide toată aleea Târgului Local.
        </p>
        {onResetFiltre && (
          <button type="button" className="btn" onClick={onResetFiltre}>
            Resetează filtrele
          </button>
        )}
      </motion.div>
    );
  }

  // Fallback elegant fără WebGL
  if (!webglReady) {
    return (
      <div className={styles.fallbackWrap}>
        <div className={styles.fallbackBanner}>
          <span>
            Modul 3D WebGL nu este activ pe acest dispozitiv — vezi tarabele
            Târgului Local în format editorial.
          </span>
          <strong>
            {totalPages > 1
              ? `Salon ${safePage + 1} / ${totalPages} · Tarabele ${String(pageStart + 1).padStart(2, "0")}–${String(pageEnd).padStart(2, "0")} din ${produse.length}`
              : `${produse.length} tarabe active`}
          </strong>
        </div>
        <div className={styles.fallbackGrid}>
          {pageProduse.map((prod) => {
            const specs = estimeazaSpecificatii3D(prod);
            const eco = calculeazaImpactEco(prod);
            const pd = calculeazaPretDinamic(prod);
            const esteAlMeu = prod.esteAlMeu !== false;
            const inCos = cos.some((c) => c.id === prod.id);
            const inFav = favorite.includes(prod.id);
            const inCompara = compara.some((c) => c.id === prod.id);
            const awningCls =
              prod.eticheta === "Donatie"
                ? styles.fallbackAwningDonatie
                : prod.eticheta === "Schimb"
                  ? styles.fallbackAwningSchimb
                  : styles.fallbackAwningVanzare;
            return (
              <article
                key={prod.id}
                className={styles.fallbackStall}
                data-testid="item"
                data-id={prod.id}
              >
                <div className={awningCls} aria-hidden="true" />
                <div className={styles.fallbackBody}>
                  <div className={styles.inspectorHeader}>
                    <div className={styles.inspectorBadges}>
                      {onToggleProdus && esteAlMeu && (
                        <input
                          type="checkbox"
                          className={styles.railCheck}
                          checked={Boolean(prod.gata)}
                          onChange={() => onToggleProdus(prod.id)}
                          aria-label={`Marchează ${prod.titlu}`}
                          data-testid="item-toggle"
                        />
                      )}
                      <span className={getBadgeClass(prod.eticheta)}>
                        {ETICHETE_LABEL[prod.eticheta] ?? prod.eticheta}
                      </span>
                      {pd && (
                        <span className={styles.antiWasteBadge}>
                          {pd.esteDonatieAcum
                            ? "Anti-Risipă · Gratuit"
                            : pd.areReducere
                              ? `−${pd.procentReducereTotal || pd.procentScadere}%`
                              : "Anti-Risipă"}
                        </span>
                      )}
                    </div>
                    <span className={styles.ecoPill}>
                      <IconLeaf size={13} /> −{eco.co2Kg} kg CO₂
                    </span>
                  </div>
                  <h3 className={styles.fallbackTitle}>
                    <Link
                      to={urlProdus(prod)}
                      className={
                        prod.gata
                          ? `${styles.railName} ${styles.railNameDone}`
                          : styles.railName
                      }
                      data-testid="item-link"
                    >
                      {prod.titlu}
                    </Link>
                  </h3>
                  <div className={styles.fallbackMeta}>
                    <span className={styles.pricePair}>
                      <strong>{pd ? pd.pretAfisat : prod.pret}</strong>
                      {pd?.areReducere && (
                        <span className={styles.oldPriceStrike}>
                          {pd.pretInitial} RON
                        </span>
                      )}
                    </span>
                    <span>{specs.greutate}</span>
                  </div>
                  <div className={styles.locationRow}>
                    <IconMapPin size={13} />
                    <span>{prod.zona}</span>
                    {!esteAlMeu && prod.vanzatorNume && (
                      <span className={styles.sellerChip}>
                        · {prod.vanzatorNume}
                      </span>
                    )}
                  </div>
                  <div className={styles.inspectorActions}>
                    <button
                      type="button"
                      className={`btn ${styles.detailCta}`}
                      onClick={() => onOpenProdus?.(prod)}
                    >
                      <span>Vezi detalii 3D</span>
                      <IconArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className={
                        inCos
                          ? `${styles.actionIconBtn} ${styles.actionCartDone}`
                          : styles.actionIconBtn
                      }
                      onClick={() => onAdaugaInCos?.(prod)}
                      disabled={prod.gata}
                      aria-label={
                        inCos
                          ? `Deja în coș (${prod.titlu})`
                          : `Adaugă ${prod.titlu} în coș`
                      }
                    >
                      {inCos ? <IconCheck size={15} /> : <IconCart size={15} />}
                    </button>
                    <button
                      type="button"
                      className={
                        inCompara
                          ? `${styles.actionIconBtn} ${styles.actionIconActive}`
                          : styles.actionIconBtn
                      }
                      onClick={() => onToggleCompara?.(prod)}
                      aria-label={`Compară ${prod.titlu}`}
                      aria-pressed={inCompara}
                      title="Compară"
                    >
                      <IconCompare size={15} />
                    </button>
                    <button
                      type="button"
                      className={
                        inFav
                          ? `${styles.actionIconBtn} ${styles.actionFavActive}`
                          : styles.actionIconBtn
                      }
                      onClick={(e) => onToggleFavorite?.(prod.id, e)}
                      aria-label={
                        inFav
                          ? `Scoate ${prod.titlu} de la favorite`
                          : `Adaugă ${prod.titlu} la favorite`
                      }
                      aria-pressed={inFav}
                      title="Favorite"
                    >
                      <IconHeart size={15} filled={inFav} />
                    </button>
                    {onQuickView && (
                      <button
                        type="button"
                        className={styles.actionIconBtn}
                        onClick={() => onQuickView(prod)}
                        aria-label={`Previzualizare rapidă ${prod.titlu}`}
                        title="Previzualizare rapidă"
                      >
                        <IconEye size={15} />
                      </button>
                    )}
                    {onDeleteProdus && esteAlMeu && (
                      <button
                        type="button"
                        className={styles.railDeleteBtn}
                        onClick={() => onDeleteProdus(prod.id)}
                        aria-label={`Șterge ${prod.titlu}`}
                        title="Șterge anunțul"
                        data-testid="item-delete"
                      >
                        <IconTrash size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {totalPages > 1 && (
          <nav
            className={`${styles.salonPagination} ${styles.fallbackPagination}`}
            aria-label="Navigare între saloanele de tarabe"
          >
            <button
              type="button"
              className={styles.pageNavBtn}
              onClick={() => goToPage(safePage - 1, 0)}
              disabled={safePage <= 0}
              aria-label="Salonul anterior"
            >
              ‹
            </button>
            <div className={styles.pageNumbers}>
              {paginationItems.map((item) =>
                typeof item === "string" ? (
                  <span key={item} className={styles.pageEllipsis} aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className={
                      item === safePage
                        ? `${styles.pageBtn} ${styles.pageBtnActive}`
                        : styles.pageBtn
                    }
                    onClick={() => goToPage(item, 0)}
                    aria-current={item === safePage ? "page" : undefined}
                    aria-label={`Salonul ${item + 1}`}
                  >
                    {item + 1}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              className={styles.pageNavBtn}
              onClick={() => goToPage(safePage + 1, 0)}
              disabled={safePage >= totalPages - 1}
              aria-label="Salonul următor"
            >
              ›
            </button>
          </nav>
        )}
      </div>
    );
  }

  const inspectedSpecs = inspectedProdus
    ? estimeazaSpecificatii3D(inspectedProdus)
    : null;
  const inspectedEco = inspectedProdus
    ? calculeazaImpactEco(inspectedProdus)
    : null;
  const inspectedModelType = inspectedProdus
    ? detecteazaTipModel3D(inspectedProdus)
    : "generic";
  const inspectedInCos = inspectedProdus
    ? cos.some((c) => c.id === inspectedProdus.id)
    : false;
  const inspectedInFav = inspectedProdus
    ? favorite.includes(inspectedProdus.id)
    : false;
  const inspectedInCompara = inspectedProdus
    ? compara.some((c) => c.id === inspectedProdus.id)
    : false;
  const inspectedPretDinamic = inspectedProdus
    ? calculeazaPretDinamic(inspectedProdus)
    : null;
  const inspectedEsteAlMeu = inspectedProdus
    ? inspectedProdus.esteAlMeu !== false
    : true;

  return (
    <div className={styles.splitLayout}>
      {/* Coloana stângă (~70%): Scena 3D cu Tarabe, complet degajată */}
      <div
        ref={stageRef}
        className={styles.stageWrap}
        tabIndex={0}
        onKeyDown={handleStageKeyDown}
        role="region"
        aria-label="Aleea Târgului Local 3D cu tarabe interactive"
      >
        <div ref={canvasHostRef} className={styles.canvasHost} />
        <div className={styles.stageVignette} aria-hidden="true" />

        {/* HUD superior: titlu alee + legendă copertine */}
        <div className={styles.stageTopHud}>
          <div className={styles.hudPill}>
            <span className={styles.hudDot} aria-hidden="true" />
            <IconSparkles size={14} />
            <span>Aleea Tarabelor 3D • Click pe obiect pentru 360°</span>
          </div>

          <div className={styles.legendGroup} aria-label="Legendă culori tarabe">
            <span className={styles.legendItem}>
              <span className={styles.swatchVanzare} /> Vânzare
            </span>
            <span className={styles.legendItem}>
              <span className={styles.swatchSchimb} /> Schimb
            </span>
            <span className={styles.legendItem}>
              <span className={styles.swatchDonatie} /> Donație
            </span>
          </div>
        </div>

        {/* Săgeți mari de navigare stânga / dreapta (trec lin și între saloane) */}
        <button
          type="button"
          className={`${styles.navArrow} ${styles.navArrowLeft}`}
          onClick={() => scrollToStallIndex(safeActiveIndex - 1)}
          disabled={safePage <= 0 && safeActiveIndex <= 0}
          aria-label={
            safeActiveIndex <= 0 && safePage > 0
              ? `Salonul anterior (${safePage})`
              : "Taraba anterioară"
          }
          title={
            safeActiveIndex <= 0 && safePage > 0
              ? `Salonul anterior (${safePage})`
              : "Taraba anterioară"
          }
        >
          <IconArrowLeft size={20} />
        </button>

        <button
          type="button"
          className={`${styles.navArrow} ${styles.navArrowRight}`}
          onClick={() => scrollToStallIndex(safeActiveIndex + 1)}
          disabled={safePage >= totalPages - 1 && safeActiveIndex >= pageProduse.length - 1}
          aria-label={
            safeActiveIndex >= pageProduse.length - 1 && safePage < totalPages - 1
              ? `Salonul următor (${safePage + 2})`
              : "Următoarea tarabă"
          }
          title={
            safeActiveIndex >= pageProduse.length - 1 && safePage < totalPages - 1
              ? `Salonul următor (${safePage + 2})`
              : "Următoarea tarabă"
          }
        >
          <IconArrowRight size={20} />
        </button>

        {/* Bara de progres & navigator jos */}
        <div className={styles.bottomBar}>
          <div className={styles.stallCounter}>
            <span>
              {totalPages > 1
                ? `Salon ${safePage + 1}/${totalPages} · Taraba ${pageStart + safeActiveIndex + 1} / ${produse.length}`
                : `Taraba ${safeActiveIndex + 1} / ${produse.length}`}
            </span>
            {inspectedProdus && (
              <span className={styles.stallCounterMuted}>
                • {inspectedProdus.titlu}
              </span>
            )}
          </div>

          {pageProduse.length > 1 && (
            <div className={styles.progressSliderWrap}>
              <input
                type="range"
                min="0"
                max={pageProduse.length - 1}
                step="1"
                value={safeActiveIndex}
                onChange={(e) => scrollToStallIndex(Number(e.target.value))}
                className={styles.progressSlider}
                aria-label="Navighează prin tarabele 3D din salonul curent"
              />
            </div>
          )}

          <span className={styles.dragHelper}>
            Trage orizontal sau ‹ / ›
          </span>
        </div>
      </div>

      {/* Coloana dreaptă (~30%): Panou lateral dedicat cu detalii + selector rapid de tarabe */}
      <aside
        className={styles.sidePanel}
        aria-label="Detalii tarabă activă și navigator rapid"
      >
        <AnimatePresence mode="wait">
          {inspectedProdus && inspectedSpecs && inspectedEco && (
            <motion.div
              key={inspectedProdus.id}
              className={styles.inspectorCard}
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_EXPO }}
            >
              <div className={styles.inspectorHeader}>
                <div className={styles.inspectorBadges}>
                  <span className={getBadgeClass(inspectedProdus.eticheta)}>
                    {ETICHETE_LABEL[inspectedProdus.eticheta] ??
                      inspectedProdus.eticheta}
                  </span>
                  {inspectedProdus.categorie_nume && (
                    <span className={styles.categoryChip}>
                      {inspectedProdus.categorie_nume}
                    </span>
                  )}
                  <span
                    className={
                      inspectedProdus.gata
                        ? `${styles.statusChip} ${styles.statusSold}`
                        : styles.statusChip
                    }
                  >
                    {inspectedProdus.gata ? "Indisponibil" : "Pe tarabă"}
                  </span>
                  {inspectedPretDinamic && (
                    <span className={styles.antiWasteBadge}>
                      {inspectedPretDinamic.esteDonatieAcum
                        ? "Anti-Risipă · Gratuit"
                        : inspectedPretDinamic.areReducere
                          ? `Anti-Risipă −${inspectedPretDinamic.procentReducereTotal || inspectedPretDinamic.procentScadere}%`
                          : "Anti-Risipă"}
                    </span>
                  )}
                </div>

                <span className={styles.ecoPill}>
                  <IconLeaf size={13} /> −{inspectedEco.co2Kg} kg CO₂
                </span>
              </div>

              <div className={styles.inspectorTitleRow}>
                <div className={styles.inspectorTitleBlock}>
                  <h3 className={styles.inspectorTitle}>
                    {inspectedProdus.titlu}
                  </h3>
                  <span className={styles.inspectorModel}>
                    {MODEL_LABELS[inspectedModelType] ?? MODEL_LABELS.generic}
                  </span>
                </div>
                <div className={styles.inspectorPriceCol}>
                  <strong className={styles.inspectorPrice}>
                    {inspectedPretDinamic
                      ? inspectedPretDinamic.pretAfisat
                      : inspectedProdus.pret}
                  </strong>
                  {inspectedPretDinamic?.areReducere && (
                    <span className={styles.oldPriceStrike}>
                      {inspectedPretDinamic.pretInitial} RON
                    </span>
                  )}
                </div>
              </div>

              <div className={styles.specsGrid}>
                <div className={styles.specBox}>
                  <span className={styles.specLabel}>Greutate</span>
                  <span className={styles.specValue}>
                    {inspectedSpecs.greutate}
                  </span>
                </div>
                <div className={styles.specBox}>
                  <span className={styles.specLabel}>Dimensiuni</span>
                  <span className={styles.specValue}>
                    {inspectedSpecs.dimensiuni}
                  </span>
                </div>
                <div className={styles.specBox}>
                  <span className={styles.specLabel}>Material</span>
                  <span className={styles.specValue}>
                    {inspectedSpecs.material}
                  </span>
                </div>
                <div className={styles.specBox}>
                  <span className={styles.specLabel}>Stare</span>
                  <span className={styles.specValue}>{inspectedSpecs.stare}</span>
                </div>
              </div>

              <div className={styles.locationRow}>
                <IconMapPin size={14} />
                <span>{inspectedProdus.zona}</span>
                {!inspectedEsteAlMeu && inspectedProdus.vanzatorNume && (
                  <span className={styles.sellerChip}>
                    · De {inspectedProdus.vanzatorNume}
                  </span>
                )}
              </div>

              <div className={styles.inspectorActions}>
                <button
                  type="button"
                  className={`btn ${styles.detailCta}`}
                  onClick={() => onOpenProdus?.(inspectedProdus)}
                >
                  <span>Vezi detalii 3D</span>
                  <IconArrowRight size={14} />
                </button>

                <button
                  type="button"
                  className={
                    inspectedInCos
                      ? `${styles.actionIconBtn} ${styles.actionCartDone}`
                      : styles.actionIconBtn
                  }
                  onClick={() => onAdaugaInCos?.(inspectedProdus)}
                  disabled={inspectedProdus.gata}
                  aria-label={
                    inspectedInCos
                      ? "Deja în coș (mai adaugă)"
                      : "Adaugă în coș"
                  }
                  title={inspectedProdus.gata ? "Indisponibil" : "Adaugă în coș"}
                >
                  {inspectedInCos ? <IconCheck size={15} /> : <IconCart size={15} />}
                </button>

                <button
                  type="button"
                  className={
                    inspectedInCompara
                      ? `${styles.actionIconBtn} ${styles.actionIconActive}`
                      : styles.actionIconBtn
                  }
                  onClick={() => onToggleCompara?.(inspectedProdus)}
                  aria-label="Compară produsul"
                  aria-pressed={inspectedInCompara}
                  title="Compară"
                >
                  <IconCompare size={15} />
                </button>

                <button
                  type="button"
                  className={
                    inspectedInFav
                      ? `${styles.actionIconBtn} ${styles.actionFavActive}`
                      : styles.actionIconBtn
                  }
                  onClick={(e) => onToggleFavorite?.(inspectedProdus.id, e)}
                  aria-label={
                    inspectedInFav ? "Scoate de la favorite" : "Adaugă la favorite"
                  }
                  aria-pressed={inspectedInFav}
                  title="Favorite"
                >
                  <IconHeart size={15} filled={inspectedInFav} />
                </button>

                {onQuickView && (
                  <button
                    type="button"
                    className={styles.actionIconBtn}
                    onClick={() => onQuickView(inspectedProdus)}
                    aria-label="Previzualizare rapidă"
                    title="Previzualizare rapidă"
                  >
                    <IconEye size={15} />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Selector rapid de tarabe + paginare saloane 3D */}
        <div className={styles.railCard}>
          <div className={styles.railHeader}>
            <span className={styles.railTitle}>
              {totalPages > 1
                ? `Salon ${safePage + 1} / ${totalPages}`
                : `Toate tarabele (${produse.length})`}
            </span>
            <span className={styles.railHint}>
              {totalPages > 1
                ? `Tarabele ${String(pageStart + 1).padStart(2, "0")}–${String(pageEnd).padStart(2, "0")} din ${produse.length}`
                : "Salt rapid"}
            </span>
          </div>
          <ul className={styles.railList} data-lenis-prevent>
            {pageProduse.map((prod, idx) => {
              const globalNum = pageStart + idx + 1;
              const esteAlMeu = prod.esteAlMeu !== false;
              const pd = calculeazaPretDinamic(prod);
              const isCurrent =
                inspectedProdus && String(inspectedProdus.id) === String(prod.id);
              const dotClass =
                prod.eticheta === "Donatie"
                  ? styles.swatchDonatie
                  : prod.eticheta === "Schimb"
                    ? styles.swatchSchimb
                    : styles.swatchVanzare;
              const sublinie = [
                prod.categorie_nume,
                !esteAlMeu && prod.vanzatorNume ? prod.vanzatorNume : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={prod.id}
                  className={
                    isCurrent
                      ? `${styles.railItem} ${styles.railItemActive}`
                      : styles.railItem
                  }
                  onClick={() => scrollToStallIndex(idx)}
                  data-testid="item"
                  data-id={prod.id}
                >
                  {onToggleProdus && esteAlMeu && (
                    <input
                      type="checkbox"
                      className={styles.railCheck}
                      checked={Boolean(prod.gata)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => onToggleProdus(prod.id)}
                      aria-label={`Marchează ${prod.titlu}`}
                      data-testid="item-toggle"
                    />
                  )}
                  <span className={styles.railIndex}>
                    {String(globalNum).padStart(2, "0")}
                  </span>
                  <span className={dotClass} aria-hidden="true" />
                  <div className={styles.railInfo}>
                    <Link
                      to={urlProdus(prod)}
                      className={
                        prod.gata
                          ? `${styles.railName} ${styles.railNameDone}`
                          : styles.railName
                      }
                      onClick={(e) => e.stopPropagation()}
                      data-testid="item-link"
                    >
                      {prod.titlu}
                    </Link>
                    {sublinie && (
                      <span className={styles.railCategory}>{sublinie}</span>
                    )}
                  </div>
                  <span className={styles.railPrice}>
                    {pd ? pd.pretAfisat : prod.pret}
                  </span>
                  {onDeleteProdus && esteAlMeu && (
                    <button
                      type="button"
                      className={styles.railDeleteBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProdus(prod.id);
                      }}
                      aria-label={`Șterge ${prod.titlu}`}
                      title="Șterge anunțul"
                      data-testid="item-delete"
                    >
                      <IconTrash size={13} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <nav
              className={styles.salonPagination}
              aria-label="Navigare între saloanele 3D"
            >
              <button
                type="button"
                className={styles.pageNavBtn}
                onClick={() => goToPage(safePage - 1, 0)}
                disabled={safePage <= 0}
                aria-label="Salonul anterior"
                title="Salonul anterior"
              >
                ‹
              </button>

              <div className={styles.pageNumbers}>
                {paginationItems.map((item) =>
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
                        item === safePage
                          ? `${styles.pageBtn} ${styles.pageBtnActive}`
                          : styles.pageBtn
                      }
                      onClick={() => goToPage(item, 0)}
                      aria-current={item === safePage ? "page" : undefined}
                      aria-label={`Salonul ${item + 1}`}
                    >
                      {item + 1}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                className={styles.pageNavBtn}
                onClick={() => goToPage(safePage + 1, 0)}
                disabled={safePage >= totalPages - 1}
                aria-label="Salonul următor"
                title="Salonul următor"
              >
                ›
              </button>
            </nav>
          )}
        </div>
      </aside>
    </div>
  );
}
