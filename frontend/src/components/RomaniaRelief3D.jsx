import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import RomaniaMap from "@svg-maps/romania";
import {
  CODURI_JUDETE,
  EASE_EXPO,
  SPRING_SNAPPY,
  calculeazaImpactEco,
  detecteazaJudet,
  normalizeazaJudet,
} from "../constants.js";
import {
  IconArrowRight,
  IconClose,
  IconLeaf,
  IconMap,
  IconMapPin,
} from "./Icons.jsx";
import styles from "./RomaniaRelief3D.module.css";

const HARTA = RomaniaMap?.locations ? RomaniaMap : RomaniaMap?.default;
const MAP_TARGET_WIDTH = 5.0;
const MIN_DECIMATE_DIST = 1.45;
const MIN_ISLAND_AREA = 4.0;
const BASE_RELIEF_Y = 0.002;
const INACTIVE_DEPTH = 0.075;
const MAX_ROT_Y = 0.55;
const MAX_ROT_X = 0.22;
const PREFERRED_HUBS = [
  "cluj",
  "brasov",
  "timis",
  "iasi",
  "constanta",
  "sibiu",
  "bihor",
  "dolj",
  "prahova",
];

let cachedCounties = null;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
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

/* ============================================================================
   Parser SVG curat (M/m/L/l/H/h/V/v/Z/z) + decimare 60fps + detecție goluri
   ============================================================================ */
function parseSvgSubpaths(d) {
  if (!d) return [];
  const tokens = d.match(
    /[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g
  );
  if (!tokens) return [];

  const polygons = [];
  let current = null;
  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const isCmd = (tok) => /^[a-zA-Z]$/.test(tok);
  const nextNum = () => parseFloat(tokens[i++]);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    }

    switch (cmd) {
      case "M": {
        cx = nextNum();
        cy = nextNum();
        sx = cx;
        sy = cy;
        current = [[cx, cy]];
        polygons.push(current);
        cmd = "L";
        break;
      }
      case "m": {
        cx += nextNum();
        cy += nextNum();
        sx = cx;
        sy = cy;
        current = [[cx, cy]];
        polygons.push(current);
        cmd = "l";
        break;
      }
      case "L": {
        cx = nextNum();
        cy = nextNum();
        if (current) current.push([cx, cy]);
        break;
      }
      case "l": {
        cx += nextNum();
        cy += nextNum();
        if (current) current.push([cx, cy]);
        break;
      }
      case "H": {
        cx = nextNum();
        if (current) current.push([cx, cy]);
        break;
      }
      case "h": {
        cx += nextNum();
        if (current) current.push([cx, cy]);
        break;
      }
      case "V": {
        cy = nextNum();
        if (current) current.push([cx, cy]);
        break;
      }
      case "v": {
        cy += nextNum();
        if (current) current.push([cx, cy]);
        break;
      }
      case "Z":
      case "z": {
        cx = sx;
        cy = sy;
        cmd = "";
        break;
      }
      default: {
        i++;
        break;
      }
    }
  }

  return polygons;
}

function polygonSignedArea(pts) {
  let sum = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return sum * 0.5;
}

function polygonVisualCentroid(pts) {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const cross = x1 * y2 - x2 * y1;
    area2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  if (Math.abs(area2) > 1e-4) {
    return { x: cx / (3 * area2), y: cy / (3 * area2) };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5 };
}

function decimatePolygon(pts, minDist) {
  if (pts.length <= 3) return pts;
  const minDistSq = minDist * minDist;
  const out = [pts[0]];
  let last = pts[0];

  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const dx = p[0] - last[0];
    const dy = p[1] - last[1];
    if (dx * dx + dy * dy >= minDistSq) {
      out.push(p);
      last = p;
    }
  }

  if (out.length > 3) {
    const first = out[0];
    const tail = out[out.length - 1];
    const dx = tail[0] - first[0];
    const dy = tail[1] - first[1];
    if (dx * dx + dy * dy < minDistSq * 0.45) {
      out.pop();
    }
  }

  return out.length >= 3 ? out : pts;
}

function pointInPolygon(pt, poly) {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointsToShape(pts, centerX, centerY, scale) {
  const shape = new THREE.Shape();
  for (let i = 0; i < pts.length; i++) {
    const x2d = (pts[i][0] - centerX) * scale;
    // Negăm Y în planul 2D astfel încât după rotateX(-PI/2), Z_world = -y2d = +(sy - centerY) * scale
    // Nord (sy mic) -> -Z, Sud (sy mare) -> +Z, Vest (sx mic) -> -X, Est (sx mare) -> +X
    const y2d = -(pts[i][1] - centerY) * scale;
    if (i === 0) shape.moveTo(x2d, y2d);
    else shape.lineTo(x2d, y2d);
  }
  shape.closePath();
  return shape;
}

function pointsToHolePath(pts, centerX, centerY, scale) {
  const path = new THREE.Path();
  for (let i = 0; i < pts.length; i++) {
    const x2d = (pts[i][0] - centerX) * scale;
    const y2d = -(pts[i][1] - centerY) * scale;
    if (i === 0) path.moveTo(x2d, y2d);
    else path.lineTo(x2d, y2d);
  }
  path.closePath();
  return path;
}

function getParsedCounties() {
  if (cachedCounties) return cachedCounties;

  const vb = HARTA?.viewBox ?? "0 0 613 433";
  const parts = vb.split(/\s+/).map(Number);
  const vbW = parts[2] || 613;
  const vbH = parts[3] || 433;
  const centerX = vbW * 0.5;
  const centerY = vbH * 0.5;
  const scale = MAP_TARGET_WIDTH / vbW;

  const list = (HARTA?.locations ?? []).map((loc, index) => {
    const key = normalizeazaJudet(loc.name);
    const rawPolys = parseSvgSubpaths(loc.path);

    const validPolys = rawPolys
      .map((pts) => {
        const area = Math.abs(polygonSignedArea(pts));
        return { pts, area };
      })
      .filter((entry) => entry.area >= MIN_ISLAND_AREA && entry.pts.length >= 3)
      .sort((a, b) => b.area - a.area)
      .map((entry) => ({
        area: entry.area,
        pts: decimatePolygon(entry.pts, MIN_DECIMATE_DIST),
      }));

    const outers = [];
    const shapes = [];

    for (const poly of validPolys) {
      const sample = poly.pts[0];
      let parentIdx = -1;
      for (let k = 0; k < outers.length; k++) {
        if (pointInPolygon(sample, outers[k].pts)) {
          parentIdx = k;
          break;
        }
      }

      if (parentIdx >= 0) {
        // Gol intern (ex. decupajul Bucureștiului în interiorul județului Ilfov -> zero Z-fighting)
        shapes[parentIdx].holes.push(
          pointsToHolePath(poly.pts, centerX, centerY, scale)
        );
      } else {
        outers.push(poly);
        shapes.push(pointsToShape(poly.pts, centerX, centerY, scale));
      }
    }

    const mainPoly = outers[0]?.pts ?? [[centerX, centerY]];
    const centroid = polygonVisualCentroid(mainPoly);
    // Ilfov înconjoară Bucureștiul — urcăm pin-ul pe partea nordică a Ilfovului
    const offsetSvgY = key === "ilfov" ? -16 : 0;
    const worldX = (centroid.x - centerX) * scale;
    const worldZ = (centroid.y + offsetSvgY - centerY) * scale;

    return {
      index,
      id: loc.id,
      key,
      nume: key === "bucuresti" ? "București" : loc.name,
      cod: CODURI_JUDETE[key] ?? loc.id.toUpperCase().slice(0, 2),
      shapes,
      worldX,
      worldZ,
    };
  });

  cachedCounties = list;
  return cachedCounties;
}

/* ============================================================================
   Texturi procedurale de galerie (lemn de nuc + travertin 512×512 + plăcuță + AO)
   ============================================================================ */
function creeazaTexturiNuc() {
  const w = 512;
  const h = 512;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");

  if (cCtx && bCtx && rCtx) {
    const grad = cCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#4b3322");
    grad.addColorStop(0.35, "#3d281a");
    grad.addColorStop(0.7, "#472f1f");
    grad.addColorStop(1, "#352216");
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Lemn uleiat satinat (~0.56) cu pori mai mați
    rCtx.fillStyle = "#929292";
    rCtx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 2) {
      const wave =
        Math.sin(y * 0.045) * 0.5 +
        Math.sin(y * 0.13 + 1.1) * 0.3 +
        Math.cos(y * 0.019) * 0.2;
      const alpha = 0.05 + Math.abs(wave) * 0.09;
      cCtx.fillStyle =
        wave > 0
          ? `rgba(26, 15, 9, ${alpha.toFixed(3)})`
          : `rgba(116, 82, 54, ${(alpha * 0.72).toFixed(3)})`;
      cCtx.fillRect(0, y, w, 2);

      const bumpShade = Math.round(128 + wave * 34);
      bCtx.fillStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
      bCtx.fillRect(0, y, w, 2);

      const roughShade = clamp(Math.round(146 - wave * 28), 108, 194);
      rCtx.fillStyle = `rgb(${roughShade},${roughShade},${roughShade})`;
      rCtx.fillRect(0, y, w, 2);
    }

    // Fibre fine longitudinale de nuc
    cCtx.lineWidth = 1.1;
    bCtx.lineWidth = 1.0;
    rCtx.lineWidth = 1.1;
    for (let i = 0; i < 110; i++) {
      const y0 = ((i * 53) % h) + 0.5;
      const amp = 3 + (i % 7) * 1.4;
      const phase = i * 0.77;
      cCtx.strokeStyle =
        i % 3 === 0
          ? "rgba(22, 13, 8, 0.22)"
          : "rgba(128, 92, 60, 0.13)";
      bCtx.strokeStyle =
        i % 3 === 0
          ? "rgba(92, 92, 92, 0.32)"
          : "rgba(164, 164, 164, 0.22)";
      rCtx.strokeStyle =
        i % 3 === 0
          ? "rgba(196, 196, 196, 0.34)"
          : "rgba(114, 114, 114, 0.22)";

      cCtx.beginPath();
      bCtx.beginPath();
      rCtx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = y0 + Math.sin(x * 0.014 + phase) * amp;
        if (x === 0) {
          cCtx.moveTo(x, yy);
          bCtx.moveTo(x, yy);
          rCtx.moveTo(x, yy);
        } else {
          cCtx.lineTo(x, yy);
          bCtx.lineTo(x, yy);
          rCtx.lineTo(x, yy);
        }
      }
      cCtx.stroke();
      bCtx.stroke();
      rCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.2, 1.0);
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.2, 1.0);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1.2, 1.0);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

