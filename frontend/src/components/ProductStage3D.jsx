import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  EASE_EXPO,
  SPRING_SNAPPY,
  estimeazaSpecificatii3D,
} from "../constants.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { readUserStorage, writeUserStorage } from "../utils/userStorage.js";
import {
  MODEL_LABELS,
  createProductMesh3D,
  detecteazaTipModel3D,
  disposeObject3D,
} from "../three/productModels.js";
import {
  IconClose,
  IconLeaf,
  IconMapPin,
  IconMaximize,
  IconPlus,
  IconTrash,
} from "./Icons.jsx";
import styles from "./ProductStage3D.module.css";

const MIN_PITCH = 0.06;
const MAX_PITCH = 0.72;
const DEFAULT_PITCH = 0.24;
const DEFAULT_YAW = 0.42;
const DEFAULT_ZOOM = 4.65;
const MIN_ZOOM = 2.85;
const MAX_ZOOM = 8.2;
const INTRO_DURATION = 0.85;
const QUICK_SPIN_DURATION = 0.92;
const PEDESTAL_TOP_Y = -0.96;
const INSPECT_STORAGE_KEY = "marketplace_inspectie_3d";

const SCALE_REFS = [
  { id: "telefon", keyHint: "1", label: "Telefon", shortCm: "15 cm", heightCm: 15, widthCm: 7.4 },
  { id: "scaun", keyHint: "2", label: "Scaun", shortCm: "82 cm", heightCm: 82, widthCm: 44 },
  { id: "persoana", keyHint: "3", label: "Persoană", shortCm: "175 cm", heightCm: 175, widthCm: 46 },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function areSuportWebGL() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

function citesteTemaDark() {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function parseDimensiuniCm(dimStr) {
  const matches = String(dimStr ?? "").match(/\d+(?:[.,]\d+)?/g);
  if (!matches || matches.length < 3) {
    return { l: 38, w: 28, h: 24, maxDim: 38 };
  }
  const nums = matches.slice(0, 3).map((n) => parseFloat(n.replace(",", ".")));
  const [l, w, h] = nums.map((n) => (Number.isFinite(n) && n > 0 ? n : 24));
  return { l, w, h, maxDim: Math.max(l, w, h, 1) };
}

function formatDimCm(val) {
  if (!Number.isFinite(val)) return "0";
  return Number.isInteger(val)
    ? String(val)
    : val.toFixed(1).replace(".", ",");
}

function alegeReperImplicit(dims) {
  if (dims.maxDim <= 40) return "telefon";
  if (dims.maxDim <= 125) return "scaun";
  return "persoana";
}

function citestePinuriCustom(userId, produsId) {
  if (userId === null || userId === undefined || userId === "") return [];
  const parsed = readUserStorage(INSPECT_STORAGE_KEY, userId, null);
  const list = parsed?.[String(produsId)];
  if (!Array.isArray(list)) return [];
  return list.filter(
    (p) =>
      p &&
      typeof p.id === "string" &&
      typeof p.nota === "string" &&
      Array.isArray(p.pos) &&
      p.pos.length === 3
  );
}

function salveazaPinuriCustom(userId, produsId, pins) {
  if (userId === null || userId === undefined || userId === "") return;
  const existing = readUserStorage(INSPECT_STORAGE_KEY, userId, {});
  const next =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...existing }
      : {};
  if (pins.length === 0) {
    delete next[String(produsId)];
  } else {
    next[String(produsId)] = pins;
  }
  writeUserStorage(INSPECT_STORAGE_KEY, userId, next);
}

function extragePropozitie(text, maxLen = 110) {
  const curat = String(text ?? "").trim().replace(/\s+/g, " ");
  if (!curat) return "";
  const firstSentence = curat.split(/(?<=[.!?])\s+/)[0] || curat;
  if (firstSentence.length <= maxLen) return firstSentence;
  return `${firstSentence.slice(0, maxLen - 1).trimEnd()}…`;
}

function construiestePinuriAuto(produs, specs3D, boxBounds) {
  const min = boxBounds?.min ?? { x: -0.7, y: 0, z: -0.5 };
  const max = boxBounds?.max ?? { x: 0.7, y: 1.5, z: 0.5 };
  const sizeX = Math.max(max.x - min.x, 0.35);
  const sizeY = Math.max(max.y - min.y, 0.35);
  const sizeZ = Math.max(max.z - min.z, 0.35);

  const descriereScurta = extragePropozitie(produs?.descriere, 108);
  const motiv = extragePropozitie(produs?.motivVanzare, 108);
  const eticheta = String(produs?.eticheta ?? "Vanzare").toLowerCase();
  const zona = produs?.zona ? `zona ${produs.zona}` : "predare locală";

  const nota1 = descriereScurta
    ? `Stare ${specs3D.stare.toLowerCase()} • ${descriereScurta}`
    : `Stare îngrijită (${specs3D.stare}), finisaj ${specs3D.material.toLowerCase()}, conform anunțului.`;

  const nota2 = `Verificat pentru utilizare zilnică • ${specs3D.material}, greutate ~${specs3D.greutate} (${specs3D.dimensiuni}).`;

  let nota3 = motiv;
  if (!nota3) {
    if (eticheta.includes("donat")) {
      nota3 = `Oferit gratuit pentru reutilizare locală în ${zona}, disponibil pentru verificare la predare.`;
    } else if (eticheta.includes("schimb")) {
      nota3 = `Disponibil pentru schimb direct în ${zona}; poți inspecta detaliile înainte de predare.`;
    } else {
      nota3 = `Pregătit pentru predare și verificare pe loc în ${zona}, cu economie de resurse prin reutilizare.`;
    }
  }

  return [
    {
      id: "auto-1",
      titlu: "Suprafață principală",
      nota: nota1,
      pos: [
        (min.x + max.x) * 0.5 + sizeX * 0.06,
        min.y + sizeY * 0.72,
        max.z * 0.78 + 0.05,
      ],
      custom: false,
    },
    {
      id: "auto-2",
      titlu: "Structură & îmbinări",
      nota: nota2,
      pos: [
        max.x * 0.82 + 0.05,
        min.y + sizeY * 0.44,
        (min.z + max.z) * 0.5 + sizeZ * 0.16,
      ],
      custom: false,
    },
    {
      id: "auto-3",
      titlu: motiv ? "Motiv predare" : "Detaliu & predare",
      nota: nota3,
      pos: [
        min.x * 0.78 - 0.05,
        min.y + sizeY * 0.28,
        min.z * 0.65 - 0.04,
      ],
      custom: false,
    },
  ];
}

// Texturi procedurale PBR 256×256 pentru platoul din travertin șlefuit
function creeazaTexturiTravertin() {
  const size = 256;

  // 1. Albedo cald de travertin șlefuit
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d");

  // 2. Bump (pori fini + vene sedimentare)
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  // 3. Roughness (piatră mat-satinată cu variații subtile)
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  if (cCtx && bCtx && rCtx) {
    cCtx.fillStyle = "#ebe4d8";
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#888888";
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#a8a8a8";
    rCtx.fillRect(0, 0, size, size);

    // Straturi sedimentare organice discrete
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * size;
      const h = 3 + ((i * 7) % 9);
      const tone = i % 3 === 0 ? "rgba(196, 184, 166, 0.26)" : "rgba(255, 251, 245, 0.22)";
      cCtx.fillStyle = tone;
      cCtx.fillRect(0, y, size, h);

      bCtx.fillStyle = i % 2 === 0 ? "rgba(116, 116, 116, 0.25)" : "rgba(154, 154, 154, 0.2)";
      bCtx.fillRect(0, y, size, h * 0.7);

      rCtx.fillStyle = i % 3 === 0 ? "rgba(190, 190, 190, 0.2)" : "rgba(145, 145, 145, 0.18)";
      rCtx.fillRect(0, y, size, h);
    }

    // Micro-pori caracteristici travertinului (determiniști)
    let seed = 4217;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 240; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rw = 2 + rand() * 11;
      const rh = 0.8 + rand() * 2.1;

      cCtx.fillStyle =
        rand() > 0.35 ? "rgba(164, 150, 132, 0.28)" : "rgba(255, 252, 246, 0.26)";
      cCtx.beginPath();
      cCtx.ellipse(x, y, rw * 0.5, rh * 0.5, 0, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = "rgba(62, 62, 62, 0.34)";
      bCtx.beginPath();
      bCtx.ellipse(x, y, rw * 0.45, rh * 0.45, 0, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = "rgba(218, 218, 218, 0.35)";
      rCtx.beginPath();
      rCtx.ellipse(x, y, rw * 0.5, rh * 0.5, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { map, bumpMap, roughnessMap };
}

function creeazaTexturaUmbraContact() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.03,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, "rgba(18, 14, 11, 0.58)");
    grad.addColorStop(0.42, "rgba(18, 14, 11, 0.25)");
    grad.addColorStop(0.76, "rgba(18, 14, 11, 0.06)");
    grad.addColorStop(1, "rgba(18, 14, 11, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Construiește siluetele 3D arhitecturale mate pentru reperele Scară 1:1 (normalizate la înălțime H = 1.0, min.y = 0)
function construiesteReperTelefon() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xa6a097,
    roughness: 0.36,
    metalness: 0.62,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x1d1c1b,
    roughness: 0.22,
    metalness: 0.12,
  });
  const standMat = new THREE.MeshStandardMaterial({
    color: 0xb6925c,
    roughness: 0.38,
    metalness: 0.82,
  });

  // Raport 15 cm × 7.4 cm × 0.85 cm -> normalizat pe H = 1.0
  const w = 7.4 / 15;
  const t = 0.85 / 15;

  const phoneBody = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.96, t), bodyMat);
  frame.position.y = 0.5;
  frame.castShadow = true;
  frame.receiveShadow = true;
  phoneBody.add(frame);

  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.91, 0.89, t * 0.2),
    screenMat
  );
  screen.position.set(0, 0.5, t * 0.48);
  phoneBody.add(screen);

  const camIsland = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.36, 0.22, t * 0.4),
    bodyMat
  );
  camIsland.position.set(-w * 0.2, 0.78, -t * 0.56);
  phoneBody.add(camIsland);

  phoneBody.rotation.x = -0.09;
  g.add(phoneBody);

  // Mic suport de bronz pentru stabilitate fizică la y = 0
  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.72, 0.025, 0.22),
    standMat
  );
  basePlate.position.set(0, 0.0125, -0.02);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  g.add(basePlate);

  return g;
}

