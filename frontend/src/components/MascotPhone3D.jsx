import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import styles from "./MascotPhone3D.module.css";

function detectWebGL() {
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

function getInitialReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isDarkTheme() {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.theme === "dark";
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutExpo(t) {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function disposeMaterial(mat) {
  if (!mat) return;
  const textureKeys = [
    "map",
    "emissiveMap",
    "roughnessMap",
    "metalnessMap",
    "normalMap",
    "alphaMap",
    "bumpMap",
  ];
  for (const key of textureKeys) {
    if (mat[key] && typeof mat[key].dispose === "function") {
      mat[key].dispose();
    }
  }
  if (typeof mat.dispose === "function") {
    mat.dispose();
  }
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === "function") {
      obj.geometry.dispose();
    }
    if (Array.isArray(obj.material)) {
      obj.material.forEach(disposeMaterial);
    } else if (obj.material) {
      disposeMaterial(obj.material);
    }
  });
}

function createRoundedRectShape(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function createShadowTexture(dark) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 118);
    if (dark) {
      grad.addColorStop(0, "rgba(0, 0, 0, 0.56)");
      grad.addColorStop(0.55, "rgba(0, 0, 0, 0.24)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else {
      grad.addColorStop(0, "rgba(28, 25, 23, 0.28)");
      grad.addColorStop(0.58, "rgba(28, 25, 23, 0.10)");
      grad.addColorStop(1, "rgba(28, 25, 23, 0)");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createPhoneScreenTexture(dark, unreadCount) {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 680;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 360, 680);
    if (dark) {
      bgGrad.addColorStop(0, "#1f1b18");
      bgGrad.addColorStop(1, "#141110");
    } else {
      bgGrad.addColorStop(0, "#fffdf9");
      bgGrad.addColorStop(1, "#f4ede4");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 360, 680);

    // Warm terracotta ambient glow inside screen
    const glow = ctx.createRadialGradient(275, 110, 12, 275, 110, 220);
    glow.addColorStop(
      0,
      dark ? "rgba(242, 132, 102, 0.24)" : "rgba(192, 70, 36, 0.14)"
    );
    glow.addColorStop(1, "rgba(192, 70, 36, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 360, 420);

    // Dynamic Island pill
    ctx.fillStyle = "#0e0d0c";
    drawRoundedRect(ctx, 116, 22, 128, 30, 15);
    ctx.fill();

    // Small green live indicator inside Dynamic Island
    ctx.fillStyle = "#4ade80";
    ctx.beginPath();
    ctx.arc(224, 37, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Header bar
    ctx.fillStyle = dark ? "#f5f0e8" : "#1c1917";
    ctx.font = "700 26px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Târg Local", 28, 98);

    ctx.fillStyle = dark ? "#b5aba0" : "#5c544d";
    ctx.font = "500 15px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Conversații live", 28, 122);

    // Unread pill
    ctx.fillStyle = dark ? "#c44422" : "#c04624";
    drawRoundedRect(ctx, 250, 78, 82, 30, 15);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 14px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(unreadCount > 0 ? `${unreadCount} noi` : "Live", 291, 98);
    ctx.textAlign = "left";

    // Bubble 1 (incoming - left)
    ctx.fillStyle = dark ? "#2a2521" : "#ffffff";
    drawRoundedRect(ctx, 26, 166, 232, 92, 22);
    ctx.fill();
    ctx.fillStyle = dark ? "#58c996" : "#23694b";
    ctx.font = "700 13px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Andreea M.", 44, 192);
    ctx.fillStyle = dark ? "#f5f0e8" : "#1c1917";
    ctx.font = "500 15px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Da, bicicleta e disponibilă!", 44, 218);
    ctx.fillText("Ne vedem azi la 17:30?", 44, 240);

    // Bubble 2 (outgoing - right terracotta)
    ctx.fillStyle = dark ? "#c44422" : "#c04624";
    drawRoundedRect(ctx, 108, 282, 226, 76, 22);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "500 15px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Perfect! Ajung în 15 min", 128, 314);
    ctx.fillText("în zona Dristor.", 128, 336);

    // Bubble 3 (incoming - left sage accent)
    ctx.fillStyle = dark ? "#2a2521" : "#ffffff";
    drawRoundedRect(ctx, 26, 382, 244, 86, 22);
    ctx.fill();
    ctx.fillStyle = dark ? "#f0b254" : "#9c5b08";
    ctx.font = "700 13px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Vlad Popescu", 44, 408);
    ctx.fillStyle = dark ? "#f5f0e8" : "#1c1917";
    ctx.font = "500 15px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Chitara vine și cu husă,", 44, 434);
    ctx.fillText("o poți proba oricând!", 44, 456);

    // Warm typing pill
    ctx.fillStyle = dark ? "#162b22" : "#e8f5ef";
    drawRoundedRect(ctx, 26, 492, 118, 38, 19);
    ctx.fill();
    ctx.fillStyle = dark ? "#58c996" : "#23694b";
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(62 + i * 20, 511, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom composer bar
    ctx.fillStyle = dark ? "#26221f" : "#ffffff";
    drawRoundedRect(ctx, 24, 578, 250, 52, 26);
    ctx.fill();
    ctx.fillStyle = dark ? "#b5aba0" : "#5c544d";
    ctx.font = "500 15px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Scrie un mesaj...", 44, 609);

    // Send circle button
    ctx.fillStyle = dark ? "#c44422" : "#c04624";
    ctx.beginPath();
    ctx.arc(308, 604, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(298, 604);
    ctx.lineTo(318, 604);
    ctx.moveTo(311, 597);
    ctx.lineTo(318, 604);
    ctx.lineTo(311, 611);
    ctx.stroke();

    // Home indicator
    ctx.fillStyle = dark ? "rgba(245, 240, 232, 0.35)" : "rgba(28, 25, 23, 0.25)";
    drawRoundedRect(ctx, 126, 654, 108, 6, 3);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function MascotFallbackIllustration() {
  return (
    <div className={styles.fallbackWrap}>
      <svg
        viewBox="0 0 240 240"
        className={styles.fallbackSvg}
        role="img"
        aria-label="Mascota Târg Local prezentând telefonul cu mesaje"
      >
        <defs>
          <linearGradient id="mlVest" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--accent-solid)" />
            <stop offset="100%" stopColor="var(--accent-dark)" />
          </linearGradient>
          <linearGradient id="mlPhone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--card)" />
            <stop offset="100%" stopColor="var(--surface-alt)" />
          </linearGradient>
        </defs>
        <ellipse cx="110" cy="212" rx="64" ry="12" fill="var(--border)" opacity="0.7" />
        {/* Head */}
        <circle cx="96" cy="76" r="34" fill="#f7d7be" />
        {/* Terracotta beret */}
        <ellipse cx="94" cy="48" rx="34" ry="13" transform="rotate(-8 94 48)" fill="url(#mlVest)" />
        <circle cx="91" cy="35" r="4" fill="url(#mlVest)" />
        {/* Eyes & smile */}
        <circle cx="84" cy="74" r="4" fill="#1c1917" />
        <circle cx="107" cy="74" r="4" fill="#1c1917" />
        <circle cx="85.5" cy="72.5" r="1.4" fill="#ffffff" />
        <circle cx="108.5" cy="72.5" r="1.4" fill="#ffffff" />
        <ellipse cx="75" cy="83" rx="5.5" ry="3.2" fill="#e87d61" opacity="0.55" />
        <ellipse cx="116" cy="83" rx="5.5" ry="3.2" fill="#e87d61" opacity="0.55" />
        <path
          d="M87 86 Q96 95 105 86"
          fill="none"
          stroke="#3a261e"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Body & terracotta vest */}
        <rect x="64" y="112" width="64" height="66" rx="26" fill="url(#mlVest)" />
        <circle cx="82" cy="134" r="8" fill="var(--sage-solid)" />
        <circle cx="82" cy="134" r="3" fill="#ffffff" />
        {/* Legs */}
        <rect x="74" y="172" width="16" height="30" rx="8" fill="#2b2623" />
        <rect x="102" y="172" width="16" height="30" rx="8" fill="#2b2623" />
        {/* Phone in hand */}
        <rect
          x="136"
          y="90"
          width="66"
          height="112"
          rx="16"
          fill="#1c1917"
          stroke="var(--border)"
          strokeWidth="2"
        />
        <rect x="142" y="98" width="54" height="96" rx="11" fill="url(#mlPhone)" />
        <rect x="150" y="114" width="34" height="14" rx="7" fill="var(--sage-soft)" />
        <rect x="156" y="136" width="34" height="14" rx="7" fill="var(--accent-solid)" />
        <rect x="150" y="158" width="28" height="12" rx="6" fill="var(--border)" />
      </svg>
      <p className={styles.fallbackCaption}>
        Mascota Târg Local îți pregătește mesajele salvate.
      </p>
    </div>
  );
}