function creeazaTexturaTravertin() {
  const size = 512;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  if (cCtx && bCtx && rCtx) {
    // Albedo neutru-cald luminos (multiplicat curat de `mat.color` în Light & Dark)
    const baseGrad = cCtx.createLinearGradient(0, 0, size, size);
    baseGrad.addColorStop(0, "#faf7f2");
    baseGrad.addColorStop(0.5, "#f4efe6");
    baseGrad.addColorStop(1, "#f7f3eb");
    cCtx.fillStyle = baseGrad;
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#d8d8d8";
    rCtx.fillRect(0, 0, size, size);

    // Striuri minerale definite de travertin șlefuit
    for (let y = 0; y < size; y += 2) {
      const n =
        Math.sin(y * 0.065) * 14 +
        Math.cos(y * 0.19 + 0.6) * 9 +
        Math.sin(y * 0.028) * 8;
      const bumpVal = clamp(Math.round(128 + n * 1.15), 82, 178);
      bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bCtx.fillRect(0, y, size, 2);

      const alpha = (Math.abs(n) / 34) * 0.14;
      cCtx.fillStyle =
        n > 0
          ? `rgba(255, 253, 248, ${alpha.toFixed(3)})`
          : `rgba(178, 165, 146, ${(alpha * 1.15).toFixed(3)})`;
      cCtx.fillRect(0, y, size, 2);

      const roughVal = clamp(Math.round(216 - n * 0.9), 186, 246);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(0, y, size, 2);
    }

    // Vene subtile ondulante
    for (let i = 0; i < 36; i++) {
      const y0 = ((i * 29.3) % size) + 0.5;
      const amp = 2 + (i % 5) * 1.1;
      const phase = i * 0.91;
      cCtx.strokeStyle =
        i % 2 === 0
          ? "rgba(172, 158, 138, 0.14)"
          : "rgba(255, 255, 252, 0.22)";
      cCtx.lineWidth = 1.2 + (i % 3) * 0.6;
      bCtx.strokeStyle =
        i % 2 === 0 ? "rgba(96, 96, 96, 0.38)" : "rgba(164, 164, 164, 0.3)";
      bCtx.lineWidth = 1.2;

      cCtx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 24) {
        const yy = y0 + Math.sin(x * 0.015 + phase) * amp;
        if (x === 0) {
          cCtx.moveTo(x, yy);
          bCtx.moveTo(x, yy);
        } else {
          cCtx.lineTo(x, yy);
          bCtx.lineTo(x, yy);
        }
      }
      cCtx.stroke();
      bCtx.stroke();
    }

    // Pori minerali determiniști fini
    for (let i = 0; i < 1200; i++) {
      const px = (i * 137) % size;
      const py = (i * 251 + (i % 13) * 9) % size;
      const rw = 1 + (i % 6);
      const rh = 1 + (i % 2);
      const isDarkPore = i % 3 !== 0;

      cCtx.fillStyle = isDarkPore
        ? "rgba(154, 140, 122, 0.13)"
        : "rgba(255, 255, 255, 0.18)";
      cCtx.fillRect(px, py, rw, rh);

      const shade = isDarkPore ? 92 : 162;
      bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.46)`;
      bCtx.fillRect(px, py, rw, rh);

      const rShade = isDarkPore ? 246 : 196;
      rCtx.fillStyle = `rgba(${rShade},${rShade},${rShade},0.48)`;
      rCtx.fillRect(px, py, rw, rh);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.65, 0.65);
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(0.65, 0.65);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(0.65, 0.65);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

function creeazaTexturaPlacuitaGravata() {
  const w = 512;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Fundal bronz închis satinat
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#2b221a");
    grad.addColorStop(0.5, "#3a2e22");
    grad.addColorStop(1, "#251d16");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Periere orizontală fină metalică
    for (let y = 0; y < h; y += 2) {
      const a = 0.03 + ((y * 19) % 7) * 0.008;
      ctx.fillStyle =
        y % 4 === 0
          ? `rgba(226, 192, 132, ${a.toFixed(3)})`
          : `rgba(14, 10, 7, ${a.toFixed(3)})`;
      ctx.fillRect(0, y, w, 1);
    }

    // Ramă gravată fină din bronz șampanie
    ctx.strokeStyle = "rgba(218, 184, 122, 0.72)";
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.strokeStyle = "rgba(218, 184, 122, 0.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // Șuruburi/nituri discrete de galerie în colțuri
    ctx.fillStyle = "rgba(212, 174, 106, 0.62)";
    for (const [cx, cy] of [
      [24, 24],
      [w - 24, 24],
      [24, h - 24],
      [w - 24, h - 24],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Text gravat clar și lizibil
    ctx.fillStyle = "#e6c993";
    ctx.font =
      '600 28px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ROMÂNIA · TÂRG LOCAL", w * 0.5, h * 0.5 + 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function creeazaTexturaUmbraSoclu() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, size * 0.14, cx, cx, cx);
    grad.addColorStop(0.0, "rgba(12, 9, 7, 0.92)");
    grad.addColorStop(0.54, "rgba(14, 11, 8, 0.58)");
    grad.addColorStop(0.8, "rgba(16, 12, 9, 0.18)");
    grad.addColorStop(1.0, "rgba(16, 12, 9, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
   Paletă PBR de galerie (Alabaster, Espresso & Bronz Mat) — Light & Dark
   ============================================================================ */
function getThemePalette(isDark) {
  if (isDark) {
    return {
      exposure: 1.08,
      envInt: 0.56,
      hemiSky: 0xf4ead8,
      hemiGround: 0x1c1713,
      hemiInt: 0.72,
      keyColor: 0xfff0d8,
      keyInt: 1.75,
      rimColor: 0xd9c29c,
      rimInt: 0.62,
      rakingColor: 0xf3cf96,
      rakingInt: 0.92,
      floorAoOpacity: 0.62,
      plinthTint: 0x9b897a,
      baseSkirt: 0x161311,
      bronze: 0xc8a366,
      arcBronze: 0xd2ae70,
      countyInactive: 0x2d2823,
      countyActiveLow: 0x4b3f32,
      countyActiveHigh: 0x6b563c,
      countyHover: 0xc29e65,
      countySelected: 0xd4ae6a,
      emissiveActive: 0x1f160a,
      emissiveHover: 0x4a3516,
      edgeInactive: 0x463e36,
      edgeActive: 0x8f744c,
      edgeHighlight: 0xe6c88d,
    };
  }

  return {
    exposure: 1.03,
    envInt: 0.78,
    hemiSky: 0xfffaf2,
    hemiGround: 0x6f5b47,
    hemiInt: 0.85,
    keyColor: 0xfff5e6,
    keyInt: 1.65,
    rimColor: 0xe4d5bd,
    rimInt: 0.48,
    rakingColor: 0xffe7c2,
    rakingInt: 0.72,
    floorAoOpacity: 0.38,
    plinthTint: 0xffffff,
    baseSkirt: 0x231a14,
    bronze: 0x9b7745,
    arcBronze: 0xa68049,
    countyInactive: 0xe7e2d8,
    countyActiveLow: 0xd9c7ad,
    countyActiveHigh: 0xc7ac84,
    countyHover: 0xb78b50,
    countySelected: 0x9e7136,
    emissiveActive: 0x170f05,
    emissiveHover: 0x3b260c,
    edgeInactive: 0xc4bbb0,
    edgeActive: 0x9d835f,
    edgeHighlight: 0x6b491c,
  };
}

function getCountyTargetDepth(count, index) {
  // Micro-variație sub-milimetrică între județe vecine ca să eliminăm orice posibil Z-fighting pe canturi
  const microOffset = (index % 5) * 0.0009;
  if (count <= 0) return INACTIVE_DEPTH + microOffset;
  return 0.145 + Math.min(count, 4) * 0.025 + microOffset;
}

function getPinStemHeight(count) {
  return 0.17 + Math.min(count, 6) * 0.052;
}

function disposeGroupChildren(group, sharedGeos, sharedMats) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry && !sharedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const m of mats) {
          if (!sharedMats.has(m)) m.dispose();
        }
      }
    });
  }
}

export default function RomaniaRelief3D({
  produse = [],
  onExploreProduse,
}) {
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const [hasWebGL] = useState(() => areSuportWebGL());
  const [webglFailed, setWebglFailed] = useState(false);

  const [hoveredKey, setHoveredKey] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);

  const counties = useMemo(() => getParsedCounties(), []);

  const countyByKey = useMemo(() => {
    const map = new Map();
    for (const c of counties) map.set(c.key, c);
    return map;
  }, [counties]);

  const stats = useMemo(() => {
    const byCounty = new Map();
    let totalCo2 = 0;

    for (const p of produse) {
      const key = detecteazaJudet(p?.zona);
      const eco = calculeazaImpactEco(p);
      const co2 = eco?.co2Kg ?? 12;
      totalCo2 += co2;
      if (!key) continue;

      if (!byCounty.has(key)) {
        byCounty.set(key, {
          key,
          items: [],
          co2Kg: 0,
        });
      }
      const entry = byCounty.get(key);
      entry.items.push(p);
      entry.co2Kg += co2;
    }

    const activeSorted = Array.from(byCounty.values())
      .map((entry) => {
        const meta = countyByKey.get(entry.key);
        return {
          ...entry,
          count: entry.items.length,
          nume: meta?.nume ?? entry.key,
          cod: meta?.cod ?? entry.key.slice(0, 2).toUpperCase(),
        };
      })
      .sort((a, b) => b.count - a.count || b.co2Kg - a.co2Kg);

    return {
      byCounty,
      activeSorted,
      activeCountiesCount: activeSorted.length,
      totalListings: produse.length,
      totalCo2,
    };
  }, [produse, countyByKey]);

  // Referințe sincronizate pentru loop-ul WebGL fără a recrea renderer-ul
  const statsRef = useRef(stats);
  const selectedKeyRef = useRef(selectedKey);
  const hoveredKeyRef = useRef(hoveredKey);
  const reducedRef = useRef(Boolean(prefersReduced));
  const sceneSyncRef = useRef(null);
  const resetViewRef = useRef(null);

  useEffect(() => {
    statsRef.current = stats;
    if (sceneSyncRef.current) {
      sceneSyncRef.current(stats);
    }
  }, [stats]);

  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  useEffect(() => {
    hoveredKeyRef.current = hoveredKey;
  }, [hoveredKey]);

  useEffect(() => {
    reducedRef.current = Boolean(prefersReduced);
  }, [prefersReduced]);

  const handleResetView = useCallback(() => {
    if (resetViewRef.current) resetViewRef.current();
  }, []);

  /* ==========================================================================
     Scena Three.js — un singur WebGLRenderer, RoomEnvironment, 60fps
     ========================================================================== */
  useEffect(() => {
    if (!hasWebGL || webglFailed) return undefined;
    const mountEl = stageRef.current;
    const observeEl = containerRef.current;
    if (!mountEl || !observeEl) return undefined;

    let isDark = citesteTemaDark();
    let palette = getThemePalette(isDark);

    const width = Math.max(mountEl.clientWidth, 300);
    const height = Math.max(mountEl.clientHeight, 260);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    const tanHalfVFov = Math.tan(THREE.MathUtils.degToRad(36 / 2));
    const updateCameraFraming = (w, h) => {
      const aspect = w / Math.max(h, 1);
      camera.aspect = aspect;
      // Distanță adaptivă continuă în funcție de aspect (încadrează complet soclul + margine pentru rotire pe orice ecran)
      const distForWidth =
        3.25 / (0.88 * Math.max(aspect, 0.72) * tanHalfVFov) + 1.45;
      const dist = Math.max(7.2, Math.min(distForWidth, 13.5));
      camera.position.set(0, dist * 0.64, dist * 0.76);
      // Pe desktop coborâm ușor lookAt ca relieful să stea curat deasupra `.overlayDock`
      if (w > 680) {
        camera.lookAt(0, -0.14, 0.36);
      } else {
        camera.lookAt(0, 0.04, 0.08);
      }
      camera.updateProjectionMatrix();
    };
    updateCameraFraming(width, height);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = palette.exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvasEl = renderer.domElement;
    canvasEl.className = styles.canvas;
    mountEl.appendChild(canvasEl);

    // RoomEnvironment PMREM pentru reflexii naturale pe bronz mat & lemn
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = palette.envInt;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Iluminare de galerie arhitecturală
    const hemiLight = new THREE.HemisphereLight(
      palette.hemiSky,
      palette.hemiGround,
      palette.hemiInt
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(palette.keyColor, palette.keyInt);
    keyLight.position.set(4.6, 7.2, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 18.0;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 3.5;
    keyLight.shadow.camera.bottom = -3.5;
    keyLight.shadow.bias = -0.0008;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(palette.rimColor, palette.rimInt);
    rimLight.position.set(-4.5, 3.8, -4.6);
    scene.add(rimLight);

    // Lumină joasă razantă cald-champagne din stânga-față (fără shadow) care scoate sculptural în relief județele
    const rakingLight = new THREE.DirectionalLight(
      palette.rakingColor,
      palette.rakingInt
    );
    rakingLight.position.set(-5.8, 1.85, 3.6);
    scene.add(rakingLight);

    // Grupul principal rotativ (macheta pe soclu)
    const turntableGroup = new THREE.Group();
    scene.add(turntableGroup);

    // Texturi procedurale
    const walnutTextures = creeazaTexturiNuc();
    const travertineTextures = creeazaTexturaTravertin();
    const plaqueTex = creeazaTexturaPlacuitaGravata();
    const floorAoTex = creeazaTexturaUmbraSoclu();

    // 1. Soclu sculptural din lemn de nuc șanfrenat + ramă discretă din bronz mat + AO podea
    const plinthGroup = new THREE.Group();
    turntableGroup.add(plinthGroup);

    const walnutMat = new THREE.MeshPhysicalMaterial({
      color: palette.plinthTint,
      map: walnutTextures.map,
      bumpMap: walnutTextures.bumpMap,
      bumpScale: 0.015,
      roughnessMap: walnutTextures.roughnessMap,
      roughness: 0.78,
      metalness: 0.04,
      clearcoat: 0.2,
      clearcoatRoughness: 0.34,
      transmission: 0,
    });
    const walnutGeo = new RoundedBoxGeometry(5.8, 0.16, 4.25, 3, 0.022);
    const walnutMesh = new THREE.Mesh(walnutGeo, walnutMat);
    walnutMesh.position.set(0, -0.08, 0);
    walnutMesh.receiveShadow = true;
    walnutMesh.castShadow = true;
    plinthGroup.add(walnutMesh);

    const skirtMat = new THREE.MeshStandardMaterial({
      color: palette.baseSkirt,
      roughness: 0.85,
      metalness: 0.06,
    });
    const skirtGeo = new THREE.BoxGeometry(5.52, 0.055, 3.98);
    const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
    skirtMesh.position.set(0, -0.188, 0);
    skirtMesh.receiveShadow = true;
    plinthGroup.add(skirtMesh);

    // Umbră moale AO de contact sub soclu (`y = -0.218`) astfel încât macheta să fie ancorată fizic
    const floorAoGeo = new THREE.PlaneGeometry(6.75, 5.15);
    const floorAoMat = new THREE.MeshBasicMaterial({
      map: floorAoTex,
      transparent: true,
      opacity: palette.floorAoOpacity,
      depthWrite: false,
    });
    const floorAoMesh = new THREE.Mesh(floorAoGeo, floorAoMat);
    floorAoMesh.rotation.x = -Math.PI / 2;
    floorAoMesh.position.set(0, -0.218, 0);
    floorAoMesh.raycast = () => {};
    plinthGroup.add(floorAoMesh);

    // Ramă fină din bronz mat la baza soclului
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: palette.bronze,
      roughness: 0.34,
      metalness: 0.84,
    });

    const trimThickness = 0.016;
    const trimY = -0.156;
    const trimFBGeo = new THREE.BoxGeometry(5.82, trimThickness, 0.022);
    const trimLRGeo = new THREE.BoxGeometry(0.022, trimThickness, 4.228);

    const trimFront = new THREE.Mesh(trimFBGeo, bronzeMat);
    trimFront.position.set(0, trimY, 2.125);
    const trimBack = new THREE.Mesh(trimFBGeo, bronzeMat);
    trimBack.position.set(0, trimY, -2.125);
    const trimLeft = new THREE.Mesh(trimLRGeo, bronzeMat);
    trimLeft.position.set(-2.9, trimY, 0);
    const trimRight = new THREE.Mesh(trimLRGeo, bronzeMat);
    trimRight.position.set(2.9, trimY, 0);
    plinthGroup.add(trimFront, trimBack, trimLeft, trimRight);

    // Plăcuță de galerie gravată („ROMÂNIA · TÂRG LOCAL”) în colțul dreapta-față al soclului
    const plaqueGeo = new THREE.BoxGeometry(1.18, 0.01, 0.26);
    const plaqueMesh = new THREE.Mesh(plaqueGeo, bronzeMat);
    plaqueMesh.position.set(2.12, 0.005, 1.91);
    plaqueMesh.receiveShadow = true;
    plinthGroup.add(plaqueMesh);

    const plaqueFaceGeo = new THREE.PlaneGeometry(1.14, 0.232);
    const plaqueFaceMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.36,
      metalness: 0.45,
    });
    const plaqueFaceMesh = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
    plaqueFaceMesh.rotation.x = -Math.PI / 2;
    plaqueFaceMesh.position.set(2.12, 0.0108, 1.91);
    plaqueFaceMesh.raycast = () => {};
    plinthGroup.add(plaqueFaceMesh);

    // 2. Cele 42 de județe extrudate cu micro-bevel sculptural (normalizate exact pe Y ∈ [0, 1])
    const countiesGroup = new THREE.Group();
    turntableGroup.add(countiesGroup);

    const countyRecords = new Map();
    const countyMeshes = [];
    const COUNTY_BEVEL_THICKNESS = 0.014;

    for (const c of counties) {
      if (!c.shapes || c.shapes.length === 0) continue;

      const extrudeGeo = new THREE.ExtrudeGeometry(c.shapes, {
        depth: 1.0 - COUNTY_BEVEL_THICKNESS * 2,
        bevelEnabled: true,
        bevelThickness: COUNTY_BEVEL_THICKNESS,
        bevelSize: 0.004,
        bevelSegments: 1,
        steps: 1,
      });
      extrudeGeo.rotateX(-Math.PI / 2);
      extrudeGeo.translate(0, COUNTY_BEVEL_THICKNESS, 0);
      extrudeGeo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: palette.countyInactive,
        map: travertineTextures.map,
        bumpMap: travertineTextures.bumpMap,
        bumpScale: 0.0085,
        roughnessMap: travertineTextures.roughnessMap,
        roughness: 0.86,
        metalness: 0.03,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });

      const initialDepth = getCountyTargetDepth(0, c.index);
      const mesh = new THREE.Mesh(extrudeGeo, mat);
      mesh.position.set(0, BASE_RELIEF_Y, 0);
      mesh.scale.set(1, initialDepth, 1);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.countyKey = c.key;

      // Contur fin arhitectural al județului
      const edgesGeo = new THREE.EdgesGeometry(extrudeGeo, 32);
      const edgesMat = new THREE.LineBasicMaterial({
        color: palette.edgeInactive,
        transparent: true,
        opacity: 0.48,
      });
      const edgesLines = new THREE.LineSegments(edgesGeo, edgesMat);
      edgesLines.raycast = () => {};
      mesh.add(edgesLines);

      countiesGroup.add(mesh);
      countyMeshes.push(mesh);

      countyRecords.set(c.key, {
        meta: c,
        mesh,
        mat,
        edgesMat,
        count: 0,
        currentDepth: initialDepth,
        targetDepth: initialDepth,
        currentLift: 0,
        targetColor: new THREE.Color(palette.countyInactive),
        targetEmissive: new THREE.Color(0x000000),
        targetEdgeColor: new THREE.Color(palette.edgeInactive),
        targetRoughness: 0.86,
        targetMetalness: 0.03,
      });
    }

    // 3. Grupuri dinamice pentru pini & arce bronz mat
    const pinsGroup = new THREE.Group();
    turntableGroup.add(pinsGroup);

    const arcsGroup = new THREE.Group();
    turntableGroup.add(arcsGroup);

    // Geometrii și materiale partajate pentru pini (curățate explicit la unmount)
    const pinWasherGeo = new THREE.CylinderGeometry(0.038, 0.046, 0.012, 16);
    const pinStemUnitGeo = new THREE.CylinderGeometry(0.011, 0.015, 1.0, 12);
    const pinCollarGeo = new THREE.CylinderGeometry(0.021, 0.025, 0.022, 14);
    const pinHeadGeo = new THREE.SphereGeometry(0.034, 16, 12);

    const pinBronzeMat = new THREE.MeshStandardMaterial({
      color: palette.bronze,
      roughness: 0.3,
      metalness: 0.86,
    });
    const pinHighlightMat = new THREE.MeshStandardMaterial({
      color: palette.countySelected,
      emissive: palette.emissiveHover,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.88,
    });

    const sharedGeos = new Set([
      pinWasherGeo,
      pinStemUnitGeo,
      pinCollarGeo,
      pinHeadGeo,
    ]);
    const sharedMats = new Set([pinBronzeMat, pinHighlightMat]);

    const pinRecords = new Map();
    const arcRecords = [];
    const tmpLerpColor = new THREE.Color();
    let raycastTargets = [...countyMeshes];

    const computeCountyColors = (rec, isHighlight, isSelected) => {
      if (isSelected) {
        rec.targetColor.setHex(palette.countySelected);
        rec.targetEmissive.setHex(palette.emissiveHover);
        rec.targetEdgeColor.setHex(palette.edgeHighlight);
        rec.targetRoughness = 0.56;
        rec.targetMetalness = 0.22;
      } else if (isHighlight) {
        rec.targetColor.setHex(palette.countyHover);
        rec.targetEmissive.setHex(palette.emissiveHover);
        rec.targetEdgeColor.setHex(palette.edgeHighlight);
        rec.targetRoughness = 0.62;
        rec.targetMetalness = 0.16;
      } else if (rec.count > 0) {
        const t = clamp((rec.count - 1) / 3, 0, 1);
        tmpLerpColor.setHex(palette.countyActiveHigh);
        rec.targetColor
          .setHex(palette.countyActiveLow)
          .lerp(tmpLerpColor, t);
        rec.targetEmissive.setHex(palette.emissiveActive);
        rec.targetEdgeColor.setHex(palette.edgeActive);
        rec.targetRoughness = 0.72;
        rec.targetMetalness = 0.08;
      } else {
        rec.targetColor.setHex(palette.countyInactive);
        rec.targetEmissive.setHex(0x000000);
        rec.targetEdgeColor.setHex(palette.edgeInactive);
        rec.targetRoughness = 0.86;
        rec.targetMetalness = 0.03;
      }
    };

    const rebuildPinsAndArcs = (currentStats) => {
      disposeGroupChildren(pinsGroup, sharedGeos, sharedMats);
      disposeGroupChildren(arcsGroup, sharedGeos, sharedMats);
      pinRecords.clear();
      arcRecords.length = 0;

      const pinRaycastMeshes = [];

      // Actualizează adâncimile țintă ale tuturor celor 42 județe
      for (const [key, rec] of countyRecords.entries()) {
        const entry = currentStats.byCounty.get(key);
        const count = entry?.items.length ?? 0;
        rec.count = count;
        rec.targetDepth = getCountyTargetDepth(count, rec.meta.index);

        if (count > 0) {
          const stemHeight = getPinStemHeight(count);
          const headScale = 1 + Math.min(count - 1, 4) * 0.07;
          const collarLocalY = 0.012 + stemHeight - 0.005;

          const pinGroup = new THREE.Group();
          pinGroup.position.set(
            rec.meta.worldX,
            BASE_RELIEF_Y + rec.currentDepth,
            rec.meta.worldZ
          );

          const washer = new THREE.Mesh(pinWasherGeo, pinBronzeMat);
          washer.position.y = 0.006;
          washer.castShadow = true;
          washer.userData.countyKey = key;

          const stem = new THREE.Mesh(pinStemUnitGeo, pinBronzeMat);
          stem.scale.set(1, stemHeight, 1);
          stem.position.y = 0.012 + stemHeight * 0.5;
          stem.castShadow = true;
          stem.userData.countyKey = key;

          // Colier/mufă din bronz chiar sub bila pinului, punctul fizic de ieșire al arcelor
          const collar = new THREE.Mesh(pinCollarGeo, pinBronzeMat);
          collar.position.y = collarLocalY;
          collar.castShadow = true;
          collar.userData.countyKey = key;

          const head = new THREE.Mesh(pinHeadGeo, pinBronzeMat);
          head.scale.setScalar(headScale);
          head.position.y = 0.012 + stemHeight + 0.02 * headScale;
          head.castShadow = true;
          head.userData.countyKey = key;

          pinGroup.add(washer, stem, collar, head);
          pinsGroup.add(pinGroup);
          pinRaycastMeshes.push(washer, stem, collar, head);

          pinRecords.set(key, {
            group: pinGroup,
            parts: [washer, stem, collar, head],
            stemHeight,
            anchorLocalY: collarLocalY,
          });
        }
      }

      raycastTargets = [...countyMeshes, ...pinRaycastMeshes];

      // 3–5 arce delicate din bronz mat ancorate fizic în colierele pinilor (urmăresc lin lift-ul la hover/selecție)
      const activeList = currentStats.activeSorted;
      if (activeList.length >= 2) {
        const primaryKey = currentStats.byCounty.has("bucuresti")
          ? "bucuresti"
          : activeList[0].key;
        const primaryRec = countyRecords.get(primaryKey);
        const primaryPin = pinRecords.get(primaryKey);

        if (primaryRec && primaryPin) {
          const targetKeys = [];
          for (const pref of PREFERRED_HUBS) {
            if (
              pref !== primaryKey &&
              currentStats.byCounty.has(pref) &&
              countyRecords.has(pref)
            ) {
              targetKeys.push(pref);
            }
            if (targetKeys.length >= 5) break;
          }
          if (targetKeys.length < 5) {
            for (const entry of activeList) {
              if (
                entry.key !== primaryKey &&
                !targetKeys.includes(entry.key) &&
                countyRecords.has(entry.key)
              ) {
                targetKeys.push(entry.key);
              }
              if (targetKeys.length >= 5) break;
            }
          }

          const startVec = new THREE.Vector3(
            primaryRec.meta.worldX,
            BASE_RELIEF_Y + primaryRec.targetDepth + primaryPin.anchorLocalY,
            primaryRec.meta.worldZ
          );

          const tubularSegs = 28;
          const radialSegs = 8;

          for (const targetKey of targetKeys) {
            const targetRec = countyRecords.get(targetKey);
            const targetPin = pinRecords.get(targetKey);
            if (!targetRec || !targetPin) continue;

            const endVec = new THREE.Vector3(
              targetRec.meta.worldX,
              BASE_RELIEF_Y + targetRec.targetDepth + targetPin.anchorLocalY,
              targetRec.meta.worldZ
            );

            const dist = startVec.distanceTo(endVec);
            const midVec = new THREE.Vector3(
              (startVec.x + endVec.x) * 0.5,
              Math.max(startVec.y, endVec.y) + 0.24 + dist * 0.16,
              (startVec.z + endVec.z) * 0.5
            );

            const curve = new THREE.QuadraticBezierCurve3(
              startVec,
              midVec,
              endVec
            );
            const tubeGeo = new THREE.TubeGeometry(
              curve,
              tubularSegs,
              0.011,
              radialSegs,
              false
            );
            const posAttr = tubeGeo.attributes.position;
            const uvAttr = tubeGeo.attributes.uv;
            const vertCount = posAttr.count;
            const baseY = new Float32Array(vertCount);
            const uParam = new Float32Array(vertCount);
            for (let v = 0; v < vertCount; v++) {
              baseY[v] = posAttr.getY(v);
              uParam[v] = uvAttr
                ? uvAttr.getX(v)
                : Math.floor(v / (radialSegs + 1)) / tubularSegs;
            }

            const tubeMat = new THREE.MeshStandardMaterial({
              color: palette.arcBronze,
              roughness: 0.3,
              metalness: 0.86,
              transparent: true,
              opacity: 0.78,
            });
            const arcMesh = new THREE.Mesh(tubeGeo, tubeMat);
            arcMesh.raycast = () => {};
            arcsGroup.add(arcMesh);

            arcRecords.push({
              fromKey: primaryKey,
              toKey: targetKey,
              geo: tubeGeo,
              baseY,
              uParam,
              lastDyA: Number.NaN,
              lastDyB: Number.NaN,
              mat: tubeMat,
            });
          }
        }
      }
    };

    sceneSyncRef.current = rebuildPinsAndArcs;
    rebuildPinsAndArcs(statsRef.current);

    // Sincronizare live temă Light / Dark prin MutationObserver
    const applyTheme = () => {
      isDark = citesteTemaDark();
      palette = getThemePalette(isDark);

      renderer.toneMappingExposure = palette.exposure;
      scene.environmentIntensity = palette.envInt;
      hemiLight.color.setHex(palette.hemiSky);
      hemiLight.groundColor.setHex(palette.hemiGround);
      hemiLight.intensity = palette.hemiInt;
      keyLight.color.setHex(palette.keyColor);
      keyLight.intensity = palette.keyInt;
      rimLight.color.setHex(palette.rimColor);
      rimLight.intensity = palette.rimInt;
      rakingLight.color.setHex(palette.rakingColor);
      rakingLight.intensity = palette.rakingInt;

      walnutMat.color.setHex(palette.plinthTint);
      skirtMat.color.setHex(palette.baseSkirt);
      floorAoMat.opacity = palette.floorAoOpacity;
      bronzeMat.color.setHex(palette.bronze);
      pinBronzeMat.color.setHex(palette.bronze);
      pinHighlightMat.color.setHex(palette.countySelected);
      pinHighlightMat.emissive.setHex(palette.emissiveHover);

      for (const arc of arcRecords) {
        arc.mat.color.setHex(palette.arcBronze);
      }
    };

    const themeObserver = new MutationObserver(() => {
      applyTheme();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Interacțiune pointer: drag rotire machetă + raycaster strict pe canvasEl
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let targetRotY = 0;
    let targetRotX = 0;
    let currentRotY = 0;
    let currentRotX = 0;

    let isDragging = false;
    let activePointerId = null;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let dragDistance = 0;
    let lastHoverLocal = null;

    resetViewRef.current = () => {
      targetRotY = 0;
      targetRotX = 0;
    };

    const pickCountyAt = (clientX, clientY) => {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      if (hits.length > 0) {
        return hits[0].object.userData?.countyKey ?? null;
      }
      return null;
    };

    const handlePointerDown = (e) => {
      if (e.target !== canvasEl) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      activePointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDistance = 0;
      canvasEl.setPointerCapture?.(e.pointerId);
      canvasEl.style.cursor = "grabbing";
    };

    const handlePointerMove = (e) => {
      if (isDragging && e.pointerId === activePointerId) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        dragDistance = Math.hypot(e.clientX - downX, e.clientY - downY);

        targetRotY = clamp(targetRotY + dx * 0.0046, -MAX_ROT_Y, MAX_ROT_Y);
        targetRotX = clamp(targetRotX + dy * 0.0032, -MAX_ROT_X, MAX_ROT_X);
        return;
      }

      if (e.target !== canvasEl) {
        if (lastHoverLocal !== null) {
          lastHoverLocal = null;
          setHoveredKey(null);
        }
        return;
      }

      const hitKey = pickCountyAt(e.clientX, e.clientY);
      if (hitKey !== lastHoverLocal) {
        lastHoverLocal = hitKey;
        setHoveredKey(hitKey);
      }
      canvasEl.style.cursor = hitKey ? "pointer" : "grab";
    };

    const handlePointerUp = (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      isDragging = false;
      activePointerId = null;
      canvasEl.releasePointerCapture?.(e.pointerId);

      if (dragDistance < 6 && e.target === canvasEl) {
        const hitKey = pickCountyAt(e.clientX, e.clientY);
        if (hitKey) {
          setSelectedKey((prev) => (prev === hitKey ? null : hitKey));
        } else {
          setSelectedKey(null);
        }
      }

      canvasEl.style.cursor = lastHoverLocal ? "pointer" : "grab";
    };

    const handlePointerCancel = () => {
      isDragging = false;
      activePointerId = null;
      canvasEl.style.cursor = "grab";
    };

    const handlePointerLeave = () => {
      if (!isDragging) {
        canvasEl.style.cursor = "grab";
      }
      if (lastHoverLocal !== null) {
        lastHoverLocal = null;
        setHoveredKey(null);
      }
    };

    const handleDoubleClick = (e) => {
      if (e.target !== canvasEl) return;
      targetRotY = 0;
      targetRotX = 0;
    };

    canvasEl.style.cursor = "grab";
    canvasEl.addEventListener("pointerdown", handlePointerDown);
    canvasEl.addEventListener("pointermove", handlePointerMove);
    canvasEl.addEventListener("pointerup", handlePointerUp);
    canvasEl.addEventListener("pointercancel", handlePointerCancel);
    canvasEl.addEventListener("pointerleave", handlePointerLeave);
    canvasEl.addEventListener("dblclick", handleDoubleClick);

    // ResizeObserver responsive
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.round(entry.contentRect.width), 280);
        const h = Math.max(Math.round(entry.contentRect.height), 240);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(w, h, false);
        updateCameraFraming(w, h);
      }
    });
    resizeObserver.observe(mountEl);

    // IntersectionObserver + visibilitychange -> 0 CPU când nu e pe ecran
    let isVisible = true;
    let isPageVisible = !document.hidden;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now) => {
      if (!isVisible || !isPageVisible) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(animate);

      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      elapsed += dt;

      const rotAlpha = 1 - Math.exp(-8.5 * dt);
      const liftAlpha = 1 - Math.exp(-10.5 * dt);
      const colorAlpha = 1 - Math.exp(-9.0 * dt);

      // Respirație discretă de expoziție (dezactivată la prefers-reduced-motion sau în drag)
      const idleSwayY =
        !isDragging && !reducedRef.current
          ? Math.sin(elapsed * 0.32) * 0.065
          : 0;
      const idleSwayX =
        !isDragging && !reducedRef.current
          ? Math.sin(elapsed * 0.22 + 0.6) * 0.016
          : 0;

      currentRotY += (targetRotY + idleSwayY - currentRotY) * rotAlpha;
      currentRotX += (targetRotX + idleSwayX - currentRotX) * rotAlpha;

      turntableGroup.rotation.y = currentRotY;
      turntableGroup.rotation.x = currentRotX;

      const activeFocusKey = hoveredKeyRef.current ?? selectedKeyRef.current;
      const lockedKey = selectedKeyRef.current;

      for (const [key, rec] of countyRecords.entries()) {
        const isSelected = key === lockedKey;
        const isHovered = key === hoveredKeyRef.current;
        const isHighlighted = isSelected || isHovered;

        computeCountyColors(rec, isHovered, isSelected);

        rec.currentDepth += (rec.targetDepth - rec.currentDepth) * liftAlpha;
        const desiredLift = isHighlighted ? 0.05 : 0;
        rec.currentLift += (desiredLift - rec.currentLift) * liftAlpha;

        rec.mesh.scale.y = rec.currentDepth;
        rec.mesh.position.y = BASE_RELIEF_Y + rec.currentLift;

        rec.mat.color.lerp(rec.targetColor, colorAlpha);
        rec.mat.emissive.lerp(rec.targetEmissive, colorAlpha);
        const targetEmissiveInt = isHighlighted ? 0.22 : 0.06;
        rec.mat.emissiveIntensity +=
          (targetEmissiveInt - rec.mat.emissiveIntensity) * colorAlpha;
        rec.mat.roughness +=
          (rec.targetRoughness - rec.mat.roughness) * colorAlpha;
        rec.mat.metalness +=
          (rec.targetMetalness - rec.mat.metalness) * colorAlpha;
        rec.edgesMat.color.lerp(rec.targetEdgeColor, colorAlpha);
        const targetEdgeOpacity = isHighlighted
          ? 0.85
          : rec.count > 0
            ? 0.6
            : 0.42;
        rec.edgesMat.opacity +=
          (targetEdgeOpacity - rec.edgesMat.opacity) * colorAlpha;

        const pin = pinRecords.get(key);
        if (pin) {
          pin.group.position.y =
            BASE_RELIEF_Y + rec.currentDepth + rec.currentLift;
          const wantedMat = isHighlighted ? pinHighlightMat : pinBronzeMat;
          if (pin.parts[0].material !== wantedMat) {
            for (const part of pin.parts) part.material = wantedMat;
          }
        }
      }

      for (const arc of arcRecords) {
        const fromRec = countyRecords.get(arc.fromKey);
        const toRec = countyRecords.get(arc.toKey);
        if (fromRec && toRec) {
          const dyA =
            fromRec.currentDepth - fromRec.targetDepth + fromRec.currentLift;
          const dyB =
            toRec.currentDepth - toRec.targetDepth + toRec.currentLift;

          if (
            Number.isNaN(arc.lastDyA) ||
            Math.abs(dyA - arc.lastDyA) > 1e-4 ||
            Math.abs(dyB - arc.lastDyB) > 1e-4
          ) {
            const posAttr = arc.geo.attributes.position;
            const arr = posAttr.array;
            const baseY = arc.baseY;
            const uParam = arc.uParam;
            const count = posAttr.count;
            for (let v = 0; v < count; v++) {
              const u = uParam[v];
              arr[v * 3 + 1] = baseY[v] + dyA * (1 - u) + dyB * u;
            }
            posAttr.needsUpdate = true;
            arc.lastDyA = dyA;
            arc.lastDyB = dyB;
          }
        }

        const isRelated =
          activeFocusKey &&
          (arc.fromKey === activeFocusKey || arc.toKey === activeFocusKey);
        const targetOpacity = !activeFocusKey
          ? 0.76
          : isRelated
            ? 0.96
            : 0.34;
        arc.mat.opacity += (targetOpacity - arc.mat.opacity) * colorAlpha;
      }

      renderer.render(scene, camera);
    };

    const startLoop = () => {
      if (rafId || !isVisible || !isPageVisible) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(animate);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(observeEl);

    const handleVisibility = () => {
      isPageVisible = !document.hidden;
      if (isPageVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    startLoop();

    return () => {
      stopLoop();
      sceneSyncRef.current = null;
      resetViewRef.current = null;

      document.removeEventListener("visibilitychange", handleVisibility);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();

      canvasEl.removeEventListener("pointerdown", handlePointerDown);
      canvasEl.removeEventListener("pointermove", handlePointerMove);
      canvasEl.removeEventListener("pointerup", handlePointerUp);
      canvasEl.removeEventListener("pointercancel", handlePointerCancel);
      canvasEl.removeEventListener("pointerleave", handlePointerLeave);
      canvasEl.removeEventListener("dblclick", handleDoubleClick);

      disposeGroupChildren(pinsGroup, sharedGeos, sharedMats);
      disposeGroupChildren(arcsGroup, sharedGeos, sharedMats);

      for (const rec of countyRecords.values()) {
        rec.mesh.geometry.dispose();
        rec.mat.dispose();
        for (const child of rec.mesh.children) {
          child.geometry?.dispose();
          child.material?.dispose();
        }
      }

      pinWasherGeo.dispose();
      pinStemUnitGeo.dispose();
      pinCollarGeo.dispose();
      pinHeadGeo.dispose();
      pinBronzeMat.dispose();
      pinHighlightMat.dispose();

      walnutGeo.dispose();
      walnutMat.dispose();
      skirtGeo.dispose();
      skirtMat.dispose();
      floorAoGeo.dispose();
      floorAoMat.dispose();
      trimFBGeo.dispose();
      trimLRGeo.dispose();
      plaqueGeo.dispose();
      plaqueFaceGeo.dispose();
      plaqueFaceMat.dispose();
      bronzeMat.dispose();

      walnutTextures.map.dispose();
      walnutTextures.bumpMap.dispose();
      walnutTextures.roughnessMap.dispose();
      travertineTextures.map.dispose();
      travertineTextures.bumpMap.dispose();
      travertineTextures.roughnessMap.dispose();
      plaqueTex.dispose();
      floorAoTex.dispose();

      scene.environment = null;
      envRT.dispose();
      renderer.dispose();

      if (canvasEl.parentNode === mountEl) {
        mountEl.removeChild(canvasEl);
      }
    };
  }, [hasWebGL, webglFailed, counties]);

  // Date pentru overlay-ul ancorat jos (județ selectat/hover-uit sau sumar național)
  const activeKey = hoveredKey ?? selectedKey;
  const activeMeta = activeKey ? countyByKey.get(activeKey) : null;
  const activeEntry = activeKey ? stats.byCounty.get(activeKey) : null;
  const activeCount = activeEntry?.items.length ?? 0;
  const activeCo2 = activeEntry?.co2Kg ?? 0;
  const sampleTitles = activeEntry
    ? activeEntry.items.slice(0, 2).map((p) => p.titlu).filter(Boolean)
    : [];
  const topCounties = stats.activeSorted.slice(0, 4);

  /* ==========================================================================
     Fallback curat fără WebGL — listă compactă cu contoare tabular-nums
     ========================================================================== */
  if (!hasWebGL || webglFailed) {
    return (
      <div className={styles.fallbackCard} role="region" aria-label="Rețeaua națională Târg Local">
        <div className={styles.fallbackHeader}>
          <div className={styles.fallbackTitleWrap}>
            <span className={styles.eyebrow}>
              <IconMap size={13} />
              <span>Rețea circulară națională</span>
            </span>
            <h2 className={styles.fallbackTitle}>România în cifre locale</h2>
          </div>
          <div className={styles.fallbackSummary}>
            <span className={styles.metricPill}>
              {stats.activeCountiesCount}{" "}
              {stats.activeCountiesCount === 1 ? "județ activ" : "județe active"}
            </span>
            <span className={styles.metricPill}>
              {stats.totalListings}{" "}
              {stats.totalListings === 1 ? "anunț" : "anunțuri"}
            </span>
            <span className={styles.ecoPill}>
              <IconLeaf size={13} />
              <span>−{stats.totalCo2} kg CO₂</span>
            </span>
          </div>
        </div>

        {stats.activeSorted.length > 0 ? (
          <ul className={styles.fallbackList}>
            {stats.activeSorted.map((c) => (
              <li key={c.key} className={styles.fallbackItem}>
                <span className={styles.countyCodeChip}>{c.cod}</span>
                <span className={styles.fallbackCountyName}>{c.nume}</span>
                <span className={styles.fallbackCountyCount}>
                  {c.count} {c.count === 1 ? "anunț" : "anunțuri"}
                </span>
                <span className={styles.fallbackCountyCo2}>
                  −{c.co2Kg} kg CO₂
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.fallbackEmpty}>
            Nu există încă anunțuri active pe hartă.
          </p>
        )}

        {onExploreProduse && (
          <div className={styles.fallbackFooter}>
            <button
              type="button"
              className={`btn ${styles.exploreBtn}`}
              onClick={() => onExploreProduse(null)}
            >
              <span>Explorează târgul</span>
              <IconArrowRight size={15} />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={styles.wrapper}
      role="region"
      aria-label="Relieful sculptural 3D al României — distribuția anunțurilor Târg Local"
    >
      <div className={styles.stageWrap}>
        <div className={styles.topMeta}>
          <span className={styles.eyebrowPill}>
            <IconMap size={13} />
            <span>Relief național 3D</span>
          </span>
          <div className={styles.topRightControls}>
            <span className={styles.hintPill}>
              Trage pentru rotire · Apasă pe un județ
            </span>
            <button
              type="button"
              className={styles.resetBtn}
              onClick={handleResetView}
              title="Resetează unghiul machetei"
            >
              Resetează unghiul
            </button>
          </div>
        </div>

        <div ref={stageRef} className={styles.stage} />

        {/* Overlay ancorat jos (desktop absolut, mobil static sub scenă) */}
        <div className={styles.overlayDock}>
          <AnimatePresence mode="wait" initial={false}>
            {activeMeta ? (
              <motion.div
                key={`county-${activeMeta.key}`}
                className={styles.overlayCard}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE_EXPO }}
              >
                <div className={styles.overlayMain}>
                  <div className={styles.overlayHeaderRow}>
                    <span className={styles.countyCodeChip}>
                      {activeMeta.cod}
                    </span>
                    <strong className={styles.overlayTitle}>
                      {activeMeta.nume}
                    </strong>
                    <span className={styles.metricPill}>
                      <IconMapPin size={12} />
                      <span>
                        {activeCount === 0
                          ? "Niciun anunț momentan"
                          : `${activeCount} ${
                              activeCount === 1 ? "anunț" : "anunțuri"
                            }`}
                      </span>
                    </span>
                    {activeCount > 0 && (
                      <span className={styles.ecoPill}>
                        <IconLeaf size={12} />
                        <span>−{activeCo2} kg CO₂</span>
                      </span>
                    )}
                  </div>

                  {sampleTitles.length > 0 ? (
                    <div className={styles.sampleRow}>
                      {sampleTitles.map((title, idx) => (
                        <span key={`${activeMeta.key}-t-${idx}`} className={styles.sampleChip}>
                          {title}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className={styles.emptyCountyNote}>
                      Fii primul care publică un obiect reutilizabil în{" "}
                      {activeMeta.nume}.
                    </p>
                  )}
                </div>

                <div className={styles.overlayActions}>
                  {onExploreProduse && (
                    <motion.button
                      type="button"
                      className={`btn ${styles.exploreBtn}`}
                      onClick={() =>
                        onExploreProduse(activeCount > 0 ? activeMeta.key : null)
                      }
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                    >
                      <span>
                        {activeCount > 0
                          ? `Vezi în ${activeMeta.nume}`
                          : "Explorează târgul"}
                      </span>
                      <IconArrowRight size={14} />
                    </motion.button>
                  )}
                  {selectedKey && (
                    <button
                      type="button"
                      className={styles.closeBtn}
                      onClick={() => setSelectedKey(null)}
                      aria-label="Deselectează județul"
                      title="Deselectează județul"
                    >
                      <IconClose size={14} />
                    </button>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="summary-national"
                className={styles.overlayCard}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE_EXPO }}
              >
                <div className={styles.overlayMain}>
                  <div className={styles.overlayHeaderRow}>
                    <strong className={styles.overlayTitle}>
                      România circulară
                    </strong>
                    <span className={styles.summaryStats}>
                      <span className={styles.num}>
                        {stats.activeCountiesCount}
                      </span>{" "}
                      {stats.activeCountiesCount === 1
                        ? "județ activ"
                        : "județe active"}{" "}
                      · <span className={styles.num}>{stats.totalListings}</span>{" "}
                      {stats.totalListings === 1 ? "anunț" : "anunțuri"} ·{" "}
                      <span className={styles.ecoInline}>
                        <IconLeaf size={12} />
                        <span className={styles.num}>
                          −{stats.totalCo2} kg CO₂
                        </span>
                      </span>
                    </span>
                  </div>

                  {topCounties.length > 0 && (
                    <div className={styles.quickHubs}>
                      {topCounties.map((hub) => (
                        <button
                          key={hub.key}
                          type="button"
                          className={styles.hubChip}
                          onClick={() => setSelectedKey(hub.key)}
                        >
                          <span className={styles.hubDot} aria-hidden="true" />
                          <span>{hub.nume}</span>
                          <span className={styles.hubCount}>{hub.count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {onExploreProduse && (
                  <div className={styles.overlayActions}>
                    <motion.button
                      type="button"
                      className={`btn ${styles.exploreBtn}`}
                      onClick={() => onExploreProduse(null)}
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                    >
                      <span>Explorează târgul</span>
                      <IconArrowRight size={14} />
                    </motion.button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