function construiesteReperScaun(archMat) {
  const g = new THREE.Group();
  // Scaun scandinav arhitectural (H = 1.0 -> 82 cm, W = 0.54 -> 44 cm, D = 0.56 -> 46 cm)
  const seatY = 0.54;
  const seatW = 0.52;
  const seatD = 0.5;

  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(seatW, 0.042, seatD),
    archMat
  );
  seat.position.set(0, seatY, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);

  // 4 picioare subțiri ușor evazate, ancorate exact pe y = 0
  const legGeo = new THREE.CylinderGeometry(0.02, 0.015, seatY, 12);
  const legCoords = [
    [-seatW * 0.42, -seatD * 0.4, 0.05, -0.05],
    [seatW * 0.42, -seatD * 0.4, -0.05, -0.05],
    [-seatW * 0.42, seatD * 0.4, 0.05, 0.05],
    [seatW * 0.42, seatD * 0.4, -0.05, 0.05],
  ];
  for (const [lx, lz, rz, rx] of legCoords) {
    const leg = new THREE.Mesh(legGeo, archMat);
    leg.position.set(lx, seatY * 0.5, lz);
    leg.rotation.set(rx, 0, rz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    g.add(leg);
  }

  // Montanți spate
  const postH = 1.0 - seatY;
  const postGeo = new THREE.CylinderGeometry(0.018, 0.02, postH, 12);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, archMat);
    post.position.set(side * seatW * 0.41, seatY + postH * 0.5, -seatD * 0.43);
    post.rotation.x = -0.06;
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);
  }

  // Spătar curbat/minimalist
  const backRest = new THREE.Mesh(
    new THREE.BoxGeometry(seatW * 0.94, 0.18, 0.036),
    archMat
  );
  backRest.position.set(0, 0.89, -seatD * 0.44);
  backRest.rotation.x = -0.06;
  backRest.castShadow = true;
  backRest.receiveShadow = true;
  g.add(backRest);

  return g;
}

function construiesteReperPersoana(archMat) {
  const g = new THREE.Group();
  // Siluetă sculpturală de arhitectură (H = 1.0 -> 175 cm)
  const addPart = (geo, x, y, z, rx = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, archMat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  };

  // Talpă subtilă de ancorare (min.y = 0)
  addPart(new THREE.CylinderGeometry(0.115, 0.125, 0.014, 24), 0, 0.007, 0);

  // Picioare
  const legGeo = new THREE.CylinderGeometry(0.044, 0.028, 0.48, 16);
  addPart(legGeo, -0.052, 0.252, 0, 0, 0.018);
  addPart(legGeo, 0.052, 0.252, 0, 0, -0.018);

  // Pelvis & trunchi sculptural
  addPart(new THREE.CylinderGeometry(0.095, 0.088, 0.1, 18), 0, 0.525, 0);
  addPart(new THREE.CylinderGeometry(0.115, 0.088, 0.27, 20), 0, 0.695, 0);

  // Umeri rotunjiți
  addPart(new THREE.CapsuleGeometry(0.04, 0.19, 8, 14), 0, 0.815, 0, 0, Math.PI / 2);

  // Brațe alipite curat
  const armGeo = new THREE.CylinderGeometry(0.029, 0.021, 0.34, 14);
  addPart(armGeo, -0.135, 0.645, 0, 0, 0.055);
  addPart(armGeo, 0.135, 0.645, 0, 0, -0.055);

  // Gât & cap ovoidal
  addPart(new THREE.CylinderGeometry(0.028, 0.032, 0.055, 14), 0, 0.865, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.064, 20, 16), archMat);
  head.scale.set(0.88, 1.12, 0.94);
  head.position.set(0, 0.932, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  g.add(head);

  return g;
}

// Linii elegante de cotă L × l × H (THREE.LineSegments în bronz mat)
function construiesteLiniiCota(bounds, lineMat) {
  const pad = 0.14;
  const tick = 0.055;
  const minX = bounds.min.x;
  const maxX = bounds.max.x;
  const minY = bounds.min.y;
  const maxY = bounds.max.y;
  const minZ = bounds.min.z;
  const maxZ = bounds.max.z;

  const frontZ = maxZ + pad;
  const leftX = minX - pad;

  const pts = [
    // L (axa X, în față pe planul piedestalului)
    minX, minY + 0.008, frontZ, maxX, minY + 0.008, frontZ,
    minX, minY + 0.008, frontZ - tick, minX, minY + 0.008, frontZ + tick,
    maxX, minY + 0.008, frontZ - tick, maxX, minY + 0.008, frontZ + tick,

    // l (axa Z, pe stânga pe planul piedestalului)
    leftX, minY + 0.008, minZ, leftX, minY + 0.008, maxZ,
    leftX - tick, minY + 0.008, minZ, leftX + tick, minY + 0.008, minZ,
    leftX - tick, minY + 0.008, maxZ, leftX + tick, minY + 0.008, maxZ,

    // H (axa Y, vertical pe muchia stânga-față)
    leftX, minY + 0.008, frontZ, leftX, maxY, frontZ,
    leftX - tick, minY + 0.008, frontZ, leftX + tick, minY + 0.008, frontZ,
    leftX - tick, maxY, frontZ, leftX + tick, maxY, frontZ,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, lineMat);
}

// Iconițe vectoriale unitare (strokeWidth 1.75)
function IconCube3D({ size = 15, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m12 2.8 8.2 4.6v9.2L12 21.2l-8.2-4.6V7.4L12 2.8Z" />
      <path d="M12 21.2V12M20.2 7.4 12 12 3.8 7.4" />
    </svg>
  );
}

function IconPhoto({ size = 15, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m21 15.5-4.8-4.8a1.4 1.4 0 0 0-2 0L6.5 18.5" />
    </svg>
  );
}

function IconRotate360({ size = 15, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M21 12c0 2.76-4.03 5-9 5s-9-2.24-9-5 4.03-5 9-5c3.4 0 6.36 1.05 7.88 2.6" />
      <path d="m17 10 3.5.3-.5-3.5" />
      <path d="M12 3v3M12 18v3" />
    </svg>
  );
}

function IconPlayPause({ playing = true, size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {playing ? (
        <>
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </>
      ) : (
        <polygon points="7 5 19 12 7 19 7 5" />
      )}
    </svg>
  );
}

function IconZoomIn({ size = 15 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 6v12M6 12h12" />
    </svg>
  );
}

function IconZoomOut({ size = 15 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 12h12" />
    </svg>
  );
}

