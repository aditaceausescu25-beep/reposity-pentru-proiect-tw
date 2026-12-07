import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  MODEL_LABELS,
  createProductMesh3D,
  detecteazaTipModel3D,
  disposeObject3D,
} from "../three/productModels.js";
import { IconCart, IconPackage, IconSparkles } from "./Icons.jsx";
import styles from "./CartScene3D.module.css";

const MAX_VISIBLE_3D = 10;
const DROP_START_Y = 4.35;
const BASKET_FLOOR_Y = 1.06;
const SECOND_LAYER_Y = 1.62;
const CAMERA_LOOK_Y = 1.18;
const DEFAULT_CAM_ELEV = 0.305;
const UP_AXIS = new THREE.Vector3(0, 1, 0);

function getProductTargetSize(totalVisible) {
  if (totalVisible <= 1) return 1.12;
  if (totalVisible <= 3) return 0.9;
  if (totalVisible <= 6) return 0.74;
  return 0.64;
}

function checkWebGLSupport() {
  if (typeof window === "undefined") return false;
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

function getPrefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function easeOutBounce(x) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) {
    return n1 * x * x;
  }
  if (x < 2 / d1) {
    const t = x - 1.5 / d1;
    return n1 * t * t + 0.75;
  }
  if (x < 2.5 / d1) {
    const t = x - 2.25 / d1;
    return n1 * t * t + 0.9375;
  }
  const t = x - 2.625 / d1;
  return n1 * t * t + 0.984375;
}

function hashString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function findItemIdFromObject(obj) {
  let curr = obj;
  while (curr) {
    if (curr.userData && curr.userData.itemId !== undefined) {
      return curr.userData.itemId;
    }
    curr = curr.parent;
  }
  return null;
}

/**
 * Calculează pozițiile produselor 3D strict în interiorul cuvei trapezoidale
 * din fața spătarului de nuc (x ∈ [-0.38, 0.68], z în interiorul trapezului).
 */
function getSlotLayout(index, totalCount, slotKey) {
  let x = 0.16;
  let z = 0;
  let layer = 0;

  if (totalCount === 1) {
    x = 0.16;
    z = 0;
  } else if (totalCount === 2) {
    const coords = [
      [-0.18, 0.2],
      [0.48, -0.18],
    ];
    [x, z] = coords[index] ?? [0.16, 0];
  } else if (totalCount === 3) {
    const coords = [
      [-0.28, 0.24],
      [-0.22, -0.24],
      [0.52, 0.0],
    ];
    [x, z] = coords[index] ?? [0.16, 0];
  } else if (totalCount === 4) {
    const coords = [
      [-0.32, 0.25],
      [-0.3, -0.25],
      [0.46, 0.21],
      [0.48, -0.21],
    ];
    [x, z] = coords[index] ?? [0.16, 0];
  } else if (totalCount >= 5) {
    const coords = [
      [-0.34, 0.26, 0],
      [0.14, 0.24, 0],
      [0.62, 0.18, 0],
      [-0.34, -0.26, 0],
      [0.16, -0.24, 0],
      [0.62, -0.18, 0],
      [-0.16, 0.18, 1],
      [0.36, -0.16, 1],
      [-0.14, -0.18, 1],
      [0.38, 0.16, 1],
    ];
    const preset = coords[index] ?? [0.16, 0, 1];
    x = preset[0];
    z = preset[1];
    layer = preset[2];
  }

  const h1 = hashString(slotKey);
  const h2 = hashString(`${slotKey}:rot`);
  const jitterX = (h1 - 0.5) * 0.045;
  const jitterZ = (h2 - 0.5) * 0.036;

  // Clamp strict în interiorul coșului (față de spătarul de nuc și pereții laterali)
  const clampedX = Math.max(-0.38, Math.min(0.68, x + jitterX));
  const tBasket = (clampedX - -1.12) / (1.2 - -1.12);
  const trapezoidHalfZ = 0.72 + (0.56 - 0.72) * tBasket;
  const maxSafeZ = Math.max(0.18, trapezoidHalfZ - 0.34);
  const clampedZ = Math.max(-maxSafeZ, Math.min(maxSafeZ, z + jitterZ));

  return {
    x: clampedX,
    z: clampedZ,
    layer,
    rotX: (h1 - 0.5) * 0.05,
    rotY: -0.38 + h2 * 1.05 + (index % 2 === 0 ? 0.18 : -0.16),
    rotZ: (h2 - 0.5) * 0.05,
  };
}

/**
 * Texturi PBR procedurale locale pentru căruciorul Boutique (eliberate la unmount).
 */
function createBrushedMetalTextures() {
  const size = 256;
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (rCtx && bCtx) {
    rCtx.fillStyle = "#b8b8b8";
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 1) {
      const n1 = Math.sin(y * 1.7 + 0.4) * 14 + Math.cos(y * 4.3) * 8;
      const n2 = Math.sin(y * 7.9 + 1.1) * 10;
      const rVal = Math.max(118, Math.min(224, Math.round(176 + n1)));
      const bVal = Math.max(96, Math.min(164, Math.round(128 + n2)));
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(0, y, size, 1);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(0, y, size, 1);
    }

    // Fine micro-scratches de șlefuire
    for (let i = 0; i < 160; i += 1) {
      const sy = (i * 37) % size;
      const sx = (i * 83) % size;
      const sw = 28 + (i % 64);
      rCtx.fillStyle =
        i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(40,40,40,0.08)";
      rCtx.fillRect(sx, sy, sw, 1);
      bCtx.fillStyle =
        i % 2 === 0 ? "rgba(210,210,210,0.12)" : "rgba(50,50,50,0.12)";
      bCtx.fillRect(sx, sy, sw, 1);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { roughnessMap, bumpMap };
}

function createWalnutWoodTextures() {
  const w = 512;
  const h = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  if (cCtx && rCtx && bCtx) {
    cCtx.fillStyle = "#563b27";
    cCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#9e9e9e";
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Fibre longitudinale organice de nuc afumat
    for (let i = 0; i < 110; i += 1) {
      const yBase = (i / 110) * h;
      const amp = 2.5 + (i % 5) * 1.4;
      const freq = 0.012 + (i % 4) * 0.004;
      const phase = i * 0.7;
      const isDark = i % 3 !== 0;

      cCtx.beginPath();
      rCtx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = yBase + Math.sin(x * freq + phase) * amp;
        if (x === 0) {
          cCtx.moveTo(x, yy);
          rCtx.moveTo(x, yy);
          bCtx.moveTo(x, yy);
        } else {
          cCtx.lineTo(x, yy);
          rCtx.lineTo(x, yy);
          bCtx.lineTo(x, yy);
        }
      }
      cCtx.strokeStyle = isDark
        ? "rgba(34, 20, 11, 0.34)"
        : "rgba(128, 92, 62, 0.22)";
      cCtx.lineWidth = 1.2 + (i % 3) * 0.85;
      cCtx.stroke();

      rCtx.strokeStyle = isDark
        ? "rgba(195, 195, 195, 0.26)"
        : "rgba(115, 115, 115, 0.2)";
      rCtx.lineWidth = 1.4;
      rCtx.stroke();

      bCtx.strokeStyle = isDark
        ? "rgba(86, 86, 86, 0.34)"
        : "rgba(164, 164, 164, 0.24)";
      bCtx.lineWidth = 1.2;
      bCtx.stroke();
    }

    // Micro-pori fini de lemn
    for (let p = 0; p < 340; p += 1) {
      const px = (p * 97) % w;
      const py = (p * 53) % h;
      const pw = 5 + (p % 11);
      cCtx.fillStyle = "rgba(22, 13, 7, 0.26)";
      cCtx.fillRect(px, py, pw, 1);
      bCtx.fillStyle = "rgba(54, 54, 54, 0.36)";
      bCtx.fillRect(px, py, pw, 1);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap, bumpMap };
}

function createRubberTreadBumpTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);

    // Striuri fine de rulare + granulație micro-mată
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = "#626262";
      ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = "#969696";
      ctx.fillRect(x + 2, 0, 1, h);
    }
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = "rgba(72,72,72,0.45)";
      ctx.fillRect(0, y, w, 2);
    }
    for (let i = 0; i < 620; i += 1) {
      const gx = (i * 61) % w;
      const gy = (i * 37) % h;
      ctx.fillStyle =
        i % 2 === 0 ? "rgba(168,168,168,0.22)" : "rgba(56,56,56,0.25)";
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  const bumpMap = new THREE.CanvasTexture(canvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1);
  return bumpMap;
}