export default function MascotPhone3D({
  replayKey = 0,
  reactKey = 0,
  unreadCount = 0,
  caption = "Salut! Îți deschid telefonul cu conversațiile salvate.",
  badgeLabel = "Live 3D",
  onPhaseChange,
  onAnimationDone,
  onReplay,
  className = "",
}) {
  const hostRef = useRef(null);
  const [webglAvailable] = useState(() => detectWebGL());
  const [renderError, setRenderError] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    getInitialReducedMotion()
  );

  const callbacksRef = useRef({ onPhaseChange, onAnimationDone });
  useEffect(() => {
    callbacksRef.current = { onPhaseChange, onAnimationDone };
  }, [onPhaseChange, onAnimationDone]);

  const unreadRef = useRef(unreadCount);
  const refreshScreenRef = useRef(null);
  useEffect(() => {
    unreadRef.current = unreadCount;
    refreshScreenRef.current?.();
  }, [unreadCount]);

  // Trigger counters read inside RAF without rebuilding the WebGL context
  const controlRef = useRef({
    replayNonce: replayKey,
    reactNonce: reactKey,
    userTapImpulse: 0,
  });

  useEffect(() => {
    controlRef.current.replayNonce = replayKey;
  }, [replayKey]);

  useEffect(() => {
    controlRef.current.reactNonce = reactKey;
  }, [reactKey]);

  // Listen for prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    function handleChange(event) {
      setReducedMotion(event.matches);
    }
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  // Main Three.js Scene Effect
  useEffect(() => {
    const container = hostRef.current;
    if (!container || !webglAvailable) {
      const timer = window.setTimeout(() => {
        callbacksRef.current.onPhaseChange?.("idle");
        callbacksRef.current.onAnimationDone?.();
      }, 0);
      return () => window.clearTimeout(timer);
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      const timer = window.setTimeout(() => {
        setRenderError(true);
        callbacksRef.current.onPhaseChange?.("idle");
        callbacksRef.current.onAnimationDone?.();
      }, 0);
      return () => window.clearTimeout(timer);
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 0.34, 6.1);
    camera.lookAt(0, 0.02, 0);

    // Lighting rig (theme-reactive)
    const hemiLight = new THREE.HemisphereLight(0xfff6eb, 0xd4c3b2, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.55);
    keyLight.position.set(3.2, 4.6, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf28466, 0.85);
    rimLight.position.set(-4.0, 2.2, -3.0);
    scene.add(rimLight);

    const phoneGlowLight = new THREE.PointLight(0xffb48a, 0.65, 5.5, 1.8);
    phoneGlowLight.position.set(0.5, 0.2, 1.8);
    scene.add(phoneGlowLight);

    // Shared materials (mutated cleanly on theme updates)
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf7d3b8,
      roughness: 0.52,
      metalness: 0.02,
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: 0xec8269,
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
    });
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x181513,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const browSmileMat = new THREE.MeshStandardMaterial({
      color: 0x3b261d,
      roughness: 0.6,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: 0xf9f3ea,
      roughness: 0.72,
      metalness: 0.02,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0xc04624,
      roughness: 0.56,
      metalness: 0.06,
    });
    const pocketMat = new THREE.MeshStandardMaterial({
      color: 0x9e3518,
      roughness: 0.6,
      metalness: 0.06,
    });
    const sageMat = new THREE.MeshStandardMaterial({
      color: 0x23694b,
      roughness: 0.36,
      metalness: 0.14,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe8b15a,
      roughness: 0.28,
      metalness: 0.72,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x2a2522,
      roughness: 0.75,
      metalness: 0.05,
    });
    const shoeSoleMat = new THREE.MeshStandardMaterial({
      color: 0xf6efe6,
      roughness: 0.65,
    });
    const phoneBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x23201e,
      roughness: 0.22,
      metalness: 0.78,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const phoneLensMat = new THREE.MeshPhysicalMaterial({
      color: 0x101114,
      roughness: 0.08,
      metalness: 0.6,
      clearcoat: 1.0,
    });

    let currentDark = isDarkTheme();
    let shadowTexture = createShadowTexture(currentDark);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
    });

    let screenTexture = createPhoneScreenTexture(currentDark, unreadRef.current);
    const phoneScreenMat = new THREE.MeshStandardMaterial({
      map: screenTexture,
      emissive: new THREE.Color(0xfff2e6),
      emissiveMap: screenTexture,
      emissiveIntensity: currentDark ? 0.62 : 0.38,
      roughness: 0.16,
      metalness: 0.08,
    });

    const auraRingMat = new THREE.MeshBasicMaterial({
      color: 0xc04624,
      transparent: true,
      opacity: 0.26,
    });
    const phoneHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf28466,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });

    // World root
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Ground shadow & rotating eco ring
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 2.5),
      shadowMat
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, -1.24, 0);
    stageGroup.add(shadowDisc);

    const auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.016, 12, 64),
      auraRingMat
    );
    auraRing.rotation.x = Math.PI / 2;
    auraRing.position.set(0, -1.2, 0);
    stageGroup.add(auraRing);

    // ===== MASCOT HIERARCHY =====
    const mascotGroup = new THREE.Group();
    stageGroup.add(mascotGroup);

    // Legs & shoes
    function buildLeg(xSign) {
      const legGroup = new THREE.Group();
      legGroup.position.set(xSign * 0.22, -0.78, 0);

      const leg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.135, 0.24, 8, 16),
        pantsMat
      );
      leg.position.y = -0.14;
      legGroup.add(leg);

      const shoe = new THREE.Mesh(
        new THREE.SphereGeometry(0.155, 18, 14),
        vestMat
      );
      shoe.scale.set(1.0, 0.62, 1.38);
      shoe.position.set(0, -0.35, 0.06);
      legGroup.add(shoe);

      const sole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.16, 0.045, 18),
        shoeSoleMat
      );
      sole.scale.set(1.0, 1.0, 1.35);
      sole.position.set(0, -0.42, 0.06);
      legGroup.add(sole);

      return legGroup;
    }

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    mascotGroup.add(leftLeg, rightLeg);

    // Torso
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, -0.18, 0);
    mascotGroup.add(torsoGroup);

    // Base cream shirt
    const shirtMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 0.44, 12, 24),
      shirtMat
    );
    shirtMesh.scale.set(1.02, 1.0, 0.9);
    torsoGroup.add(shirtMesh);

    // Terracotta apron / vest shell
    const vestMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.455, 0.495, 0.68, 28, 1, false),
      vestMat
    );
    vestMesh.scale.set(1.03, 1.0, 0.91);
    vestMesh.position.set(0, -0.11, 0.015);
    torsoGroup.add(vestMesh);

    // Apron rounded bottom hem
    const vestHem = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 12, 32),
      vestMat
    );
    vestHem.rotation.x = Math.PI / 2;
    vestHem.scale.set(1.06, 0.94, 1.0);
    vestHem.position.set(0, -0.42, 0.015);
    torsoGroup.add(vestHem);

    // Left & right vest straps over shoulders
    [-0.2, 0.2].forEach((xPos) => {
      const strap = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.068, 0.24, 6, 12),
        vestMat
      );
      strap.position.set(xPos, 0.28, 0.14);
      strap.rotation.x = -0.35;
      torsoGroup.add(strap);
    });

    // Front apron pocket + brass buttons
    const pocketShape = createRoundedRectShape(0.42, 0.22, 0.06);
    const pocketGeo = new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 3,
    });
    pocketGeo.center();
    const pocketMesh = new THREE.Mesh(pocketGeo, pocketMat);
    pocketMesh.position.set(0, -0.22, 0.43);
    torsoGroup.add(pocketMesh);

    [-0.17, 0.17].forEach((xPos) => {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.024, 14),
        brassMat
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(xPos, 0.16, 0.415);
      torsoGroup.add(btn);
    });

    // Sage Târg Local Eco Badge on chest
    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(-0.2, 0.04, 0.44);
    badgeGroup.rotation.y = -0.25;
    const badgeDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.03, 20),
      sageMat
    );
    badgeDisc.rotation.x = Math.PI / 2;
    const badgeRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.015, 8, 24),
      shirtMat
    );
    badgeRim.position.z = 0.012;
    const badgeLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 12, 10),
      shirtMat
    );
    badgeLeaf.scale.set(0.75, 1.2, 0.4);
    badgeLeaf.rotation.z = -0.45;
    badgeLeaf.position.set(0, 0, 0.02);
    badgeGroup.add(badgeDisc, badgeRim, badgeLeaf);
    torsoGroup.add(badgeGroup);

    // ===== HEAD =====
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.62, 0);
    torsoGroup.add(headGroup);

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.51, 32, 26),
      skinMat
    );
    headMesh.scale.set(1.06, 0.96, 0.98);
    headGroup.add(headMesh);

    // Cute ears
    [-0.51, 0.51].forEach((xPos) => {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 14, 12),
        skinMat
      );
      ear.scale.set(0.7, 1.0, 0.72);
      ear.position.set(xPos, -0.02, -0.02);
      headGroup.add(ear);
    });

    // Expressive eyes (grouped for blinking!)
    function buildEye(xPos) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(xPos, 0.04, 0.455);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.078, 18, 14),
        eyeMat
      );
      pupil.scale.set(0.88, 1.15, 0.56);
      eyeGroup.add(pupil);

      const catchMain = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 10, 10),
        catchlightMat
      );
      catchMain.position.set(0.026, 0.032, 0.044);
      eyeGroup.add(catchMain);

      const catchSub = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 8, 8),
        catchlightMat
      );
      catchSub.position.set(-0.022, -0.025, 0.045);
      eyeGroup.add(catchSub);

      return eyeGroup;
    }

    const leftEyeGroup = buildEye(-0.185);
    const rightEyeGroup = buildEye(0.185);
    headGroup.add(leftEyeGroup, rightEyeGroup);

    // Subtle arched eyebrows
    const leftBrow = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.016, 8, 16, Math.PI * 0.65),
      browSmileMat
    );
    leftBrow.position.set(-0.185, 0.165, 0.455);
    leftBrow.rotation.z = 0.52;

    const rightBrow = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.016, 8, 16, Math.PI * 0.65),
      browSmileMat
    );
    rightBrow.position.set(0.185, 0.165, 0.455);
    rightBrow.rotation.z = 0.56;
    headGroup.add(leftBrow, rightBrow);

    // Rosy warm cheeks
    [-0.31, 0.31].forEach((xPos) => {
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(0.082, 14, 12),
        cheekMat
      );
      cheek.scale.set(1.22, 0.72, 0.45);
      cheek.position.set(xPos, -0.075, 0.415);
      headGroup.add(cheek);
    });

    // Little rounded button nose
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 12, 10),
      skinMat
    );
    nose.position.set(0, -0.04, 0.505);
    headGroup.add(nose);

    // Joyful smile arc
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.02, 10, 24, Math.PI * 0.72),
      browSmileMat
    );
    smile.position.set(0, -0.095, 0.468);
    smile.rotation.z = Math.PI + Math.PI * 0.14;
    headGroup.add(smile);

    // Jaunty Terracotta Beret
    const hatGroup = new THREE.Group();
    hatGroup.position.set(-0.02, 0.41, -0.01);
    hatGroup.rotation.z = 0.14;
    hatGroup.rotation.x = -0.1;

    const beretCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.49, 26, 20),
      vestMat
    );
    beretCrown.scale.set(1.12, 0.44, 1.06);
    beretCrown.position.y = 0.06;

    const beretBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.052, 12, 30),
      pocketMat
    );
    beretBand.rotation.x = Math.PI / 2;
    beretBand.position.y = -0.04;

    const beretStem = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.028, 0.085, 6, 10),
      pocketMat
    );
    beretStem.position.set(0.02, 0.28, 0);
    beretStem.rotation.z = -0.22;

    hatGroup.add(beretCrown, beretBand, beretStem);
    headGroup.add(hatGroup);

    // ===== ARTICULATED ARMS =====
    function buildArm(xSign) {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(xSign * 0.52, 0.2, 0.02);

      const sleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.125, 0.16, 8, 14),
        shirtMat
      );
      sleeve.position.y = -0.14;
      shoulderPivot.add(sleeve);

      const forearm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.102, 0.24, 8, 14),
        skinMat
      );
      forearm.position.y = -0.36;
      shoulderPivot.add(forearm);

      const hand = new THREE.Mesh(
        new THREE.SphereGeometry(0.122, 16, 14),
        skinMat
      );
      hand.position.y = -0.53;
      shoulderPivot.add(hand);

      const thumb = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 10, 10),
        skinMat
      );
      thumb.position.set(-xSign * 0.095, -0.5, 0.055);
      shoulderPivot.add(thumb);

      return shoulderPivot;
    }

    const leftArmPivot = buildArm(-1);
    const rightArmPivot = buildArm(1);
    torsoGroup.add(leftArmPivot, rightArmPivot);

    // ===== GLOSSY 3D PHONE =====
    const phoneGroup = new THREE.Group();
    stageGroup.add(phoneGroup);

    const phoneShape = createRoundedRectShape(0.68, 1.28, 0.11);
    const phoneGeo = new THREE.ExtrudeGeometry(phoneShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.02,
      bevelSegments: 4,
    });
    phoneGeo.center();
    const phoneBody = new THREE.Mesh(phoneGeo, phoneBodyMat);
    phoneGroup.add(phoneBody);

    // OLED illuminated front screen
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.60, 1.18),
      phoneScreenMat
    );
    phoneScreen.position.z = 0.055;
    phoneGroup.add(phoneScreen);

    // Subtle rear camera bump & twin lenses
    const cameraBumpShape = createRoundedRectShape(0.24, 0.26, 0.05);
    const cameraBumpGeo = new THREE.ExtrudeGeometry(cameraBumpShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    cameraBumpGeo.center();
    const cameraBump = new THREE.Mesh(cameraBumpGeo, phoneBodyMat);
    cameraBump.position.set(-0.15, 0.42, -0.06);
    phoneGroup.add(cameraBump);

    [-0.055, 0.055].forEach((yOff) => {
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, 0.025, 16),
        phoneLensMat
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(-0.19, 0.42 + yOff, -0.075);
      phoneGroup.add(lens);
    });

    // Warm halo behind the phone during presentation
    const phoneHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.96, 36),
      phoneHaloMat
    );
    phoneHalo.position.z = -0.08;
    phoneGroup.add(phoneHalo);

    // ===== FLOATING AMBIENT CHAT ORBITALS =====
    const orbitals = [];
    const orbitalSpecs = [
      { pos: [-1.45, 0.85, -0.55], color: 0x23694b, r: 0.095, speed: 1.2, phase: 0.2 },
      { pos: [1.45, 0.92, -0.45], color: 0xe6a040, r: 0.082, speed: 1.5, phase: 1.6 },
      { pos: [-1.32, -0.42, -0.35], color: 0xc04624, r: 0.068, speed: 1.35, phase: 2.9 },
      { pos: [1.38, -0.35, -0.5], color: 0x58c996, r: 0.075, speed: 1.1, phase: 4.1 },
    ];
    orbitalSpecs.forEach((spec) => {
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.3,
        metalness: 0.12,
        emissive: new THREE.Color(spec.color),
        emissiveIntensity: 0.16,
      });
      const mesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(spec.r, spec.r * 0.75, 6, 12),
        mat
      );
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.rotation.z = spec.phase * 0.35;
      stageGroup.add(mesh);
      orbitals.push({ mesh, base: spec.pos, speed: spec.speed, phase: spec.phase });
    });

    // Apply theme colors & textures live
    function applyTheme(dark) {
      currentDark = dark;

      if (dark) {
        hemiLight.color.setHex(0xffe9d6);
        hemiLight.groundColor.setHex(0x2a221d);
        hemiLight.intensity = 1.25;
        keyLight.color.setHex(0xffebd6);
        keyLight.intensity = 1.75;
        rimLight.color.setHex(0xf28466);
        rimLight.intensity = 1.25;
        vestMat.color.setHex(0xd4512c);
        pocketMat.color.setHex(0xa83a1b);
        sageMat.color.setHex(0x3ba878);
        auraRingMat.color.setHex(0xf28466);
        auraRingMat.opacity = 0.34;
        phoneScreenMat.emissiveIntensity = 0.68;
      } else {
        hemiLight.color.setHex(0xfff8ef);
        hemiLight.groundColor.setHex(0xd6c7b7);
        hemiLight.intensity = 1.45;
        keyLight.color.setHex(0xfff3e4);
        keyLight.intensity = 1.5;
        rimLight.color.setHex(0xe57452);
        rimLight.intensity = 0.75;
        vestMat.color.setHex(0xc04624);
        pocketMat.color.setHex(0x9e3518);
        sageMat.color.setHex(0x23694b);
        auraRingMat.color.setHex(0xc04624);
        auraRingMat.opacity = 0.22;
        phoneScreenMat.emissiveIntensity = 0.36;
      }

      const nextShadow = createShadowTexture(dark);
      shadowMat.map = nextShadow;
      shadowMat.needsUpdate = true;
      shadowTexture.dispose();
      shadowTexture = nextShadow;

      const nextScreen = createPhoneScreenTexture(dark, unreadRef.current);
      phoneScreenMat.map = nextScreen;
      phoneScreenMat.emissiveMap = nextScreen;
      phoneScreenMat.needsUpdate = true;
      screenTexture.dispose();
      screenTexture = nextScreen;
    }

    function refreshPhoneScreen() {
      const nextScreen = createPhoneScreenTexture(currentDark, unreadRef.current);
      phoneScreenMat.map = nextScreen;
      phoneScreenMat.emissiveMap = nextScreen;
      phoneScreenMat.needsUpdate = true;
      screenTexture.dispose();
      screenTexture = nextScreen;
      if (reducedMotion) {
        renderer.render(scene, camera);
      }
    }

    refreshScreenRef.current = refreshPhoneScreen;
    applyTheme(currentDark);

    // Resize handling
    function updateSize() {
      const width = Math.max(container.clientWidth, 1);
      const height = Math.max(container.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    updateSize();

    const resizeObserver = new ResizeObserver(() => {
      updateSize();
      if (reducedMotion) {
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    // Live theme MutationObserver
    const themeObserver = new MutationObserver(() => {
      const darkNow = isDarkTheme();
      if (darkNow !== currentDark) {
        applyTheme(darkNow);
        if (reducedMotion) {
          renderer.render(scene, camera);
        }
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Pointer tracking
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    function handlePointerMove(e) {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointer.targetX = clamp(nx, -1, 1);
      pointer.targetY = clamp(ny, -1, 1);
    }
    function handlePointerLeave() {
      pointer.targetX = 0;
      pointer.targetY = 0;
    }
    function handleCanvasClick() {
      controlRef.current.userTapImpulse = 1.0;
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerleave", handlePointerLeave);
    renderer.domElement.addEventListener("click", handleCanvasClick);

    // Choreography & idle state
    let introElapsed = reducedMotion ? 2.5 : 0;
    let totalElapsed = 0;
    let lastPhase = "";
    let doneEmitted = false;
    let lastReplayNonce = controlRef.current.replayNonce;
    let lastReactNonce = controlRef.current.reactNonce;
    let reactTimer = 0;

    // Natural blink timer
    let nextBlinkAt = 2.6;
    let blinkProgress = -1;

    function applyPose(introT, idleT, dt) {
      // Phase reporting
      let currentPhase = "idle";
      if (introT < 0.55) {
        currentPhase = "salut";
      } else if (introT < 1.35) {
        currentPhase = "deschidere";
      }

      if (currentPhase !== lastPhase) {
        lastPhase = currentPhase;
        callbacksRef.current.onPhaseChange?.(currentPhase);
      }
      if (!doneEmitted && introT >= 1.35) {
        doneEmitted = true;
        callbacksRef.current.onAnimationDone?.();
      }

      // Smooth pointer interpolation
      const followRate = reducedMotion ? 1 : Math.min(1, dt * 6.5);
      pointer.x = lerp(pointer.x, pointer.targetX, followRate);
      pointer.y = lerp(pointer.y, pointer.targetY, followRate);

      // Happy reaction hop (on click or message sent)
      if (reactTimer > 0) {
        reactTimer = Math.max(0, reactTimer - dt * 1.9);
      }
      const hopOffset = Math.sin(reactTimer * Math.PI) * 0.2;

      if (introT < 0.55) {
        // PHASE 1: Friendly bounce-in + energetic wave!
        const p = clamp(introT / 0.55, 0, 1);
        const bounce = easeOutBack(p);
        mascotGroup.position.set(0, lerp(-1.85, -0.02, bounce), 0);
        mascotGroup.rotation.y = lerp(-0.35, 0.08, easeOutExpo(p));

        const squash = 1 + Math.sin(p * Math.PI) * 0.08;
        mascotGroup.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

        // Right arm raises high and waves!
        const wave = Math.sin(introT * 26) * 0.34;
        rightArmPivot.rotation.set(-0.22, 0, 2.32 + wave);
        // Left arm holds phone at side
        leftArmPivot.rotation.set(-0.48, 0.15, -0.36);

        headGroup.rotation.set(-0.06, 0.08, Math.sin(introT * 13) * 0.07);
        leftBrow.position.y = 0.185;
        rightBrow.position.y = 0.185;

        // Phone nestled by left hand
        phoneGroup.position.set(-0.62, -0.18 + mascotGroup.position.y, 0.42);
        phoneGroup.rotation.set(0.08, 0.52, 0.16);
        phoneGroup.scale.setScalar(0.68);
        phoneHaloMat.opacity = 0.06;
        phoneGlowLight.intensity = 0.55;

        camera.position.set(0, 0.34, 6.1);
        camera.lookAt(0, 0.02, 0);
      } else if (introT < 1.35) {
        // PHASE 2: Both arms raise & present glowing 3D Phone + Camera zoom-in!
        const p = clamp((introT - 0.55) / 0.8, 0, 1);
        const e = easeInOutCubic(p);

        mascotGroup.position.set(lerp(0, -0.1, e), -0.02 + Math.sin(p * Math.PI) * 0.09, 0);
        mascotGroup.rotation.y = lerp(0.08, 0.14, e);
        mascotGroup.scale.set(1, 1, 1);

        // Both arms lift forward to present the phone
        rightArmPivot.rotation.set(lerp(-0.22, -1.25, e), 0, lerp(2.32, 0.35, e));
        leftArmPivot.rotation.set(lerp(-0.48, -1.22, e), lerp(0.15, -0.15, e), lerp(-0.36, -0.32, e));

        headGroup.rotation.set(lerp(-0.06, 0.03, e), lerp(0.08, 0.1, e), lerp(0, -0.04, e));
        leftBrow.position.y = lerp(0.185, 0.195, e);
        rightBrow.position.y = lerp(0.185, 0.195, e);

        // Phone glides toward camera, rotates frontal, and scales up!
        phoneGroup.position.set(
          lerp(-0.62, 0.04, e),
          lerp(-0.18, 0.08, e),
          lerp(0.42, 1.85, e)
        );
        phoneGroup.rotation.set(
          lerp(0.08, -0.04, e),
          lerp(0.52, -0.03, e),
          lerp(0.16, 0, e)
        );
        phoneGroup.scale.setScalar(lerp(0.68, 1.48, easeOutBack(Math.min(1, p * 1.04))));
        phoneHaloMat.opacity = Math.sin(p * Math.PI) * 0.42;
        phoneHalo.scale.setScalar(lerp(0.8, 1.38, e));
        phoneGlowLight.intensity = lerp(0.55, 1.85, e);
        phoneGlowLight.position.set(phoneGroup.position.x, phoneGroup.position.y, phoneGroup.position.z + 0.5);

        // Smooth camera zoom-in toward the phone
        camera.position.set(lerp(0, 0.06, e), lerp(0.34, 0.16, e), lerp(6.1, 4.55, e));
        camera.lookAt(lerp(0, 0.04, e), lerp(0.02, 0.06, e), lerp(0, 0.4, e));
      } else {
        // PHASE 3: Alive expressive idle beside active phone UI!
        const settleP = reducedMotion ? 1 : clamp((introT - 1.35) / 0.55, 0, 1);
        const s = easeOutExpo(settleP);

        const breath = reducedMotion ? 0 : Math.sin(idleT * 2.15) * 0.038;
        const sway = reducedMotion ? 0 : Math.sin(idleT * 1.25) * 0.035;

        mascotGroup.position.set(lerp(-0.1, -0.26, s), -0.02 + breath + hopOffset, 0);
        mascotGroup.rotation.y = lerp(0.14, 0.24, s) + pointer.x * 0.18 + sway;
        mascotGroup.scale.set(1, 1 + (reducedMotion ? 0 : Math.sin(idleT * 2.15) * 0.015), 1);

        // Left arm holds phone proudly to the right; right arm relaxes or gives happy wave on reaction
        const reactWave = reactTimer > 0 ? Math.sin(reactTimer * Math.PI * 3) * 0.42 : 0;
        const rightLift = reactTimer > 0 ? lerp(0.24, 2.2, Math.sin(reactTimer * Math.PI)) : 0.24;

        rightArmPivot.rotation.set(
          lerp(-1.25, -0.18, s),
          0,
          lerp(0.35, rightLift, s) + reactWave + (reducedMotion ? 0 : Math.sin(idleT * 1.8) * 0.04)
        );
        leftArmPivot.rotation.set(
          lerp(-1.22, -0.82, s),
          lerp(-0.15, -0.22, s),
          lerp(-0.32, -0.28, s)
        );

        // Head smoothly tracks cursor!
        headGroup.rotation.set(
          clamp(-pointer.y * 0.24, -0.28, 0.26) + (reducedMotion ? 0 : Math.sin(idleT * 1.4) * 0.025),
          clamp(pointer.x * 0.38, -0.42, 0.42) + 0.06,
          -pointer.x * 0.08
        );
        leftBrow.position.y = 0.168 + (reactTimer > 0 ? 0.025 : 0);
        rightBrow.position.y = 0.168 + (reactTimer > 0 ? 0.025 : 0);

        // Phone hovers proudly right beside the mascot's outstretched hand
        const phoneFloat = reducedMotion ? 0 : Math.sin(idleT * 2.4 + 0.6) * 0.055;
        phoneGroup.position.set(
          lerp(0.04, 0.74, s),
          lerp(0.08, 0.04, s) + phoneFloat,
          lerp(1.85, 0.62, s)
        );
        phoneGroup.rotation.set(
          lerp(-0.04, -0.05, s) - pointer.y * 0.1,
          lerp(-0.03, -0.26, s) + pointer.x * 0.14,
          0.04
        );
        phoneGroup.scale.setScalar(lerp(1.48, 0.82, s));
        phoneHaloMat.opacity = lerp(0.18, 0.08, s);
        phoneHalo.scale.setScalar(1.02 + (reducedMotion ? 0 : Math.sin(idleT * 2.2) * 0.05));
        phoneGlowLight.intensity = lerp(1.85, 0.95, s);
        phoneGlowLight.position.set(phoneGroup.position.x, phoneGroup.position.y, phoneGroup.position.z + 0.6);

        // Settle camera nicely framing both mascot & floating phone
        camera.position.set(lerp(0.06, 0.12, s), lerp(0.16, 0.24, s), lerp(4.55, 5.25, s));
        camera.lookAt(lerp(0.04, 0.12, s), 0.02, 0);
      }

      // Natural periodic blinking
      if (!reducedMotion) {
        if (blinkProgress >= 0) {
          blinkProgress += dt * 7.2;
          const blinkScaleY =
            blinkProgress < 0.5
              ? lerp(1, 0.08, blinkProgress * 2)
              : lerp(0.08, 1, (blinkProgress - 0.5) * 2);
          leftEyeGroup.scale.y = clamp(blinkScaleY, 0.08, 1);
          rightEyeGroup.scale.y = clamp(blinkScaleY, 0.08, 1);
          if (blinkProgress >= 1) {
            blinkProgress = -1;
            leftEyeGroup.scale.y = 1;
            rightEyeGroup.scale.y = 1;
          }
        } else if (idleT >= nextBlinkAt) {
          blinkProgress = 0;
          nextBlinkAt = idleT + 2.8 + Math.random() * 2.4;
        }
      }

      // Ambient shadow & orbitals
      const jumpScale = clamp(1 - (mascotGroup.position.y + 0.02) * 0.25, 0.65, 1.05);
      shadowDisc.scale.setScalar(jumpScale);
      auraRing.rotation.z = idleT * 0.35;

      orbitals.forEach((orb) => {
        const dy = reducedMotion ? 0 : Math.sin(idleT * orb.speed + orb.phase) * 0.13;
        orb.mesh.position.y = orb.base[1] + dy;
        orb.mesh.rotation.y = idleT * 0.6 + orb.phase;
      });
    }

    // Reduced motion: render single settled static frame & exit loop
    if (reducedMotion) {
      applyPose(2.5, 0, 0.016);
      renderer.render(scene, camera);
      const timer = window.setTimeout(() => {
        callbacksRef.current.onPhaseChange?.("idle");
        callbacksRef.current.onAnimationDone?.();
      }, 0);

      return () => {
        refreshScreenRef.current = null;
        window.clearTimeout(timer);
        resizeObserver.disconnect();
        themeObserver.disconnect();
        window.removeEventListener("pointermove", handlePointerMove);
        container.removeEventListener("pointerleave", handlePointerLeave);
        renderer.domElement.removeEventListener("click", handleCanvasClick);
        disposeObject3D(scene);
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }

    // Standard 60fps animation loop with visibility pause
    let rafId = 0;
    let lastTime = performance.now();
    let paused = document.hidden;

    function tick(now) {
      if (paused) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      // Handle replay request without tearing down WebGL
      if (controlRef.current.replayNonce !== lastReplayNonce) {
        lastReplayNonce = controlRef.current.replayNonce;
        introElapsed = 0;
        doneEmitted = false;
        lastPhase = "";
      }

      // Handle happy reaction trigger (new message / chat selected / tap)
      if (
        controlRef.current.reactNonce !== lastReactNonce ||
        controlRef.current.userTapImpulse > 0
      ) {
        lastReactNonce = controlRef.current.reactNonce;
        controlRef.current.userTapImpulse = 0;
        reactTimer = 1.0;
      }

      introElapsed += dt;
      totalElapsed += dt;

      applyPose(introElapsed, totalElapsed, dt);
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        paused = true;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        paused = false;
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    if (!paused) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      refreshScreenRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      renderer.domElement.removeEventListener("click", handleCanvasClick);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [webglAvailable, reducedMotion]);

  const showFallback = !webglAvailable || renderError;

  return (
    <div className={`${styles.stage} ${className}`.trim()}>
      <div className={styles.topBar}>
        <span className={styles.mascotPill}>
          <span className={styles.liveDot} aria-hidden="true" />
          <span>Mascota Târg Local</span>
        </span>

        {onReplay && !reducedMotion && !showFallback && (
          <button
            type="button"
            className={styles.replayBtn}
            onClick={onReplay}
            title="Reia animația de prezentare 3D"
          >
            <span className={styles.replayIcon} aria-hidden="true">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </span>
            <span>Reia animația</span>
          </button>
        )}
      </div>

      {showFallback ? (
        <MascotFallbackIllustration />
      ) : (
        <div
          ref={hostRef}
          className={styles.canvasHost}
          role="img"
          aria-label="Scenă 3D interactivă: omulețul Târg Local te salută și deschide telefonul cu conversații"
          title="Apasă pe omuleț pentru un salut!"
        />
      )}

      <div className={styles.hintBadge}>
        <p className={styles.hintText}>{caption}</p>
        <span className={styles.hintMeta}>{badgeLabel}</span>
      </div>
    </div>
  );
}
