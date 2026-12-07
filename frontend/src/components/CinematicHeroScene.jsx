import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import * as THREE from "three";
import {
  calculeazaImpactEco,
  EASE_EXPO,
  ETICHETE_LABEL,
  SPRING_SNAPPY,
} from "../constants.js";
import {
  IconArrowLeft,
  IconArrowRight,
  IconEye,
  IconLeaf,
  IconMapPin,
  IconPlus,
  IconSparkles,
} from "./Icons.jsx";
import styles from "./CinematicHeroScene.module.css";

const TUNNEL_RINGS = [
  { z: 0, radius: 3.2, tube: 0.044, speed: 0.28, colorIdx: 0, tiltX: 0.14 },
  { z: -2.2, radius: 2.94, tube: 0.039, speed: -0.33, colorIdx: 1, tiltX: -0.1 },
  { z: -4.4, radius: 2.7, tube: 0.035, speed: 0.38, colorIdx: 2, tiltX: 0.12 },
  { z: -6.6, radius: 2.48, tube: 0.031, speed: -0.42, colorIdx: 0, tiltX: -0.09 },
  { z: -8.8, radius: 2.26, tube: 0.028, speed: 0.46, colorIdx: 2, tiltX: 0.08 },
];

const PHASES = [
  { id: 1, label: "01 START" },
  { id: 2, label: "02 PORTAL" },
  { id: 3, label: "03 CATALOG" },
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function getBadgeClass(eticheta) {
  if (eticheta === "Donatie") return "badge badge-donatie";
  if (eticheta === "Schimb") return "badge badge-schimb";
  return "badge badge-vanzare";
}

function getCircularOffset(idx, active, total) {
  if (total <= 1) return 0;
  let diff = idx - active;
  const half = Math.floor(total / 2);
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
}

function getDeckPose(offset) {
  if (offset === 0) {
    return {
      x: 0,
      y: 0,
      z: 44,
      rotateY: 0,
      rotateZ: 0,
      scale: 1,
      opacity: 1,
      zIndex: 5,
    };
  }
  const abs = Math.abs(offset);
  const sign = offset > 0 ? 1 : -1;
  if (abs === 1) {
    return {
      x: sign * 88,
      y: 14,
      z: -42,
      rotateY: -sign * 17,
      rotateZ: sign * 3.5,
      scale: 0.87,
      opacity: 0.82,
      zIndex: 3,
    };
  }
  return {
    x: sign * 142,
    y: 26,
    z: -102,
    rotateY: -sign * 28,
    rotateZ: sign * 5.5,
    scale: 0.74,
    opacity: 0.48,
    zIndex: 1,
  };
}

function getThemePalette(isDark) {
  if (isDark) {
    return {
      rings: [0xf28466, 0xf0b254, 0x58c996],
      coreColor: 0xf28466,
      coreEmissive: 0x7c2c16,
      wireColor: 0xf5f0e8,
      wireOpacity: 0.22,
      ringOpacity: 0.88,
      ringEmissiveIntensity: 0.42,
      ambientColor: 0xfff0e6,
      ambientIntensity: 0.95,
      keyColor: 0xffe4d0,
      keyIntensity: 2.35,
      rimColor: 0x58c996,
      rimIntensity: 2.1,
      warmColor: 0xf0b254,
      warmIntensity: 1.75,
      particleOpacity: 0.88,
      fogColor: 0x131110,
    };
  }

  return {
    rings: [0xc04624, 0x9c5b08, 0x23694b],
    coreColor: 0xd9643d,
    coreEmissive: 0x6b2612,
    wireColor: 0x70432c,
    wireOpacity: 0.18,
    ringOpacity: 0.78,
    ringEmissiveIntensity: 0.24,
    ambientColor: 0xfff7ef,
    ambientIntensity: 1.25,
    keyColor: 0xfff4e6,
    keyIntensity: 2.15,
    rimColor: 0x2a7d5a,
    rimIntensity: 1.5,
    warmColor: 0xc47a18,
    warmIntensity: 1.4,
    particleOpacity: 0.68,
    fogColor: 0xf6f3ee,
  };
}

function createSoftParticleTexture() {
  const size = 64;
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.38, "rgba(255,255,255,0.78)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(sprite);
  texture.needsUpdate = true;
  return texture;
}

export default function CinematicHeroScene({
  produse = [],
  activeCount = 0,
  totalCo2Kg = 0,
  nrVanzare = 0,
  nrSchimb = 0,
  nrDonatie = 0,
  onExploreCatalog,
  onOpenPublish,
  onQuickView,
}) {
  const trackRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const portalDriveRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const warpTimersRef = useRef([]);
  const warpAnimRef = useRef(null);

  const prefersReduced = useReducedMotion();
  const [activePhase, setActivePhase] = useState(1);
  const [rawIndex, setRawIndex] = useState(0);
  const [isDeckPaused, setIsDeckPaused] = useState(false);

  const rawPointerX = useMotionValue(0);
  const rawPointerY = useMotionValue(0);
  const pointerX = useSpring(rawPointerX, {
    stiffness: 120,
    damping: 22,
    mass: 0.6,
  });
  const pointerY = useSpring(rawPointerY, {
    stiffness: 120,
    damping: 22,
    mass: 0.6,
  });

  const warpMotion = useMotionValue(0);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 135,
    damping: 28,
    mass: 0.45,
  });

  // Factor unificat 0 -> 1: activat atât de scroll (0.45 -> 1), cât și de click „Intră în Târg”
  const portalDrive = useTransform(
    [smoothProgress, warpMotion],
    ([scrollVal, warpVal]) =>
      Math.min(1, Math.max(smoothstep(0.45, 1, scrollVal), warpVal))
  );

  // Cortine editoriale laterale care se despart spre exterior pe măsură ce intri în portal
  const curtainLeftX = useTransform(portalDrive, [0, 1], ["0%", "-100%"]);
  const curtainRightX = useTransform(portalDrive, [0, 1], ["0%", "100%"]);
  const curtainOpacity = useTransform(portalDrive, [0, 0.72, 1], [0.95, 0.65, 0]);

  // Cadru circular central (apertura portalului) care se dilată spectaculos spre cameră
  const apertureScale = useTransform(portalDrive, [0, 1], [0.88, 2.7]);
  const apertureOpacity = useTransform(portalDrive, [0, 0.35, 0.85, 1], [0, 0.72, 0.55, 0]);

  // Flash subtil de lumină la trecerea prin portal
  const portalFlashOpacity = useTransform(portalDrive, [0, 0.55, 0.88, 1], [0, 0.08, 0.45, 0.72]);

  // Split subtil al celor 2 coloane spre exterior când plonjezi prin portal
  const editorialSplitX = useTransform(portalDrive, [0, 1], [0, -68]);
  const deckSplitX = useTransform(portalDrive, [0, 1], [0, 68]);
  const contentPortalOpacity = useTransform(portalDrive, [0, 0.4, 1], [1, 0.94, 0.14]);
  const contentPortalScale = useTransform(portalDrive, [0, 1], [1, 0.95]);

  // Tipografie cinetică linie-cu-linie la scroll
  const line1X = useTransform(smoothProgress, [0, 1], [0, -14]);
  const line2X = useTransform(smoothProgress, [0, 1], [0, 16]);

  // Înclinare 3D a evantaiului de produse după mouse
  const deckTiltY = useTransform(pointerX, [-1, 1], [-8, 8]);
  const deckTiltX = useTransform(pointerY, [-1, 1], [6, -6]);

  // Selectăm până la 5 anunțuri reale cu imagine (preferând disponibile + diversitate categorii)
  const deckProduse = useMemo(() => {
    const cuImagine = (produse ?? []).filter((p) => Boolean(p?.imagine));
    const ordonate = [
      ...cuImagine.filter((p) => !p.gata),
      ...cuImagine.filter((p) => p.gata),
    ];

    const alese = [];
    const ids = new Set();

    for (const tip of ["Vanzare", "Schimb", "Donatie"]) {
      const gasit = ordonate.find((p) => p.eticheta === tip && !ids.has(p.id));
      if (gasit) {
        alese.push(gasit);
        ids.add(gasit.id);
      }
    }

    for (const p of ordonate) {
      if (alese.length >= 5) break;
      if (!ids.has(p.id)) {
        alese.push(p);
        ids.add(p.id);
      }
    }

    return alese.slice(0, 5);
  }, [produse]);

  const deckCount = deckProduse.length;
  const activeIndex =
    deckCount > 0 ? ((rawIndex % deckCount) + deckCount) % deckCount : 0;

  // Sincronizare portalDriveRef + faza activă (01 START -> 02 PORTAL -> 03 CATALOG)
  useEffect(() => {
    const unsubDrive = portalDrive.on("change", (v) => {
      portalDriveRef.current = v;
    });
    const unsubScroll = smoothProgress.on("change", (v) => {
      const nextPhase = v < 0.4 ? 1 : v < 0.82 ? 2 : 3;
      setActivePhase((prev) => (prev === nextPhase ? prev : nextPhase));
    });
    return () => {
      unsubDrive();
      unsubScroll();
    };
  }, [portalDrive, smoothProgress]);

  // Auto-avans blând al evantaiului 3D la 4.5s (se oprește la hover/interacțiune sau reduced-motion)
  useEffect(() => {
    if (prefersReduced || isDeckPaused || deckCount <= 1) return undefined;
    const intervalId = window.setInterval(() => {
      setRawIndex((prev) => prev + 1);
    }, 4500);
    return () => window.clearInterval(intervalId);
  }, [prefersReduced, isDeckPaused, deckCount]);

  // Cleanup la unmount pentru eventuale timere/animații warp
  useEffect(() => {
    return () => {
      warpAnimRef.current?.stop?.();
      warpTimersRef.current.forEach((id) => window.clearTimeout(id));
      warpTimersRef.current = [];
    };
  }, []);

  // Motor WebGL Three.js vanilla: Tunel orbital 3D din 5 inele + sculptură centrală + ~300 particule zburătoare
  useEffect(() => {
    const canvas = canvasRef.current;
    const stageEl = stageRef.current;
    if (!canvas || !stageEl || typeof window === "undefined") return undefined;

    const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (prefersReduced || reducedMedia.matches) {
      stageEl.dataset.webgl = "fallback";
      return undefined;
    }

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      stageEl.dataset.webgl = "fallback";
      return undefined;
    }

    stageEl.dataset.webgl = "active";

    const initialRect = stageEl.getBoundingClientRect();
    const initWidth = Math.max(1, initialRect.width);
    const initHeight = Math.max(1, initialRect.height);
    const isMobileInit = initWidth <= 920;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initWidth, initHeight, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      initWidth / initHeight,
      0.1,
      80
    );
    camera.position.set(0, 0, 6.8);

    const isDarkNow = () =>
      document.documentElement.getAttribute("data-theme") === "dark";
    let palette = getThemePalette(isDarkNow());

    // Lumini calde & accente semantice
    const ambientLight = new THREE.AmbientLight(
      palette.ambientColor,
      palette.ambientIntensity
    );
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(
      palette.keyColor,
      palette.keyIntensity
    );
    keyLight.position.set(4.5, 5.4, 7.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(
      palette.rimColor,
      palette.rimIntensity,
      22
    );
    rimLight.position.set(-4.2, -2.5, 2.2);
    scene.add(rimLight);

    const warmLight = new THREE.PointLight(
      palette.warmColor,
      palette.warmIntensity,
      22
    );
    warmLight.position.set(4.2, 2.4, -3.5);
    scene.add(warmLight);

    // Grup principal al portalului (ușor deplasat spre dreapta pe desktop pentru compoziție asimetrică)
    const tunnelGroup = new THREE.Group();
    tunnelGroup.position.x = isMobileInit ? 0 : 0.65;
    scene.add(tunnelGroup);

    // 1. 5 inele concentrice adâncite pe axa Z (z = 0, -2.2, -4.4, -6.6, -8.8)
    const ringGeos = [];
    const ringMats = [];
    const satMats = [];
    const ringEntries = [];
    const satGeo = new THREE.SphereGeometry(0.075, 14, 14);

    TUNNEL_RINGS.forEach((cfg) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, cfg.z);

      const geo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 18, 108);
      const colorHex = palette.rings[cfg.colorIdx];
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: palette.ringEmissiveIntensity,
        roughness: 0.28,
        metalness: 0.45,
        transparent: true,
        opacity: palette.ringOpacity,
      });

      const ringMesh = new THREE.Mesh(geo, mat);
      pivot.add(ringMesh);

      // 2 noduri satelitare luminoase pe fiecare inel
      const satMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.85,
        roughness: 0.18,
        metalness: 0.25,
      });

      const satA = new THREE.Mesh(satGeo, satMat);
      satA.position.set(cfg.radius, 0, 0);
      pivot.add(satA);

      const satB = new THREE.Mesh(satGeo, satMat);
      satB.position.set(-cfg.radius, 0, 0);
      pivot.add(satB);

      tunnelGroup.add(pivot);
      ringGeos.push(geo);
      ringMats.push({ mat, colorIdx: cfg.colorIdx });
      satMats.push({ mat: satMat, colorIdx: cfg.colorIdx });
      ringEntries.push({ pivot, cfg });
    });

    // 2. Sculptură centrală geometrică rotativă în adâncimea portalului
    const sculptureGroup = new THREE.Group();
    sculptureGroup.position.set(0, 0, -3.9);
    tunnelGroup.add(sculptureGroup);

    const coreGeo = new THREE.IcosahedronGeometry(0.76, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: palette.coreColor,
      emissive: palette.coreEmissive,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.3,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
      flatShading: true,
      transparent: true,
      opacity: 0.9,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    sculptureGroup.add(coreMesh);

    const wireGeo = new THREE.OctahedronGeometry(1.18, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: palette.wireColor,
      wireframe: true,
      transparent: true,
      opacity: palette.wireOpacity,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    sculptureGroup.add(wireMesh);

    // 3. ~300 particule 3D luminoase care zboară continuu spre cameră
    const particleCount = isMobileInit ? 130 : 300;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const particleAngles = new Float32Array(particleCount);
    const particleRadii = new Float32Array(particleCount);
    const particleSpeeds = new Float32Array(particleCount);
    const colorIndices = new Uint8Array(particleCount);

    const tempColor = new THREE.Color();

    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.15 + Math.random() * 4.35;
      const z = -15.5 + Math.random() * 22.5;
      const colorChoice = i % 3;

      particleAngles[i] = angle;
      particleRadii[i] = radius;
      particleSpeeds[i] = 0.72 + Math.random() * 0.88;
      colorIndices[i] = colorChoice;

      positions[i3] = Math.cos(angle) * radius;
      positions[i3 + 1] = Math.sin(angle) * radius * 0.78;
      positions[i3 + 2] = z;

      tempColor.setHex(palette.rings[colorChoice]);
      colors[i3] = tempColor.r;
      colors[i3 + 1] = tempColor.g;
      colors[i3 + 2] = tempColor.b;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3)
    );
    particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const particleTexture = createSoftParticleTexture();
    const particleMat = new THREE.PointsMaterial({
      size: isMobileInit ? 0.16 : 0.145,
      map: particleTexture,
      vertexColors: true,
      transparent: true,
      opacity: palette.particleOpacity,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const particles = new THREE.Points(particleGeo, particleMat);
    tunnelGroup.add(particles);

    function applyThemeColors(darkMode) {
      palette = getThemePalette(darkMode);

      ambientLight.color.setHex(palette.ambientColor);
      ambientLight.intensity = palette.ambientIntensity;
      keyLight.color.setHex(palette.keyColor);
      keyLight.intensity = palette.keyIntensity;
      rimLight.color.setHex(palette.rimColor);
      rimLight.intensity = palette.rimIntensity;
      warmLight.color.setHex(palette.warmColor);
      warmLight.intensity = palette.warmIntensity;

      coreMat.color.setHex(palette.coreColor);
      coreMat.emissive.setHex(palette.coreEmissive);
      wireMat.color.setHex(palette.wireColor);
      wireMat.opacity = palette.wireOpacity;

      ringMats.forEach(({ mat, colorIdx }) => {
        const hex = palette.rings[colorIdx];
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
        mat.emissiveIntensity = palette.ringEmissiveIntensity;
        mat.opacity = palette.ringOpacity;
      });

      satMats.forEach(({ mat, colorIdx }) => {
        const hex = palette.rings[colorIdx];
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
      });

      particleMat.opacity = palette.particleOpacity;

      const colorAttr = particleGeo.getAttribute("color");
      for (let i = 0; i < particleCount; i++) {
        tempColor.setHex(palette.rings[colorIndices[i]]);
        colorAttr.setXYZ(i, tempColor.r, tempColor.g, tempColor.b);
      }
      colorAttr.needsUpdate = true;
    }

    // Observator live pentru tema light / dark
    const themeObserver = new MutationObserver(() => {
      applyThemeColors(isDarkNow());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // ResizeObserver pe container
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        tunnelGroup.position.x = w <= 920 ? 0 : 0.65;
        tunnelGroup.scale.setScalar(w <= 920 ? 0.82 : 1);
      }
    });
    resizeObserver.observe(stageEl);

    // Pauză randare când scena iese din viewport
    let isVisible = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    intersectionObserver.observe(stageEl);

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;
    let currentFov = 46;

    function animateLoop(now) {
      rafId = window.requestAnimationFrame(animateLoop);
      if (!isVisible) {
        lastTime = now;
        return;
      }

      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      const elapsed = (now - startTime) * 0.001;
      const drive = portalDriveRef.current;

      // Paralaxă fină a cursorului prin lerp
      pointerRef.current.x +=
        (pointerRef.current.tx - pointerRef.current.x) * 0.065;
      pointerRef.current.y +=
        (pointerRef.current.ty - pointerRef.current.y) * 0.065;
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;

      // Camera plonjează accelerat PRIN portal pe măsură ce drive merge 0 -> 1
      const targetCamZ = 6.8 - drive * 11.4;
      const targetFov = 46 + drive * 17;
      camera.position.z += (targetCamZ - camera.position.z) * 0.14;
      camera.position.x = px * 0.45 * (1 - drive * 0.7);
      camera.position.y = -py * 0.32 * (1 - drive * 0.7);
      camera.lookAt(tunnelGroup.position.x * (1 - drive * 0.85), 0, -5.5);

      if (Math.abs(targetFov - currentFov) > 0.08) {
        currentFov += (targetFov - currentFov) * 0.14;
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      // Înclinare subtilă a întregului tunel după mouse
      tunnelGroup.rotation.y = px * 0.14 * (1 - drive * 0.6);
      tunnelGroup.rotation.x = -py * 0.1 * (1 - drive * 0.6);

      // Animație cele 5 inele ale tunelului
      ringEntries.forEach(({ pivot, cfg }, idx) => {
        const boostRot = 1 + drive * 2.8;
        pivot.rotation.z += delta * cfg.speed * boostRot;
        pivot.rotation.x =
          cfg.tiltX * (1 - drive * 0.75) + Math.sin(elapsed * 0.6 + idx) * 0.05;
        pivot.rotation.y = Math.cos(elapsed * 0.45 + idx) * 0.06 * (1 - drive * 0.6);
        const expand = 1 + drive * (0.28 + idx * 0.04);
        pivot.scale.setScalar(expand);
      });

      // Sculptura centrală rotativă: respiră și se estompează lin când treci prin ea
      const breathe = 1 + Math.sin(elapsed * 1.6) * 0.055;
      sculptureGroup.scale.setScalar(breathe * (1 + drive * 0.45));
      coreMesh.rotation.x = elapsed * 0.35 + drive * 1.8;
      coreMesh.rotation.y = elapsed * 0.48 + drive * 1.4;
      wireMesh.rotation.y = -elapsed * 0.28;
      wireMesh.rotation.z = elapsed * 0.22;
      coreMat.opacity = Math.max(0.08, 0.9 * (1 - drive * 0.88));
      wireMat.opacity = Math.max(0.03, palette.wireOpacity * (1 - drive * 0.82));

      // Particule 3D zburând continuu spre cameră (accelerare dramatică în portal)
      const posAttr = particleGeo.getAttribute("position");
      const arr = posAttr.array;
      const streamSpeed = 2.4 + drive * 13.5;
      const recycleFrontZ = camera.position.z + 1.4;

      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        let z = arr[i3 + 2] + delta * particleSpeeds[i] * streamSpeed;
        const swirlAngle = particleAngles[i] + elapsed * 0.14 * (i % 2 === 0 ? 1 : -1);

        if (z > recycleFrontZ) {
          z = -15.5 - Math.random() * 2.5;
          particleAngles[i] = Math.random() * Math.PI * 2;
          particleRadii[i] = 1.15 + Math.random() * 4.35;
        }

        const r = particleRadii[i] * (1 + drive * 0.22);
        arr[i3] = Math.cos(swirlAngle) * r;
        arr[i3 + 1] = Math.sin(swirlAngle) * r * 0.78;
        arr[i3 + 2] = z;
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
    }

    rafId = window.requestAnimationFrame(animateLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      intersectionObserver.disconnect();

      coreGeo.dispose();
      coreMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      satGeo.dispose();
      ringGeos.forEach((g) => g.dispose());
      ringMats.forEach(({ mat }) => mat.dispose());
      satMats.forEach(({ mat }) => mat.dispose());
      particleGeo.dispose();
      particleMat.dispose();
      particleTexture.dispose();
      renderer.dispose();
    };
  }, [prefersReduced]);

  function handlePointerMove(event) {
    if (prefersReduced || event.pointerType !== "mouse") return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    pointerRef.current.tx = Math.max(-1, Math.min(1, nx));
    pointerRef.current.ty = Math.max(-1, Math.min(1, ny));
    rawPointerX.set(pointerRef.current.tx);
    rawPointerY.set(pointerRef.current.ty);
  }

  function handlePointerLeave() {
    pointerRef.current.tx = 0;
    pointerRef.current.ty = 0;
    rawPointerX.set(0);
    rawPointerY.set(0);
  }

  // Impuls de portal zoom-through la click pe „Intră în Târg” -> apoi apelează onExploreCatalog
  function handleEnterPortal() {
    if (prefersReduced) {
      onExploreCatalog?.();
      return;
    }

    warpAnimRef.current?.stop?.();
    warpTimersRef.current.forEach((id) => window.clearTimeout(id));
    warpTimersRef.current = [];

    warpAnimRef.current = animate(warpMotion, 1, {
      duration: 0.44,
      ease: [0.22, 1, 0.36, 1],
    });

    const navTimer = window.setTimeout(() => {
      onExploreCatalog?.();
    }, 430);

    const resetTimer = window.setTimeout(() => {
      warpAnimRef.current = animate(warpMotion, 0, {
        duration: 0.55,
        ease: EASE_EXPO,
      });
    }, 780);

    warpTimersRef.current = [navTimer, resetTimer];
  }

  function handlePrevCard() {
    if (deckCount <= 1) return;
    setRawIndex((prev) => prev - 1);
  }

  function handleNextCard() {
    if (deckCount <= 1) return;
    setRawIndex((prev) => prev + 1);
  }

  function handleDeckKeyDown(event) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      handlePrevCard();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      handleNextCard();
    }
  }

  // Calcul distribuție pentru banda compactă de impact live
  const totalTipuri = Math.max(nrVanzare + nrSchimb + nrDonatie, 1);
  const ecoTargetKg = Math.max(400, totalCo2Kg + 80);
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringPct = Math.min(1, Math.max(0.14, totalCo2Kg / ecoTargetKg));
  const ringOffset = ringCircumference * (1 - ringPct);

  return (
    <section
      ref={trackRef}
      className={styles.fullBleedTrack}
      data-reduced={prefersReduced ? "true" : "false"}
      aria-label="Pagină de start interactivă Târg Local"
    >
      <div
        ref={stageRef}
        className={styles.portalStage}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Fallback CSS curat dacă WebGL nu e disponibil / reduced-motion */}
        <div className={styles.ambientFallback} aria-hidden="true">
          <span className={styles.fallbackGlow} />
          <span className={styles.fallbackTunnelRing1} />
          <span className={styles.fallbackTunnelRing2} />
          <span className={styles.fallbackTunnelRing3} />
          <span className={styles.fallbackTunnelRing4} />
        </div>

        {/* Tunel / Portal Orbital 3D Three.js */}
        <canvas
          ref={canvasRef}
          className={styles.webglCanvas}
          aria-hidden="true"
        />

        {/* Scrim subtil de lizibilitate */}
        <div className={styles.readabilityScrim} aria-hidden="true" />

        {/* Cadru circular de portal care se dilată la trecere */}
        {!prefersReduced && (
          <motion.div
            className={styles.portalAperture}
            style={{ scale: apertureScale, opacity: apertureOpacity }}
            aria-hidden="true"
          />
        )}

        {/* Două cortine / rame editoriale laterale care se deschid lateral */}
        {!prefersReduced && (
          <>
            <motion.div
              className={styles.portalCurtainLeft}
              style={{ x: curtainLeftX, opacity: curtainOpacity }}
              aria-hidden="true"
            >
              <span className={styles.curtainRailLine} />
              <span className={styles.curtainLabel}>Târg Local</span>
              <span className={styles.curtainRailLine} />
            </motion.div>

            <motion.div
              className={styles.portalCurtainRight}
              style={{ x: curtainRightX, opacity: curtainOpacity }}
              aria-hidden="true"
            >
              <span className={styles.curtainRailLine} />
              <span className={styles.curtainLabel}>Portal 3D</span>
              <span className={styles.curtainRailLine} />
            </motion.div>
          </>
        )}

        {/* Lumină fină la trecerea prin portal */}
        {!prefersReduced && (
          <motion.div
            className={styles.portalFlash}
            style={{ opacity: portalFlashOpacity }}
            aria-hidden="true"
          />
        )}

        {/* Conținutul principal full-bleed (max-width interior centrat) */}
        <div className={styles.stageInner}>
          <div className={styles.grid}>
            {/* ==================== COLOANA STÂNGĂ (EDITORIAL) ==================== */}
            <motion.div
              className={styles.editorial}
              style={
                prefersReduced
                  ? undefined
                  : {
                      x: editorialSplitX,
                      opacity: contentPortalOpacity,
                      scale: contentPortalScale,
                    }
              }
            >
              <div className={styles.eyebrowRow}>
                <span className={styles.liveBadge}>
                  <span className={styles.liveDot} aria-hidden="true" />
                  <IconSparkles size={13} />
                  Comunitate locală • 0% comision
                </span>

                {!prefersReduced && (
                  <div className={styles.phaseTracker} aria-live="polite">
                    {PHASES.map((phase, idx) => (
                      <span key={phase.id}>
                        <span
                          className={`${styles.phaseStep} ${
                            activePhase === phase.id
                              ? styles.phaseStepActive
                              : ""
                          }`}
                        >
                          {phase.label}
                        </span>
                        {idx < PHASES.length - 1 && (
                          <span className={styles.phaseArrow} aria-hidden="true">
                            {" "}
                            →{" "}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <h1 className={styles.headline}>
                <motion.span
                  className={styles.lineMask}
                  style={prefersReduced ? undefined : { x: line1X }}
                >
                  <motion.span
                    className={styles.headlineLine}
                    initial={
                      prefersReduced ? false : { y: "106%", opacity: 0 }
                    }
                    animate={{ y: "0%", opacity: 1 }}
                    transition={{ duration: 0.72, ease: EASE_EXPO }}
                  >
                    Obiecte cu poveste,
                  </motion.span>
                </motion.span>

                <motion.span
                  className={styles.lineMask}
                  style={prefersReduced ? undefined : { x: line2X }}
                >
                  <motion.span
                    className={styles.headlineLine}
                    initial={
                      prefersReduced ? false : { y: "106%", opacity: 0 }
                    }
                    animate={{ y: "0%", opacity: 1 }}
                    transition={{
                      duration: 0.78,
                      delay: 0.12,
                      ease: EASE_EXPO,
                    }}
                  >
                    <em className={styles.headlineAccent}>o a doua viață</em>{" "}
                    lângă tine.
                  </motion.span>
                </motion.span>
              </h1>

              <p className={styles.subtitle}>
                Descoperă lucruri îngrijite direct de la vecini — cumpără la
                preț corect, propune un schimb creativ sau oferă mai departe
                prin donație, fără comisioane.
              </p>

              <div className={styles.ctaRow}>
                <button
                  type="button"
                  className={`btn ${styles.primaryCta}`}
                  onClick={handleEnterPortal}
                >
                  Intră în Târg
                  <IconArrowRight size={16} />
                </button>

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={onOpenPublish}
                >
                  <IconPlus size={15} />
                  Publică un anunț
                </button>
              </div>

              {/* Bandă compactă de impact live */}
              <div
                className={styles.impactBand}
                aria-label={`Impact comunitate: minus ${totalCo2Kg} kilograme CO2 salvați, ${activeCount} anunțuri active`}
              >
                <div className={styles.impactRingBox} aria-hidden="true">
                  <svg viewBox="0 0 54 54" className={styles.impactRingSvg}>
                    <circle
                      cx="27"
                      cy="27"
                      r={ringRadius}
                      className={styles.impactRingTrack}
                    />
                    <motion.circle
                      cx="27"
                      cy="27"
                      r={ringRadius}
                      className={styles.impactRingFill}
                      strokeDasharray={ringCircumference}
                      initial={
                        prefersReduced
                          ? { strokeDashoffset: ringOffset }
                          : { strokeDashoffset: ringCircumference }
                      }
                      animate={{ strokeDashoffset: ringOffset }}
                      transition={{ duration: 1.05, ease: EASE_EXPO, delay: 0.2 }}
                    />
                  </svg>
                  <span className={styles.impactRingCenter}>
                    <IconLeaf size={17} />
                  </span>
                </div>

                <div className={styles.impactBody}>
                  <div className={styles.impactTopLine}>
                    <span className={styles.impactCo2}>
                      −{totalCo2Kg} kg CO₂ salvați
                    </span>
                    <span className={styles.impactActivePill}>
                      {activeCount} anunțuri active
                    </span>
                  </div>

                  <div
                    className={styles.impactBar}
                    role="img"
                    aria-label={`Distribuție anunțuri: ${nrVanzare} Vânzare, ${nrSchimb} Schimb, ${nrDonatie} Donație`}
                  >
                    {nrVanzare > 0 && (
                      <motion.span
                        className={styles.segVanzare}
                        initial={prefersReduced ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, delay: 0.25, ease: EASE_EXPO }}
                        style={{ flexGrow: nrVanzare / totalTipuri }}
                      />
                    )}
                    {nrSchimb > 0 && (
                      <motion.span
                        className={styles.segSchimb}
                        initial={prefersReduced ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, delay: 0.34, ease: EASE_EXPO }}
                        style={{ flexGrow: nrSchimb / totalTipuri }}
                      />
                    )}
                    {nrDonatie > 0 && (
                      <motion.span
                        className={styles.segDonatie}
                        initial={prefersReduced ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, delay: 0.42, ease: EASE_EXPO }}
                        style={{ flexGrow: nrDonatie / totalTipuri }}
                      />
                    )}
                  </div>

                  <div className={styles.impactLegend}>
                    <span className={styles.legItem}>
                      <i className={styles.legDotVanzare} aria-hidden="true" />
                      Vânzare ({nrVanzare})
                    </span>
                    <span className={styles.legItem}>
                      <i className={styles.legDotSchimb} aria-hidden="true" />
                      Schimb ({nrSchimb})
                    </span>
                    <span className={styles.legItem}>
                      <i className={styles.legDotDonatie} aria-hidden="true" />
                      Donație ({nrDonatie})
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* ==================== COLOANA DREAPTĂ (EVANTAI 3D INTERACTIV) ==================== */}
            <motion.div
              className={styles.deckCol}
              style={
                prefersReduced
                  ? undefined
                  : {
                      x: deckSplitX,
                      opacity: contentPortalOpacity,
                      scale: contentPortalScale,
                    }
              }
              onMouseEnter={() => setIsDeckPaused(true)}
              onMouseLeave={() => setIsDeckPaused(false)}
              onFocus={() => setIsDeckPaused(true)}
              onBlur={() => setIsDeckPaused(false)}
            >
              <div className={styles.deckHeader}>
                <span className={styles.deckTitle}>
                  <IconSparkles size={13} />
                  Selecție live în 3D
                </span>
                {deckCount > 0 && (
                  <span className={styles.deckCounter} aria-live="polite">
                    {activeIndex + 1} / {deckCount}
                  </span>
                )}
              </div>

              <div
                className={styles.deckPerspective}
                tabIndex={deckCount > 1 ? 0 : -1}
                onKeyDown={handleDeckKeyDown}
                role="region"
                aria-roledescription="carusel 3D"
                aria-label="Anunțuri recomandate din Târg Local"
              >
                {deckCount === 0 ? (
                  <div className={styles.deckEmptyFallback}>
                    <IconSparkles size={22} />
                    <span>Se pregătește selecția de obiecte din comunitate…</span>
                  </div>
                ) : (
                  <motion.div
                    className={styles.deckTiltStage}
                    style={
                      prefersReduced
                        ? undefined
                        : { rotateX: deckTiltX, rotateY: deckTiltY }
                    }
                  >
                    {deckProduse.map((produs, idx) => {
                      const offset = getCircularOffset(
                        idx,
                        activeIndex,
                        deckCount
                      );
                      const isActive = offset === 0;
                      const pose = getDeckPose(offset);
                      const etichetaLabel =
                        ETICHETE_LABEL[produs.eticheta] ??
                        produs.eticheta ??
                        "Anunț";
                      const { co2Kg } = calculeazaImpactEco(produs);

                      return (
                        <motion.div
                          key={produs.id}
                          className={`${styles.deckCardSlot} ${
                            isActive
                              ? styles.deckCardActive
                              : styles.deckCardSide
                          }`}
                          initial={false}
                          animate={{
                            x: pose.x,
                            y: pose.y,
                            z: pose.z,
                            rotateY: pose.rotateY,
                            rotateZ: pose.rotateZ,
                            scale: pose.scale,
                            opacity: pose.opacity,
                            zIndex: pose.zIndex,
                          }}
                          transition={
                            prefersReduced
                              ? { duration: 0.01 }
                              : SPRING_SNAPPY
                          }
                        >
                          <div
                            role="button"
                            tabIndex={isActive ? 0 : -1}
                            className={styles.deckCard}
                            onClick={() => {
                              if (isActive) {
                                onQuickView?.(produs);
                              } else {
                                setRawIndex(idx);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.target !== e.currentTarget) return;
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                if (isActive) {
                                  onQuickView?.(produs);
                                } else {
                                  setRawIndex(idx);
                                }
                              }
                            }}
                            aria-label={
                              isActive
                                ? `Previzualizează rapid ${produs.titlu}`
                                : `Adu în prim-plan ${produs.titlu}`
                            }
                          >
                            <div className={styles.deckMediaWrap}>
                              <img
                                src={produs.imagine}
                                alt={produs.titlu}
                                className={styles.deckMedia}
                                loading="eager"
                              />
                              <span
                                className={styles.deckMediaVignette}
                                aria-hidden="true"
                              />
                              <span className={styles.deckBadgeLeft}>
                                <span
                                  className={`${getBadgeClass(
                                    produs.eticheta
                                  )} ${styles.deckBadge}`}
                                >
                                  {etichetaLabel}
                                </span>
                              </span>
                              <span className={styles.deckCo2Pill}>
                                <IconLeaf
                                  size={12}
                                  className={styles.deckCo2Icon}
                                />
                                −{co2Kg} kg CO₂
                              </span>
                            </div>

                            <div className={styles.deckBody}>
                              <h2 className={styles.deckProdTitle}>
                                {produs.titlu}
                              </h2>

                              <div className={styles.deckMetaRow}>
                                <span className={styles.deckPrice}>
                                  {produs.pret}
                                </span>
                                {produs.zona && (
                                  <span className={styles.deckZone}>
                                    <IconMapPin size={12} />
                                    {produs.zona}
                                  </span>
                                )}
                              </div>

                              <div className={styles.deckActions}>
                                <button
                                  type="button"
                                  className={styles.deckQuickHint}
                                  tabIndex={isActive ? 0 : -1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onQuickView?.(produs);
                                  }}
                                >
                                  <IconEye size={13} />
                                  Previzualizare
                                </button>

                                <Link
                                  to={`/produse/${produs.id}`}
                                  className={styles.deckLink3d}
                                  tabIndex={isActive ? 0 : -1}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  Vezi în 3D
                                  <IconArrowRight size={13} />
                                </Link>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </motion.div>
                )}
              </div>

              {deckCount > 1 && (
                <div className={styles.deckControls}>
                  <button
                    type="button"
                    className={styles.deckNavBtn}
                    onClick={handlePrevCard}
                    aria-label="Produsul anterior"
                  >
                    <IconArrowLeft size={15} />
                  </button>

                  <div className={styles.deckDots} role="tablist" aria-label="Alege produsul din evantai">
                    {deckProduse.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === activeIndex}
                        aria-label={`Produsul ${idx + 1}: ${p.titlu}`}
                        className={`${styles.deckDot} ${
                          idx === activeIndex ? styles.deckDotActive : ""
                        }`}
                        onClick={() => setRawIndex(idx)}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    className={styles.deckNavBtn}
                    onClick={handleNextCard}
                    aria-label="Produsul următor"
                  >
                    <IconArrowRight size={15} />
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        </div>

        {/* Bară de progres portal jos (Desktop, ascunsă în reduced-motion / mobil) */}
        {!prefersReduced && (
          <div className={styles.stageFooter}>
            <div className={styles.stageFooterInner}>
              <span className={styles.thresholdHint}>
                <span className={styles.thresholdDot} aria-hidden="true" />
                {activePhase === 1 &&
                  "Derulează pentru a traversa portalul spre catalog"}
                {activePhase === 2 &&
                  "Portal 3D activ — se deschide Târgul Local"}
                {activePhase === 3 && "Intri în catalogul comunității"}
              </span>

              <div className={styles.progressCluster}>
                <div className={styles.progressTrack} aria-hidden="true">
                  <motion.div
                    className={styles.progressFill}
                    style={{ scaleX: smoothProgress }}
                  />
                </div>
                <span className={styles.scrollHint}>
                  {activePhase === 3 ? "Catalog gata ↓" : "Derulează ↓"}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