function createEngravedPlaqueTexture(variant = "front") {
  const w = 512;
  const h = 160;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    if (variant === "front") {
      ctx.fillStyle = "#483121";
      ctx.fillRect(0, 0, w, h);

      // Ușor gradient de lemn afumat
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "rgba(255, 232, 200, 0.06)");
      grad.addColorStop(0.5, "rgba(0, 0, 0, 0)");
      grad.addColorStop(1, "rgba(18, 10, 6, 0.16)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Chenar gravat fin din bronz șampanie
      ctx.strokeStyle = "rgba(196, 160, 104, 0.72)";
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = "rgba(196, 160, 104, 0.28)";
      ctx.lineWidth = 1;
      ctx.strokeRect(22, 22, w - 44, h - 44);

      // Gravură „TÂRG LOCAL”
      ctx.fillStyle = "#d8ba84";
      ctx.font = '700 42px "Space Grotesk", "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TÂRG LOCAL", w / 2, h / 2 - 8);

      ctx.fillStyle = "rgba(216, 186, 132, 0.74)";
      ctx.font = '600 15px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText("SHOWROOM CIRCULAR", w / 2, h / 2 + 32);
    } else {
      ctx.fillStyle = "#f4efe6";
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(140, 98, 40, 0.42)";
      ctx.lineWidth = 3;
      ctx.strokeRect(12, 12, w - 24, h - 24);

      ctx.fillStyle = "#221d1a";
      ctx.font = '700 44px "Space Grotesk", "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TÂRG LOCAL", w / 2, h / 2 - 6);

      ctx.fillStyle = "#8c6228";
      ctx.fillRect(w / 2 - 96, h / 2 + 26, 192, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addBarBetween(parent, p1, p2, radius, material, radialSegments = 10) {
  const start = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const end = new THREE.Vector3(p2[0], p2[1], p2[2]);
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length();
  if (length < 0.0001) return null;

  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, radialSegments),
    material
  );
  mesh.position.addVectors(start, end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP_AXIS, dir.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCornerSphere(parent, pos, radius, material) {
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 12, 12),
    material
  );
  sphere.position.set(pos[0], pos[1], pos[2]);
  sphere.castShadow = true;
  parent.add(sphere);
  return sphere;
}

/**
 * Roată pivotantă boutique: anvelopă cu profil teșit LatheGeometry (R_max = 0.165 exact -> y_min = 0),
 * jantă adâncită din oțel satinat cu capac bronz, furcă curbată tip U & pivot espresso.
 */
function buildSwivelCaster(
  x,
  z,
  { rubberMat, chromeMat, espressoChassisMat, bronzeMat },
  swivelYaw = 0
) {
  const caster = new THREE.Group();
  caster.position.set(x, 0, z);

  const wheelRadius = 0.165;
  const wheelY = wheelRadius;
  const wheelOffsetX = -0.055;

  // Placă fixă pe șasiu + rulment vertical
  const swivelPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.088, 0.036, 20),
    espressoChassisMat
  );
  swivelPlate.position.set(0, 0.39, 0);
  swivelPlate.castShadow = true;
  caster.add(swivelPlate);

  const bearingNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.068, 0.052, 18),
    espressoChassisMat
  );
  bearingNeck.position.set(0, 0.346, 0);
  bearingNeck.castShadow = true;
  caster.add(bearingNeck);

  // Sub-grup pivotant (furcă U + roată) cu unghi natural de direcție pe roțile față
  const swivelAssembly = new THREE.Group();
  swivelAssembly.rotation.y = swivelYaw;
  caster.add(swivelAssembly);

  // Punte superioară a furcii sub rulment
  const forkCrown = new THREE.Mesh(
    new RoundedBoxGeometry(0.086, 0.026, 0.128, 2, 0.008),
    chromeMat
  );
  forkCrown.position.set(-0.006, 0.314, 0);
  forkCrown.castShadow = true;
  swivelAssembly.add(forkCrown);

  // Furcă curbată tip U curată din 2 brațe TubeGeometry + bucșe la ax
  for (const side of [-1, 1]) {
    const forkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.315, side * 0.044),
      new THREE.Vector3(wheelOffsetX * 0.35, 0.285, side * 0.064),
      new THREE.Vector3(wheelOffsetX * 0.85, 0.228, side * 0.066),
      new THREE.Vector3(wheelOffsetX, wheelY, side * 0.058),
    ]);
    const forkArm = new THREE.Mesh(
      new THREE.TubeGeometry(forkCurve, 14, 0.0145, 10, false),
      chromeMat
    );
    forkArm.castShadow = true;
    swivelAssembly.add(forkArm);

    const axleBoss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.022, 14),
      chromeMat
    );
    axleBoss.rotation.x = Math.PI / 2;
    axleBoss.position.set(wheelOffsetX, wheelY, side * 0.056);
    axleBoss.castShadow = true;
    swivelAssembly.add(axleBoss);
  }

  // Anvelopă teșită LatheGeometry cu R_max = 0.165 exact (zero penetrare sub podeaua y=0)
  const tirePoints = [
    new THREE.Vector2(0.098, -0.036),
    new THREE.Vector2(0.146, -0.036),
    new THREE.Vector2(0.16, -0.028),
    new THREE.Vector2(wheelRadius, -0.018),
    new THREE.Vector2(wheelRadius, 0.018),
    new THREE.Vector2(0.16, 0.028),
    new THREE.Vector2(0.146, 0.036),
    new THREE.Vector2(0.098, 0.036),
  ];
  const tire = new THREE.Mesh(new THREE.LatheGeometry(tirePoints, 32), rubberMat);
  tire.rotation.x = Math.PI / 2;
  tire.position.set(wheelOffsetX, wheelY, 0);
  tire.castShadow = true;
  swivelAssembly.add(tire);

  // Jantă adâncită (profil concav LatheGeometry) din oțel periat satinat
  const rimPoints = [
    new THREE.Vector2(0.04, -0.022),
    new THREE.Vector2(0.084, -0.024),
    new THREE.Vector2(0.099, -0.038),
    new THREE.Vector2(0.104, -0.035),
    new THREE.Vector2(0.104, 0.035),
    new THREE.Vector2(0.099, 0.038),
    new THREE.Vector2(0.084, 0.024),
    new THREE.Vector2(0.04, 0.022),
  ];
  const rim = new THREE.Mesh(new THREE.LatheGeometry(rimPoints, 26), chromeMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(wheelOffsetX, wheelY, 0);
  swivelAssembly.add(rim);

  // Capac central bronz șampanie mat + șurub ax espresso
  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.048, 0.072, 18),
    bronzeMat
  );
  hubCap.rotation.x = Math.PI / 2;
  hubCap.position.set(wheelOffsetX, wheelY, 0);
  swivelAssembly.add(hubCap);

  const axleBolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.142, 12),
    espressoChassisMat
  );
  axleBolt.rotation.x = Math.PI / 2;
  axleBolt.position.set(wheelOffsetX, wheelY, 0);
  swivelAssembly.add(axleBolt);

  return caster;
}

/**
 * Cărucior Boutique 3D arhitectural (identitate Alabaster, Espresso & Bronz Mat):
 * - Șasiu inferior din oțel espresso mat (#262220)
 * - Coș trapez din sârmă de oțel periat satinat (roughnessMap + bumpMap)
 * - Mâner, spătar și șezut din lemn de nuc afumat (MeshPhysicalMaterial clearcoat 0.22 + fibră)
 * - Colțare rotunjite, capace roți și plăcuțe gravate „TÂRG LOCAL”
 */
