import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EASE_EXPO } from "../constants.js";
import { createProductMesh3D, disposeObject3D } from "../three/productModels.js";
import { IconArrowRight, IconLeaf, IconPackage } from "../components/Icons.jsx";
import styles from "./StartPage.module.css";

const BUILD_DURATION_SEC = 6.5;
const DOOR_READY_SEC = 5.85;
const ENTER_DURATION_MS = 920;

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

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function phaseProgress(elapsed, start, end) {
  return clamp01((elapsed - start) / Math.max(end - start, 0.001));
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function easeOutSoftBack(x) {
  const c1 = 0.72;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function drawTrackedText(ctx, text, centerX, y, trackingPx) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) +
    Math.max(0, chars.length - 1) * trackingPx;
  let x = centerX - totalWidth / 2;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, y);
    x += widths[i] + trackingPx;
  }
}

function createRadialTexture(innerColor, midColor, outerColor) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.55, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Travertin șlefuit mat (512×256) cu rosturi ashlar fine, micro-pori minerali și roughnessMap PBR
function createTravertineTextures() {
  const w = 512;
  const h = 256;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  if (mctx && bctx && rctx) {
    mctx.fillStyle = "#cfc7b9";
    mctx.fillRect(0, 0, w, h);
    bctx.fillStyle = "#5a5a5a";
    bctx.fillRect(0, 0, w, h);
    // Rosturile sunt mai rugoase (~0.94)
    rctx.fillStyle = "#f0f0f0";
    rctx.fillRect(0, 0, w, h);

    const blocks = ["#e8e2d7", "#e2dbd0", "#ebe5db", "#ded7cb"];
    const roughBlocks = ["#c4c4c4", "#cccccc", "#bebebe", "#d2d2d2"];
    const rows = 2;
    const cols = 4;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const bi = (r * 3 + c + 8) % blocks.length;
        mctx.fillStyle = blocks[bi];
        mctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);

        bctx.fillStyle = "#a8a8a8";
        bctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);

        rctx.fillStyle = roughBlocks[bi];
        rctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
      }
    }

    // Vene minerale orizontale subtile de travertin roman (ușor mai șlefuite în roughnessMap)
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * h;
      const drawVein = (ctx) => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.35,
          y + Math.sin(i * 0.6) * 2.5,
          w * 0.7,
          y - Math.cos(i * 0.5) * 2.5,
          w,
          y
        );
        ctx.stroke();
      };
      mctx.strokeStyle =
        i % 3 === 0 ? "rgba(176, 165, 148, 0.24)" : "rgba(255, 252, 246, 0.22)";
      mctx.lineWidth = i % 5 === 0 ? 2 : 1;
      drawVein(mctx);

      rctx.strokeStyle =
        i % 3 === 0 ? "rgba(155, 155, 155, 0.35)" : "rgba(220, 220, 220, 0.28)";
      rctx.lineWidth = i % 5 === 0 ? 2 : 1;
      drawVein(rctx);
    }

    // Micro-pori fini naturali de piatră poroasă
    for (let p = 0; p < 1200; p++) {
      const px = (p * 139) % w;
      const py = (p * 67) % h;
      const pw = 2 + ((p * 11) % 7);
      mctx.fillStyle =
        p % 4 === 0 ? "rgba(148, 138, 124, 0.22)" : "rgba(255, 255, 255, 0.12)";
      mctx.fillRect(px, py, pw, 1);

      bctx.fillStyle = p % 3 === 0 ? "#727272" : "#969696";
      bctx.fillRect(px, py, pw, 1);

      rctx.fillStyle = p % 3 === 0 ? "#e6e6e6" : "#b8b8b8";
      rctx.fillRect(px, py, pw, 1);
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

// Tencuială venețiană mată din var natural (512×512) cu variații fine de luciu pe urmele de glet
function createVenetianPlasterTextures() {
  const size = 512;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  if (mctx && bctx && rctx) {
    mctx.fillStyle = "#ece6dc";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = "#dadada";
    rctx.fillRect(0, 0, size, size);

    // Nori subtili de glet manual (trowel clouds) cu zone discret sclivisite în roughnessMap
    for (let i = 0; i < 48; i++) {
      const cx = (i * 113 + 37) % size;
      const cy = (i * 197 + 53) % size;
      const r = 46 + ((i * 29) % 74);
      const grad = mctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      grad.addColorStop(
        0,
        i % 2 === 0 ? "rgba(246, 242, 235, 0.28)" : "rgba(216, 207, 194, 0.22)"
      );
      grad.addColorStop(1, "rgba(236, 230, 220, 0)");
      mctx.fillStyle = grad;
      mctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      const bgrad = bctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      bgrad.addColorStop(
        0,
        i % 2 === 0 ? "rgba(154, 154, 154, 0.28)" : "rgba(104, 104, 104, 0.24)"
      );
      bgrad.addColorStop(1, "rgba(128, 128, 128, 0)");
      bctx.fillStyle = bgrad;
      bctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      const rgrad = rctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      rgrad.addColorStop(
        0,
        i % 2 === 0 ? "rgba(176, 176, 176, 0.38)" : "rgba(232, 232, 232, 0.3)"
      );
      rgrad.addColorStop(1, "rgba(218, 218, 218, 0)");
      rctx.fillStyle = rgrad;
      rctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Granulație fină de var mineral
    for (let n = 0; n < 2400; n++) {
      const nx = (n * 97 + ((n * 13) % 31)) % size;
      const ny = (n * 151 + ((n * 7) % 23)) % size;
      const v = 114 + ((n * 19) % 28);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(nx, ny, 1.5, 1.5);

      const rv = 198 + ((n * 17) % 38);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(nx, ny, 1.5, 1.5);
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

// Nuc european afumat cu fibră dreaptă fină (512×256) + roughnessMap satinat cu pori deschiși
function createSmokedWalnutTextures() {
  const w = 512;
  const h = 256;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  if (mctx && bctx && rctx) {
    mctx.fillStyle = "#4d3524";
    mctx.fillRect(0, 0, w, h);
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "#888888";
    rctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 110; i++) {
      const y = (i / 110) * h;
      const wave = 1.6 + Math.sin(i * 0.25) * 1.4;
      const drawGrain = (ctx) => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.34,
          y + Math.sin(i * 0.31) * wave,
          w * 0.68,
          y - Math.cos(i * 0.27) * wave,
          w,
          y
        );
        ctx.stroke();
      };

      mctx.strokeStyle =
        i % 7 === 0
          ? "rgba(116, 86, 62, 0.2)"
          : i % 3 === 0
            ? "rgba(26, 15, 8, 0.36)"
            : "rgba(44, 26, 15, 0.26)";
      mctx.lineWidth = i % 6 === 0 ? 1.8 : 0.95;
      drawGrain(mctx);

      bctx.strokeStyle = i % 2 === 0 ? "#989898" : "#686868";
      bctx.lineWidth = 1.1;
      drawGrain(bctx);

      rctx.strokeStyle = i % 3 === 0 ? "#a4a4a4" : "#767676";
      rctx.lineWidth = 1.2;
      drawGrain(rctx);
    }

    for (let p = 0; p < 700; p++) {
      const px = (p * 131) % w;
      const py = (p * 59) % h;
      const pw = 6 + ((p * 17) % 12);
      mctx.fillStyle = "rgba(18, 10, 5, 0.3)";
      mctx.fillRect(px, py, pw, 0.9);
      bctx.fillStyle = "#545454";
      bctx.fillRect(px, py, pw, 0.9);
      rctx.fillStyle = "#cfcfcf";
      rctx.fillRect(px, py, pw, 0.9);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  return { map, bump, roughness };
}

// Tablă fălțuită arhitecturală din zinc antracit (512×256) + patină în roughnessMap
function createStandingSeamZincTextures() {
  const w = 512;
  const h = 256;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  if (mctx && bctx && rctx) {
    mctx.fillStyle = "#302e2c";
    mctx.fillRect(0, 0, w, h);
    bctx.fillStyle = "#767676";
    bctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "#929292";
    rctx.fillRect(0, 0, w, h);

    const panels = 8;
    const pw = w / panels;
    const tones = ["#32302e", "#2d2b29", "#353330", "#2f2d2b"];
    const rTones = ["#8a8a8a", "#989898", "#828282", "#929292"];

    for (let i = 0; i < panels; i++) {
      const x = i * pw;
      const grad = mctx.createLinearGradient(x, 0, x + pw, 0);
      grad.addColorStop(0, "#262422");
      grad.addColorStop(0.12, tones[i % tones.length]);
      grad.addColorStop(0.88, tones[(i + 1) % tones.length]);
      grad.addColorStop(1, "#242220");
      mctx.fillStyle = grad;
      mctx.fillRect(x, 0, pw, h);

      rctx.fillStyle = rTones[i % rTones.length];
      rctx.fillRect(x, 0, pw, h);

      // Falț vertical în relief
      mctx.fillStyle = "#45423e";
      mctx.fillRect(x, 0, 3, h);
      mctx.fillStyle = "#1d1b1a";
      mctx.fillRect(x + 3, 0, 2, h);

      bctx.fillStyle = "#dcdcdc";
      bctx.fillRect(x, 0, 4, h);
      bctx.fillStyle = "#3a3a3a";
      bctx.fillRect(x + 4, 0, 2, h);

      rctx.fillStyle = "#6e6e6e";
      rctx.fillRect(x, 0, 4, h);
    }

    // Periere subtilă longitudinală specifică zincului patinat
    for (let s = 0; s < 260; s++) {
      const sx = (s * 89) % w;
      mctx.fillStyle =
        s % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.04)";
      mctx.fillRect(sx, 0, 1, h);

      rctx.fillStyle =
        s % 2 === 0 ? "rgba(118,118,118,0.28)" : "rgba(168,168,168,0.24)";
      rctx.fillRect(sx, 0, 1.5, h);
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

// Micro-textură procedurală de metal periat fin (256×256) pentru oțel espresso și bronz șampanie
function createBrushedMetalTextures() {
  const size = 256;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  if (bctx && rctx) {
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = "#b8b8b8";
    rctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const v = 118 + ((y * 37 + (y % 5) * 11) % 24);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(0, y, size, 1);

      const rv = 166 + ((y * 29 + (y % 7) * 9) % 46);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, size, 1);
    }

    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % size;
      const y = (i * 41) % size;
      const len = 24 + ((i * 19) % 68);
      bctx.fillStyle =
        i % 2 === 0 ? "rgba(160,160,160,0.3)" : "rgba(92,92,92,0.3)";
      bctx.fillRect(x, y, len, 1);

      rctx.fillStyle =
        i % 2 === 0 ? "rgba(150,150,150,0.35)" : "rgba(218,218,218,0.3)";
      rctx.fillRect(x, y, len, 1);
    }
  }

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(3, 3);
  return { bump, roughness };
}

// Dale mari de calcar/piatră arhitecturală mată (512×512) + alphaMap radial moale pentru esplanadă
function createEsplanadeTextures() {
  const size = 512;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  if (mctx && bctx && rctx) {
    mctx.fillStyle = "#c8c2b7";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#525252";
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = "#f2f2f2";
    rctx.fillRect(0, 0, size, size);

    const rows = 4;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    const tones = ["#ded9cf", "#d8d3c8", "#e2ddd3", "#d4cfc4", "#dcd7cd"];
    const rTones = ["#d2d2d2", "#dadada", "#cccccc", "#dcdcdc", "#d4d4d4"];

    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const ti = (r * 5 + c + 10) % tones.length;
        mctx.fillStyle = tones[ti];
        mctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);

        bctx.fillStyle = "#a2a2a2";
        bctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);

        rctx.fillStyle = rTones[ti];
        rctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      }
    }

    // Granulație fină minerală de calcar arhitectural
    for (let p = 0; p < 2200; p++) {
      const px = (p * 137 + ((p * 7) % 19)) % size;
      const py = (p * 89 + ((p * 11) % 23)) % size;
      mctx.fillStyle =
        p % 3 === 0 ? "rgba(128, 120, 110, 0.14)" : "rgba(255, 253, 248, 0.12)";
      mctx.fillRect(px, py, 2, 2);

      const bv = 136 + ((p * 17) % 34);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(px, py, 2, 2);
    }
  }

  const alphaCanvas = document.createElement("canvas");
  alphaCanvas.width = 256;
  alphaCanvas.height = 256;
  const actx = alphaCanvas.getContext("2d");
  if (actx) {
    actx.fillStyle = "#000000";
    actx.fillRect(0, 0, 256, 256);
    const agrad = actx.createRadialGradient(128, 128, 10, 128, 128, 126);
    agrad.addColorStop(0.0, "#ffffff");
    agrad.addColorStop(0.36, "#ffffff");
    agrad.addColorStop(0.58, "#b0b0b0");
    agrad.addColorStop(0.78, "#3c3c3c");
    agrad.addColorStop(0.95, "#000000");
    agrad.addColorStop(1.0, "#000000");
    actx.fillStyle = agrad;
    actx.fillRect(0, 0, 256, 256);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 6);

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(6, 6);

  const alpha = new THREE.CanvasTexture(alphaCanvas);
  alpha.colorSpace = THREE.NoColorSpace;
  alpha.channel = 1;
  alpha.needsUpdate = true;

  return { map, bump, roughness, alpha };
}