function IconReset({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function IconRuler({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.2 8.2 15.8 2.8a1.5 1.5 0 0 0-2.1 0L2.8 13.7a1.5 1.5 0 0 0 0 2.1l5.4 5.4a1.5 1.5 0 0 0 2.1 0L21.2 10.3a1.5 1.5 0 0 0 0-2.1Z" />
      <path d="m14.5 6.5 2 2M11.5 9.5l2 2M8.5 12.5l2 2M5.5 15.5l2 2" />
    </svg>
  );
}

function IconInspect({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.2" />
      <path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5" />
    </svg>
  );
}

export default function ProductStage3D({
  produs,
  galerie = [],
  indexSigur = 0,
  onSelectFoto,
  onOpenLightbox,
  etichetaKey = "vanzare",
  etichetaText,
  eco,
  ecoCo2Kg,
  esteRezervat = false,
  timpRezervare = "",
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const prefersReduced = useReducedMotion();
  const [webglAvailable] = useState(() => areSuportWebGL());
  const [viewMode, setViewMode] = useState(() =>
    areSuportWebGL() ? "3d" : "foto"
  );
  const [autoRotate, setAutoRotate] = useState(false);
  const [isQuickSpinning, setIsQuickSpinning] = useState(false);

  const produsId = produs?.id ?? "default";
  const produsEticheta = produs?.eticheta ?? "Vanzare";
  const produsTitlu = produs?.titlu ?? "";
  const produsDescriere = produs?.descriere ?? "";
  const produsMotiv = produs?.motivVanzare ?? "";
  const produsZona = produs?.zona ?? "";
  const produsImagine = produs?.imagine ?? "";

  const specs3D = useMemo(
    () =>
      estimeazaSpecificatii3D({
        titlu: produsTitlu,
        descriere: produsDescriere,
      }),
    [produsTitlu, produsDescriere]
  );

  const dimsCm = useMemo(
    () => parseDimensiuniCm(specs3D.dimensiuni),
    [specs3D.dimensiuni]
  );
  const defaultScaleRefId = useMemo(() => alegeReperImplicit(dimsCm), [dimsCm]);

  // Stare Scară 1:1 (OPRIT IMPLICIT)
  const [scaleMode, setScaleMode] = useState(false);
  const [scaleRefOverride, setScaleRefOverride] = useState({
    produsId: null,
    refId: null,
  });
  const activeScaleRefId =
    scaleRefOverride.produsId === produsId && scaleRefOverride.refId
      ? scaleRefOverride.refId
      : defaultScaleRefId;

  // Stare Inspecție 3D (OPRIT IMPLICIT)
  const [inspectMode, setInspectMode] = useState(false);
  const [selectedPinState, setSelectedPinState] = useState({
    produsId: null,
    id: null,
  });
  const [addingPinMode, setAddingPinMode] = useState(false);
  const [draftPinPos, setDraftPinPos] = useState(null);
  const [draftPinNote, setDraftPinNote] = useState("");
  const [boxMetrics, setBoxMetrics] = useState(null);
  const storageEntryKey = `${userId ?? "anon"}::${produsId}`;
  const [customPinsMap, setCustomPinsMap] = useState(() => ({
    [storageEntryKey]: citestePinuriCustom(userId, produsId),
  }));

  const customPins = useMemo(() => {
    if (Object.prototype.hasOwnProperty.call(customPinsMap, storageEntryKey)) {
      return customPinsMap[storageEntryKey];
    }
    return citestePinuriCustom(userId, produsId);
  }, [customPinsMap, storageEntryKey, userId, produsId]);

  const autoPins = useMemo(
    () =>
      construiestePinuriAuto(
        {
          descriere: produsDescriere,
          motivVanzare: produsMotiv,
          eticheta: produsEticheta,
          zona: produsZona,
        },
        specs3D,
        boxMetrics
      ),
    [produsDescriere, produsMotiv, produsEticheta, produsZona, specs3D, boxMetrics]
  );

  const allPins = useMemo(
    () => [...autoPins, ...customPins],
    [autoPins, customPins]
  );

  const selectedPinId =
    selectedPinState.produsId === produsId ? selectedPinState.id : null;
  const selectedPin = useMemo(
    () => allPins.find((p) => p.id === selectedPinId) ?? null,
    [allPins, selectedPinId]
  );

  const [canvasMountEl, setCanvasMountEl] = useState(null);
  const stageBoxRef = useRef(null);
  const autoRotateRef = useRef(autoRotate);
  const prefersReducedRef = useRef(Boolean(prefersReduced));
  const spinTimerRef = useRef(null);
  const pinDomRefs = useRef(new Map());
  const dimLabelRefs = useRef({ L: null, W: null, H: null, REF: null });
  const sceneApiRef = useRef(null);

  const scaleStateRef = useRef({
    active: false,
    refId: defaultScaleRefId,
    dimsCm,
  });

  const inspectStateRef = useRef({
    active: false,
    pins: [],
    selectedId: null,
    adding: false,
  });

  const motionRef = useRef({
    rotY: DEFAULT_YAW,
    targetRotY: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    targetPitch: DEFAULT_PITCH,
    zoom: DEFAULT_ZOOM,
    targetZoom: DEFAULT_ZOOM,
    lookX: 0,
    targetLookX: 0,
    lookY: PEDESTAL_TOP_Y + 0.75,
    targetLookY: PEDESTAL_TOP_Y + 0.75,
    baseLookY: PEDESTAL_TOP_Y + 0.75,
    dragging: false,
    pointerDownX: 0,
    pointerDownY: 0,
    pointerMoved: false,
    lastX: 0,
    lastY: 0,
    introElapsed: 0,
    quickSpinActive: false,
    quickSpinElapsed: 0,
  });

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    prefersReducedRef.current = Boolean(prefersReduced);
  }, [prefersReduced]);

  useEffect(() => {
    scaleStateRef.current = {
      active: scaleMode,
      refId: activeScaleRefId,
      dimsCm,
    };
    sceneApiRef.current?.syncScaleOverlay?.(scaleMode, activeScaleRefId);
  }, [scaleMode, activeScaleRefId, dimsCm]);

  useEffect(() => {
    inspectStateRef.current = {
      active: inspectMode,
      pins: allPins,
      selectedId: selectedPinId,
      adding: addingPinMode,
    };
  }, [inspectMode, allPins, selectedPinId, addingPinMode]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  const tipModel = detecteazaTipModel3D(produs);
  const modelLabel = MODEL_LABELS[tipModel] ?? MODEL_LABELS.generic;

  const modelSeed = useMemo(
    () => ({
      id: produsId,
      titlu: produsTitlu,
      descriere: produsDescriere,
      eticheta: produsEticheta,
      imagine: produsImagine,
    }),
    [produsId, produsTitlu, produsDescriere, produsEticheta, produsImagine]
  );

  const co2Kg = ecoCo2Kg ?? eco?.co2Kg ?? 12;
  const badgeLabel =
    etichetaText ??
    (etichetaKey === "donatie"
      ? "Donație"
      : etichetaKey === "schimb"
        ? "Schimb"
        : "Vânzare");

  const fotoCurenta = galerie[indexSigur] ?? null;

  const toneClass =
    etichetaKey === "donatie"
      ? styles.toneDonatie
      : etichetaKey === "schimb"
        ? styles.toneSchimb
        : styles.toneVanzare;

  const activeMode = webglAvailable ? viewMode : "foto";

  const activeScaleRef =
    SCALE_REFS.find((r) => r.id === activeScaleRefId) ?? SCALE_REFS[1];

  const mappedDims = useMemo(() => {
    if (!boxMetrics?.size) {
      return {
        displayL: dimsCm.l,
        displayW: dimsCm.w,
        displayH: dimsCm.h,
      };
    }
    const sortedCm = [dimsCm.l, dimsCm.w, dimsCm.h].sort((a, b) => b - a);
    const sortedAxes = [
      { axis: "x", val: Number(boxMetrics.size.x) || 0 },
      { axis: "y", val: Number(boxMetrics.size.y) || 0 },
      { axis: "z", val: Number(boxMetrics.size.z) || 0 },
    ].sort((a, b) => b.val - a.val);
    const mapped = { x: dimsCm.l, y: dimsCm.h, z: dimsCm.w };
    sortedAxes.forEach((entry, idx) => {
      mapped[entry.axis] = sortedCm[idx];
    });
    return {
      displayL: mapped.x,
      displayW: mapped.z,
      displayH: mapped.y,
    };
  }, [boxMetrics, dimsCm]);

  const scaleRatioText = useMemo(() => {
    const ratio = mappedDims.displayH / activeScaleRef.heightCm;
    const formatted = ratio >= 10 ? Math.round(ratio).toString() : ratio.toFixed(1).replace(".", ",");
    if (activeScaleRef.id === "telefon") {
      return `~${formatted}× înălțimea unui telefon`;
    }
    if (activeScaleRef.id === "scaun") {
      return `~${formatted}× înălțimea unui scaun`;
    }
    return `~${formatted}× înălțimea unei persoane`;
  }, [mappedDims.displayH, activeScaleRef]);

  // Inițializare scenă Three.js de studio foto PBR 60fps
  useEffect(() => {
    if (activeMode !== "3d" || !canvasMountEl) return undefined;

    const mount = canvasMountEl;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setViewMode("foto"));
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const canvasEl = renderer.domElement;
    canvasEl.className = styles.webglCanvas;
    canvasEl.setAttribute(
      "aria-label",
      `Model 3D interactiv: ${produsTitlu || modelLabel}`
    );
    mount.replaceChildren(canvasEl);

    const scene = new THREE.Scene();

    // RoomEnvironment PBR prin PMREMGenerator
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envRT.texture;

    const initialW = Math.max(mount.clientWidth, 260);
    const initialH = Math.max(mount.clientHeight, 260);

    const camera = new THREE.PerspectiveCamera(
      34,
      initialW / initialH,
      0.1,
      65
    );
    renderer.setSize(initialW, initialH, false);

    // Iluminare fotografică neutră în 3 puncte (key / fill / rim)
    const hemiLight = new THREE.HemisphereLight(0xfff9f0, 0xd8cec2, 0.56);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ec, 1.75);
    keyLight.position.set(3.9, 5.9, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -3.6;
    keyLight.shadow.camera.right = 3.6;
    keyLight.shadow.camera.top = 3.6;
    keyLight.shadow.camera.bottom = -3.6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    keyLight.shadow.radius = 2.4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf0ece6, 0.66);
    fillLight.position.set(-4.6, 2.7, 3.3);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf2dec0, 0.92);
    rimLight.position.set(-2.5, 3.4, -4.3);
    scene.add(rimLight);

    // Piedestal arhitectural de galerie: travertin șlefuit + bază nuc afumat + fir bronz mat
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0, PEDESTAL_TOP_Y, 0);

    const travertinTex = creeazaTexturiTravertin();
    const topTravertinMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe7,
      map: travertinTex.map,
      bumpMap: travertinTex.bumpMap,
      bumpScale: 0.014,
      roughnessMap: travertinTex.roughnessMap,
      roughness: 0.66,
      metalness: 0.04,
    });

    const walnutBaseMat = new THREE.MeshStandardMaterial({
      color: 0x463022,
      bumpMap: travertinTex.bumpMap,
      bumpScale: 0.005,
      roughness: 0.58,
      metalness: 0.06,
    });

    const bronzeWireMat = new THREE.MeshStandardMaterial({
      color: 0xb6925c,
      roughness: 0.34,
      metalness: 0.86,
    });

    const topSlab = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.4, 0.14, 64),
      topTravertinMat
    );
    topSlab.position.y = -0.07; // Fața superioară exact la y = 0 (PEDESTAL_TOP_Y)
    topSlab.receiveShadow = true;
    topSlab.castShadow = true;
    pedestalGroup.add(topSlab);

    const bronzeInlay = new THREE.Mesh(
      new THREE.TorusGeometry(1.385, 0.009, 14, 96),
      bronzeWireMat
    );
    bronzeInlay.rotation.x = Math.PI / 2;
    bronzeInlay.position.y = -0.142;
    pedestalGroup.add(bronzeInlay);

    const walnutBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.24, 1.3, 0.16, 64),
      walnutBaseMat
    );
    walnutBase.position.y = -0.22;
    walnutBase.receiveShadow = true;
    walnutBase.castShadow = true;
    pedestalGroup.add(walnutBase);

    const bronzeFooter = new THREE.Mesh(
      new THREE.TorusGeometry(1.302, 0.0065, 10, 96),
      bronzeWireMat
    );
    bronzeFooter.rotation.x = Math.PI / 2;
    bronzeFooter.position.y = -0.296;
    pedestalGroup.add(bronzeFooter);

    // Obiectul 3D real al produsului, ancorat fizic pe suprafața travertinului (Box3.min.y === 0)
    const productRig = new THREE.Group();
    productRig.position.set(0, PEDESTAL_TOP_Y, 0);

    const productMesh = createProductMesh3D(modelSeed, 2.15);
    productMesh.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });

    const rawBounds = new THREE.Box3().setFromObject(productMesh);
    const rawMinY = Number.isFinite(rawBounds.min.y) ? rawBounds.min.y : 0;
    productMesh.position.y += -rawMinY;
    productMesh.updateMatrixWorld(true);

    const anchoredBounds = new THREE.Box3().setFromObject(productMesh);
    const anchoredSize = new THREE.Vector3();
    anchoredBounds.getSize(anchoredSize);

    // Umbră radială AO de contact fixă pe suprafața piedestalului
    const contactTexture = creeazaTexturaUmbraContact();
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.54,
    });
    const shadowRadius = clamp(
      Math.max(anchoredSize.x, anchoredSize.z) * 0.72,
      0.58,
      1.24
    );
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(shadowRadius, 48),
      contactShadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.003;
    pedestalGroup.add(contactShadow);

    scene.add(pedestalGroup);
    productRig.add(productMesh);
    scene.add(productRig);

    // Publicăm coordonatele reale Box3 către React pentru pin-urile auto de inspecție
    queueMicrotask(() => {
      setBoxMetrics({
        min: {
          x: anchoredBounds.min.x,
          y: anchoredBounds.min.y,
          z: anchoredBounds.min.z,
        },
        max: {
          x: anchoredBounds.max.x,
          y: anchoredBounds.max.y,
          z: anchoredBounds.max.z,
        },
        size: {
          x: anchoredSize.x,
          y: anchoredSize.y,
          z: anchoredSize.z,
        },
      });
    });

    // Grup Scară 1:1 (reper arhitectural mat + 3 linii elegante de cotă în bronz mat)
    const scaleGroup = new THREE.Group();
    scaleGroup.position.set(0, PEDESTAL_TOP_Y, 0);
    scaleGroup.visible = false;

    const archRefMat = new THREE.MeshStandardMaterial({
      color: 0xb7afa3,
      roughness: 0.76,
      metalness: 0.05,
    });

    const dimLineMat = new THREE.LineBasicMaterial({
      color: 0xb6925c,
      transparent: true,
      opacity: 0.9,
    });

    const dimLines = construiesteLiniiCota(anchoredBounds, dimLineMat);
    dimLines.visible = false;
    productRig.add(dimLines);

    const refHolder = new THREE.Group();
    const refPlatformMat = new THREE.MeshStandardMaterial({
      color: 0xe7dfd3,
      roughness: 0.68,
      metalness: 0.05,
    });
    const refPlatform = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.48, 0.04, 36),
      refPlatformMat
    );
    refPlatform.position.y = -0.02;
    refPlatform.receiveShadow = true;
    refHolder.add(refPlatform);

    const refModels = {
      telefon: construiesteReperTelefon(),
      scaun: construiesteReperScaun(archRefMat),
      persoana: construiesteReperPersoana(archRefMat),
    };
    Object.values(refModels).forEach((rm) => {
      const rb = new THREE.Box3().setFromObject(rm);
      if (Number.isFinite(rb.min.y) && Math.abs(rb.min.y) > 0.0001) {
        rm.children.forEach((child) => {
          child.position.y -= rb.min.y;
        });
      }
      rm.visible = false;
      refHolder.add(rm);
    });
    scaleGroup.add(refHolder);
    scene.add(scaleGroup);

    const boxMaxDim = Math.max(
      anchoredSize.x,
      anchoredSize.y,
      anchoredSize.z,
      0.25
    );
    const unitsPerCm = boxMaxDim / Math.max(dimsCm.maxDim, 1);

    // Coordonate locale pre-calculate pentru mijloacele liniilor de cotă (pad = 0.14)
    const dimMidLx = (anchoredBounds.min.x + anchoredBounds.max.x) * 0.5;
    const dimMidLy = anchoredBounds.min.y + 0.04;
    const dimMidLz = anchoredBounds.max.z + 0.14;
    const dimMidWx = anchoredBounds.min.x - 0.14;
    const dimMidWy = anchoredBounds.min.y + 0.04;
    const dimMidWz = (anchoredBounds.min.z + anchoredBounds.max.z) * 0.5;
    const dimMidHx = anchoredBounds.min.x - 0.14;
    const dimMidHy = (anchoredBounds.min.y + anchoredBounds.max.y) * 0.5;
    const dimMidHz = anchoredBounds.max.z + 0.14;
    let activeRefHeightUnits = 1;

    const m = motionRef.current;
    const baseLookY = PEDESTAL_TOP_Y + Math.max(anchoredSize.y * 0.48, 0.45);
    m.baseLookY = baseLookY;
    m.lookX = 0;
    m.targetLookX = 0;
    m.lookY = baseLookY;
    m.targetLookY = baseLookY;
    m.rotY = DEFAULT_YAW;
    m.targetRotY = DEFAULT_YAW;
    m.pitch = DEFAULT_PITCH;
    m.targetPitch = DEFAULT_PITCH;
    m.zoom = DEFAULT_ZOOM;
    m.targetZoom = DEFAULT_ZOOM;
    m.dragging = false;
    m.quickSpinActive = false;
    m.quickSpinElapsed = 0;
    m.introElapsed = prefersReducedRef.current ? INTRO_DURATION : 0;

    function syncScaleOverlay(isActive, refId) {
      scaleGroup.visible = Boolean(isActive);
      dimLines.visible = Boolean(isActive);
      if (!isActive) {
        m.targetLookX = 0;
        m.targetLookY = m.baseLookY;
        m.targetZoom = DEFAULT_ZOOM;
        return;
      }

      const refSpec =
        SCALE_REFS.find((r) => r.id === refId) ?? SCALE_REFS[1];
      const rawHeightUnits = refSpec.heightCm * unitsPerCm;
      // Păstrăm scara 1:1 autentică (în limitele de vizibilitate confortabile pentru cameră)
      const refHeightUnits = clamp(rawHeightUnits, 0.14, 5.2);
      activeRefHeightUnits = refHeightUnits;
      const refWidthUnits = refHeightUnits * (refSpec.widthCm / refSpec.heightCm);

      Object.entries(refModels).forEach(([key, grp]) => {
        grp.visible = key === refSpec.id;
        if (key === refSpec.id) {
          grp.scale.setScalar(refHeightUnits);
        }
      });

      const offsetX = Math.max(
        anchoredBounds.max.x + refWidthUnits * 0.5 + 0.42,
        1.62
      );
      refHolder.position.set(offsetX, 0, 0);

      const platScale = clamp(Math.max(refWidthUnits * 0.9, 0.28), 0.24, 1.35);
      refPlatform.scale.set(platScale, 1, platScale);

      // Încadrează armonios atât produsul cât și reperul
      const combinedSpanX = offsetX + refWidthUnits * 0.5 - anchoredBounds.min.x;
      const combinedMaxY = Math.max(anchoredSize.y, refHeightUnits);
      const fitDist = Math.max(
        combinedSpanX * 1.48,
        combinedMaxY * 2.15,
        DEFAULT_ZOOM + 0.85
      );
      m.targetLookX = offsetX * 0.36;
      m.targetLookY = PEDESTAL_TOP_Y + Math.max(combinedMaxY * 0.46, 0.48);
      m.targetZoom = clamp(fitDist, DEFAULT_ZOOM + 0.65, 13.5);
    }

    // Raycaster & Focus helpers pentru modul Inspecție
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function focusOnPin(pin) {
      if (!pin || !Array.isArray(pin.pos)) return;
      const [px, py, pz] = pin.pos;
      const localAngle = Math.atan2(px, pz);
      const desiredRotY = -localAngle;
      const diff = Math.atan2(
        Math.sin(desiredRotY - m.rotY),
        Math.cos(desiredRotY - m.rotY)
      );
      m.targetRotY = m.rotY + diff;
      const heightRatio = clamp(py / Math.max(anchoredSize.y, 0.4), 0, 1);
      m.targetPitch = clamp(0.16 + heightRatio * 0.28, MIN_PITCH, MAX_PITCH);
      m.targetLookX = 0;
      m.targetLookY = PEDESTAL_TOP_Y + clamp(py, 0.2, Math.max(anchoredSize.y, 0.4));
      m.targetZoom = clamp(DEFAULT_ZOOM * 0.76, MIN_ZOOM, MAX_ZOOM);
    }

    function pickPointOnProduct(clientX, clientY) {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(productMesh, true);
      if (!hits || hits.length === 0) return null;
      const hit = hits[0];
      const worldPt = hit.point.clone();
      const localPt = productRig.worldToLocal(worldPt);
      // Offset subtil spre exterior ca pin-ul să stea curat pe suprafață
      const centerLocal = new THREE.Vector3(
        (anchoredBounds.min.x + anchoredBounds.max.x) * 0.5,
        (anchoredBounds.min.y + anchoredBounds.max.y) * 0.5,
        (anchoredBounds.min.z + anchoredBounds.max.z) * 0.5
      );
      const outDir = localPt.clone().sub(centerLocal);
      if (outDir.lengthSq() > 0.0001) {
        outDir.normalize().multiplyScalar(0.035);
        localPt.add(outDir);
      }
      return [
        Number(localPt.x.toFixed(3)),
        Number(Math.max(0.04, localPt.y).toFixed(3)),
        Number(localPt.z.toFixed(3)),
      ];
    }

    sceneApiRef.current = {
      syncScaleOverlay,
      focusOnPin,
      pickPointOnProduct,
    };

    // Aplicare imediată dacă scaleMode era deja activ
    if (scaleStateRef.current.active) {
      syncScaleOverlay(true, scaleStateRef.current.refId);
    }

    // Aplicare temă light / dark live
    function aplicaTema(isDark) {
      scene.environmentIntensity = isDark ? 0.56 : 0.74;
      renderer.toneMappingExposure = isDark ? 1.08 : 1.02;
      if (isDark) {
        hemiLight.color.setHex(0xe8e2da);
        hemiLight.groundColor.setHex(0x231e1a);
        hemiLight.intensity = 0.42;
        keyLight.intensity = 1.85;
        fillLight.intensity = 0.45;
        rimLight.intensity = 1.15;
        topTravertinMat.color.setHex(0xb8afa3);
        walnutBaseMat.color.setHex(0x2a1d15);
        bronzeWireMat.color.setHex(0xc9a567);
        archRefMat.color.setHex(0x9a9186);
        refPlatformMat.color.setHex(0x3a342e);
        dimLineMat.color.setHex(0xd4ae6a);
        contactShadowMat.opacity = 0.72;
      } else {
        hemiLight.color.setHex(0xfffaf2);
        hemiLight.groundColor.setHex(0xd8cec2);
        hemiLight.intensity = 0.62;
        keyLight.intensity = 1.72;
        fillLight.intensity = 0.68;
        rimLight.intensity = 0.82;
        topTravertinMat.color.setHex(0xf4efe7);
        walnutBaseMat.color.setHex(0x4a3222);
        bronzeWireMat.color.setHex(0xa88249);
        archRefMat.color.setHex(0xb7afa3);
        refPlatformMat.color.setHex(0xe8e1d5);
        dimLineMat.color.setHex(0x8c6228);
        contactShadowMat.opacity = 0.52;
      }
    }

    aplicaTema(citesteTemaDark());

    const themeObserver = new MutationObserver(() => {
      aplicaTema(citesteTemaDark());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // ResizeObserver
    let viewW = initialW;
    let viewH = initialH;
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        viewW = Math.max(Math.round(entry.contentRect.width), 220);
        viewH = Math.max(Math.round(entry.contentRect.height), 220);
        camera.aspect = viewW / viewH;
        camera.updateProjectionMatrix();
        renderer.setSize(viewW, viewH, false);
      }
    });
    resizeObserver.observe(mount);

    // Vectori pre-alocați pentru proiecția pin-urilor și etichetelor de dimensiuni la 60fps (zero GC!)
    const pinWorld = new THREE.Vector3();
    const pinNdc = new THREE.Vector3();
    const rigCenterWorld = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    const pinRel = new THREE.Vector3();
    const dimWorld = new THREE.Vector3();
    const dimNdc = new THREE.Vector3();

    function projectDimLabel(domEl, wx, wy, wz, useRigMatrix) {
      if (!domEl) return;
      dimWorld.set(wx, wy, wz);
      if (useRigMatrix) {
        dimWorld.applyMatrix4(productRig.matrixWorld);
      }
      dimNdc.copy(dimWorld).project(camera);
      const inFrustum =
        dimNdc.z >= -1 &&
        dimNdc.z <= 1 &&
        dimNdc.x >= -1.12 &&
        dimNdc.x <= 1.12 &&
        dimNdc.y >= -1.12 &&
        dimNdc.y <= 1.12;
      if (!inFrustum) {
        domEl.style.opacity = "0";
        return;
      }
      const halfW = Math.max(48, Math.ceil((domEl.offsetWidth || 96) * 0.5) + 10);
      const sx = clamp(
        (dimNdc.x * 0.5 + 0.5) * viewW,
        halfW,
        Math.max(viewW - halfW, halfW)
      );
      const sy = clamp(
        (-dimNdc.y * 0.5 + 0.5) * viewH,
        58,
        Math.max(viewH - 56, 58)
      );
      domEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      domEl.style.opacity = "1";
    }

    let isVisible = true;
    let tabHidden = document.hidden;
    let rafId = 0;
    let lastTime = performance.now();

    function tick(now) {
      if (!isVisible || tabHidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const reduced = prefersReducedRef.current;

      // 1. Animație de intrare lină (fără plutire — produsul rămâne ancorat pe piedestal)
      let introRotOffset = 0;
      let introScale = 1;
      if (!reduced && m.introElapsed < INTRO_DURATION) {
        m.introElapsed = Math.min(m.introElapsed + dt, INTRO_DURATION);
        const p = easeOutExpo(m.introElapsed / INTRO_DURATION);
        introScale = 0.88 + 0.12 * p;
        introRotOffset = (1 - p) * -Math.PI * 0.45;
      }

      // 2. Spin rapid 360° la cerere
      let quickSpinOffset = 0;
      if (m.quickSpinActive) {
        m.quickSpinElapsed += dt;
        const p = Math.min(m.quickSpinElapsed / QUICK_SPIN_DURATION, 1);
        quickSpinOffset = easeInOutCubic(p) * Math.PI * 2;
        if (p >= 1) {
          m.quickSpinActive = false;
          m.quickSpinElapsed = 0;
          quickSpinOffset = 0;
        }
      }

      // 3. Auto-rotire elegantă (se oprește automat când utilizatorul inspectează un pin sau plasează un pin)
      const introDone = reduced || m.introElapsed >= INTRO_DURATION;
      const insp = inspectStateRef.current;
      const pauseForInspect =
        insp.active && (Boolean(insp.selectedId) || insp.adding);
      if (
        !reduced &&
        autoRotateRef.current &&
        !m.dragging &&
        !m.quickSpinActive &&
        !pauseForInspect &&
        introDone
      ) {
        m.targetRotY += dt * 0.42;
      }

      // 4. Damping fluid
      const damp = reduced ? 1 : 1 - Math.exp(-10 * dt);
      const camDamp = reduced ? 1 : 1 - Math.exp(-8.5 * dt);
      m.rotY += (m.targetRotY - m.rotY) * damp;
      m.pitch += (m.targetPitch - m.pitch) * damp;
      m.zoom += (m.targetZoom - m.zoom) * camDamp;
      m.lookX += (m.targetLookX - m.lookX) * camDamp;
      m.lookY += (m.targetLookY - m.lookY) * camDamp;

      // 5. Produs strict ancorat pe piedestal (rotation.x === 0, floatY === 0!)
      productRig.rotation.y = m.rotY + introRotOffset + quickSpinOffset;
      productRig.rotation.x = 0;
      productRig.scale.setScalar(introScale);
      productRig.position.y = PEDESTAL_TOP_Y;

      // 6. Camera orbitează pe sferă (pitch ∈ [0.06, 0.72]) -> zero penetrare în travertin!
      const cosP = Math.cos(m.pitch);
      const sinP = Math.sin(m.pitch);
      camera.position.set(
        m.lookX,
        m.lookY + sinP * m.zoom,
        cosP * m.zoom
      );
      camera.lookAt(m.lookX, m.lookY, 0);

      renderer.render(scene, camera);

      // 7. Proiecție 3D -> 2D pentru pin-urile de inspecție (direct pe DOM refs, zero setState)
      if (insp.active && insp.pins.length > 0) {
        productRig.updateMatrixWorld();
        rigCenterWorld.set(0, PEDESTAL_TOP_Y + anchoredSize.y * 0.48, 0);
        camDir.copy(camera.position).sub(rigCenterWorld).normalize();

        for (let i = 0; i < insp.pins.length; i++) {
          const pin = insp.pins[i];
          const domEl = pinDomRefs.current.get(pin.id);
          if (!domEl) continue;

          pinWorld.set(pin.pos[0], pin.pos[1], pin.pos[2]);
          pinWorld.applyMatrix4(productRig.matrixWorld);

          pinRel.copy(pinWorld).sub(rigCenterWorld);
          const isFront = pinRel.dot(camDir) >= -0.25;

          pinNdc.copy(pinWorld).project(camera);
          const inFrustum =
            pinNdc.z >= -1 &&
            pinNdc.z <= 1 &&
            pinNdc.x >= -1.15 &&
            pinNdc.x <= 1.15 &&
            pinNdc.y >= -1.15 &&
            pinNdc.y <= 1.15;

          if (!inFrustum) {
            domEl.style.opacity = "0";
            domEl.style.pointerEvents = "none";
            continue;
          }

          const sx = (pinNdc.x * 0.5 + 0.5) * viewW;
          const sy = (-pinNdc.y * 0.5 + 0.5) * viewH;
          const isSelected = insp.selectedId === pin.id;

          domEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
          domEl.style.opacity = isSelected ? "1" : isFront ? "0.96" : "0.42";
          domEl.style.zIndex = isSelected ? "4" : isFront ? "3" : "1";
          domEl.style.pointerEvents = "auto";
        }
      }

      // 8. Proiecție 3D -> 2D pentru etichetele de dimensiuni în modul Scară 1:1 (direct pe DOM refs, zero GC)
      if (scaleStateRef.current.active) {
        productRig.updateMatrixWorld();
        const labels = dimLabelRefs.current;
        projectDimLabel(labels.L, dimMidLx, dimMidLy, dimMidLz, true);
        projectDimLabel(labels.W, dimMidWx, dimMidWy, dimMidWz, true);
        projectDimLabel(labels.H, dimMidHx, dimMidHy, dimMidHz, true);
        projectDimLabel(
          labels.REF,
          refHolder.position.x,
          PEDESTAL_TOP_Y + activeRefHeightUnits + 0.16,
          0,
          false
        );
      }
    }

    function startLoop() {
      if (!rafId && isVisible && !tabHidden) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) {
          startLoop();
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(mount);

    function handleVisibility() {
      tabHidden = document.hidden;
      if (!tabHidden) {
        startLoop();
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);

    startLoop();

    return () => {
      sceneApiRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibility);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();

      scene.remove(productRig);
      scene.remove(pedestalGroup);
      scene.remove(scaleGroup);
      scene.environment = null;

      disposeObject3D(productRig);
      disposeObject3D(pedestalGroup);
      disposeObject3D(scaleGroup);
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === mount) {
        mount.removeChild(canvasEl);
      }
    };
  }, [activeMode, canvasMountEl, dimsCm.maxDim, modelLabel, modelSeed, produsTitlu]);

  // Scurtături tastatură globale 1 / 2 / 3 pentru activarea modului Scară 1:1 + alegerea reperului
  useEffect(() => {
    if (activeMode !== "3d") return undefined;

    function handleScaleKeyShortcut(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target;
      if (
        target instanceof Element &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"]')))
      ) {
        return;
      }

      const matchedRef = SCALE_REFS.find((r) => r.keyHint === e.key);
      if (!matchedRef) return;

      e.preventDefault();
      setScaleMode(true);
      setScaleRefOverride({ produsId, refId: matchedRef.id });
      setInspectMode(false);
      setSelectedPinState({ produsId, id: null });
      setAddingPinMode(false);
      setDraftPinPos(null);
    }

    window.addEventListener("keydown", handleScaleKeyShortcut);
    return () => window.removeEventListener("keydown", handleScaleKeyShortcut);
  }, [activeMode, produsId]);

  const handlePointerDown = useCallback((e) => {
    if (e.target.closest("button") || e.target.closest("input")) return;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore pointer capture errors
    }
    const m = motionRef.current;
    m.dragging = true;
    m.pointerDownX = e.clientX;
    m.pointerDownY = e.clientY;
    m.pointerMoved = false;
    m.lastX = e.clientX;
    m.lastY = e.clientY;
  }, []);

  const handlePointerMove = useCallback((e) => {
    const el = stageBoxRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const mx = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
        const my = clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100);
        el.style.setProperty("--mx", `${mx.toFixed(1)}%`);
        el.style.setProperty("--my", `${my.toFixed(1)}%`);
      }
    }

    const m = motionRef.current;
    if (!m.dragging) return;

    m.lastX = e.clientX;
    m.lastY = e.clientY;

    if (
      Math.hypot(e.clientX - m.pointerDownX, e.clientY - m.pointerDownY) > 5
    ) {
      m.pointerMoved = true;
    }
  }, []);

  const finishPointerDrag = useCallback((e) => {
    const m = motionRef.current;
    if (!m.dragging) return;
    m.dragging = false;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore pointer capture errors
    }

    // Click curat în modul "+ Adaugă punct" -> Raycaster pe modelul 3D
    if (!m.pointerMoved && inspectStateRef.current.active && inspectStateRef.current.adding) {
      const hitPos = sceneApiRef.current?.pickPointOnProduct?.(
        e.clientX,
        e.clientY
      );
      if (hitPos) {
        setDraftPinPos(hitPos);
        setDraftPinNote("");
      }
    }
  }, []);

  const handleKeyRotate = useCallback((e) => {
    const m = motionRef.current;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      m.targetRotY -= 0.32;
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      m.targetRotY += 0.32;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      m.targetPitch = clamp(m.targetPitch + 0.14, MIN_PITCH, MAX_PITCH);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      m.targetPitch = clamp(m.targetPitch - 0.14, MIN_PITCH, MAX_PITCH);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      const maxZoom = scaleStateRef.current.active ? 13.5 : MAX_ZOOM;
      m.targetZoom = clamp(m.targetZoom - 0.55, MIN_ZOOM, maxZoom);
    } else if (e.key === "-") {
      e.preventDefault();
      const maxZoom = scaleStateRef.current.active ? 13.5 : MAX_ZOOM;
      m.targetZoom = clamp(m.targetZoom + 0.55, MIN_ZOOM, maxZoom);
    } else if (e.key === "0") {
      e.preventDefault();
      m.targetRotY = DEFAULT_YAW;
      m.targetPitch = DEFAULT_PITCH;
      m.targetZoom = DEFAULT_ZOOM;
      m.targetLookX = 0;
      m.targetLookY = m.baseLookY;
      if (scaleStateRef.current.active) {
        sceneApiRef.current?.syncScaleOverlay?.(
          true,
          scaleStateRef.current.refId
        );
      }
    }
  }, []);

  function handleZoomIn() {
    const m = motionRef.current;
    m.targetZoom = clamp(m.targetZoom - 0.65, MIN_ZOOM, 13.5);
  }

  function handleZoomOut() {
    const m = motionRef.current;
    m.targetZoom = clamp(m.targetZoom + 0.65, MIN_ZOOM, scaleMode ? 13.5 : MAX_ZOOM);
  }

  function handleResetAngle() {
    const m = motionRef.current;
    m.targetRotY = DEFAULT_YAW;
    m.targetPitch = DEFAULT_PITCH;
    m.targetLookX = 0;
    m.targetLookY = m.baseLookY;
    m.targetZoom = DEFAULT_ZOOM;
    if (scaleMode) {
      sceneApiRef.current?.syncScaleOverlay?.(true, activeScaleRefId);
    }
  }

  function handleQuickSpin360() {
    if (prefersReduced || isQuickSpinning) return;
    const m = motionRef.current;
    m.quickSpinActive = true;
    m.quickSpinElapsed = 0;
    setIsQuickSpinning(true);

    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => {
      setIsQuickSpinning(false);
    }, QUICK_SPIN_DURATION * 1000 + 40);
  }

  function handleToggleScaleMode() {
    setScaleMode((prev) => {
      const next = !prev;
      if (next) {
        setInspectMode(false);
        setSelectedPinState({ produsId, id: null });
        setAddingPinMode(false);
        setDraftPinPos(null);
      }
      return next;
    });
  }

  function handleToggleInspectMode() {
    setInspectMode((prev) => {
      const next = !prev;
      if (next) {
        setScaleMode(false);
      } else {
        setSelectedPinState({ produsId, id: null });
        setAddingPinMode(false);
        setDraftPinPos(null);
        const m = motionRef.current;
        m.targetLookX = 0;
        m.targetLookY = m.baseLookY;
        m.targetZoom = DEFAULT_ZOOM;
      }
      return next;
    });
  }

  function handleSelectPin(pin) {
    setAddingPinMode(false);
    setDraftPinPos(null);
    setSelectedPinState({ produsId, id: pin.id });
    sceneApiRef.current?.focusOnPin?.(pin);
  }

  function handleClosePinCard() {
    setSelectedPinState({ produsId, id: null });
    const m = motionRef.current;
    m.targetLookX = 0;
    m.targetLookY = m.baseLookY;
    m.targetZoom = DEFAULT_ZOOM;
  }

  function handleSaveDraftPin(e) {
    e.preventDefault();
    const nota = draftPinNote.trim();
    if (!nota || !draftPinPos) return;

    const newPin = {
      id: `custom-${Date.now()}`,
      titlu: "Notă personalizată",
      nota,
      pos: draftPinPos,
      custom: true,
    };
    const nextList = [...customPins, newPin];
    salveazaPinuriCustom(userId, produsId, nextList);
    setCustomPinsMap((prev) => ({
      ...prev,
      [storageEntryKey]: nextList,
    }));
    setDraftPinPos(null);
    setDraftPinNote("");
    setAddingPinMode(false);
    setSelectedPinState({ produsId, id: newPin.id });
    sceneApiRef.current?.focusOnPin?.(newPin);
  }

  function handleDeleteCustomPin(pinId) {
    const nextList = customPins.filter((p) => p.id !== pinId);
    salveazaPinuriCustom(userId, produsId, nextList);
    setCustomPinsMap((prev) => ({
      ...prev,
      [storageEntryKey]: nextList,
    }));
    if (selectedPinId === pinId) {
      handleClosePinCard();
    }
  }

  function handleSwitchToPhoto() {
    setViewMode("foto");
  }

  const modeTabs = webglAvailable
    ? [
        { id: "3d", label: "Model 3D", icon: IconCube3D },
        {
          id: "foto",
          label:
            galerie.length > 1
              ? `Fotografii (${galerie.length})`
              : "Fotografii",
          icon: IconPhoto,
        },
      ]
    : [{ id: "foto", label: "Fotografii", icon: IconPhoto }];

  const totalPinCount = allPins.length;

  return (
    <div className={`${styles.stageColumn} ${toneClass}`}>
      {/* Comutator elegant sus: Model 3D | Fotografii */}
      <div className={styles.modeHeader}>
        <div
          className={styles.modeSwitch}
          role="tablist"
          aria-label="Mod vizualizare produs"
        >
          {modeTabs.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={
                  isActive
                    ? `${styles.modeTab} ${styles.modeTabActive}`
                    : styles.modeTab
                }
                onClick={() => setViewMode(tab.id)}
              >
                {isActive && (
                  <motion.span
                    layoutId="stage-mode-pill"
                    className={styles.modeTabPill}
                    transition={SPRING_SNAPPY}
                  />
                )}
                <span className={styles.modeTabLabel}>
                  <TabIcon size={14} />
                  <span>{tab.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        <span className={styles.modelEyebrow}>
          {activeMode === "3d" ? modelLabel : "Galerie reală"}
        </span>
      </div>

      {/* Scenă principală: Studio PBR 3D sau Galerie Fotografii */}
      <div ref={stageBoxRef} className={styles.studioViewport}>
        <div className={styles.studioAura} aria-hidden="true" />

        <AnimatePresence mode="wait" initial={false}>
          {activeMode === "3d" ? (
            <motion.div
              key="stage-3d"
              className={styles.scene3DWrap}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EXPO }}
            >
              <div
                className={[
                  styles.canvasHitArea,
                  inspectMode && addingPinMode ? styles.canvasPlacing : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  cursor:
                    inspectMode && addingPinMode ? "crosshair" : "default",
                }}
                tabIndex={0}
                role="application"
                aria-label={`${modelLabel}. Folosește controalele sau săgețile pentru inspecție 360°.`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishPointerDrag}
                onPointerCancel={finishPointerDrag}
                onKeyDown={handleKeyRotate}
              >
                <div ref={setCanvasMountEl} className={styles.canvasMount} />
              </div>

              {/* Etichete 3D de dimensiuni proiectate direct pe produs la 60fps (DOAR când Scară 1:1 e activ) */}
              {scaleMode && (
                <div className={styles.dimLabelsOverlay} aria-hidden="true">
                  <span
                    ref={(el) => {
                      dimLabelRefs.current.L = el;
                    }}
                    className={styles.dimLabelPill}
                  >
                    <span className={styles.dimAxisTag}>L:</span>
                    <span className={styles.dimValue}>
                      {formatDimCm(mappedDims.displayL)} cm
                    </span>
                  </span>
                  <span
                    ref={(el) => {
                      dimLabelRefs.current.W = el;
                    }}
                    className={styles.dimLabelPill}
                  >
                    <span className={styles.dimAxisTag}>l:</span>
                    <span className={styles.dimValue}>
                      {formatDimCm(mappedDims.displayW)} cm
                    </span>
                  </span>
                  <span
                    ref={(el) => {
                      dimLabelRefs.current.H = el;
                    }}
                    className={styles.dimLabelPill}
                  >
                    <span className={styles.dimAxisTag}>H:</span>
                    <span className={styles.dimValue}>
                      {formatDimCm(mappedDims.displayH)} cm
                    </span>
                  </span>
                  <span
                    ref={(el) => {
                      dimLabelRefs.current.REF = el;
                    }}
                    className={`${styles.dimLabelPill} ${styles.dimLabelRef}`}
                  >
                    <span className={styles.dimRefDot} />
                    <span className={styles.dimValue}>
                      {activeScaleRef.label} · {activeScaleRef.shortCm}
                    </span>
                  </span>
                </div>
              )}

              {/* Pin-uri 3D de inspecție proiectate 60fps (DOAR când Inspecție e activ) */}
              {inspectMode && (
                <div className={styles.pinsOverlay} aria-label="Puncte de inspecție 3D">
                  {allPins.map((pin, idx) => {
                    const isSelected = selectedPinId === pin.id;
                    return (
                      <button
                        key={pin.id}
                        ref={(el) => {
                          if (el) {
                            pinDomRefs.current.set(pin.id, el);
                          } else {
                            pinDomRefs.current.delete(pin.id);
                          }
                        }}
                        type="button"
                        className={[
                          styles.inspectPin,
                          isSelected ? styles.inspectPinSelected : "",
                          pin.custom ? styles.inspectPinCustom : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => handleSelectPin(pin)}
                        aria-label={`Punct ${idx + 1}: ${pin.titlu}`}
                        aria-pressed={isSelected}
                      >
                        <span>{idx + 1}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Card compact de inspecție pentru pin-ul selectat */}
              <AnimatePresence>
                {inspectMode && selectedPin && (
                  <motion.div
                    key={selectedPin.id}
                    className={styles.inspectCard}
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: EASE_EXPO }}
                    role="region"
                    aria-label={selectedPin.titlu}
                  >
                    <div className={styles.inspectCardHead}>
                      <span className={styles.inspectCardIndex}>
                        {allPins.findIndex((p) => p.id === selectedPin.id) + 1}
                      </span>
                      <strong className={styles.inspectCardTitle}>
                        {selectedPin.titlu}
                      </strong>
                      <div className={styles.inspectCardActions}>
                        {selectedPin.custom && (
                          <button
                            type="button"
                            className={styles.inspectIconBtn}
                            onClick={() => handleDeleteCustomPin(selectedPin.id)}
                            aria-label="Șterge punctul personalizat"
                            title="Șterge punctul"
                          >
                            <IconTrash size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.inspectIconBtn}
                          onClick={handleClosePinCard}
                          aria-label="Închide nota de inspecție"
                          title="Închide"
                        >
                          <IconClose size={13} />
                        </button>
                      </div>
                    </div>
                    <p className={styles.inspectCardNote}>{selectedPin.nota}</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Suprapuneri sus: categorie + status live + controale cameră */}
              <div className={styles.overlayTop}>
                <div className={styles.topLeftGroup}>
                  <span
                    className={`badge badge-${etichetaKey} ${styles.heroBadge}`}
                  >
                    {badgeLabel}
                  </span>
                  <span
                    className={
                      produs?.gata
                        ? `${styles.livePill} ${styles.livePillOff}`
                        : styles.livePill
                    }
                  >
                    <span className={styles.pulseDot} />
                    <span>
                      {produs?.gata
                        ? "Indisponibil"
                        : esteRezervat
                          ? `Rezervat (${timpRezervare})`
                          : "Disponibil"}
                    </span>
                  </span>
                </div>

                <div
                  className={styles.cameraControls}
                  role="group"
                  aria-label="Controale cameră 3D"
                >
                  <button
                    type="button"
                    className={styles.camBtn}
                    onClick={handleZoomIn}
                    aria-label="Apropie modelul 3D"
                    title="Apropie (+)"
                  >
                    <IconZoomIn size={15} />
                  </button>
                  <button
                    type="button"
                    className={styles.camBtn}
                    onClick={handleZoomOut}
                    aria-label="Îndepărtează modelul 3D"
                    title="Îndepărtează (−)"
                  >
                    <IconZoomOut size={15} />
                  </button>
                  <button
                    type="button"
                    className={styles.camBtn}
                    onClick={handleResetAngle}
                    aria-label="Resetează unghiul 3D"
                    title="Resetează unghiul (0)"
                  >
                    <IconReset size={14} />
                  </button>
                </div>
              </div>

              {/* Suprapuneri jos: etichetă model / scară + eco CO2 + Vezi foto */}
              <div className={styles.overlayBottom}>
                <div className={styles.bottomLeftGroup}>
                  {scaleMode ? (
                    <span className={styles.scaleReadoutChip}>
                      <IconRuler size={13} />
                      <strong>{specs3D.dimensiuni}</strong>
                      <span className={styles.scaleReadoutSep}>·</span>
                      <span>{scaleRatioText}</span>
                    </span>
                  ) : (
                    <span className={styles.glassChip}>
                      <IconCube3D size={13} />
                      <span>
                        {inspectMode && addingPinMode
                          ? "Click pe model pentru a plasa punctul"
                          : modelLabel}
                      </span>
                    </span>
                  )}

                  {!scaleMode && (
                    <span
                      className={styles.ecoFloatBadge}
                      title="Emisii CO₂ economisite prin reutilizare"
                    >
                      <IconLeaf size={13} />
                      <span>−{co2Kg} kg CO₂</span>
                    </span>
                  )}
                </div>

                {fotoCurenta && (
                  <button
                    type="button"
                    className={styles.actionOverlayBtn}
                    onClick={handleSwitchToPhoto}
                    aria-label="Comută la fotografiile produsului"
                  >
                    <IconPhoto size={14} />
                    <span>Vezi foto</span>
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="stage-photo"
              className={styles.photoStageWrap}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EXPO }}
            >
              <div
                className={styles.photoFrame}
                onClick={() => {
                  if (fotoCurenta && onOpenLightbox) onOpenLightbox();
                }}
              >
                {fotoCurenta ? (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.img
                      key={`${indexSigur}-${fotoCurenta.url}`}
                      src={fotoCurenta.url}
                      alt={produsTitlu || "Fotografie produs"}
                      style={{ objectPosition: fotoCurenta.position }}
                      className={
                        produs?.gata
                          ? `${styles.heroImage} ${styles.heroImageDone}`
                          : styles.heroImage
                      }
                      initial={
                        prefersReduced
                          ? { opacity: 0 }
                          : {
                              opacity: 0,
                              scale: (fotoCurenta.scale ?? 1) * 1.05,
                            }
                      }
                      animate={{
                        opacity: 1,
                        scale: fotoCurenta.scale ?? 1,
                      }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE_EXPO }}
                      draggable={false}
                    />
                  </AnimatePresence>
                ) : (
                  <div className={styles.noImage}>Fără fotografie</div>
                )}

                <div className={styles.photoVignette} aria-hidden="true" />
              </div>

              <div className={styles.overlayTop}>
                <div className={styles.topLeftGroup}>
                  <span
                    className={`badge badge-${etichetaKey} ${styles.heroBadge}`}
                  >
                    {badgeLabel}
                  </span>
                  <span
                    className={
                      produs?.gata
                        ? `${styles.livePill} ${styles.livePillOff}`
                        : styles.livePill
                    }
                  >
                    <span className={styles.pulseDot} />
                    <span>
                      {produs?.gata
                        ? "Indisponibil"
                        : esteRezervat
                          ? `Rezervat (${timpRezervare})`
                          : "Disponibil acum"}
                    </span>
                  </span>
                </div>
              </div>

              <div className={styles.overlayBottom}>
                <div className={styles.bottomLeftGroup}>
                  <span className={styles.glassChip}>
                    <IconMapPin size={13} />
                    <span>{produs?.zona ?? "Predare locală"}</span>
                  </span>
                  <span
                    className={styles.ecoFloatBadge}
                    title="Emisii CO₂ economisite prin reutilizare"
                  >
                    <IconLeaf size={13} />
                    <span>−{co2Kg} kg CO₂</span>
                  </span>
                </div>

                {fotoCurenta && onOpenLightbox && (
                  <button
                    type="button"
                    className={styles.actionOverlayBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLightbox();
                    }}
                    aria-label="Mărește imaginea"
                  >
                    <IconMaximize size={14} />
                    <span>Mărește</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bară discretă de control sub scenă */}
      {activeMode === "3d" ? (
        <>
          <div className={styles.stageControlBar}>
            <div className={styles.controlLeftGroup}>
              <button
                type="button"
                className={
                  autoRotate && !prefersReduced
                    ? `${styles.controlBtn} ${styles.controlBtnActive}`
                    : styles.controlBtn
                }
                onClick={() => setAutoRotate((prev) => !prev)}
                disabled={Boolean(prefersReduced)}
                aria-pressed={autoRotate && !prefersReduced}
              >
                <IconPlayPause playing={autoRotate && !prefersReduced} size={13} />
                <span>Auto-rotire 360°</span>
              </button>

              <button
                type="button"
                className={
                  scaleMode
                    ? `${styles.controlBtn} ${styles.controlBtnActive}`
                    : styles.controlBtn
                }
                onClick={handleToggleScaleMode}
                aria-pressed={scaleMode}
                title="Scară reală 1:1 (taste 1, 2, 3)"
              >
                <IconRuler size={14} />
                <span>Scară 1:1</span>
              </button>

              <button
                type="button"
                className={
                  inspectMode
                    ? `${styles.controlBtn} ${styles.controlBtnActive}`
                    : styles.controlBtn
                }
                onClick={handleToggleInspectMode}
                aria-pressed={inspectMode}
              >
                <IconInspect size={14} />
                <span>Inspecție</span>
                {totalPinCount > 0 && (
                  <span className={styles.pinCountPill}>{totalPinCount}</span>
                )}
              </button>
            </div>

            <div className={styles.controlRightGroup}>
              {!prefersReduced && (
                <motion.button
                  type="button"
                  className={
                    isQuickSpinning
                      ? `${styles.spinBtn} ${styles.spinBtnRunning}`
                      : styles.spinBtn
                  }
                  onClick={handleQuickSpin360}
                  disabled={isQuickSpinning}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <IconRotate360
                    size={15}
                    className={isQuickSpinning ? styles.spinIconActive : ""}
                  />
                  <span>
                    {isQuickSpinning ? "Se rotește..." : "Spin rapid 360°"}
                  </span>
                </motion.button>
              )}

              {fotoCurenta && onOpenLightbox && (
                <button
                  type="button"
                  className={styles.controlBtn}
                  onClick={onOpenLightbox}
                  aria-label="Deschide fotografia mărită"
                >
                  <IconMaximize size={14} />
                  <span>Lightbox</span>
                </button>
              )}
            </div>
          </div>

          {/* Sub-bară contextuală (vizibilă EXCLUSIV când Scară 1:1 sau Inspecție este activ) */}
          <AnimatePresence initial={false}>
            {scaleMode && (
              <motion.div
                key="scale-subbar"
                className={styles.toolSubBar}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_EXPO }}
                role="group"
                aria-label="Alege reper de scară 1:1"
              >
                <span className={styles.toolSubLabel}>Reper scară:</span>
                <div className={styles.refPillGroup}>
                  {SCALE_REFS.map((refItem) => {
                    const isSelected = activeScaleRefId === refItem.id;
                    return (
                      <button
                        key={refItem.id}
                        type="button"
                        className={
                          isSelected
                            ? `${styles.refPill} ${styles.refPillActive}`
                            : styles.refPill
                        }
                        onClick={() =>
                          setScaleRefOverride({ produsId, refId: refItem.id })
                        }
                        aria-pressed={isSelected}
                        title={`Apasă tasta ${refItem.keyHint} pentru ${refItem.label} (${refItem.shortCm})`}
                      >
                        <kbd className={styles.keyBadge}>{refItem.keyHint}</kbd>
                        <span>
                          {refItem.label} ({refItem.shortCm})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {inspectMode && (
              <motion.div
                key="inspect-subbar"
                className={styles.toolSubBar}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_EXPO }}
              >
                {draftPinPos ? (
                  <form
                    className={styles.draftPinForm}
                    onSubmit={handleSaveDraftPin}
                  >
                    <input
                      type="text"
                      className={styles.draftPinInput}
                      value={draftPinNote}
                      onChange={(e) => setDraftPinNote(e.target.value)}
                      placeholder="Scrie nota de stare pentru acest punct…"
                      maxLength={140}
                      autoFocus
                      aria-label="Notă pentru punctul de inspecție"
                    />
                    <button
                      type="submit"
                      className={styles.draftSaveBtn}
                      disabled={!draftPinNote.trim()}
                    >
                      Salvează
                    </button>
                    <button
                      type="button"
                      className={styles.draftCancelBtn}
                      onClick={() => {
                        setDraftPinPos(null);
                        setDraftPinNote("");
                      }}
                      aria-label="Anulează punctul"
                    >
                      <IconClose size={13} />
                    </button>
                  </form>
                ) : (
                  <div className={styles.inspectSubRow}>
                    <span className={styles.toolSubLabel}>
                      {addingPinMode
                        ? "Click oriunde pe modelul 3D pentru a fixa un punct."
                        : "Selectează un punct numerotat pe model pentru detalii."}
                    </span>
                    <button
                      type="button"
                      className={
                        addingPinMode
                          ? `${styles.refPill} ${styles.refPillActive}`
                          : styles.refPill
                      }
                      onClick={() => {
                        setAddingPinMode((prev) => !prev);
                        setSelectedPinState({ produsId, id: null });
                      }}
                      aria-pressed={addingPinMode}
                    >
                      <IconPlus size={12} />
                      <span>
                        {addingPinMode ? "Anulează plasarea" : "Adaugă punct"}
                      </span>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </>
      ) : (
        galerie.length > 1 && (
          <div
            className={styles.thumbStrip}
            role="group"
            aria-label="Unghiuri produs"
          >
            {galerie.map((foto, idx) => {
              const isActive = idx === indexSigur;
              return (
                <button
                  key={`${foto.url}-${idx}`}
                  type="button"
                  className={
                    isActive
                      ? `${styles.thumbBtn} ${styles.thumbActive}`
                      : styles.thumbBtn
                  }
                  onClick={() => onSelectFoto?.(idx)}
                  aria-pressed={isActive}
                >
                  {isActive && (
                    <motion.span
                      layoutId="stage-thumb-active"
                      className={styles.thumbActiveRing}
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  <span className={styles.thumbMedia}>
                    <img
                      src={foto.url}
                      alt={foto.label}
                      style={{
                        objectPosition: foto.position,
                        transform: `scale(${foto.scale})`,
                      }}
                    />
                  </span>
                  <span className={styles.thumbLabel}>{foto.label}</span>
                </button>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