function buildBoutiqueCart3D() {
  const trolleyRoot = new THREE.Group();
  const wheelsGroup = new THREE.Group();
  const suspensionGroup = new THREE.Group();
  const itemsGroup = new THREE.Group();

  trolleyRoot.add(wheelsGroup);
  trolleyRoot.add(suspensionGroup);
  suspensionGroup.add(itemsGroup);

  const brushedTex = createBrushedMetalTextures();
  const walnutTex = createWalnutWoodTextures();
  const rubberBumpTex = createRubberTreadBumpTexture();
  const frontPlaqueTex = createEngravedPlaqueTexture("front");
  const emblemPlaqueTex = createEngravedPlaqueTexture("emblem");

  const ownedTextures = [
    brushedTex.roughnessMap,
    brushedTex.bumpMap,
    walnutTex.map,
    walnutTex.roughnessMap,
    walnutTex.bumpMap,
    rubberBumpTex,
    frontPlaqueTex,
    emblemPlaqueTex,
  ];

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    roughness: 0.24,
    metalness: 0.9,
    roughnessMap: brushedTex.roughnessMap,
    bumpMap: brushedTex.bumpMap,
    bumpScale: 0.004,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    roughness: 0.26,
    metalness: 0.88,
    roughnessMap: brushedTex.roughnessMap,
    bumpMap: brushedTex.bumpMap,
    bumpScale: 0.003,
  });
  const espressoChassisMat = new THREE.MeshStandardMaterial({
    color: 0x262220,
    roughness: 0.44,
    metalness: 0.62,
    roughnessMap: brushedTex.roughnessMap,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1b1918,
    roughness: 0.88,
    metalness: 0.04,
    bumpMap: rubberBumpTex,
    bumpScale: 0.014,
  });
  const walnutMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: walnutTex.map,
    roughnessMap: walnutTex.roughnessMap,
    bumpMap: walnutTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.34,
    transmission: 0,
  });
  const walnutDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0xbda796,
    map: walnutTex.map,
    roughnessMap: walnutTex.roughnessMap,
    bumpMap: walnutTex.bumpMap,
    bumpScale: 0.01,
    roughness: 0.62,
    metalness: 0.05,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
    transmission: 0,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xb5915a,
    roughness: 0.29,
    metalness: 0.84,
    roughnessMap: brushedTex.roughnessMap,
    bumpMap: brushedTex.bumpMap,
    bumpScale: 0.004,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.38,
    metalness: 0.04,
  });
  const frontPlaqueFaceMat = new THREE.MeshStandardMaterial({
    map: frontPlaqueTex,
    roughness: 0.42,
    metalness: 0.16,
  });
  const emblemFaceMat = new THREE.MeshStandardMaterial({
    map: emblemPlaqueTex,
    roughness: 0.36,
    metalness: 0.08,
  });

  // 1. 4 ROȚI PIVOTANTE (y = 0 exact, unghi ușor natural ±0.12 rad pe față)
  const wheelConfigs = [
    { x: -1.08, z: -0.7, yaw: 0 },
    { x: -1.08, z: 0.7, yaw: 0 },
    { x: 1.1, z: -0.52, yaw: 0.12 },
    { x: 1.1, z: 0.52, yaw: -0.12 },
  ];
  for (const { x: wx, z: wz, yaw } of wheelConfigs) {
    wheelsGroup.add(
      buildSwivelCaster(
        wx,
        wz,
        {
          rubberMat,
          chromeMat,
          espressoChassisMat,
          bronzeMat,
        },
        yaw
      )
    );
  }

  // 2. ȘASIU INFERIOR DIN OȚEL ESPRESSO MAT + GRILAJ SATINAT
  const chassisY = 0.425;
  const cRearX = -1.16;
  const cFrontX = 1.24;
  const cRearZ = 0.71;
  const cFrontZ = 0.52;

  const chassisCorners = [
    [cRearX, chassisY, -cRearZ],
    [cFrontX, chassisY, -cFrontZ],
    [cFrontX, chassisY, cFrontZ],
    [cRearX, chassisY, cRearZ],
  ];

  addBarBetween(suspensionGroup, chassisCorners[0], chassisCorners[1], 0.036, espressoChassisMat, 14);
  addBarBetween(suspensionGroup, chassisCorners[1], chassisCorners[2], 0.036, espressoChassisMat, 14);
  addBarBetween(suspensionGroup, chassisCorners[2], chassisCorners[3], 0.036, espressoChassisMat, 14);
  addBarBetween(
    suspensionGroup,
    [-0.86, chassisY, -0.68],
    [-0.86, chassisY, 0.68],
    0.03,
    espressoChassisMat,
    12
  );
  addCornerSphere(suspensionGroup, chassisCorners[1], 0.04, bronzeMat);
  addCornerSphere(suspensionGroup, chassisCorners[2], 0.04, bronzeMat);
  addCornerSphere(suspensionGroup, chassisCorners[0], 0.038, espressoChassisMat);
  addCornerSphere(suspensionGroup, chassisCorners[3], 0.038, espressoChassisMat);

  // Grilaj inferior
  const rackY = chassisY + 0.02;
  for (let i = -3; i <= 3; i += 1) {
    const frac = i / 3.5;
    addBarBetween(
      suspensionGroup,
      [-0.84, rackY, frac * 0.6],
      [1.18, rackY, frac * 0.45],
      0.011,
      wireMat,
      8
    );
  }
  for (const rx of [-0.36, 0.16, 0.68]) {
    const t = (rx - cRearX) / (cFrontX - cRearX);
    const halfZ = cRearZ + (cFrontZ - cRearZ) * t - 0.03;
    addBarBetween(
      suspensionGroup,
      [rx, rackY, -halfZ],
      [rx, rackY, halfZ],
      0.013,
      wireMat,
      8
    );
  }

  // Tampoane bronz mat rotunjite pe colțurile din față ale șasiului
  for (const side of [-1, 1]) {
    const lowerBumper = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 0.072, 0.098, 3, 0.016),
      bronzeMat
    );
    lowerBumper.position.set(cFrontX + 0.02, chassisY, side * cFrontZ);
    lowerBumper.rotation.y = side * -0.14;
    lowerBumper.castShadow = true;
    suspensionGroup.add(lowerBumper);
  }

  // 3. CADRU PRINCIPAL SPATE & SUPORȚI DIAGONALI
  const bRearX = -1.12;
  const bFrontX = 1.2;
  const bRearZ = 0.72;
  const bFrontZ = 0.56;
  const basketBottomY = 1.04;

  const tRearX = -1.28;
  const tFrontX = 1.48;
  const tRearZ = 0.85;
  const tFrontZ = 0.68;
  const basketTopY = 1.92;

  const handleX = -1.62;
  const handleY = 2.32;
  const handleHalfZ = 0.79;

  for (const side of [-1, 1]) {
    addBarBetween(
      suspensionGroup,
      [cRearX, chassisY, side * cRearZ],
      [bRearX - 0.02, basketBottomY, side * (bRearZ + 0.02)],
      0.034,
      espressoChassisMat,
      14
    );
    addBarBetween(
      suspensionGroup,
      [bRearX - 0.02, basketBottomY, side * (bRearZ + 0.02)],
      [tRearX, basketTopY, side * tRearZ],
      0.032,
      espressoChassisMat,
      14
    );
    addBarBetween(
      suspensionGroup,
      [tRearX, basketTopY, side * tRearZ],
      [handleX, handleY, side * handleHalfZ],
      0.032,
      espressoChassisMat,
      14
    );

    addBarBetween(
      suspensionGroup,
      [-0.58, chassisY, side * 0.66],
      [0.36, basketBottomY, side * 0.62],
      0.028,
      espressoChassisMat,
      12
    );
    addBarBetween(
      suspensionGroup,
      [0.12, chassisY, side * 0.6],
      [-0.82, basketBottomY, side * 0.7],
      0.022,
      espressoChassisMat,
      10
    );
  }

  addBarBetween(
    suspensionGroup,
    [0.36, basketBottomY - 0.02, -0.62],
    [0.36, basketBottomY - 0.02, 0.62],
    0.024,
    espressoChassisMat,
    12
  );
  addBarBetween(
    suspensionGroup,
    [-0.82, basketBottomY - 0.02, -0.7],
    [-0.82, basketBottomY - 0.02, 0.7],
    0.024,
    espressoChassisMat,
    12
  );

  // 4. COȘ TRAPEZ DIN SÂRMĂ DE OȚEL PERIAT SATINAT
  const getBasketCornersAt = (t) => {
    const rearX = bRearX + (tRearX - bRearX) * t;
    const frontX = bFrontX + (tFrontX - bFrontX) * t;
    const rearZ = bRearZ + (tRearZ - bRearZ) * t;
    const frontZ = bFrontZ + (tFrontZ - bFrontZ) * t;
    const y = basketBottomY + (basketTopY - basketBottomY) * t;
    return [
      [rearX, y, -rearZ],
      [frontX, y, -frontZ],
      [frontX, y, frontZ],
      [rearX, y, rearZ],
    ];
  };

  const addBasketPerimeter = (t, radius, material, withJoints = false) => {
    const pts = getBasketCornersAt(t);
    for (let i = 0; i < 4; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      addBarBetween(suspensionGroup, a, b, radius, material, 12);
      if (withJoints) {
        addCornerSphere(suspensionGroup, a, radius * 1.12, material);
      }
    }
  };

  addBasketPerimeter(0, 0.024, chromeMat, true);
  addBasketPerimeter(1, 0.03, chromeMat, true);

  const botC = getBasketCornersAt(0);
  const topC = getBasketCornersAt(1);
  for (let i = 0; i < 4; i += 1) {
    addBarBetween(suspensionGroup, botC[i], topC[i], 0.024, chromeMat, 12);
  }

  for (const t of [0.26, 0.54, 0.8]) {
    addBasketPerimeter(t, 0.0105, wireMat, false);
  }

  const sideSteps = 7;
  for (let i = 1; i < sideSteps; i += 1) {
    const u = i / sideSteps;
    const bx = bRearX + (bFrontX - bRearX) * u;
    const tx = tRearX + (tFrontX - tRearX) * u;
    const bz = bRearZ + (bFrontZ - bRearZ) * u;
    const tz = tRearZ + (tFrontZ - tRearZ) * u;

    addBarBetween(
      suspensionGroup,
      [bx, basketBottomY, -bz],
      [tx, basketTopY, -tz],
      0.01,
      wireMat,
      8
    );
    addBarBetween(
      suspensionGroup,
      [bx, basketBottomY, bz],
      [tx, basketTopY, tz],
      0.01,
      wireMat,
      8
    );
  }

  const endSteps = 5;
  for (let i = 1; i < endSteps; i += 1) {
    const u = -1 + (2 * i) / endSteps;
    addBarBetween(
      suspensionGroup,
      [bFrontX, basketBottomY, u * bFrontZ],
      [tFrontX, basketTopY, u * tFrontZ],
      0.01,
      wireMat,
      8
    );
    addBarBetween(
      suspensionGroup,
      [bRearX, basketBottomY, u * bRearZ],
      [tRearX, basketTopY, u * tRearZ],
      0.01,
      wireMat,
      8
    );
  }

  const floorLongSteps = 7;
  for (let i = 1; i < floorLongSteps; i += 1) {
    const u = -1 + (2 * i) / floorLongSteps;
    addBarBetween(
      suspensionGroup,
      [bRearX, basketBottomY, u * bRearZ],
      [bFrontX, basketBottomY, u * bFrontZ],
      0.01,
      wireMat,
      8
    );
  }
  const floorCrossSteps = 6;
  for (let i = 1; i < floorCrossSteps; i += 1) {
    const u = i / floorCrossSteps;
    const fx = bRearX + (bFrontX - bRearX) * u;
    const fz = bRearZ + (bFrontZ - bRearZ) * u;
    addBarBetween(
      suspensionGroup,
      [fx, basketBottomY, -fz],
      [fx, basketBottomY, fz],
      0.01,
      wireMat,
      8
    );
  }

  // 5. COLȚARE DE PROTECȚIE BRONZ MAT ROTUNJITE + PLĂCUȚĂ FRONTALĂ GRAVATĂ „TÂRG LOCAL”
  for (const side of [-1, 1]) {
    const topBumper = new THREE.Mesh(
      new RoundedBoxGeometry(0.135, 0.135, 0.135, 3, 0.024),
      bronzeMat
    );
    topBumper.position.set(tFrontX + 0.01, basketTopY - 0.02, side * tFrontZ);
    topBumper.castShadow = true;
    suspensionGroup.add(topBumper);

    const botBumper = new THREE.Mesh(
      new RoundedBoxGeometry(0.105, 0.095, 0.105, 3, 0.018),
      bronzeMat
    );
    botBumper.position.set(bFrontX + 0.01, basketBottomY + 0.01, side * bFrontZ);
    botBumper.castShadow = true;
    suspensionGroup.add(botBumper);

    const rearCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.105, 0.105, 0.105, 3, 0.018),
      bronzeMat
    );
    rearCap.position.set(tRearX, basketTopY, side * tRearZ);
    rearCap.castShadow = true;
    suspensionGroup.add(rearCap);
  }

  const frontPlaque = new THREE.Mesh(
    new RoundedBoxGeometry(0.036, 0.175, 0.56, 3, 0.008),
    walnutMat
  );
  frontPlaque.position.set(tFrontX - 0.015, basketTopY - 0.13, 0);
  frontPlaque.rotation.z = -0.28;
  frontPlaque.castShadow = true;
  suspensionGroup.add(frontPlaque);

  const frontPlaqueEngraving = new THREE.Mesh(
    new THREE.PlaneGeometry(0.51, 0.148),
    frontPlaqueFaceMat
  );
  frontPlaqueEngraving.rotation.y = Math.PI / 2;
  frontPlaqueEngraving.position.set(0.0195, 0, 0);
  frontPlaque.add(frontPlaqueEngraving);

  // 6. COMPARTIMENT / ȘEZUT RABATABIL DIN LEMN DE NUC AFUMAT (LA SPATE)
  const childSeatGroup = new THREE.Group();
  const seatY = 1.48;
  const seatBackX = -0.82;
  const seatRearX = -1.2;

  const seatBase = new THREE.Mesh(
    new RoundedBoxGeometry(0.4, 0.042, 1.38, 3, 0.01),
    walnutMat
  );
  seatBase.position.set(-1.01, seatY, 0);
  seatBase.rotation.z = 0.05;
  seatBase.castShadow = true;
  childSeatGroup.add(seatBase);

  for (let i = -3; i <= 3; i += 1) {
    const rib = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.018, 0.044, 2, 0.005),
      walnutDarkMat
    );
    rib.position.set(-1.01, seatY + 0.025, i * 0.18);
    childSeatGroup.add(rib);
  }

  const backrest = new THREE.Mesh(
    new RoundedBoxGeometry(0.044, 0.42, 1.36, 3, 0.01),
    walnutMat
  );
  backrest.position.set(seatBackX, seatY + 0.21, 0);
  backrest.rotation.z = -0.14;
  backrest.castShadow = true;
  childSeatGroup.add(backrest);

  addBarBetween(
    childSeatGroup,
    [seatBackX + 0.03, basketTopY - 0.04, -0.78],
    [seatBackX + 0.03, basketTopY - 0.04, 0.78],
    0.018,
    bronzeMat,
    10
  );

  const legDividerCenter = new THREE.Mesh(
    new RoundedBoxGeometry(0.038, 0.28, 0.14, 2, 0.008),
    walnutDarkMat
  );
  legDividerCenter.position.set(seatRearX, seatY + 0.15, 0);
  legDividerCenter.rotation.z = 0.14;
  childSeatGroup.add(legDividerCenter);

  for (const side of [-1, 1]) {
    const sideGuard = new THREE.Mesh(
      new RoundedBoxGeometry(0.038, 0.28, 0.24, 2, 0.008),
      walnutDarkMat
    );
    sideGuard.position.set(seatRearX, seatY + 0.15, side * 0.56);
    sideGuard.rotation.z = 0.14;
    childSeatGroup.add(sideGuard);
  }

  const seatTopGuard = new THREE.Mesh(
    new RoundedBoxGeometry(0.058, 0.062, 1.44, 3, 0.012),
    walnutMat
  );
  seatTopGuard.position.set(seatRearX - 0.03, seatY + 0.34, 0);
  seatTopGuard.castShadow = true;
  childSeatGroup.add(seatTopGuard);

  suspensionGroup.add(childSeatGroup);

  // 7. MÂNER TUBULAR DIN NUC AFUMAT + MANȘOANE BRONZ + EMBLEMĂ GRAVATĂ „TÂRG LOCAL”
  const handleTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, handleHalfZ * 2 + 0.04, 24),
    walnutMat
  );
  handleTube.rotation.x = Math.PI / 2;
  handleTube.position.set(handleX, handleY, 0);
  handleTube.castShadow = true;
  suspensionGroup.add(handleTube);

  for (const side of [-1, 1]) {
    const endCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.088, 18),
      bronzeMat
    );
    endCap.rotation.x = Math.PI / 2;
    endCap.position.set(handleX, handleY, side * (handleHalfZ + 0.01));
    endCap.castShadow = true;
    suspensionGroup.add(endCap);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.11, 14),
      espressoChassisMat
    );
    collar.position.set(handleX + 0.06, handleY - 0.08, side * handleHalfZ);
    collar.rotation.z = 0.72;
    suspensionGroup.add(collar);
  }

  const emblemHousing = new THREE.Mesh(
    new RoundedBoxGeometry(0.108, 0.148, 0.54, 3, 0.018),
    espressoChassisMat
  );
  emblemHousing.position.set(handleX + 0.035, handleY + 0.02, 0);
  emblemHousing.rotation.z = -0.32;
  emblemHousing.castShadow = true;
  suspensionGroup.add(emblemHousing);

  const emblemPlate = new THREE.Mesh(
    new RoundedBoxGeometry(0.022, 0.108, 0.45, 2, 0.005),
    ivoryMat
  );
  emblemPlate.position.set(handleX - 0.022, handleY + 0.038, 0);
  emblemPlate.rotation.z = -0.32;
  suspensionGroup.add(emblemPlate);

  const emblemEngraving = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.094),
    emblemFaceMat
  );
  emblemEngraving.rotation.y = -Math.PI / 2;
  emblemEngraving.position.set(-0.0125, 0, 0);
  emblemPlate.add(emblemEngraving);

  // Jeton boutique rotunjit (coin lock discret în espresso & bronz)
  const coinBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.145, 0.135, 0.165, 3, 0.02),
    espressoChassisMat
  );
  coinBox.position.set(handleX + 0.055, handleY - 0.02, 0.5);
  coinBox.castShadow = true;
  suspensionGroup.add(coinBox);

  const coinSlot = new THREE.Mesh(
    new RoundedBoxGeometry(0.035, 0.06, 0.022, 2, 0.004),
    walnutDarkMat
  );
  coinSlot.position.set(handleX - 0.015, handleY + 0.01, 0.5);
  suspensionGroup.add(coinSlot);

  const coinMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.046, 0.014, 20),
    bronzeMat
  );
  coinMesh.rotation.x = Math.PI / 2;
  coinMesh.position.set(handleX - 0.038, handleY + 0.01, 0.5);
  suspensionGroup.add(coinMesh);

  const chainLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.05, 0.01, 8, 18),
    bronzeMat
  );
  chainLoop.position.set(handleX + 0.06, handleY - 0.13, 0.5);
  suspensionGroup.add(chainLoop);

  return { trolleyRoot, suspensionGroup, itemsGroup, ownedTextures };
}