// Strat de pietriș bazaltic mineral (256×256) pentru jardiniere
function createBasaltGravelTextures() {
  const size = 256;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  if (mctx && bctx) {
    mctx.fillStyle = "#2b2927";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#484848";
    bctx.fillRect(0, 0, size, size);

    const tones = ["#3c3936", "#4b4743", "#2f2d2a", "#58544f", "#363330"];
    for (let i = 0; i < 480; i++) {
      const cx = (i * 83 + ((i * 17) % 29)) % size;
      const cy = (i * 131 + ((i * 13) % 31)) % size;
      const rx = 3 + ((i * 7) % 6);
      const ry = 2.5 + ((i * 11) % 5);
      const angle = ((i * 23) % 314) / 100;

      mctx.save();
      mctx.translate(cx, cy);
      mctx.rotate(angle);
      mctx.fillStyle = tones[i % tones.length];
      mctx.beginPath();
      mctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      mctx.fill();
      mctx.restore();

      const bv = 128 + ((i * 29) % 108);
      bctx.save();
      bctx.translate(cx, cy);
      bctx.rotate(angle);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.beginPath();
      bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  return { map, bump };
}

// Con de wall-wash arhitectural cald (CanvasTexture radial-vertical cu gradient moale)
function createWallWashTexture() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    // Gradient parabolic orientat de jos în sus (bază luminoasă la y = h, estompare lină spre y = 0)
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.96,
      4,
      w * 0.5,
      h * 0.48,
      h * 0.56
    );
    grad.addColorStop(0.0, "rgba(255, 232, 192, 0.92)");
    grad.addColorStop(0.24, "rgba(255, 224, 174, 0.52)");
    grad.addColorStop(0.58, "rgba(255, 214, 156, 0.18)");
    grad.addColorStop(1.0, "rgba(255, 210, 148, 0)");

    ctx.save();
    ctx.scale(0.68, 1.0);
    ctx.translate(w * 0.235, 0);
    ctx.fillStyle = grad;
    ctx.fillRect(-w * 0.35, 0, w * 1.7, h);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Geometrie custom de frunză lanceolată de măslin (4 triunghiuri ușor îndoite pe nervură)
function createOliveLeafGeometry() {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    0.0, 0.0, 0.0, // 0: pețiol
    -0.0115, 0.0046, 0.032, // 1: margine stângă
    0.0, 0.0014, 0.036, // 2: nervură centrală
    0.0115, 0.0046, 0.032, // 3: margine dreaptă
    0.0, -0.0038, 0.074, // 4: vârf lanceolat
  ]);
  const indices = [
    0, 1, 2,
    0, 2, 3,
    1, 4, 2,
    2, 4, 3,
  ];
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Firmă arhitecturală din aluminiu espresso periat cu incrustație bronz-șampanie (zero glow, zero buline roșii!)
function createGallerySignboardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
    bgGrad.addColorStop(0, "#211d1a");
    bgGrad.addColorStop(0.5, "#191614");
    bgGrad.addColorStop(1, "#141210");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 256);

    // Periere fină orizontală pe aluminiu anodizat
    for (let y = 0; y < 256; y += 2) {
      ctx.fillStyle =
        y % 4 === 0 ? "rgba(255, 250, 240, 0.018)" : "rgba(0, 0, 0, 0.03)";
      ctx.fillRect(0, y, 1024, 1);
    }

    // Chenar subțire minimalist în bronz-șampanie mat
    ctx.strokeStyle = "#b5915a";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(20, 20, 984, 216);

    ctx.strokeStyle = "rgba(181, 145, 90, 0.34)";
    ctx.lineWidth = 1;
    ctx.strokeRect(30, 30, 964, 196);

    // Tipografie sans-serif arhitecturală cu spațiere aerisită (ZERO shadowBlur!)
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f2ede4";
    ctx.textBaseline = "middle";
    ctx.font =
      '500 72px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
    drawTrackedText(ctx, "TÂRG LOCAL", 512, 108, 16);

    // Linie fină separatoare
    ctx.strokeStyle = "rgba(181, 145, 90, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(312, 154);
    ctx.lineTo(712, 154);
    ctx.stroke();

    ctx.fillStyle = "#b8955e";
    ctx.font =
      '600 18px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';
    drawTrackedText(ctx, "ATELIER CIRCULAR • ROMÂNIA", 512, 188, 6.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function addPart(
  parent,
  geo,
  mat,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  cast = true,
  receive = true
) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function addCurvedBranch(parent, points, radius, mat, tubularSegments = 10) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 7, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export default function StartPage() {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();

  const [webglReady] = useState(() => detectWebGLSupport());
  const [isEntering, setIsEntering] = useState(false);

  const mountRef = useRef(null);
  const enterRef = useRef({ active: false, startTime: 0 });
  const buildClockRef = useRef(0);
  const navTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  const triggerEnterShop = useCallback(() => {
    if (enterRef.current.active) return;
    if (prefersReduced || !webglReady) {
      navigate("/produse");
      return;
    }
    setIsEntering(true);
    enterRef.current = { active: true, startTime: performance.now() };
    navTimerRef.current = setTimeout(() => {
      navigate("/produse");
    }, ENTER_DURATION_MS);
  }, [navigate, prefersReduced, webglReady]);

  useEffect(() => {
    if (!webglReady) return;
    const container = mountRef.current;
    if (!container) return;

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

    // Mediu PBR realist pentru reflexii curate pe bronz, oțel anodizat și sticlă
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.56;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    camera.position.set(1.05, 1.72, 8.45);

    // Iluminare fotografică arhitecturală de studio (umbre sculptate prin lamelele copertinei)
    const hemiLight = new THREE.HemisphereLight(0xfaf7f2, 0x625a52, 0.68);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.28);
    keyLight.position.set(5.6, 8.8, 7.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -4.6;
    keyLight.shadow.camera.right = 4.6;
    keyLight.shadow.camera.top = 4.6;
    keyLight.shadow.camera.bottom = -3.4;
    keyLight.shadow.radius = 2.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd9e3ee, 0.36);
    fillLight.position.set(-6.4, 4.8, 5.0);
    scene.add(fillLight);

    // Lumină subtilă de galerie în interiorul pavilionului (se intensifică la hover/intrare)
    const interiorLight = new THREE.PointLight(0xffe6c2, 0, 10.5, 1.45);
    interiorLight.position.set(0, 2.35, 0.05);
    scene.add(interiorLight);

    // Wash arhitectural cald discret de la aplicele cilindrice de intrare
    const sconceWashLight = new THREE.PointLight(0xffdfb3, 0, 6.8, 1.6);
    sconceWashLight.position.set(0, 2.05, 2.25);
    scene.add(sconceWashLight);

    // Rădăcina pavilionului centrat pe tot ecranul
    const shopRoot = new THREE.Group();
    shopRoot.position.set(0, -1.72, 0);
    scene.add(shopRoot);

    // Texturi PBR procedurale arhitecturale
    const contactShadowTex = createRadialTexture(
      "rgba(18, 16, 14, 0.42)",
      "rgba(18, 16, 14, 0.14)",
      "rgba(18, 16, 14, 0)"
    );
    const travertineTex = createTravertineTextures();
    const plasterTex = createVenetianPlasterTextures();
    const walnutTex = createSmokedWalnutTextures();
    const zincTex = createStandingSeamZincTextures();
    const brushedMetalTex = createBrushedMetalTextures();
    const esplanadeTex = createEsplanadeTextures();
    const gravelTex = createBasaltGravelTextures();
    const wallWashTex = createWallWashTexture();
    const signTex = createGallerySignboardTexture();

    // Materiale PBR arhitecturale (roughnessMap reale, ZERO transmission > 0 pentru 60fps strict!)
    const travertineMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: travertineTex.map,
      bumpMap: travertineTex.bump,
      bumpScale: 0.016,
      roughnessMap: travertineTex.roughness,
      roughness: 1.0,
      metalness: 0.03,
    });
    const travertinePedestalMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe7,
      map: travertineTex.map,
      bumpMap: travertineTex.bump,
      bumpScale: 0.012,
      roughnessMap: travertineTex.roughness,
      roughness: 0.94,
      metalness: 0.03,
    });
    const plasterWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plasterTex.map,
      bumpMap: plasterTex.bump,
      bumpScale: 0.01,
      roughnessMap: plasterTex.roughness,
      roughness: 1.0,
      metalness: 0.02,
    });
    const interiorPlasterMat = new THREE.MeshStandardMaterial({
      color: 0xf1ebe1,
      map: plasterTex.map,
      bumpMap: plasterTex.bump,
      bumpScale: 0.008,
      roughnessMap: plasterTex.roughness,
      roughness: 0.98,
      metalness: 0.02,
      emissive: 0xffe4be,
      emissiveIntensity: 0.06,
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: walnutTex.map,
      bumpMap: walnutTex.bump,
      bumpScale: 0.014,
      roughnessMap: walnutTex.roughness,
      roughness: 0.96,
      metalness: 0.04,
    });
    const walnutSoffitMat = new THREE.MeshStandardMaterial({
      color: 0xd8c8b6,
      map: walnutTex.map,
      bumpMap: walnutTex.bump,
      bumpScale: 0.012,
      roughnessMap: walnutTex.roughness,
      roughness: 1.0,
      metalness: 0.04,
    });
    const espressoSteelMat = new THREE.MeshStandardMaterial({
      color: 0x221e1b,
      bumpMap: brushedMetalTex.bump,
      bumpScale: 0.004,
      roughnessMap: brushedMetalTex.roughness,
      roughness: 0.42,
      metalness: 0.74,
    });
    const champagneBronzeMat = new THREE.MeshStandardMaterial({
      color: 0xb5915a,
      bumpMap: brushedMetalTex.bump,
      bumpScale: 0.003,
      roughnessMap: brushedMetalTex.roughness,
      roughness: 0.34,
      metalness: 0.88,
    });
    const zincRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: zincTex.map,
      bumpMap: zincTex.bump,
      bumpScale: 0.022,
      roughnessMap: zincTex.roughness,
      roughness: 1.0,
      metalness: 0.44,
    });
    const zincRibMat = new THREE.MeshStandardMaterial({
      color: 0x353330,
      bumpMap: brushedMetalTex.bump,
      bumpScale: 0.003,
      roughnessMap: brushedMetalTex.roughness,
      roughness: 0.56,
      metalness: 0.54,
    });
    const basaltPlanterMat = new THREE.MeshStandardMaterial({
      color: 0x3a3734,
      bumpMap: travertineTex.bump,
      bumpScale: 0.012,
      roughnessMap: travertineTex.roughness,
      roughness: 1.0,
      metalness: 0.06,
    });
    const gravelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gravelTex.map,
      bumpMap: gravelTex.bump,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.04,
    });
    const stemWoodMat = new THREE.MeshStandardMaterial({
      color: 0x625648,
      bumpMap: walnutTex.bump,
      bumpScale: 0.018,
      roughness: 0.88,
      metalness: 0.02,
    });
    const oliveLeafInstancedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const studioGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f6f7,
      transmission: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      roughness: 0.08,
      metalness: 0.06,
      ior: 1.5,
      reflectivity: 0.9,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const doorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7f2e8,
      transmission: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      roughness: 0.08,
      metalness: 0.06,
      ior: 1.5,
      reflectivity: 0.9,
      envMapIntensity: 1.9,
      emissive: 0xffe2b8,
      emissiveIntensity: 0.06,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const skylightGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xf2f0eb,
      transmission: 0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      roughness: 0.22,
      metalness: 0.08,
      envMapIntensity: 1.4,
      emissive: 0xfff0d8,
      emissiveIntensity: 0.18,
    });
    const sconceDiffuserMat = new THREE.MeshStandardMaterial({
      color: 0xfff5e4,
      roughness: 0.2,
      metalness: 0.05,
      emissive: 0xffd9a0,
      emissiveIntensity: 0,
    });
    const stepLedMat = new THREE.MeshStandardMaterial({
      color: 0xffe9c8,
      roughness: 0.25,
      metalness: 0.05,
      emissive: 0xffd194,
      emissiveIntensity: 0,
    });
    const esplanadeMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0d6,
      map: esplanadeTex.map,
      bumpMap: esplanadeTex.bump,
      bumpScale: 0.012,
      roughnessMap: esplanadeTex.roughness,
      roughness: 1.0,
      metalness: 0.02,
      alphaMap: esplanadeTex.alpha,
      transparent: true,
      opacity: 0.94,
    });
    const sconceWashPlaneMat = new THREE.MeshBasicMaterial({
      map: wallWashTex,
      color: 0xffe0b2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const galleryWashPlaneMat = new THREE.MeshBasicMaterial({
      map: wallWashTex,
      color: 0xffe9c6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const productShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    // Registru de piese animate individual (cu `done` pentru 60fps curat după asamblare)
    const animatedParts = [];
    function animatePart(obj, start, end, opts = {}) {
      obj.visible = false;
      animatedParts.push({
        obj,
        start,
        end,
        targetPos: obj.position.clone(),
        targetRot: obj.rotation.clone(),
        targetScale: obj.scale.clone(),
        dropY: opts.dropY ?? 1.25,
        offsetX: opts.offsetX ?? 0,
        offsetZ: opts.offsetZ ?? 0,
        rotX: opts.rotX ?? 0,
        rotY: opts.rotY ?? 0,
        rotZ: opts.rotZ ?? 0,
        scaleMode: opts.scaleMode ?? "none",
        easeType: opts.easeType ?? "cubic",
        done: false,
      });
      return obj;
    }

    // Esplanadă arhitecturală cu dale de calcar mat și fade radial invizibil la margini
    const esplanadeGeo = new THREE.CircleGeometry(9.8, 64);
    esplanadeGeo.setAttribute("uv1", esplanadeGeo.attributes.uv.clone());
    const esplanadeMesh = new THREE.Mesh(esplanadeGeo, esplanadeMat);
    esplanadeMesh.rotation.x = -Math.PI / 2;
    esplanadeMesh.position.set(0, -0.166, 0.25);
    esplanadeMesh.receiveShadow = true;
    esplanadeMesh.castShadow = false;
    shopRoot.add(esplanadeMesh);

    // Receptor de umbre moi suplimentar la marginea esplanadei
    const shadowCatcherMat = new THREE.ShadowMaterial({ opacity: 0.16 });
    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 12),
      shadowCatcherMat
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.set(0, -0.1645, 0.25);
    shadowCatcher.receiveShadow = true;
    shopRoot.add(shadowCatcher);

    // =========================================================================
    // ETAPA 1 (0.00 → 1.22s): Soclu travertin șlefuit cu rost de umbră & trepte reale
    // =========================================================================
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    animatePart(
      addPart(
        shopRoot,
        new THREE.PlaneGeometry(8.6, 5.8),
        shadowMat,
        [0, -0.162, 0.05],
        [-Math.PI / 2, 0, 0],
        false,
        false
      ),
      0.0,
      0.38,
      { dropY: 0, scaleMode: "pop", easeType: "cubic" }
    );
    // Contact AO fin sub treptele frontale
    animatePart(
      addPart(
        shopRoot,
        new THREE.PlaneGeometry(3.58, 1.18),
        shadowMat,
        [0, -0.1625, 2.74],
        [-Math.PI / 2, 0, 0],
        false,
        false
      ),
      0.86,
      1.2,
      { dropY: 0, scaleMode: "pop", easeType: "cubic" }
    );

    // Bază retrasă din oțel espresso pentru efect arhitectural de soclu flotant
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(6.92, 0.14, 4.18),
        espressoSteelMat,
        [0, -0.09, -0.04]
      ),
      0.04,
      0.4,
      { dropY: 1.05, easeType: "cubic" }
    );

    // 6 dale masive din travertin șlefuit montate secvențial cu rosturi fine
    const slabCount = 6;
    const slabW = 7.2 / slabCount;
    const deckSlabGeo = new THREE.BoxGeometry(slabW - 0.016, 0.22, 4.52);
    for (let i = 0; i < slabCount; i++) {
      const sx = -3.6 + slabW * (i + 0.5);
      const t0 = 0.24 + i * 0.085;
      animatePart(
        addPart(
          shopRoot,
          deckSlabGeo,
          travertineMat,
          [sx, 0.09, -0.04],
          [0, 0, 0],
          true,
          true
        ),
        t0,
        t0 + 0.36,
        { dropY: 1.28, easeType: "cubic" }
      );
    }

    // Profil frontal discret din bronz-șampanie pe marginea soclului
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(7.18, 0.022, 0.026),
        champagneBronzeMat,
        [0, 0.194, 2.228],
        [0, 0, 0],
        false,
        true
      ),
      0.78,
      1.04,
      { dropY: 0.45, offsetZ: 0.2, easeType: "cubic" }
    );

    // Două trepte arhitecturale reale cu contratrepte retrase din oțel espresso și bandă LED caldă
    const stepTopGroup = new THREE.Group();
    stepTopGroup.position.set(0, 0.035, 2.5);
    addPart(
      stepTopGroup,
      new THREE.BoxGeometry(2.74, 0.11, 0.56),
      travertineMat,
      [0, 0, 0]
    );
    addPart(
      stepTopGroup,
      new THREE.BoxGeometry(2.74, 0.018, 0.022),
      champagneBronzeMat,
      [0, 0.048, 0.285],
      [0, 0, 0],
      false,
      true
    );
    // Contratreaptă retrasă din oțel espresso până la sol (y = -0.165)
    addPart(
      stepTopGroup,
      new THREE.BoxGeometry(2.62, 0.145, 0.48),
      espressoSteelMat,
      [0, -0.1275, -0.025],
      [0, 0, 0],
      true,
      true
    );
    // Bandă fină LED caldă ascunsă sub buza treptei (mesh emissive subtil, 0 point lights)
    addPart(
      stepTopGroup,
      new THREE.BoxGeometry(2.58, 0.012, 0.018),
      stepLedMat,
      [0, -0.061, 0.232],
      [0, 0, 0],
      false,
      false
    );
    shopRoot.add(stepTopGroup);
    animatePart(stepTopGroup, 0.88, 1.16, {
      dropY: 0.72,
      offsetZ: 0.3,
      easeType: "cubic",
    });

    const stepLowGroup = new THREE.Group();
    stepLowGroup.position.set(0, -0.065, 2.86);
    addPart(
      stepLowGroup,
      new THREE.BoxGeometry(3.16, 0.085, 0.54),
      travertineMat,
      [0, 0, 0]
    );
    addPart(
      stepLowGroup,
      new THREE.BoxGeometry(3.16, 0.016, 0.022),
      champagneBronzeMat,
      [0, 0.036, 0.275],
      [0, 0, 0],
      false,
      true
    );
    addPart(
      stepLowGroup,
      new THREE.BoxGeometry(3.04, 0.058, 0.46),
      espressoSteelMat,
      [0, -0.0715, -0.025],
      [0, 0, 0],
      true,
      true
    );
    addPart(
      stepLowGroup,
      new THREE.BoxGeometry(2.98, 0.011, 0.016),
      stepLedMat,
      [0, -0.048, 0.222],
      [0, 0, 0],
      false,
      false
    );
    shopRoot.add(stepLowGroup);
    animatePart(stepLowGroup, 0.96, 1.24, {
      dropY: 0.68,
      offsetZ: 0.36,
      easeType: "cubic",
    });

    // =========================================================================
    // ETAPA 2 (1.08 → 2.88s): Stâlpi oțel espresso + Pereți tencuială venețiană + Lamele nuc afumat
    // =========================================================================
    const colGeo = new THREE.BoxGeometry(0.16, 2.93, 0.2);
    const colShoeGeo = new THREE.BoxGeometry(0.184, 0.045, 0.224);
    const columnSpecs = [
      { pos: [-3.18, 1.665, -1.78], t: 1.08, shoe: false },
      { pos: [3.18, 1.665, -1.78], t: 1.15, shoe: false },
      { pos: [-3.18, 1.665, 1.62], t: 1.22, shoe: true },
      { pos: [3.18, 1.665, 1.62], t: 1.29, shoe: true },
      { pos: [-0.86, 1.665, 1.62], t: 1.36, shoe: true },
      { pos: [0.86, 1.665, 1.62], t: 1.43, shoe: true },
    ];
    for (const cSpec of columnSpecs) {
      animatePart(
        addPart(shopRoot, colGeo, espressoSteelMat, cSpec.pos),
        cSpec.t,
        cSpec.t + 0.36,
        { dropY: 1.95, easeType: "cubic" }
      );
      if (cSpec.shoe) {
        animatePart(
          addPart(
            shopRoot,
            colShoeGeo,
            champagneBronzeMat,
            [cSpec.pos[0], 0.222, cSpec.pos[2]],
            [0, 0, 0],
            false,
            true
          ),
          cSpec.t + 0.14,
          cSpec.t + 0.36,
          { dropY: 0.35, easeType: "cubic" }
        );
      }
    }

    // Perete posterior de galerie din tencuială venețiană (strict între stâlpi!)
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(6.18, 2.92, 0.16),
        interiorPlasterMat,
        [0, 1.66, -1.78]
      ),
      1.5,
      1.92,
      { dropY: 1.5, easeType: "cubic" }
    );

    // Pereți laterali din tencuială venețiană caldă
    const sideWallGeo = new THREE.BoxGeometry(0.16, 2.92, 3.18);
    animatePart(
      addPart(shopRoot, sideWallGeo, plasterWallMat, [-3.18, 1.66, -0.08]),
      1.6,
      2.0,
      { dropY: 1.45, offsetX: -0.25, easeType: "cubic" }
    );
    animatePart(
      addPart(shopRoot, sideWallGeo, plasterWallMat, [3.18, 1.66, -0.08]),
      1.66,
      2.06,
      { dropY: 1.45, offsetX: 0.25, easeType: "cubic" }
    );

    // Parapeți joși din travertin șlefuit sub vitrinele înalte + glafuri
    const kneeWallGeo = new THREE.BoxGeometry(2.14, 0.56, 0.18);
    const sillStoneGeo = new THREE.BoxGeometry(2.15, 0.044, 0.28);
    for (const [idx, side] of [-1, 1].entries()) {
      const cx = side * 2.02;
      const t0 = 1.78 + idx * 0.08;
      animatePart(
        addPart(shopRoot, kneeWallGeo, travertineMat, [cx, 0.48, 1.62]),
        t0,
        t0 + 0.34,
        { dropY: 1.1, easeType: "cubic" }
      );
      animatePart(
        addPart(
          shopRoot,
          sillStoneGeo,
          travertinePedestalMat,
          [cx, 0.782, 1.62],
          [0, 0, 0],
          false,
          true
        ),
        t0 + 0.1,
        t0 + 0.38,
        { dropY: 0.8, easeType: "cubic" }
      );
    }

    // Profile orizontale subțiri sus/jos care ancorează fizic riflajele laterale din nuc
    const sideLouverRailGeo = new THREE.BoxGeometry(0.064, 0.036, 2.98);
    for (const [idx, sx] of [-3.298, 3.298].entries()) {
      const railT = 1.88 + idx * 0.04;
      animatePart(
        addPart(
          shopRoot,
          sideLouverRailGeo,
          espressoSteelMat,
          [sx, 0.218, -0.05],
          [0, 0, 0],
          false,
          true
        ),
        railT,
        railT + 0.28,
        { dropY: 0.65, offsetX: sx < 0 ? -0.14 : 0.14, easeType: "cubic" }
      );
      animatePart(
        addPart(
          shopRoot,
          sideLouverRailGeo,
          espressoSteelMat,
          [sx, 3.112, -0.05],
          [0, 0, 0],
          false,
          true
        ),
        railT + 0.05,
        railT + 0.33,
        { dropY: 0.75, offsetX: sx < 0 ? -0.14 : 0.14, easeType: "cubic" }
      );
    }

    // Lamele verticale arhitecturale din nuc afumat încadrate între profilele sus/jos
    const sideLouverGeo = new THREE.BoxGeometry(0.052, 2.86, 0.082);
    const sideLouverCount = 10;
    for (let i = 0; i < sideLouverCount; i++) {
      const lz = -1.48 + (i / (sideLouverCount - 1)) * 2.86;
      const t0 = 1.94 + i * 0.048;
      animatePart(
        addPart(
          shopRoot,
          sideLouverGeo,
          walnutMat,
          [-3.3, 1.665, lz],
          [0, 0, 0],
          true,
          true
        ),
        t0,
        t0 + 0.32,
        { dropY: 1.25, offsetX: -0.18, easeType: "cubic" }
      );
      animatePart(
        addPart(
          shopRoot,
          sideLouverGeo,
          walnutMat,
          [3.3, 1.665, lz],
          [0, 0, 0],
          true,
          true
        ),
        t0 + 0.025,
        t0 + 0.345,
        { dropY: 1.25, offsetX: 0.18, easeType: "cubic" }
      );
    }

    // Panouri acustice interioare cu lamele verticale din nuc pe fundalul galeriei
    const backLouverGeo = new THREE.BoxGeometry(0.072, 2.84, 0.052);
    for (let i = 0; i < 6; i++) {
      const offset = 1.38 + i * 0.25;
      const t0 = 2.18 + i * 0.045;
      animatePart(
        addPart(
          shopRoot,
          backLouverGeo,
          walnutMat,
          [-offset, 1.64, -1.66],
          [0, 0, 0],
          false,
          true
        ),
        t0,
        t0 + 0.3,
        { dropY: 0.95, easeType: "cubic" }
      );
      animatePart(
        addPart(
          shopRoot,
          backLouverGeo,
          walnutMat,
          [offset, 1.64, -1.66],
          [0, 0, 0],
          false,
          true
        ),
        t0 + 0.02,
        t0 + 0.32,
        { dropY: 0.95, easeType: "cubic" }
      );
    }

    // Lintou portal (retras fin pe Z față de stâlpi) + traverse vitrine + friză superioară fără Z-fighting
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(1.56, 0.12, 0.186),
        espressoSteelMat,
        [0, 2.86, 1.62]
      ),
      2.42,
      2.72,
      { dropY: 1.2, easeType: "cubic" }
    );
    const bayHeaderGeo = new THREE.BoxGeometry(2.15, 0.09, 0.176);
    for (const [idx, side] of [-1, 1].entries()) {
      animatePart(
        addPart(shopRoot, bayHeaderGeo, espressoSteelMat, [
          side * 2.02,
          2.86,
          1.62,
        ]),
        2.48 + idx * 0.05,
        2.78 + idx * 0.05,
        { dropY: 1.15, easeType: "cubic" }
      );
    }
    // Friză superioară tencuială retrasă fin pe Z/Y față de stâlpii centrali (±0.86) și centură
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(6.18, 0.214, 0.148),
        plasterWallMat,
        [0, 3.028, 1.612]
      ),
      2.56,
      2.86,
      { dropY: 1.1, easeType: "cubic" }
    );

    // =========================================================================
    // ETAPA 3 (2.64 → 3.66s): Interior flagship gallery, spoturi, nișe, obiecte 3D ancorate Box3 & vitrine
    // =========================================================================
    // Plafon interior din nuc cald + 2 șine din bronz cu 6 spoturi cilindrice orientate spre exponate
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(6.18, 0.1, 3.22),
        walnutSoffitMat,
        [0, 3.12, -0.08],
        [0, 0, 0],
        false,
        true
      ),
      2.64,
      2.96,
      { dropY: 1.0, easeType: "cubic" }
    );
    const trackGeo = new THREE.BoxGeometry(0.055, 0.024, 2.4);
    const spotStemGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.052, 8);
    const spotCanGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.105, 14);
    const spotBezelGeo = new THREE.TorusGeometry(0.034, 0.004, 6, 14);
    const spotLensGeo = new THREE.CircleGeometry(0.029, 12);
    const spotZPositions = [-0.72, 0.14, 0.94];

    for (const [idx, tx] of [-1.85, 1.85].entries()) {
      animatePart(
        addPart(
          shopRoot,
          trackGeo,
          champagneBronzeMat,
          [tx, 3.058, 0.1],
          [0, 0, 0],
          false,
          false
        ),
        2.72 + idx * 0.05,
        3.0 + idx * 0.05,
        { dropY: 0.45, easeType: "cubic" }
      );

      spotZPositions.forEach((sz, sIdx) => {
        const spot = new THREE.Group();
        spot.position.set(tx, 3.035, sz);
        addPart(
          spot,
          spotStemGeo,
          espressoSteelMat,
          [0, -0.024, 0],
          [0, 0, 0],
          false,
          false
        );
        const head = new THREE.Group();
        head.position.set(0, -0.068, 0);
        head.rotation.x = sIdx === 0 ? 0.52 : sIdx === 1 ? 0.28 : -0.34;
        head.rotation.z = tx < 0 ? -0.14 : 0.14;
        addPart(
          head,
          spotCanGeo,
          espressoSteelMat,
          [0, 0, 0],
          [Math.PI / 2, 0, 0],
          false,
          false
        );
        addPart(
          head,
          spotBezelGeo,
          champagneBronzeMat,
          [0, 0, 0.052],
          [0, 0, 0],
          false,
          false
        );
        addPart(
          head,
          spotLensGeo,
          sconceDiffuserMat,
          [0, 0, 0.053],
          [0, 0, 0],
          false,
          false
        );
        spot.add(head);
        shopRoot.add(spot);
        animatePart(
          spot,
          2.76 + idx * 0.05 + sIdx * 0.035,
          3.04 + idx * 0.05 + sIdx * 0.035,
          { dropY: 0.32, easeType: "cubic" }
        );
      });
    }

    // 2 rame / nișe minimaliste arhitecturale pe peretele interior din fundal
    const nicheFrameGeo = new THREE.BoxGeometry(0.68, 0.86, 0.026);
    const nicheMatBoardGeo = new THREE.BoxGeometry(0.61, 0.79, 0.016);
    const nicheArtGeo = new THREE.BoxGeometry(0.38, 0.52, 0.014);
    const nicheAccentLineGeo = new THREE.BoxGeometry(0.38, 0.012, 0.016);
    for (const [idx, nx] of [-0.54, 0.54].entries()) {
      const niche = new THREE.Group();
      niche.position.set(nx, 2.02, -1.688);
      addPart(
        niche,
        nicheFrameGeo,
        espressoSteelMat,
        [0, 0, 0],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        niche,
        nicheMatBoardGeo,
        plasterWallMat,
        [0, 0, 0.009],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        niche,
        nicheArtGeo,
        idx === 0 ? travertinePedestalMat : walnutSoffitMat,
        [0, 0.02, 0.016],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        niche,
        nicheAccentLineGeo,
        champagneBronzeMat,
        [0, -0.26, 0.017],
        [0, 0, 0],
        false,
        false
      );
      shopRoot.add(niche);
      animatePart(niche, 2.82 + idx * 0.07, 3.14 + idx * 0.07, {
        dropY: 0.45,
        easeType: "cubic",
      });
    }

    // Conuri discrete de wall-wash cald pe peretele interior al galeriei sub spoturi (0 point lights noi)
    const galleryWashGeo = new THREE.PlaneGeometry(1.18, 1.56);
    for (const wx of [-1.85, 0, 1.85]) {
      addPart(
        shopRoot,
        galleryWashGeo,
        galleryWashPlaneMat,
        [wx, 2.18, -1.692],
        [0, 0, Math.PI],
        false,
        false
      );
    }

    // Piedestale monolitice din travertin șlefuit în vitrine + consolă centrală galerie
    const pedestalSpecs = [
      { size: [0.68, 0.88, 0.68], pos: [-2.38, 0.64, 0.88], t: 2.74 },
      { size: [0.62, 0.68, 0.62], pos: [-1.52, 0.54, 0.58], t: 2.82 },
      { size: [0.62, 0.72, 0.62], pos: [1.52, 0.56, 0.64], t: 2.9 },
      { size: [0.68, 0.9, 0.68], pos: [2.38, 0.65, 0.9], t: 2.98 },
    ];
    for (const p of pedestalSpecs) {
      animatePart(
        addPart(
          shopRoot,
          new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]),
          travertinePedestalMat,
          p.pos,
          [0, 0, 0],
          false,
          true
        ),
        p.t,
        p.t + 0.34,
        { dropY: 0.9, easeType: "cubic" }
      );
    }

    // Consolă monolitică centrală în fundal (vizibilă prin ușa din sticlă!)
    const credenzaGroup = new THREE.Group();
    credenzaGroup.position.set(0, 0.56, -1.2);
    addPart(
      credenzaGroup,
      new THREE.BoxGeometry(2.34, 0.72, 0.62),
      travertinePedestalMat,
      [0, 0, 0],
      [0, 0, 0],
      false,
      true
    );
    addPart(
      credenzaGroup,
      new THREE.BoxGeometry(2.42, 0.055, 0.68),
      walnutMat,
      [0, 0.388, 0],
      [0, 0, 0],
      false,
      true
    );
    shopRoot.add(credenzaGroup);
    animatePart(credenzaGroup, 2.86, 3.2, { dropY: 0.85, easeType: "cubic" });

    // Produse 3D curatoriate ancorate fizic prin Box3 pe suprafața piedestalelor + disc contact shadow
    function disableShadows(obj) {
      obj.traverse((n) => {
        if (n.isMesh) {
          n.castShadow = false;
          n.receiveShadow = false;
        }
      });
    }

    const productShadowDiscGeo = new THREE.PlaneGeometry(1, 1);
    function groundOnSurface(mesh, x, topSurfaceY, z, maxFootprint) {
      mesh.position.set(x, topSurfaceY, z);
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      mesh.position.y += topSurfaceY - box.min.y + 0.002;
      const bSize = new THREE.Vector3();
      box.getSize(bSize);
      const discScale = Math.min(
        maxFootprint,
        Math.max(bSize.x, bSize.z) * 1.05
      );
      const disc = addPart(
        shopRoot,
        productShadowDiscGeo,
        productShadowMat,
        [x, topSurfaceY + 0.0025, z],
        [-Math.PI / 2, 0, 0],
        false,
        false
      );
      disc.scale.set(discScale, discScale, 1);
      return disc;
    }

    const credenzaTopY = 0.56 + 0.388 + 0.0275; // 0.9755
    const backProducts = [
      {
        produs: { titlu: "Set oale inox", eticheta: "Vanzare" },
        x: -0.56,
        topY: credenzaTopY,
        z: -1.18,
        size: 0.54,
        maxFoot: 0.54,
        t: 3.06,
      },
      {
        produs: { titlu: "Rucsac munte", eticheta: "Vanzare" },
        x: 0.56,
        topY: credenzaTopY,
        z: -1.18,
        size: 0.56,
        maxFoot: 0.54,
        t: 3.14,
      },
    ];
    for (const bp of backProducts) {
      const obj = createProductMesh3D(bp.produs, bp.size);
      disableShadows(obj);
      shopRoot.add(obj);
      const disc = groundOnSurface(obj, bp.x, bp.topY, bp.z, bp.maxFoot);
      animatePart(obj, bp.t, bp.t + 0.32, {
        dropY: 0.35,
        scaleMode: "pop",
        easeType: "softBack",
      });
      animatePart(disc, bp.t + 0.05, bp.t + 0.32, {
        dropY: 0,
        scaleMode: "pop",
        easeType: "cubic",
      });
    }

    const showcaseProducts = [];
    const vitrinaSpecs = [
      {
        produs: { titlu: "Espressor cafea", eticheta: "Vanzare" },
        x: -2.38,
        topY: 0.64 + 0.44, // 1.08
        z: 0.88,
        size: 0.64,
        maxFoot: 0.56,
      },
      {
        produs: { titlu: "Pahare cristal", eticheta: "Donatie" },
        x: -1.52,
        topY: 0.54 + 0.34, // 0.88
        z: 0.58,
        size: 0.56,
        maxFoot: 0.5,
      },
      {
        produs: { titlu: "Chitară acustică", eticheta: "Schimb" },
        x: 1.52,
        topY: 0.56 + 0.36, // 0.92
        z: 0.64,
        size: 0.8,
        maxFoot: 0.5,
      },
      {
        produs: { titlu: "Culegere matematică", eticheta: "Schimb" },
        x: 2.38,
        topY: 0.65 + 0.45, // 1.10
        z: 0.9,
        size: 0.58,
        maxFoot: 0.56,
      },
    ];
    vitrinaSpecs.forEach((spec, idx) => {
      const obj = createProductMesh3D(spec.produs, spec.size);
      disableShadows(obj);
      shopRoot.add(obj);
      const disc = groundOnSurface(
        obj,
        spec.x,
        spec.topY,
        spec.z,
        spec.maxFoot
      );
      showcaseProducts.push(obj);
      const tStart = 3.04 + idx * 0.08;
      animatePart(obj, tStart, tStart + 0.36, {
        dropY: 0.36,
        scaleMode: "pop",
        easeType: "softBack",
      });
      animatePart(disc, tStart + 0.06, tStart + 0.36, {
        dropY: 0,
        scaleMode: "pop",
        easeType: "cubic",
      });
    });

    // Vitrine înalte din sticlă arhitecturală cu rame perimetrale fine pe 4 laturi & montanți
    const frameTopBotGeo = new THREE.BoxGeometry(2.14, 0.032, 0.056);
    const frameSideGeo = new THREE.BoxGeometry(0.032, 1.944, 0.056);
    const mullionVGeo = new THREE.BoxGeometry(0.03, 1.944, 0.044);
    const mullionHGeo = new THREE.BoxGeometry(2.076, 0.022, 0.034);
    const glassPaneGeo = new THREE.PlaneGeometry(2.08, 1.95);
    for (const [idx, side] of [-1, 1].entries()) {
      const cx = side * 2.02;
      const mx = side * 1.66;
      const t0 = 3.22 + idx * 0.08;

      const windowFrame = new THREE.Group();
      windowFrame.position.set(cx, 1.81, 1.614);
      addPart(
        windowFrame,
        frameTopBotGeo,
        espressoSteelMat,
        [0, 0.988, 0],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        windowFrame,
        frameTopBotGeo,
        espressoSteelMat,
        [0, -0.988, 0],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        windowFrame,
        frameSideGeo,
        espressoSteelMat,
        [-1.054, 0, 0],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        windowFrame,
        frameSideGeo,
        espressoSteelMat,
        [1.054, 0, 0],
        [0, 0, 0],
        false,
        false
      );
      shopRoot.add(windowFrame);
      animatePart(windowFrame, t0 - 0.04, t0 + 0.24, {
        dropY: 0.55,
        easeType: "cubic",
      });

      animatePart(
        addPart(
          shopRoot,
          mullionVGeo,
          espressoSteelMat,
          [mx, 1.81, 1.618],
          [0, 0, 0],
          false,
          false
        ),
        t0,
        t0 + 0.28,
        { dropY: 0.7, easeType: "cubic" }
      );
      animatePart(
        addPart(
          shopRoot,
          mullionHGeo,
          champagneBronzeMat,
          [cx, 2.48, 1.618],
          [0, 0, 0],
          false,
          false
        ),
        t0 + 0.05,
        t0 + 0.32,
        { dropY: 0.55, easeType: "cubic" }
      );
      animatePart(
        addPart(
          shopRoot,
          glassPaneGeo,
          studioGlassMat,
          [cx, 1.81, 1.606],
          [0, 0, 0],
          false,
          false
        ),
        t0 + 0.08,
        t0 + 0.36,
        { dropY: 0.22, scaleMode: "pop", easeType: "cubic" }
      );
    }

    // =========================================================================
    // ETAPA 4 (3.48 → 4.90s): Acoperiș arhitectural în două ape din zinc fălțuit, streașină nuc & luminator
    // =========================================================================
    // Centură structurală superioară oțel espresso (ușor mai lată pe Z decât stâlpii -> zero Z-fighting!)
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(6.64, 0.14, 0.218),
        espressoSteelMat,
        [0, 3.2, -1.78]
      ),
      3.48,
      3.78,
      { dropY: 1.25, easeType: "cubic" }
    );
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(6.64, 0.14, 0.218),
        espressoSteelMat,
        [0, 3.2, 1.62]
      ),
      3.54,
      3.84,
      { dropY: 1.25, easeType: "cubic" }
    );

    // Timpane arhitecturale din nuc afumat pe capetele laterale (aliniate exact cu panta acoperișului!)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-1.7, 0);
    gableShape.lineTo(1.7, 0);
    gableShape.lineTo(1.7, 0.165);
    gableShape.lineTo(0, 0.95);
    gableShape.lineTo(-1.7, 0.165);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    gableGeo.rotateY(Math.PI / 2);
    gableGeo.translate(-0.07, 0, 0);
    for (const [idx, gx] of [-3.18, 3.18].entries()) {
      animatePart(
        addPart(shopRoot, gableGeo, walnutMat, [gx, 3.2, -0.08]),
        3.62 + idx * 0.07,
        3.94 + idx * 0.07,
        { dropY: 1.2, easeType: "cubic" }
      );
    }

    // Două pante arhitecturale simetrice din zinc antracit cu intrados din nuc cald
    const roofPitch = Math.atan2(0.98, 2.12); // ~24.8° pantă modernă de pavilion
    const slopeLen = Math.hypot(2.12, 0.98) + 0.08;
    const roofSlabGeo = new THREE.BoxGeometry(7.28, 0.11, slopeLen);
    const roofSoffitGeo = new THREE.BoxGeometry(7.2, 0.022, slopeLen - 0.06);

    const frontRoofGroup = new THREE.Group();
    frontRoofGroup.position.set(0, 3.73, 0.98);
    frontRoofGroup.rotation.x = roofPitch;
    addPart(frontRoofGroup, roofSlabGeo, zincRoofMat, [0, 0, 0]);
    addPart(
      frontRoofGroup,
      roofSoffitGeo,
      walnutSoffitMat,
      [0, -0.064, 0],
      [0, 0, 0],
      false,
      true
    );
    shopRoot.add(frontRoofGroup);
    animatePart(frontRoofGroup, 3.74, 4.16, { dropY: 1.55, easeType: "cubic" });

    const rearRoofGroup = new THREE.Group();
    rearRoofGroup.position.set(0, 3.73, -1.14);
    rearRoofGroup.rotation.x = -roofPitch;
    addPart(rearRoofGroup, roofSlabGeo, zincRoofMat, [0, 0, 0]);
    addPart(
      rearRoofGroup,
      roofSoffitGeo,
      walnutSoffitMat,
      [0, -0.064, 0],
      [0, 0, 0],
      false,
      true
    );
    shopRoot.add(rearRoofGroup);
    animatePart(rearRoofGroup, 3.84, 4.24, { dropY: 1.55, easeType: "cubic" });

    // 15 falțuri 3D reale din zinc pe panta frontală — întrerupte curat în jurul luminatorului (x: 1.10..2.66)!
    const fullRibLen = slopeLen - 0.02;
    const seamRibGeo = new THREE.BoxGeometry(0.032, 0.044, fullRibLen);
    // Luminatorul ocupă în coordonate locale pe pantă z ∈ [-0.853, -0.293]
    const upperRibLen = fullRibLen * 0.5 - 0.858; // ~0.340 m între coamă și luminator
    const upperRibCenterZ = -(fullRibLen * 0.5 + 0.858) * 0.5;
    const lowerRibLen = fullRibLen * 0.5 + 0.288; // ~1.486 m între luminator și streașină
    const lowerRibCenterZ = (fullRibLen * 0.5 - 0.288) * 0.5;
    const seamRibUpperGeo = new THREE.BoxGeometry(0.032, 0.044, upperRibLen);
    const seamRibLowerGeo = new THREE.BoxGeometry(0.032, 0.044, lowerRibLen);

    const seamCount = 15;
    const cosPitch = Math.cos(roofPitch);
    const sinPitch = Math.sin(roofPitch);
    const normalY = cosPitch * 0.072;
    const normalZ = sinPitch * 0.072;
    for (let i = 0; i < seamCount; i++) {
      const rx = -3.36 + (i / (seamCount - 1)) * 6.72;
      const t0 = 4.02 + i * 0.036;
      const hitsSkylight = rx > 1.08 && rx < 2.68;
      if (hitsSkylight) {
        // Segment superior (de la coamă până la rama posterioară a luminatorului)
        animatePart(
          addPart(
            shopRoot,
            seamRibUpperGeo,
            zincRibMat,
            [
              rx,
              3.73 + normalY - upperRibCenterZ * sinPitch,
              0.98 + normalZ + upperRibCenterZ * cosPitch,
            ],
            [roofPitch, 0, 0],
            false,
            true
          ),
          t0,
          t0 + 0.28,
          { dropY: 0.95, easeType: "cubic" }
        );
        // Segment inferior (de la rama frontală a luminatorului până la pazie)
        animatePart(
          addPart(
            shopRoot,
            seamRibLowerGeo,
            zincRibMat,
            [
              rx,
              3.73 + normalY - lowerRibCenterZ * sinPitch,
              0.98 + normalZ + lowerRibCenterZ * cosPitch,
            ],
            [roofPitch, 0, 0],
            false,
            true
          ),
          t0 + 0.018,
          t0 + 0.298,
          { dropY: 0.95, easeType: "cubic" }
        );
      } else {
        animatePart(
          addPart(
            shopRoot,
            seamRibGeo,
            zincRibMat,
            [rx, 3.73 + normalY, 0.98 + normalZ],
            [roofPitch, 0, 0],
            false,
            true
          ),
          t0,
          t0 + 0.28,
          { dropY: 0.95, easeType: "cubic" }
        );
      }
    }

    // Coamă și pazie din bronz-șampanie mat
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(7.32, 0.066, 0.19),
        champagneBronzeMat,
        [0, 4.27, -0.08]
      ),
      4.42,
      4.74,
      { dropY: 1.15, easeType: "cubic" }
    );
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(7.32, 0.092, 0.036),
        champagneBronzeMat,
        [0, 3.22, 2.09],
        [0, 0, 0],
        false,
        true
      ),
      4.48,
      4.78,
      { dropY: 0.75, offsetZ: 0.16, easeType: "cubic" }
    );

    // Luminator arhitectural mat pe acoperiș (complet curat, fără falțuri prin sticlă)
    const skylightGroup = new THREE.Group();
    skylightGroup.position.set(1.88, 3.97, 0.46);
    skylightGroup.rotation.x = roofPitch;
    addPart(
      skylightGroup,
      new THREE.BoxGeometry(1.56, 0.095, 0.56),
      espressoSteelMat,
      [0, 0.055, 0]
    );
    addPart(
      skylightGroup,
      new THREE.BoxGeometry(1.44, 0.035, 0.44),
      skylightGlassMat,
      [0, 0.095, 0],
      [0, 0, 0],
      false,
      false
    );
    addPart(
      skylightGroup,
      new THREE.BoxGeometry(0.03, 0.04, 0.46),
      espressoSteelMat,
      [0, 0.1, 0],
      [0, 0, 0],
      false,
      false
    );
    shopRoot.add(skylightGroup);
    animatePart(skylightGroup, 4.54, 4.88, { dropY: 1.1, easeType: "cubic" });

    // =========================================================================
    // ETAPA 5 (4.72 → 5.95s): Copertină în consolă, Firmă ancorată, Aplice cu wall-wash & Măslini InstancedMesh
    // =========================================================================
    // Cadru exterior în consolă din oțel anodizat espresso (bara spate montată curat pe fața stâlpilor, 0 Z-fighting!)
    const canopyFrame = new THREE.Group();
    canopyFrame.position.set(0, 2.86, 2.18);
    addPart(
      canopyFrame,
      new THREE.BoxGeometry(6.62, 0.09, 0.075),
      espressoSteelMat,
      [0, 0, 0.54]
    );
    addPart(
      canopyFrame,
      new THREE.BoxGeometry(6.64, 0.018, 0.016),
      champagneBronzeMat,
      [0, 0, 0.584],
      [0, 0, 0],
      false,
      true
    );
    addPart(
      canopyFrame,
      new THREE.BoxGeometry(6.62, 0.078, 0.064),
      espressoSteelMat,
      [0, 0, -0.422]
    );
    addPart(
      canopyFrame,
      new THREE.BoxGeometry(0.075, 0.09, 0.99),
      espressoSteelMat,
      [-3.27, 0, 0.055]
    );
    addPart(
      canopyFrame,
      new THREE.BoxGeometry(0.075, 0.09, 0.99),
      espressoSteelMat,
      [3.27, 0, 0.055]
    );
    shopRoot.add(canopyFrame);
    animatePart(canopyFrame, 4.72, 5.08, {
      dropY: 0.72,
      offsetZ: 0.25,
      easeType: "cubic",
    });

    // 8 lamele orizontale din nuc afumat în interiorul copertinei (proiectează umbre ritmice pe fațadă)
    const canopySlatGeo = new THREE.BoxGeometry(6.46, 0.034, 0.082);
    const canopySlatCount = 8;
    for (let i = 0; i < canopySlatCount; i++) {
      const sz = 1.84 + (i / (canopySlatCount - 1)) * 0.78;
      const t0 = 4.86 + i * 0.042;
      animatePart(
        addPart(
          shopRoot,
          canopySlatGeo,
          walnutMat,
          [0, 2.864, sz],
          [0.16, 0, 0],
          true,
          true
        ),
        t0,
        t0 + 0.26,
        { dropY: 0.55, easeType: "cubic" }
      );
    }

    // 2 tiranți fini din oțel espresso aliniați exact pe lonjeroanele laterale (x = ±3.27, zero coliziune cu lamelele!)
    const tieRodLen = Math.hypot(0.305, 0.79);
    const tieRodAngle = Math.atan2(0.79, -0.305);
    const tieRodGeo = new THREE.CylinderGeometry(0.013, 0.013, tieRodLen, 10);
    const tieLugGeo = new THREE.BoxGeometry(0.036, 0.036, 0.036);
    for (const [idx, tx] of [-3.27, 3.27].entries()) {
      const tieGroup = new THREE.Group();
      addPart(
        tieGroup,
        tieRodGeo,
        espressoSteelMat,
        [tx, 3.0575, 2.125],
        [tieRodAngle, 0, 0],
        false,
        false
      );
      addPart(
        tieGroup,
        tieLugGeo,
        champagneBronzeMat,
        [tx, 3.21, 1.73],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        tieGroup,
        tieLugGeo,
        champagneBronzeMat,
        [tx, 2.912, 2.52],
        [0, 0, 0],
        false,
        false
      );
      shopRoot.add(tieGroup);
      animatePart(tieGroup, 5.04 + idx * 0.06, 5.3 + idx * 0.06, {
        dropY: 0.45,
        easeType: "cubic",
      });
    }

    // Firmă arhitecturală „TÂRG LOCAL” ridicată curat deasupra paziei de bronz și ancorată fizic în grinda z = 1.62
    const signGroup = new THREE.Group();
    signGroup.position.set(0, 3.68, 2.14);
    addPart(
      signGroup,
      new THREE.BoxGeometry(3.84, 0.68, 0.09),
      espressoSteelMat,
      [0, 0, 0]
    );
    addPart(
      signGroup,
      new THREE.BoxGeometry(3.88, 0.024, 0.112),
      champagneBronzeMat,
      [0, 0.352, 0],
      [0, 0, 0],
      false,
      true
    );
    addPart(
      signGroup,
      new THREE.BoxGeometry(3.88, 0.024, 0.112),
      champagneBronzeMat,
      [0, -0.352, 0],
      [0, 0, 0],
      false,
      true
    );
    // 2 console structurale în L din oțel espresso: coboară în spatele paziei și se ancorează fizic în grinda z = 1.62
    for (const bx of [-1.36, 1.36]) {
      // Montant vertical în spatele paziei (z_world = 2.035 < pazie 2.072)
      addPart(
        signGroup,
        new THREE.BoxGeometry(0.068, 0.5, 0.056),
        espressoSteelMat,
        [bx, -0.24, -0.105],
        [0, 0, 0],
        false,
        true
      );
      // Flanșă superioară spre spatele casetei firmei
      addPart(
        signGroup,
        new THREE.BoxGeometry(0.068, 0.072, 0.11),
        espressoSteelMat,
        [bx, -0.04, -0.06],
        [0, 0, 0],
        false,
        true
      );
      // Braț orizontal de ancorare până în grinda structurală (z_world = 1.62..2.04, y_world = 3.20)
      addPart(
        signGroup,
        new THREE.BoxGeometry(0.068, 0.064, 0.48),
        espressoSteelMat,
        [bx, -0.48, -0.32],
        [0, 0, 0],
        false,
        true
      );
    }
    shopRoot.add(signGroup);
    animatePart(signGroup, 5.06, 5.44, { dropY: 1.1, easeType: "cubic" });

    const signFrontMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.38,
      metalness: 0.24,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xf4e8d4),
      emissiveIntensity: 0.08,
    });
    animatePart(
      addPart(
        shopRoot,
        new THREE.PlaneGeometry(3.76, 0.64),
        signFrontMat,
        [0, 3.68, 2.192],
        [0, 0, 0],
        false,
        false
      ),
      5.2,
      5.48,
      { dropY: 0.36, scaleMode: "pop", easeType: "cubic" }
    );

    // 2 aplice cilindrice arhitecturale (up/down light) + conuri wall-wash lipite discret pe stâlpii portalului
    const sconceWashGeo = new THREE.PlaneGeometry(0.32, 0.74);
    for (const [idx, sx] of [-0.86, 0.86].entries()) {
      const sconce = new THREE.Group();
      sconce.position.set(sx, 2.1, 1.77);
      addPart(
        sconce,
        new THREE.BoxGeometry(0.056, 0.14, 0.045),
        espressoSteelMat,
        [0, 0, -0.04],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        sconce,
        new THREE.CylinderGeometry(0.044, 0.044, 0.34, 20),
        espressoSteelMat,
        [0, 0, 0.015],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        sconce,
        new THREE.TorusGeometry(0.044, 0.005, 8, 20),
        champagneBronzeMat,
        [0, 0.165, 0.015],
        [Math.PI / 2, 0, 0],
        false,
        false
      );
      addPart(
        sconce,
        new THREE.TorusGeometry(0.044, 0.005, 8, 20),
        champagneBronzeMat,
        [0, -0.165, 0.015],
        [Math.PI / 2, 0, 0],
        false,
        false
      );
      addPart(
        sconce,
        new THREE.CylinderGeometry(0.036, 0.036, 0.012, 16),
        sconceDiffuserMat,
        [0, 0.172, 0.015],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        sconce,
        new THREE.CylinderGeometry(0.036, 0.036, 0.012, 16),
        sconceDiffuserMat,
        [0, -0.172, 0.015],
        [0, 0, 0],
        false,
        false
      );
      shopRoot.add(sconce);
      animatePart(sconce, 5.34 + idx * 0.08, 5.66 + idx * 0.08, {
        dropY: 0.48,
        offsetX: sx < 0 ? -0.18 : 0.18,
        easeType: "cubic",
      });

      // Con wall-wash sus & jos pe fața stâlpului de intrare (z = 1.728, 0 point lights noi)
      addPart(
        shopRoot,
        sconceWashGeo,
        sconceWashPlaneMat,
        [sx, 2.54, 1.728],
        [0, 0, 0],
        false,
        false
      );
      addPart(
        shopRoot,
        sconceWashGeo,
        sconceWashPlaneMat,
        [sx, 1.66, 1.728],
        [0, 0, Math.PI],
        false,
        false
      );
    }

    // 2 jardiniere din bazalt cu ramă interioară din bronz, pietriș bazaltic & măslini sculpturali (InstancedMesh)
    const planterBodyGeo = new THREE.BoxGeometry(0.58, 0.46, 0.58);
    const planterRevealGeo = new THREE.BoxGeometry(0.5, 0.04, 0.5);
    const planterGravelGeo = new THREE.BoxGeometry(0.51, 0.026, 0.51);
    const planterRimXGeo = new THREE.BoxGeometry(0.536, 0.016, 0.014);
    const planterRimZGeo = new THREE.BoxGeometry(0.014, 0.016, 0.508);
    const pebbleGeo = new THREE.DodecahedronGeometry(0.015, 0);
    const planterAoGeo = new THREE.PlaneGeometry(0.84, 0.84);

    // Ramuri curbate organice & puncte de coroană pentru cei 2 măslini minimaliști
    const oliveTreeTemplates = [
      {
        px: -2.72,
        rotY: 0.24,
        branches: [
          {
            pts: [
              [0, 0, 0],
              [-0.02, 0.15, 0.015],
              [0.015, 0.31, -0.01],
              [0.035, 0.46, 0.015],
              [0.055, 0.58, 0.03],
            ],
            r: 0.018,
          },
          {
            pts: [
              [-0.015, 0.14, 0.012],
              [-0.085, 0.27, 0.045],
              [-0.165, 0.41, 0.06],
            ],
            r: 0.012,
          },
          {
            pts: [
              [0.012, 0.26, -0.008],
              [0.095, 0.36, -0.048],
              [0.16, 0.47, -0.07],
            ],
            r: 0.011,
          },
          {
            pts: [
              [-0.07, 0.25, 0.038],
              [-0.12, 0.39, -0.055],
              [-0.145, 0.51, -0.09],
            ],
            r: 0.008,
          },
          {
            pts: [
              [0.028, 0.41, 0.01],
              [-0.04, 0.52, 0.095],
              [-0.07, 0.59, 0.13],
            ],
            r: 0.008,
          },
          {
            pts: [
              [0.035, 0.45, 0.015],
              [0.11, 0.53, 0.075],
            ],
            r: 0.007,
          },
        ],
        clusters: [
          [0.055, 0.59, 0.03, 0.11],
          [-0.165, 0.42, 0.06, 0.1],
          [0.16, 0.48, -0.07, 0.1],
          [-0.145, 0.52, -0.09, 0.095],
          [-0.07, 0.6, 0.13, 0.095],
          [0.11, 0.54, 0.075, 0.09],
          [0.01, 0.47, -0.085, 0.085],
          [-0.09, 0.36, 0.095, 0.085],
          [0.095, 0.38, -0.03, 0.085],
        ],
      },
      {
        px: 2.72,
        rotY: -0.72,
        branches: [
          {
            pts: [
              [0, 0, 0],
              [0.025, 0.16, -0.015],
              [-0.01, 0.33, 0.018],
              [-0.035, 0.49, 0.005],
              [-0.05, 0.6, -0.02],
            ],
            r: 0.018,
          },
          {
            pts: [
              [0.02, 0.15, -0.01],
              [0.1, 0.28, -0.04],
              [0.17, 0.42, -0.065],
            ],
            r: 0.012,
          },
          {
            pts: [
              [-0.008, 0.28, 0.015],
              [-0.095, 0.39, 0.06],
              [-0.16, 0.49, 0.08],
            ],
            r: 0.011,
          },
          {
            pts: [
              [0.075, 0.26, -0.03],
              [0.12, 0.4, 0.055],
              [0.145, 0.52, 0.09],
            ],
            r: 0.008,
          },
          {
            pts: [
              [-0.028, 0.43, 0.01],
              [0.045, 0.54, -0.09],
              [0.075, 0.61, -0.12],
            ],
            r: 0.008,
          },
          {
            pts: [
              [-0.032, 0.47, 0.005],
              [-0.11, 0.55, -0.065],
            ],
            r: 0.007,
          },
        ],
        clusters: [
          [-0.05, 0.61, -0.02, 0.11],
          [0.17, 0.43, -0.065, 0.1],
          [-0.16, 0.5, 0.08, 0.1],
          [0.145, 0.53, 0.09, 0.095],
          [0.075, 0.62, -0.12, 0.095],
          [-0.11, 0.56, -0.065, 0.09],
          [0.01, 0.48, 0.085, 0.085],
          [0.095, 0.37, -0.09, 0.085],
          [-0.09, 0.39, 0.03, 0.085],
        ],
      },
    ];

    const oliveLeafTransforms = [];
    const olivePalette = [
      new THREE.Color(0x4a5b47),
      new THREE.Color(0x5b6c57),
      new THREE.Color(0x6e7e6a),
      new THREE.Color(0x41503f),
      new THREE.Color(0x7c8b77),
      new THREE.Color(0x546550),
    ];

    oliveTreeTemplates.forEach((tree, idx) => {
      const px = tree.px;
      const tPot = 5.4 + idx * 0.09;

      // Contact AO fin sub jardinieră pe soclul de travertin
      animatePart(
        addPart(
          shopRoot,
          planterAoGeo,
          shadowMat,
          [px, 0.2025, 1.96],
          [-Math.PI / 2, 0, 0],
          false,
          false
        ),
        tPot,
        tPot + 0.3,
        { dropY: 0, scaleMode: "pop", easeType: "cubic" }
      );

      const planter = new THREE.Group();
      planter.position.set(px, 0.2, 1.96);
      addPart(
        planter,
        planterRevealGeo,
        champagneBronzeMat,
        [0, 0.02, 0],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        planter,
        planterBodyGeo,
        basaltPlanterMat,
        [0, 0.27, 0],
        [0, 0, 0],
        true,
        true
      );
      // Strat de pietriș bazaltic + pietre fațetate discrete
      addPart(
        planter,
        planterGravelGeo,
        gravelMat,
        [0, 0.494, 0],
        [0, 0, 0],
        false,
        true
      );
      for (let s = 0; s < 10; s++) {
        const ang = s * 2.399 + idx * 0.7;
        const rad = 0.07 + ((s * 37) % 15) * 0.011;
        const pebble = addPart(
          planter,
          pebbleGeo,
          basaltPlanterMat,
          [Math.cos(ang) * rad, 0.51, Math.sin(ang) * rad],
          [s * 0.6, s * 1.1, s * 0.4],
          false,
          true
        );
        pebble.scale.set(1.2, 0.58, 0.92);
      }
      // Ramă interioară fină din bronz pe buza jardinierei
      addPart(
        planter,
        planterRimXGeo,
        champagneBronzeMat,
        [0, 0.504, 0.261],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        planter,
        planterRimXGeo,
        champagneBronzeMat,
        [0, 0.504, -0.261],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        planter,
        planterRimZGeo,
        champagneBronzeMat,
        [-0.261, 0.504, 0],
        [0, 0, 0],
        false,
        true
      );
      addPart(
        planter,
        planterRimZGeo,
        champagneBronzeMat,
        [0.261, 0.504, 0],
        [0, 0, 0],
        false,
        true
      );
      shopRoot.add(planter);
      animatePart(planter, tPot, tPot + 0.3, { dropY: 0.75, easeType: "cubic" });

      // Trunchiuri și ramuri curbate din TubeGeometry
      const trunkGroup = new THREE.Group();
      trunkGroup.position.set(px, 0.695, 1.96);
      trunkGroup.rotation.y = tree.rotY;
      for (const b of tree.branches) {
        addCurvedBranch(trunkGroup, b.pts, b.r, stemWoodMat, 10);
      }
      shopRoot.add(trunkGroup);
      animatePart(trunkGroup, tPot + 0.12, tPot + 0.38, {
        dropY: 0.2,
        scaleMode: "pop",
        easeType: "cubic",
      });

      // Pregătește instanțele de frunze lanceolate reale în jurul vârfurilor ramurilor
      const cosR = Math.cos(tree.rotY);
      const sinR = Math.sin(tree.rotY);
      const crownOrigin = new THREE.Vector3(px, 1.12, 1.96);
      const leavesPerCluster = 14;

      tree.clusters.forEach((cl, ci) => {
        for (let k = 0; k < leavesPerCluster; k++) {
          const seed = idx * 1000 + ci * 31 + k * 7;
          const phi = seed * 2.39996;
          const elev = ((k + 0.5) / leavesPerCluster) * 1.45 - 0.55;
          const rad = cl[3] * (0.35 + ((seed * 13) % 10) * 0.085);

          const lx = cl[0] + Math.cos(phi) * Math.cos(elev) * rad;
          const ly = cl[1] + Math.sin(elev) * rad * 0.72;
          const lz = cl[2] + Math.sin(phi) * Math.cos(elev) * rad;

          // Transformă în coordonatele shopRoot
          const wx = px + lx * cosR + lz * sinR;
          const wy = 0.695 + ly;
          const wz = 1.96 - lx * sinR + lz * cosR;

          const euler = new THREE.Euler(
            -0.38 + (((seed * 17) % 100) / 100) * 0.95,
            phi + tree.rotY + (((seed * 23) % 100) / 100) * 0.6,
            -0.35 + (((seed * 11) % 100) / 100) * 0.7,
            "YXZ"
          );
          const quat = new THREE.Quaternion().setFromEuler(euler);
          const sc = 0.86 + (((seed * 19) % 100) / 100) * 0.52;
          oliveLeafTransforms.push({
            treeIdx: idx,
            crownOrigin,
            pos: new THREE.Vector3(wx, wy, wz),
            quat,
            scale: new THREE.Vector3(sc, sc, sc * (0.94 + (k % 3) * 0.12)),
            color: olivePalette[seed % olivePalette.length],
          });
        }
      });
    });

    // Un SINGUR InstancedMesh pentru toate cele ~252 de frunze lanceolate reale ale ambilor măslini (1 draw call!)
    const oliveLeafGeo = createOliveLeafGeometry();
    const oliveLeavesInstanced = new THREE.InstancedMesh(
      oliveLeafGeo,
      oliveLeafInstancedMat,
      oliveLeafTransforms.length
    );
    oliveLeavesInstanced.castShadow = false;
    oliveLeavesInstanced.receiveShadow = true;
    oliveLeavesInstanced.frustumCulled = false;
    oliveLeavesInstanced.visible = false;

    const leafDummyMatrix = new THREE.Matrix4();
    const leafTempPos = new THREE.Vector3();
    const leafTempScale = new THREE.Vector3();
    for (let i = 0; i < oliveLeafTransforms.length; i++) {
      const lt = oliveLeafTransforms[i];
      leafDummyMatrix.compose(lt.pos, lt.quat, lt.scale);
      oliveLeavesInstanced.setMatrixAt(i, leafDummyMatrix);
      oliveLeavesInstanced.setColorAt(i, lt.color);
    }
    oliveLeavesInstanced.instanceMatrix.needsUpdate = true;
    if (oliveLeavesInstanced.instanceColor) {
      oliveLeavesInstanced.instanceColor.needsUpdate = true;
    }
    shopRoot.add(oliveLeavesInstanced);

    // =========================================================================
    // ETAPA 6 (5.74 → 6.45s): Ușă pivotantă înaltă din nuc afumat, sticlă clară & mâner lung bronz
    // =========================================================================
    // Prag discret din bronz-șampanie + contur luminos arhitectural foarte fin la hover
    animatePart(
      addPart(
        shopRoot,
        new THREE.BoxGeometry(1.56, 0.016, 0.24),
        champagneBronzeMat,
        [0, 0.208, 1.62],
        [0, 0, 0],
        false,
        true
      ),
      5.68,
      5.94,
      { dropY: 0.15, easeType: "cubic" }
    );

    const doorHaloMat = new THREE.MeshBasicMaterial({
      color: 0xd9be8f,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const doorPortalHighlight = new THREE.Group();
    addPart(
      doorPortalHighlight,
      new THREE.PlaneGeometry(0.018, 2.58),
      doorHaloMat,
      [-0.78, 1.5, 1.725],
      [0, 0, 0],
      false,
      false
    );
    addPart(
      doorPortalHighlight,
      new THREE.PlaneGeometry(0.018, 2.58),
      doorHaloMat,
      [0.78, 1.5, 1.725],
      [0, 0, 0],
      false,
      false
    );
    addPart(
      doorPortalHighlight,
      new THREE.PlaneGeometry(1.58, 0.018),
      doorHaloMat,
      [0, 2.8, 1.725],
      [0, 0, 0],
      false,
      false
    );
    shopRoot.add(doorPortalHighlight);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.76, 0.21, 1.62);
    doorPivot.visible = false;
    shopRoot.add(doorPivot);

    const doorPanel = new THREE.Group();
    doorPanel.position.set(0.76, 0, 0);
    doorPivot.add(doorPanel);

    // Ramă perimetrală din oțel anodizat espresso (traversă strict între montanți -> zero Z-fighting!)
    addPart(
      doorPanel,
      new THREE.BoxGeometry(0.095, 2.56, 0.072),
      espressoSteelMat,
      [-0.712, 1.28, 0]
    );
    addPart(
      doorPanel,
      new THREE.BoxGeometry(0.095, 2.56, 0.072),
      espressoSteelMat,
      [0.712, 1.28, 0]
    );
    addPart(
      doorPanel,
      new THREE.BoxGeometry(1.328, 0.095, 0.068),
      espressoSteelMat,
      [0, 2.512, 0]
    );
    addPart(
      doorPanel,
      new THREE.BoxGeometry(1.326, 0.36, 0.068),
      walnutMat,
      [0, 0.26, 0]
    );
    addPart(
      doorPanel,
      new THREE.BoxGeometry(1.5, 0.075, 0.078),
      champagneBronzeMat,
      [0, 0.04, 0],
      [0, 0, 0],
      false,
      true
    );

    // Pivoți ascunși din bronz sus & jos
    addPart(
      doorPanel,
      new THREE.BoxGeometry(0.14, 0.032, 0.082),
      champagneBronzeMat,
      [-0.66, 0.025, 0],
      [0, 0, 0],
      false,
      false
    );
    addPart(
      doorPanel,
      new THREE.BoxGeometry(0.14, 0.032, 0.082),
      champagneBronzeMat,
      [-0.66, 2.535, 0],
      [0, 0, 0],
      false,
      false
    );

    // Panou vitrat înalt, curat, cu reflexii fizice Fresnel
    addPart(
      doorPanel,
      new THREE.PlaneGeometry(1.33, 2.02),
      doorGlassMat,
      [0, 1.45, 0.004],
      [0, 0, 0],
      false,
      false
    );

    // Mâner bară vertical lung din bronz-șampanie mat ancorat cu rozete cilindrice direct pe sticlă (fără gol/plutire)
    const pullBarGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.08, 16);
    const pullStandoffGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.086, 12);
    const pullRosetteGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.014, 18);
    for (const sideZ of [1, -1]) {
      addPart(
        doorPanel,
        pullBarGeo,
        champagneBronzeMat,
        [0.57, 1.28, sideZ * 0.088],
        [0, 0, 0],
        false,
        false
      );
      for (const hy of [0.86, 1.7]) {
        addPart(
          doorPanel,
          pullStandoffGeo,
          champagneBronzeMat,
          [0.57, hy, sideZ * 0.045],
          [Math.PI / 2, 0, 0],
          false,
          false
        );
        addPart(
          doorPanel,
          pullRosetteGeo,
          champagneBronzeMat,
          [0.57, hy, sideZ * 0.01],
          [Math.PI / 2, 0, 0],
          false,
          false
        );
      }
    }

    const doorHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const doorHitbox = addPart(
      shopRoot,
      new THREE.BoxGeometry(1.72, 2.66, 0.65),
      doorHitMat,
      [0, 1.48, 1.68],
      [0, 0, 0],
      false,
      false
    );
    const doorTargets = [doorHitbox, doorPanel];

    // Adaptare LIVE la tema light / dark (galerie luminoasă de zi vs. boutique de seară)
    let isDarkTheme = getCurrentTheme() === "dark";
    function applyTheme(theme) {
      isDarkTheme = theme === "dark";
      travertineMat.color.setHex(isDarkTheme ? 0x8e867c : 0xffffff);
      travertinePedestalMat.color.setHex(isDarkTheme ? 0x9b9388 : 0xf4efe7);
      plasterWallMat.color.setHex(isDarkTheme ? 0x8a8278 : 0xffffff);
      interiorPlasterMat.color.setHex(isDarkTheme ? 0xb4a99b : 0xf1ebe1);
      interiorPlasterMat.emissiveIntensity = isDarkTheme ? 0.14 : 0.05;
      walnutMat.color.setHex(isDarkTheme ? 0xb59c88 : 0xffffff);
      walnutSoffitMat.color.setHex(isDarkTheme ? 0x9f8b78 : 0xd8c8b6);
      zincRoofMat.color.setHex(isDarkTheme ? 0x94908b : 0xffffff);
      esplanadeMat.color.setHex(isDarkTheme ? 0x3b3733 : 0xe6e0d6);
      esplanadeMat.opacity = isDarkTheme ? 0.92 : 0.94;
      shadowCatcherMat.opacity = isDarkTheme ? 0.24 : 0.16;

      hemiLight.color.setHex(isDarkTheme ? 0xe6ddd1 : 0xfaf7f2);
      hemiLight.groundColor.setHex(isDarkTheme ? 0x161412 : 0x625a52);
      hemiLight.intensity = isDarkTheme ? 0.42 : 0.68;
      scene.environmentIntensity = isDarkTheme ? 0.34 : 0.48;

      keyLight.intensity = isDarkTheme ? 1.62 : 2.28;
      fillLight.intensity = isDarkTheme ? 0.24 : 0.36;
      signFrontMat.emissiveIntensity = isDarkTheme ? 0.42 : 0.08;
      skylightGlassMat.emissiveIntensity = isDarkTheme ? 0.45 : 0.16;
      renderer.toneMappingExposure = isDarkTheme ? 1.12 : 1.04;
    }

    applyTheme(getCurrentTheme());

    const themeObserver = new MutationObserver(() => {
      applyTheme(getCurrentTheme());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Resize responsive cu unghi arhitectural 3/4 subtil care scoate în evidență riflajele și panta
    let baseCamX = 1.05;
    let baseCamZ = 8.45;
    let baseCamY = 1.72;

    function handleResize() {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      if (w >= 1024) {
        baseCamX = 1.05;
        baseCamZ = 8.45;
        baseCamY = 1.72;
      } else if (w >= 680) {
        baseCamX = 0.72;
        baseCamZ = 9.65;
        baseCamY = 1.82;
      } else {
        baseCamX = 0.32;
        baseCamZ = 11.8;
        baseCamY = 1.98;
      }
    }

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Raycaster & interacțiune directă pe ușă + paralaxă fină
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    let hoverX = 0;
    let hoverY = 0;
    let isDoorHit = false;
    let doorInteractive = Boolean(prefersReduced);
    let pointerDownPos = null;
    let pointerDownOnDoor = false;

    const canvasEl = renderer.domElement;

    function updateRaycast(clientX, clientY) {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      pointerNdc.set(nx, ny);
      hoverX = nx;
      hoverY = -ny;

      if (enterRef.current.active || !doorInteractive) {
        if (isDoorHit) {
          isDoorHit = false;
          canvasEl.style.cursor = "default";
        }
        return false;
      }
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(doorTargets, true);
      const hitNow = hits.length > 0;
      if (hitNow !== isDoorHit) {
        isDoorHit = hitNow;
        canvasEl.style.cursor = hitNow ? "pointer" : "default";
      }
      return hitNow;
    }

    function onPointerMove(e) {
      updateRaycast(e.clientX, e.clientY);
    }

    function onPointerLeave() {
      hoverX = 0;
      hoverY = 0;
      if (isDoorHit) {
        isDoorHit = false;
        canvasEl.style.cursor = "default";
      }
    }

    function onPointerDown(e) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const hit = updateRaycast(e.clientX, e.clientY);
      pointerDownPos = { x: e.clientX, y: e.clientY };
      pointerDownOnDoor = hit;
    }

    function onPointerUp(e) {
      if (!pointerDownPos) return;
      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      const wasDoor = pointerDownOnDoor;
      pointerDownPos = null;
      pointerDownOnDoor = false;
      if (wasDoor && dist < 12) {
        triggerEnterShop();
      }
    }

    function onPointerCancel() {
      pointerDownPos = null;
      pointerDownOnDoor = false;
    }

    canvasEl.addEventListener("pointermove", onPointerMove, { passive: true });
    canvasEl.addEventListener("pointerleave", onPointerLeave);
    canvasEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);

    buildClockRef.current = prefersReduced
      ? performance.now() - (BUILD_DURATION_SEC + 1) * 1000
      : performance.now();

    let rafId = 0;
    let lastNow = performance.now();
    let currentDoorAngle = 0;
    let oliveLeavesDone = false;
    let enterStartCamX = null;

    function animate(now) {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastNow = now;
        return;
      }

      const dt = Math.min((now - lastNow) * 0.001, 0.05);
      lastNow = now;
      const smoothFactor = (rate) => 1 - Math.exp(-rate * dt);

      const buildElapsed = prefersReduced
        ? BUILD_DURATION_SEC + 1
        : (now - buildClockRef.current) * 0.001;
      const t = now * 0.001;

      doorInteractive = buildElapsed >= DOOR_READY_SEC;

      for (let i = 0; i < animatedParts.length; i++) {
        const item = animatedParts[i];
        if (item.done) continue;
        const p = phaseProgress(buildElapsed, item.start, item.end);
        if (p <= 0.0001) {
          item.obj.visible = false;
          continue;
        }
        item.obj.visible = true;
        if (p >= 1) {
          item.obj.position.copy(item.targetPos);
          item.obj.rotation.copy(item.targetRot);
          item.obj.scale.copy(item.targetScale);
          item.done = true;
          continue;
        }
        const e =
          item.easeType === "softBack" ? easeOutSoftBack(p) : easeOutCubic(p);
        const inv = 1 - e;

        item.obj.position.set(
          item.targetPos.x + item.offsetX * inv,
          item.targetPos.y + item.dropY * inv,
          item.targetPos.z + item.offsetZ * inv
        );
        item.obj.rotation.set(
          item.targetRot.x + item.rotX * inv,
          item.targetRot.y + item.rotY * inv,
          item.targetRot.z + item.rotZ * inv
        );
        if (item.scaleMode === "pop") {
          const s = Math.max(0.01, 0.55 + 0.45 * clamp01(e));
          item.obj.scale.set(
            item.targetScale.x * s,
            item.targetScale.y * s,
            item.targetScale.z * s
          );
        } else {
          item.obj.scale.copy(item.targetScale);
        }
      }

      // Înflorire lină locală a celor 252 de frunze lanceolate de măslin (0 cost CPU după asamblare)
      if (!oliveLeavesDone) {
        const p0 = phaseProgress(buildElapsed, 5.56, 5.88);
        const p1 = phaseProgress(buildElapsed, 5.65, 5.97);
        if (p0 <= 0.0001 && p1 <= 0.0001) {
          oliveLeavesInstanced.visible = false;
        } else {
          oliveLeavesInstanced.visible = true;
          const e0 = p0 >= 1 ? 1 : easeOutSoftBack(p0);
          const e1 = p1 >= 1 ? 1 : easeOutSoftBack(p1);
          for (let i = 0; i < oliveLeafTransforms.length; i++) {
            const lt = oliveLeafTransforms[i];
            const eVal = lt.treeIdx === 0 ? e0 : e1;
            const s = eVal <= 0.001 ? 0.0001 : Math.max(0.01, clamp01(eVal));
            leafTempPos.lerpVectors(lt.crownOrigin, lt.pos, clamp01(eVal));
            leafTempPos.y += (1 - clamp01(eVal)) * 0.1;
            leafTempScale.copy(lt.scale).multiplyScalar(s);
            leafDummyMatrix.compose(leafTempPos, lt.quat, leafTempScale);
            oliveLeavesInstanced.setMatrixAt(i, leafDummyMatrix);
          }
          oliveLeavesInstanced.instanceMatrix.needsUpdate = true;
          if (p0 >= 1 && p1 >= 1) {
            oliveLeavesDone = true;
          }
        }
      }

      // Rotire lentă de muzeu pentru obiectele din vitrine
      if (!prefersReduced && buildElapsed > 3.5) {
        for (let i = 0; i < showcaseProducts.length; i++) {
          showcaseProducts[i].rotation.y = t * 0.34 + i * 1.15;
        }
      }

      // Aplice arhitecturale, wall-wash pe stâlpi & bandă LED trepte (0 point lights extra)
      const sconceLit = easeOutCubic(phaseProgress(buildElapsed, 5.45, 6.12));
      sconceDiffuserMat.emissiveIntensity =
        (isDarkTheme ? 1.45 : 0.72) * sconceLit;
      sconceWashLight.intensity = (isDarkTheme ? 2.4 : 0.95) * sconceLit;
      sconceWashPlaneMat.opacity = (isDarkTheme ? 0.62 : 0.36) * sconceLit;

      const stepLit = easeOutCubic(phaseProgress(buildElapsed, 1.15, 1.8));
      stepLedMat.emissiveIntensity = (isDarkTheme ? 1.5 : 0.62) * stepLit;

      // Ușa pivotantă intră lin în balamale și se deschide natural SPRE INTERIOR (+0.34 hover / +1.52 intrare)
      const doorBuildP = phaseProgress(buildElapsed, 5.74, 6.44);
      const doorBuildE = easeOutCubic(doorBuildP);
      doorPivot.visible = doorBuildP > 0.001;
      doorPivot.position.set(-0.76, 0.21, 1.62 - (1 - doorBuildE) * 0.32);
      doorPivot.scale.setScalar(0.88 + 0.12 * doorBuildE);

      let enterEase = 0;
      if (enterRef.current.active) {
        if (enterStartCamX === null) {
          enterStartCamX = camera.position.x;
        }
        const enterProgress = clamp01(
          (now - enterRef.current.startTime) / ENTER_DURATION_MS
        );
        enterEase = easeInOutCubic(enterProgress);
      }

      if (!doorInteractive && !enterRef.current.active) {
        currentDoorAngle = (1 - doorBuildE) * 0.92;
      } else {
        const targetDoorAngle = enterRef.current.active
          ? 1.52
          : isDoorHit
            ? 0.34
            : 0;
        const doorRate = enterRef.current.active ? 9.6 : 6.8;
        currentDoorAngle +=
          (targetDoorAngle - currentDoorAngle) * smoothFactor(doorRate);
      }
      doorPivot.rotation.y = currentDoorAngle;

      // Lumină caldă de galerie în interior + conuri wall-wash pe peretele din fundal
      const interiorWake = easeOutCubic(phaseProgress(buildElapsed, 2.75, 3.6));
      galleryWashPlaneMat.opacity =
        interiorWake * (isDarkTheme ? 0.46 : 0.24);
      const desiredInterior =
        interiorWake *
        (enterRef.current.active
          ? 2.8 + enterEase * 7.2
          : isDoorHit
            ? isDarkTheme
              ? 4.4
              : 3.1
            : isDarkTheme
              ? 2.4
              : 1.4);
      interiorLight.intensity +=
        (desiredInterior - interiorLight.intensity) * smoothFactor(6.5);

      const desiredDoorGlass = enterRef.current.active
        ? 0.52
        : isDoorHit
          ? 0.28
          : isDarkTheme
            ? 0.18
            : 0.06;
      doorGlassMat.emissiveIntensity +=
        (desiredDoorGlass - doorGlassMat.emissiveIntensity) * smoothFactor(6.5);

      // Subtil contur hairline bronz pe portal la hover (zero inele neon!)
      const readyFactor = phaseProgress(buildElapsed, 6.22, 6.55);
      doorHaloMat.opacity =
        readyFactor * (enterRef.current.active ? 0 : isDoorHit ? 0.55 : 0.08);

      if (enterRef.current.active) {
        const camZ = baseCamZ + (0.08 - baseCamZ) * enterEase;
        const camY = baseCamY + (-0.28 - baseCamY) * enterEase;
        const camX = (enterStartCamX ?? baseCamX) * (1 - enterEase);
        camera.position.set(camX, camY, camZ);
        camera.fov = 38 + enterEase * 18;
        camera.updateProjectionMatrix();
        camera.lookAt(0, -0.25, -1.6);
      } else {
        const buildOrbit =
          prefersReduced || buildElapsed >= BUILD_DURATION_SEC
            ? 0
            : Math.sin((buildElapsed / BUILD_DURATION_SEC) * Math.PI) * 0.42;
        const parallaxFactor = prefersReduced ? 0 : isDoorHit ? 0.3 : 1;
        const desiredCamX =
          baseCamX + buildOrbit + hoverX * 0.42 * parallaxFactor;
        const desiredCamY = baseCamY - hoverY * 0.18 * parallaxFactor;
        const camSmooth = smoothFactor(4.5);
        camera.position.x += (desiredCamX - camera.position.x) * camSmooth;
        camera.position.y += (desiredCamY - camera.position.y) * camSmooth;
        camera.position.z += (baseCamZ - camera.position.z) * camSmooth;
        camera.lookAt(0, 0.35, 0.12);
      }

      renderer.render(scene, camera);
    }

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      canvasEl.removeEventListener("pointermove", onPointerMove);
      canvasEl.removeEventListener("pointerleave", onPointerLeave);
      canvasEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);

      oliveLeavesInstanced.dispose();
      disposeObject3D(scene);
      envRT.dispose();

      const localTextures = [
        contactShadowTex,
        travertineTex.map,
        travertineTex.bump,
        travertineTex.roughness,
        plasterTex.map,
        plasterTex.bump,
        plasterTex.roughness,
        walnutTex.map,
        walnutTex.bump,
        walnutTex.roughness,
        zincTex.map,
        zincTex.bump,
        zincTex.roughness,
        brushedMetalTex.bump,
        brushedMetalTex.roughness,
        esplanadeTex.map,
        esplanadeTex.bump,
        esplanadeTex.roughness,
        esplanadeTex.alpha,
        gravelTex.map,
        gravelTex.bump,
        wallWashTex,
        signTex,
      ];
      for (const tex of localTextures) {
        if (tex && !tex.userData?.shared) {
          tex.dispose();
        }
      }

      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [webglReady, prefersReduced, triggerEnterShop]);

  return (
    <section
      className={styles.viewport}
      aria-label="Intrarea în pavilionul 3D Târg Local"
    >
      <motion.div
        className={styles.stageShell}
        initial={false}
        animate={
          isEntering && !prefersReduced
            ? { scale: 1.06, opacity: 0.15 }
            : { scale: 1, opacity: 1 }
        }
        transition={{
          duration: ENTER_DURATION_MS / 1000,
          ease: [0.45, 0.05, 0.22, 1],
        }}
      >
        <div className={styles.stageGlow} aria-hidden="true" />

        {webglReady ? (
          <div
            className={styles.canvasLayer}
            aria-label="Pavilionul 3D Târg Local. Apasă pe ușă pentru a intra."
          >
            <div ref={mountRef} className={styles.canvasMount} />
            <button
              type="button"
              className={styles.srOnlyEnterBtn}
              onClick={triggerEnterShop}
              disabled={isEntering}
            >
              Deschide ușa și intră în Târg Local
            </button>
          </div>
        ) : (
          <div className={styles.fallbackStage}>
            <div className={styles.fallbackShopCard}>
              <div className={styles.fallbackAwning} aria-hidden="true" />
              <div className={styles.fallbackSign}>TÂRG LOCAL</div>
              <div className={styles.fallbackFacade}>
                <div className={styles.fallbackWindow}>
                  <IconPackage size={22} className={styles.metricIconAccent} />
                  <span>Obiecte reale de la vecini</span>
                </div>
                <button
                  type="button"
                  className={styles.fallbackDoorBtn}
                  onClick={triggerEnterShop}
                >
                  <IconArrowRight size={22} />
                  <span>Intră</span>
                </button>
                <div className={styles.fallbackWindow}>
                  <IconLeaf size={22} className={styles.metricIconSage} />
                  <span>Economie circulară</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {isEntering && !prefersReduced && (
          <motion.div
            className={styles.enterGoldenFlash}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.14, 0.98] }}
            exit={{ opacity: 0 }}
            transition={{
              duration: ENTER_DURATION_MS / 1000,
              times: [0, 0.56, 1],
              ease: EASE_EXPO,
            }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
    </section>
  );
}