function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, "rgba(20, 17, 15, 0.34)");
    grad.addColorStop(0.54, "rgba(20, 17, 15, 0.14)");
    grad.addColorStop(1, "rgba(20, 17, 15, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Podea de studio arhitecturală cu shadow-catcher real (PCFSoftShadowMap)
 * + inel subțire din bronz mat și umbre de contact sub cele 4 roți.
 */
function buildStudioFloor3D() {
  const floorGroup = new THREE.Group();

  const floorDiscMat = new THREE.MeshStandardMaterial({
    color: 0xf1eee9,
    roughness: 0.84,
    metalness: 0.02,
  });
  const floorRimMat = new THREE.MeshStandardMaterial({
    color: 0xe0dad0,
    roughness: 0.65,
    metalness: 0.12,
  });
  const bronzeRingMat = new THREE.MeshStandardMaterial({
    color: 0xb5915a,
    roughness: 0.34,
    metalness: 0.72,
  });

  const floorDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.85, 2.94, 0.056, 72),
    floorDiscMat
  );
  floorDisc.position.y = -0.029;
  floorDisc.receiveShadow = false;
  floorGroup.add(floorDisc);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.84, 0.014, 12, 72),
    floorRimMat
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -0.002;
  floorGroup.add(outerRing);

  const bronzeRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.42, 0.009, 10, 72),
    bronzeRingMat
  );
  bronzeRing.rotation.x = Math.PI / 2;
  bronzeRing.position.y = -0.001;
  floorGroup.add(bronzeRing);

  // Singurul receptor de umbră direcțională reală (evită dublarea umbrei pe floorDisc)
  const shadowCatcherMat = new THREE.ShadowMaterial({
    opacity: 0.22,
    depthWrite: false,
  });
  const shadowCatcher = new THREE.Mesh(
    new THREE.CircleGeometry(2.82, 64),
    shadowCatcherMat
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = 0.002;
  shadowCatcher.receiveShadow = true;
  floorGroup.add(shadowCatcher);

  // Umbră moale AO ovală sub șasiu + 4 umbre fine de contact sub roți
  const shadowTexture = createContactShadowTexture();
  const chassisAoMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const chassisAoShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 1.85),
    chassisAoMat
  );
  chassisAoShadow.rotation.x = -Math.PI / 2;
  chassisAoShadow.position.set(0.02, 0.0025, 0);
  floorGroup.add(chassisAoShadow);

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });

  const wheelShadowCoords = [
    [-1.13, -0.7],
    [-1.13, 0.7],
    [1.05, -0.52],
    [1.05, 0.52],
  ];
  for (const [sx, sz] of wheelShadowCoords) {
    const wheelShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.42),
      contactShadowMat
    );
    wheelShadow.rotation.x = -Math.PI / 2;
    wheelShadow.position.set(sx, 0.0032, sz);
    floorGroup.add(wheelShadow);
  }

  return {
    floorGroup,
    floorDiscMat,
    floorRimMat,
    bronzeRingMat,
    shadowCatcherMat,
    chassisAoMat,
    contactShadowMat,
    shadowTexture,
  };
}

function IconOrbit({ size = 14, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

export default function CartScene3D({
  cos = [],
  highlightedId = null,
  onHoverItem,
  onSelectItem,
}) {
  const [webglSupported] = useState(() => checkWebGLSupport());
  const [reducedMotion, setReducedMotion] = useState(() =>
    getPrefersReducedMotion()
  );
  const [autoRotate, setAutoRotate] = useState(() => !getPrefersReducedMotion());
  const [dragging, setDragging] = useState(false);
  const [hoveringItem3D, setHoveringItem3D] = useState(false);

  const containerRef = useRef(null);
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const autoRotateRef = useRef(autoRotate);
  const reducedMotionRef = useRef(reducedMotion);
  const highlightedIdRef = useRef(highlightedId);
  const onHoverItemRef = useRef(onHoverItem);
  const onSelectItemRef = useRef(onSelectItem);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    highlightedIdRef.current = highlightedId;
    if (engineRef.current && reducedMotionRef.current) {
      engineRef.current.applyStaticHighlight();
      engineRef.current.renderOnce();
    }
  }, [highlightedId]);

  useEffect(() => {
    onHoverItemRef.current = onHoverItem;
  }, [onHoverItem]);

  useEffect(() => {
    onSelectItemRef.current = onSelectItem;
  }, [onSelectItem]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    if (engineRef.current) {
      engineRef.current.applyStaticHighlight();
      engineRef.current.renderOnce();
    }
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (event) => {
      setReducedMotion(event.matches);
      if (event.matches) {
        setAutoRotate(false);
      }
    };
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  const { expandedSlots, totalBucati, overflowCount, legendItems } = useMemo(() => {
    const slots = [];
    const legend = [];
    let total = 0;

    for (const item of cos) {
      const qty = Math.max(1, Number(item.cantitate) || 1);
      total += qty;
      const modelType = detecteazaTipModel3D(item);
      legend.push({
        id: item.id,
        titlu: item.titlu ?? "Produs",
        cantitate: qty,
        eticheta: item.eticheta ?? "Vanzare",
        modelLabel: MODEL_LABELS[modelType] ?? MODEL_LABELS.generic,
      });

      for (let copyIdx = 0; copyIdx < qty; copyIdx += 1) {
        if (slots.length < MAX_VISIBLE_3D) {
          slots.push({
            slotKey: `${item.id}::${copyIdx}`,
            item,
            modelType,
          });
        }
      }
    }

    return {
      expandedSlots: slots,
      totalBucati: total,
      overflowCount: Math.max(0, total - MAX_VISIBLE_3D),
      legendItems: legend,
    };
  }, [cos]);

  const isEmpty = cos.length === 0;

  // Inițializare scenă Three.js + RoomEnvironment PBR + Raycaster + Shadows (60fps)
  useEffect(() => {
    if (!webglSupported) return undefined;
    const mountEl = mountRef.current;
    const wrapEl = containerRef.current;
    if (!mountEl || !wrapEl) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Mediu PBR realist de studio (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;

    const initialW = Math.max(1, mountEl.clientWidth);
    const initialH = Math.max(1, mountEl.clientHeight);
    const camera = new THREE.PerspectiveCamera(
      34,
      initialW / initialH,
      0.1,
      48
    );
    const computeCameraDist = (w) => {
      if (w < 460) return 8.2;
      if (w < 680) return 7.45;
      return 6.76;
    };
    const initialDist = computeCameraDist(initialW);
    camera.position.set(
      0,
      CAMERA_LOOK_Y + initialDist * Math.sin(DEFAULT_CAM_ELEV),
      initialDist * Math.cos(DEFAULT_CAM_ELEV)
    );
    camera.lookAt(0, CAMERA_LOOK_Y, 0);
    renderer.setSize(initialW, initialH, false);

    // Iluminare neutră de showroom (Alabaster & Champagne) + umbră soft reală
    const hemiLight = new THREE.HemisphereLight(0xfcfaf6, 0xd8d2c8, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ec, 1.85);
    keyLight.position.set(5.2, 8.6, 5.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -3.4;
    keyLight.shadow.camera.right = 3.4;
    keyLight.shadow.camera.top = 3.8;
    keyLight.shadow.camera.bottom = -2.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xedeae4, 0.62);
    fillLight.position.set(-5.6, 4.4, 3.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf2e1c7, 0.78);
    rimLight.position.set(-2.4, 5.2, -6.2);
    scene.add(rimLight);

    // Turntable 360° strict orizontal (elevația se face din cameră -> orizont stabil)
    const turntable = new THREE.Group();
    turntable.rotation.set(0, -0.58, 0);
    scene.add(turntable);

    const {
      floorGroup,
      floorDiscMat,
      floorRimMat,
      bronzeRingMat,
      shadowCatcherMat,
      chassisAoMat,
      contactShadowMat,
      shadowTexture,
    } = buildStudioFloor3D();
    turntable.add(floorGroup);

    const { trolleyRoot, suspensionGroup, itemsGroup, ownedTextures } =
      buildBoutiqueCart3D();
    turntable.add(trolleyRoot);

    // Lumină caldă de focus deasupra produsului evidențiat (sync 3-way)
    const focusLight = new THREE.PointLight(0xf6dfb8, 0, 3.8, 2);
    focusLight.position.set(0.2, 2.6, 0);
    suspensionGroup.add(focusLight);

    const applyTheme = (isDark) => {
      if (isDark) {
        scene.environmentIntensity = 0.64;
        hemiLight.color.setHex(0xe8e3dc);
        hemiLight.groundColor.setHex(0x1e1b18);
        hemiLight.intensity = 0.82;
        keyLight.color.setHex(0xffefe0);
        keyLight.intensity = 2.05;
        fillLight.color.setHex(0xcfc8be);
        fillLight.intensity = 0.56;
        rimLight.color.setHex(0xdfb97e);
        rimLight.intensity = 1.05;

        floorDiscMat.color.setHex(0x1f1c19);
        floorRimMat.color.setHex(0x322d28);
        bronzeRingMat.color.setHex(0xc49f66);
        shadowCatcherMat.opacity = 0.34;
        chassisAoMat.opacity = 0.32;
        contactShadowMat.opacity = 0.58;
      } else {
        scene.environmentIntensity = 0.72;
        hemiLight.color.setHex(0xfefcf9);
        hemiLight.groundColor.setHex(0xdcd6cc);
        hemiLight.intensity = 0.96;
        keyLight.color.setHex(0xfff7ec);
        keyLight.intensity = 1.85;
        fillLight.color.setHex(0xece9e2);
        fillLight.intensity = 0.62;
        rimLight.color.setHex(0xebd8bb);
        rimLight.intensity = 0.76;

        floorDiscMat.color.setHex(0xf2efe9);
        floorRimMat.color.setHex(0xe0dad0);
        bronzeRingMat.color.setHex(0xb5915a);
        shadowCatcherMat.opacity = 0.22;
        chassisAoMat.opacity = 0.36;
        contactShadowMat.opacity = 0.68;
      }
      renderer.render(scene, camera);
    };

    const readIsDark = () =>
      document.documentElement.getAttribute("data-theme") === "dark";
    applyTheme(readIsDark());

    const themeObserver = new MutationObserver(() => {
      applyTheme(readIsDark());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    // Stare interactivă & fizică suspensie cărucior
    const state = {
      slotMap: new Map(),
      targetRotY: -0.58,
      rotY: -0.58,
      targetElev: DEFAULT_CAM_ELEV,
      elev: DEFAULT_CAM_ELEV,
      camDist: initialDist,
      isDragging: false,
      downX: 0,
      downY: 0,
      dragDistance: 0,
      lastX: 0,
      lastY: 0,
      hoveredItemId: null,
      recoilPos: 0,
      recoilVel: 0,
      pitchPos: 0,
      pitchVel: 0,
      isVisible: true,
      elapsed: 0,
    };

    const applyCameraOrbit = () => {
      camera.position.set(
        0,
        CAMERA_LOOK_Y + state.camDist * Math.sin(state.elev),
        state.camDist * Math.cos(state.elev)
      );
      camera.lookAt(0, CAMERA_LOOK_Y, 0);
    };

    const renderOnce = () => {
      renderer.render(scene, camera);
    };

    const applyStaticHighlight = () => {
      const targetId = highlightedIdRef.current;
      let focusTarget = null;
      state.slotMap.forEach((entry) => {
        const isHi =
          targetId !== null && String(entry.itemId) === String(targetId);
        entry.highlightLift = isHi ? 0.16 : 0;
        entry.highlightScale = isHi ? 1.07 : 1;
        entry.currentBaseScale = entry.targetBaseScale;
        if (!entry.dropping) {
          entry.mesh.position.set(
            entry.targetX,
            entry.targetY + entry.highlightLift,
            entry.targetZ
          );
          entry.mesh.scale.setScalar(
            entry.currentBaseScale * entry.highlightScale
          );
        }
        if (isHi && !focusTarget) {
          focusTarget = entry;
        }
      });
      if (focusTarget) {
        focusLight.position.set(
          focusTarget.targetX,
          focusTarget.targetY + 0.85,
          focusTarget.targetZ
        );
        focusLight.intensity = 2.2;
      } else {
        focusLight.intensity = 0;
      }
    };

    engineRef.current = {
      itemsGroup,
      state,
      renderOnce,
      applyStaticHighlight,
    };

    const pickItemIdAtEvent = (event) => {
      if (state.slotMap.size === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(itemsGroup.children, true);
      if (hits.length === 0) return null;
      return findItemIdFromObject(hits[0].object);
    };

    const onPointerDown = (event) => {
      state.isDragging = true;
      state.downX = event.clientX;
      state.downY = event.clientY;
      state.dragDistance = 0;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      setDragging(true);
      if (wrapEl.setPointerCapture) {
        try {
          wrapEl.setPointerCapture(event.pointerId);
        } catch {
          // ignore if capture is unsupported
        }
      }
    };

    const onPointerMove = (event) => {
      if (state.isDragging) {
        const dx = event.clientX - state.lastX;
        const dy = event.clientY - state.lastY;
        state.lastX = event.clientX;
        state.lastY = event.clientY;
        state.dragDistance = Math.hypot(
          event.clientX - state.downX,
          event.clientY - state.downY
        );
        state.targetRotY += dx * 0.0095;
        state.targetElev = Math.max(
          0.16,
          Math.min(0.76, state.targetElev + dy * 0.0065)
        );
        if (reducedMotionRef.current) {
          state.rotY = state.targetRotY;
          state.elev = state.targetElev;
          turntable.rotation.set(0, state.rotY, 0);
          applyCameraOrbit();
          renderOnce();
        }
        return;
      }

      if (event.pointerType && event.pointerType !== "mouse") return;
      const hitId = pickItemIdAtEvent(event);
      if (hitId !== state.hoveredItemId) {
        state.hoveredItemId = hitId;
        setHoveringItem3D(hitId !== null);
        if (onHoverItemRef.current) {
          onHoverItemRef.current(hitId);
        }
      }
    };

    const onPointerUp = (event) => {
      if (!state.isDragging) return;
      const wasClick = state.dragDistance < 6;
      state.isDragging = false;
      setDragging(false);
      if (wrapEl.releasePointerCapture) {
        try {
          wrapEl.releasePointerCapture(event.pointerId);
        } catch {
          // ignore if not captured
        }
      }
      if (wasClick) {
        const hitId = pickItemIdAtEvent(event);
        if (hitId !== null && onSelectItemRef.current) {
          onSelectItemRef.current(hitId);
        }
      }
    };

    const onPointerLeave = () => {
      if (state.hoveredItemId !== null) {
        state.hoveredItemId = null;
        setHoveringItem3D(false);
        if (onHoverItemRef.current) {
          onHoverItemRef.current(null);
        }
      }
    };

    wrapEl.addEventListener("pointerdown", onPointerDown);
    wrapEl.addEventListener("pointermove", onPointerMove);
    wrapEl.addEventListener("pointerup", onPointerUp);
    wrapEl.addEventListener("pointercancel", onPointerUp);
    wrapEl.addEventListener("pointerleave", onPointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      state.camDist = computeCameraDist(w);
      applyCameraOrbit();
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderOnce();
    });
    resizeObserver.observe(mountEl);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || !state.isVisible) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      state.elapsed += dt;

      const reduced = reducedMotionRef.current;

      if (!reduced) {
        if (autoRotateRef.current && !state.isDragging) {
          state.targetRotY += dt * 0.28;
        }

        const rotLerp = 1 - Math.exp(-8.5 * dt);
        state.rotY += (state.targetRotY - state.rotY) * rotLerp;
        state.elev += (state.targetElev - state.elev) * rotLerp;
        turntable.rotation.set(0, state.rotY, 0);
        applyCameraOrbit();

        const posLerp = 1 - Math.exp(-10 * dt);
        const hiTargetId = highlightedIdRef.current;
        let focusEntry = null;

        state.slotMap.forEach((slotEntry) => {
          const { mesh } = slotEntry;
          const isHighlighted =
            hiTargetId !== null &&
            String(slotEntry.itemId) === String(hiTargetId);
          const goalLift = isHighlighted ? 0.16 : 0;
          const goalScale = isHighlighted ? 1.07 : 1;

          slotEntry.highlightLift +=
            (goalLift - slotEntry.highlightLift) * posLerp;
          slotEntry.highlightScale +=
            (goalScale - slotEntry.highlightScale) * posLerp;
          slotEntry.currentBaseScale +=
            (slotEntry.targetBaseScale - slotEntry.currentBaseScale) * posLerp;

          if (isHighlighted && !focusEntry) {
            focusEntry = slotEntry;
          }

          if (slotEntry.dropping) {
            slotEntry.dropElapsed += dt;
            if (slotEntry.dropElapsed < slotEntry.dropDelay) {
              mesh.visible = false;
              return;
            }
            mesh.visible = true;
            const u = Math.min(
              1,
              (slotEntry.dropElapsed - slotEntry.dropDelay) /
                slotEntry.dropDuration
            );
            const bounced = easeOutBounce(u);

            if (!slotEntry.impactTriggered && u >= 1 / 2.75) {
              slotEntry.impactTriggered = true;
              state.recoilVel = Math.max(-2.6, state.recoilVel - 1.38);
              state.pitchVel = Math.max(
                -1.1,
                Math.min(1.1, state.pitchVel - slotEntry.targetX * 0.45)
              );
            }

            mesh.position.x = slotEntry.targetX;
            mesh.position.z = slotEntry.targetZ;
            mesh.position.y =
              slotEntry.startY + (slotEntry.targetY - slotEntry.startY) * bounced;

            const scaleIn = Math.min(1, u * 5.2);
            const s =
              (0.68 + 0.32 * scaleIn) *
              slotEntry.currentBaseScale *
              slotEntry.highlightScale;
            mesh.scale.set(s, s, s);

            const spinEase = 1 - Math.pow(1 - u, 3);
            mesh.rotation.set(
              slotEntry.startRotX +
                (slotEntry.targetRotX - slotEntry.startRotX) * spinEase,
              slotEntry.startRotY +
                (slotEntry.targetRotY - slotEntry.startRotY) * spinEase,
              slotEntry.startRotZ +
                (slotEntry.targetRotZ - slotEntry.startRotZ) * spinEase
            );

            if (u >= 1) {
              slotEntry.dropping = false;
              mesh.scale.setScalar(
                slotEntry.currentBaseScale * slotEntry.highlightScale
              );
              mesh.position.set(
                slotEntry.targetX,
                slotEntry.targetY + slotEntry.highlightLift,
                slotEntry.targetZ
              );
              mesh.rotation.set(
                slotEntry.targetRotX,
                slotEntry.targetRotY,
                slotEntry.targetRotZ
              );
            }
          } else {
            mesh.visible = true;
            mesh.scale.setScalar(
              slotEntry.currentBaseScale * slotEntry.highlightScale
            );
            mesh.position.x += (slotEntry.targetX - mesh.position.x) * posLerp;
            mesh.position.y +=
              (slotEntry.targetY + slotEntry.highlightLift - mesh.position.y) *
              posLerp;
            mesh.position.z += (slotEntry.targetZ - mesh.position.z) * posLerp;
            mesh.rotation.x +=
              (slotEntry.targetRotX - mesh.rotation.x) * posLerp;
            mesh.rotation.y +=
              (slotEntry.targetRotY - mesh.rotation.y) * posLerp;
            mesh.rotation.z +=
              (slotEntry.targetRotZ - mesh.rotation.z) * posLerp;
          }
        });

        // Focalizare lumină caldă de studio spre obiectul evidențiat
        const lightLerp = 1 - Math.exp(-9 * dt);
        if (focusEntry) {
          focusLight.position.x +=
            (focusEntry.targetX - focusLight.position.x) * lightLerp;
          focusLight.position.y +=
            (focusEntry.targetY + 0.88 - focusLight.position.y) * lightLerp;
          focusLight.position.z +=
            (focusEntry.targetZ - focusLight.position.z) * lightLerp;
          focusLight.intensity += (2.35 - focusLight.intensity) * lightLerp;
        } else {
          focusLight.intensity += (0 - focusLight.intensity) * lightLerp;
        }

        // Recul elastic pe suspensie (roțile rămân plantate pe podea)
        const stiffness = 160;
        const damping = 13;
        const accel = -stiffness * state.recoilPos - damping * state.recoilVel;
        state.recoilVel += accel * dt;
        state.recoilPos += state.recoilVel * dt;

        const pitchAccel = -120 * state.pitchPos - 11 * state.pitchVel;
        state.pitchVel += pitchAccel * dt;
        state.pitchPos += state.pitchVel * dt;

        if (
          Math.abs(state.recoilPos) < 0.0005 &&
          Math.abs(state.recoilVel) < 0.001
        ) {
          state.recoilPos = 0;
          state.recoilVel = 0;
        }
        if (
          Math.abs(state.pitchPos) < 0.0004 &&
          Math.abs(state.pitchVel) < 0.001
        ) {
          state.pitchPos = 0;
          state.pitchVel = 0;
        }

        const dip = Math.max(-0.12, Math.min(0.06, state.recoilPos));
        suspensionGroup.position.y = dip;
        suspensionGroup.rotation.z = Math.max(
          -0.045,
          Math.min(0.045, state.pitchPos)
        );
        const squash = Math.max(-0.045, Math.min(0.03, dip * 0.35));
        suspensionGroup.scale.set(
          1 - squash * 0.28,
          1 + squash,
          1 - squash * 0.28
        );
      }

      renderer.render(scene, camera);
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        state.isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(wrapEl);

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      wrapEl.removeEventListener("pointerdown", onPointerDown);
      wrapEl.removeEventListener("pointermove", onPointerMove);
      wrapEl.removeEventListener("pointerup", onPointerUp);
      wrapEl.removeEventListener("pointercancel", onPointerUp);
      wrapEl.removeEventListener("pointerleave", onPointerLeave);

      state.slotMap.clear();
      engineRef.current = null;

      scene.environment = null;
      disposeObject3D(scene);
      ownedTextures.forEach((tex) => {
        if (tex && !tex.userData?.shared) {
          tex.dispose();
        }
      });
      shadowTexture.dispose();
      envRT.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, [webglSupported]);

  // Sincronizare LIVE a produselor 3D din interiorul căruciorului Boutique
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const { itemsGroup, state, renderOnce, applyStaticHighlight } = engine;
    const activeKeys = new Set(expandedSlots.map((slot) => slot.slotKey));

    // 1. Elimină obiectele 3D scoase din coș (păstrând texturile shared)
    for (const [key, entry] of state.slotMap.entries()) {
      if (!activeKeys.has(key)) {
        itemsGroup.remove(entry.mesh);
        disposeObject3D(entry.mesh);
        state.slotMap.delete(key);
      }
    }

    // 2. Adaugă obiectele noi cu cădere + bounce, aliniere exactă după -box.min.y și scalare adaptivă
    let newlyAddedIndex = 0;
    const totalVisible = expandedSlots.length;
    const reduced = reducedMotionRef.current;
    const productTargetSize = getProductTargetSize(totalVisible);

    expandedSlots.forEach((slot, index) => {
      const layout = getSlotLayout(index, totalVisible, slot.slotKey);
      const existing = state.slotMap.get(slot.slotKey);
      const layerBase = layout.layer === 0 ? BASKET_FLOOR_Y : SECOND_LAYER_Y;

      if (existing) {
        const nextBaseScale = productTargetSize / existing.createdTargetSize;
        existing.targetBaseScale = nextBaseScale;
        existing.targetX = layout.x;
        existing.targetY = layerBase + existing.baseOffsetY * nextBaseScale;
        existing.targetZ = layout.z;
        existing.targetRotX = layout.rotX;
        existing.targetRotY = layout.rotY;
        existing.targetRotZ = layout.rotZ;

        if (reduced) {
          existing.dropping = false;
          existing.currentBaseScale = nextBaseScale;
          existing.mesh.visible = true;
          existing.mesh.scale.setScalar(
            nextBaseScale * (existing.highlightScale || 1)
          );
          existing.mesh.position.set(
            existing.targetX,
            existing.targetY + (existing.highlightLift || 0),
            existing.targetZ
          );
          existing.mesh.rotation.set(
            existing.targetRotX,
            existing.targetRotY,
            existing.targetRotZ
          );
        }
        return;
      }

      const mesh = createProductMesh3D(slot.item, productTargetSize);
      mesh.userData.itemId = slot.item.id;
      mesh.traverse((child) => {
        child.userData.itemId = slot.item.id;
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      // Măsurăm BBox la rotația finală de așezare și aliniem exact baza după -box.min.y
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(layout.rotX, layout.rotY, layout.rotZ);
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      const baseOffsetY = Number.isFinite(box.min.y) ? -box.min.y : 0;
      const targetY = layerBase + baseOffsetY;

      const entry = {
        slotKey: slot.slotKey,
        itemId: slot.item.id,
        mesh,
        createdTargetSize: productTargetSize,
        targetBaseScale: 1,
        currentBaseScale: 1,
        baseOffsetY,
        targetX: layout.x,
        targetY,
        targetZ: layout.z,
        targetRotX: layout.rotX,
        targetRotY: layout.rotY,
        targetRotZ: layout.rotZ,
        startY: DROP_START_Y,
        startRotX: layout.rotX + 0.3,
        startRotY: layout.rotY - 0.68,
        startRotZ: layout.rotZ + 0.16,
        dropping: !reduced,
        dropElapsed: 0,
        dropDelay: newlyAddedIndex * 0.09,
        dropDuration: 0.88,
        impactTriggered: false,
        highlightLift: 0,
        highlightScale: 1,
      };

      if (reduced) {
        mesh.position.set(layout.x, targetY, layout.z);
        mesh.rotation.set(layout.rotX, layout.rotY, layout.rotZ);
      } else {
        mesh.position.set(layout.x, DROP_START_Y, layout.z);
        mesh.rotation.set(entry.startRotX, entry.startRotY, entry.startRotZ);
        mesh.visible = newlyAddedIndex === 0;
      }

      itemsGroup.add(mesh);
      state.slotMap.set(slot.slotKey, entry);
      newlyAddedIndex += 1;
    });

    if (reduced) {
      applyStaticHighlight();
    }
    renderOnce();
  }, [expandedSlots, reducedMotion]);

  return (
    <section
      className={styles.stageCard}
      aria-label="Previzualizare 3D interactivă a căruciorului Boutique"
    >
      <div className={styles.topBar}>
        <div className={styles.titleGroup}>
          <span className={styles.eyebrowPill}>
            <IconSparkles size={13} />
            <span>Cărucior Boutique 3D</span>
          </span>

          <span className={styles.countPill}>
            <IconPackage size={13} />
            <span>
              {isEmpty
                ? "Gata să primească obiecte"
                : `${expandedSlots.length} ${
                    expandedSlots.length === 1 ? "obiect 3D" : "obiecte 3D"
                  } în cărucior`}
            </span>
          </span>

          {overflowCount > 0 && (
            <span className={styles.overflowBadge}>
              +{overflowCount}{" "}
              {overflowCount === 1 ? "altă bucată" : "alte bucăți"}
            </span>
          )}
        </div>

        {webglSupported && (
          <div className={styles.controls}>
            <span className={styles.dragHint}>
              {isEmpty ? "Trage pentru rotire 360°" : "Click pe obiect sau trage 360°"}
            </span>
            <button
              type="button"
              className={`${styles.autoRotateBtn} ${
                autoRotate && !reducedMotion ? styles.autoRotateActive : ""
              }`}
              onClick={() => setAutoRotate((prev) => !prev)}
              aria-pressed={autoRotate && !reducedMotion}
              disabled={reducedMotion}
              title={
                reducedMotion
                  ? "Auto-rotirea este dezactivată conform preferinței de mișcare redusă"
                  : "Comută rotirea automată a căruciorului 3D"
              }
            >
              <IconOrbit size={14} className={styles.spinIcon} />
              <span>Auto-rotire</span>
            </button>
          </div>
        )}
      </div>

      {webglSupported ? (
        <div
          ref={containerRef}
          className={`${styles.canvasWrap} ${
            dragging
              ? styles.canvasWrapDragging
              : hoveringItem3D
                ? styles.canvasWrapPointer
                : ""
          }`}
          role="img"
          aria-label={
            isEmpty
              ? "Cărucior Boutique 3D gol, pregătit să primească obiecte"
              : `Cărucior Boutique 3D interactiv conținând ${totalBucati} ${
                  totalBucati === 1 ? "produs" : "produse"
                }`
          }
        >
          <div ref={mountRef} className={styles.canvasMount} />
        </div>
      ) : (
        <div className={styles.fallbackBox}>
          <span className={styles.fallbackIcon} aria-hidden="true">
            <IconCart size={26} />
          </span>
          <h2 className={styles.fallbackTitle}>
            Previzualizare 3D indisponibilă pe acest dispozitiv
          </h2>
          <p className={styles.fallbackText}>
            {isEmpty
              ? "Browserul tău nu are accelerație WebGL activă, dar poți adăuga rapid produse din sugestiile de mai jos."
              : `Browserul tău nu are accelerație WebGL activă, dar toate cele ${totalBucati} ${
                  totalBucati === 1 ? "produs" : "produse"
                } din cărucior sunt pregătite mai jos pentru verificare și finalizare.`}
          </p>
        </div>
      )}

      <div className={styles.legendBar}>
        {isEmpty ? (
          <p className={styles.legendNote}>
            Adaugă orice obiect din sugestiile de mai jos sau din târg — modelul
            său 3D va cădea instantaneu în cărucior.
          </p>
        ) : (
          <>
            <ul
              className={styles.legendList}
              aria-label="Obiecte 3D aflate în cărucior"
            >
              {legendItems.map((entry) => {
                const isActive =
                  highlightedId !== null &&
                  String(highlightedId) === String(entry.id);
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className={`${styles.legendChip} ${
                        isActive ? styles.legendChipActive : ""
                      }`}
                      onMouseEnter={() => onHoverItem?.(entry.id)}
                      onMouseLeave={() => onHoverItem?.(null)}
                      onFocus={() => onHoverItem?.(entry.id)}
                      onBlur={() => onHoverItem?.(null)}
                      onClick={() => onSelectItem?.(entry.id)}
                    >
                      <span
                        className={`${styles.legendDot} ${
                          entry.eticheta === "Donatie"
                            ? styles.legendDotDonatie
                            : entry.eticheta === "Schimb"
                              ? styles.legendDotSchimb
                              : ""
                        }`}
                        aria-hidden="true"
                      />
                      <span className={styles.legendName}>{entry.titlu}</span>
                      <span className={styles.legendModelTag}>
                        • {entry.modelLabel}
                      </span>
                      {entry.cantitate > 1 && (
                        <span className={styles.legendQty}>
                          ×{entry.cantitate}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className={styles.legendNote}>
              Treci cu mouse-ul peste un obiect, card sau linie de pe bon pentru
              evidențiere sincronizată.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
