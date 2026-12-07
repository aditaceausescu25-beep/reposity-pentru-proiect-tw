import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";
import {
  ETICHETE_LABEL,
  calculeazaImpactEco,
  estimeazaSpecificatii3D,
} from "../constants.js";
import {
  MODEL_LABELS,
  createProductMesh3D,
  detecteazaTipModel3D,
  disposeObject3D,
} from "../three/productModels.js";
import { IconLeaf } from "./Icons.jsx";
import styles from "./CompareScene3D.module.css";

const DEFAULT_YAW = 0.45;
const DEFAULT_PITCH = 0.14;
const MAX_PITCH = (38 * Math.PI) / 180;
const INTRO_DURATION = 0.85;

const CATEGORY_STUDIO = {
  vanzare: { accent: 0xc84b28, rim: 0xf28466 },
  schimb: { accent: 0xd98a1c, rim: 0xf4be5e },
  donatie: { accent: 0x2f855f, rim: 0x58c996 },
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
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
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, "rgba(16, 13, 11, 0.54)");
    grad.addColorStop(0.5, "rgba(16, 13, 11, 0.22)");
    grad.addColorStop(0.8, "rgba(16, 13, 11, 0.05)");
    grad.addColorStop(1, "rgba(16, 13, 11, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function IconRotate360({ size = 15 }) {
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
      <path d="M21 12c0 2.76-4.03 5-9 5s-9-2.24-9-5 4.03-5 9-5c3.4 0 6.36 1.05 7.88 2.6" />
      <path d="m17 10 3.5.3-.5-3.5" />
      <path d="M12 3v3M12 18v3" />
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

function IconWeight({ size = 13 }) {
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
      <path d="M9.5 6a2.5 2.5 0 1 1 5 0" />
      <path d="M5.5 8.5h13l1.8 11a1.5 1.5 0 0 1-1.5 1.7H5.2a1.5 1.5 0 0 1-1.5-1.7l1.8-11Z" />
    </svg>
  );
}

function getSlotPositions(count) {
  if (count >= 3) return [-2.45, 0, 2.45];
  if (count === 2) return [-1.52, 1.52];
  return [0];
}

export default function CompareScene3D({ produse = [] }) {
  const prefersReduced = useReducedMotion();
  const [webglAvailable] = useState(() => areSuportWebGL());
  const [webglFailed, setWebglFailed] = useState(false);
  const [autoRotate, setAutoRotate] = useState(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  });
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef(null);
  const mountRef = useRef(null);
  const autoRotateRef = useRef(autoRotate);
  const prefersReducedRef = useRef(Boolean(prefersReduced));

  const motionRef = useRef({
    rotY: DEFAULT_YAW,
    targetRotY: DEFAULT_YAW,
    rotX: DEFAULT_PITCH,
    targetRotX: DEFAULT_PITCH,
    dragging: false,
    lastX: 0,
    lastY: 0,
    introElapsed: 0,
  });

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    prefersReducedRef.current = Boolean(prefersReduced);
  }, [prefersReduced]);

  const items = useMemo(() => {
    return (Array.isArray(produse) ? produse : []).slice(0, 3).map((p) => {
      const tipModel = detecteazaTipModel3D(p);
      return {
        id: p.id,
        titlu: p.titlu ?? "Produs",
        pret: p.pret ?? "-",
        eticheta: p.eticheta ?? "Vanzare",
        descriere: p.descriere ?? "",
        imagine: p.imagine ?? "",
        eco: calculeazaImpactEco(p),
        specs: estimeazaSpecificatii3D(p),
        modelLabel: MODEL_LABELS[tipModel] ?? MODEL_LABELS.generic,
      };
    });
  }, [produse]);

  const itemsSignature = useMemo(
    () =>
      items
        .map((it) => `${it.id}:${it.titlu}:${it.eticheta}`)
        .join("|"),
    [items]
  );

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const use3D = webglAvailable && !webglFailed && items.length > 0;

  useEffect(() => {
    if (!use3D) return undefined;

    const mount = mountRef.current;
    if (!mount) return undefined;

    const currentItems = itemsRef.current;
    if (currentItems.length === 0) return undefined;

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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const canvasEl = renderer.domElement;
    canvasEl.className = styles.webglCanvas;
    canvasEl.setAttribute(
      "aria-label",
      `Scenă 3D comparativă cu ${currentItems.length} produse`
    );
    mount.replaceChildren(canvasEl);

    const scene = new THREE.Scene();
    const initialW = Math.max(mount.clientWidth, 300);
    const initialH = Math.max(mount.clientHeight, 240);
    const count = currentItems.length;

    const camera = new THREE.PerspectiveCamera(
      34,
      initialW / initialH,
      0.1,
      50
    );

    function actualizeazaCamera(w, h) {
      const aspect = w / Math.max(h, 1);
      camera.aspect = aspect;
      const baseZ = count >= 3 ? 7.45 : count === 2 ? 5.65 : 4.6;
      const narrowBoost =
        aspect < 1.55
          ? (1.55 - aspect) * (count >= 3 ? 4.4 : 2.8)
          : 0;
      camera.position.set(0, 1.02, baseZ + narrowBoost);
      camera.lookAt(0, -0.05, 0);
      camera.updateProjectionMatrix();
    }

    actualizeazaCamera(initialW, initialH);
    renderer.setSize(initialW, initialH, false);

    // Iluminare studio unificată
    const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xd4c8ba, 1.18);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 1.85);
    keyLight.position.set(4.5, 7.2, 5.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdce9ff, 0.72);
    fillLight.position.set(-5.2, 3.2, 3.6);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xf28466, 5.4, 18, 1.35);
    rimLight.position.set(0, 3.4, -4.6);
    scene.add(rimLight);

    // Piedestale gemene + modele 3D
    const contactTexture = creeazaTexturaUmbraContact();
    const xSlots = getSlotPositions(count);
    const entries = [];
    const baseMaterials = [];
    const topMaterials = [];
    const rimMaterials = [];
    const contactMaterials = [];

    currentItems.forEach((item, idx) => {
      const etichetaKey = (item.eticheta || "Vanzare").toLowerCase();
      const palette = CATEGORY_STUDIO[etichetaKey] ?? CATEGORY_STUDIO.vanzare;
      const xPos = xSlots[idx] ?? 0;

      const pedestalGroup = new THREE.Group();
      pedestalGroup.position.set(xPos, -0.98, 0);

      const baseMat = new THREE.MeshStandardMaterial({
        color: 0xe7dfd3,
        roughness: 0.44,
        metalness: 0.18,
      });
      const topMat = new THREE.MeshStandardMaterial({
        color: 0xf7f2ea,
        roughness: 0.36,
        metalness: 0.14,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: palette.accent,
        emissive: palette.rim,
        emissiveIntensity: 0.9,
        roughness: 0.26,
        metalness: 0.55,
      });
      const contactMat = new THREE.MeshBasicMaterial({
        map: contactTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      });

      baseMaterials.push(baseMat);
      topMaterials.push(topMat);
      rimMaterials.push(rimMat);
      contactMaterials.push(contactMat);

      const baseCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(1.04, 1.14, 0.14, 52),
        baseMat
      );
      baseCyl.receiveShadow = true;
      pedestalGroup.add(baseCyl);

      const topPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.96, 0.035, 52),
        topMat
      );
      topPlate.position.y = 0.085;
      topPlate.receiveShadow = true;
      pedestalGroup.add(topPlate);

      const neonRim = new THREE.Mesh(
        new THREE.TorusGeometry(1.04, 0.02, 14, 64),
        rimMat
      );
      neonRim.rotation.x = Math.PI / 2;
      neonRim.position.y = 0.068;
      pedestalGroup.add(neonRim);

      const contactShadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.86, 40),
        contactMat
      );
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = 0.106;
      pedestalGroup.add(contactShadow);

      scene.add(pedestalGroup);

      // Obiectul 3D (targetSize 1.55 conform specificației)
      const productRig = new THREE.Group();
      const productMesh = createProductMesh3D(item, 1.55);

      productMesh.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });

      const bounds = new THREE.Box3().setFromObject(productMesh);
      const minY = Number.isFinite(bounds.min.y) ? bounds.min.y : -0.78;
      const restY = -0.76 - minY;
      productMesh.position.y += restY;
      const pivotY = 0.04;
      productMesh.position.y -= pivotY;
      productRig.position.set(xPos, pivotY, 0);
      productRig.add(productMesh);
      scene.add(productRig);

      entries.push({
        pedestalGroup,
        productRig,
        productMesh,
        contactShadow,
        pivotY,
        phase: idx * 1.15,
      });
    });

    function aplicaTema(isDark) {
      renderer.toneMappingExposure = isDark ? 1.18 : 1.06;
      if (isDark) {
        hemiLight.color.setHex(0xe8e2da);
        hemiLight.groundColor.setHex(0x221d1a);
        hemiLight.intensity = 0.88;
        keyLight.intensity = 1.98;
        fillLight.intensity = 0.6;
        rimLight.intensity = 6.8;
        baseMaterials.forEach((mat) => mat.color.setHex(0x282320));
        topMaterials.forEach((mat) => mat.color.setHex(0x332d29));
        rimMaterials.forEach((mat) => {
          mat.emissiveIntensity = 1.25;
        });
        contactMaterials.forEach((mat) => {
          mat.opacity = 0.84;
        });
      } else {
        hemiLight.color.setHex(0xfffaf2);
        hemiLight.groundColor.setHex(0xd6cabd);
        hemiLight.intensity = 1.2;
        keyLight.intensity = 1.82;
        fillLight.intensity = 0.74;
        rimLight.intensity = 4.6;
        baseMaterials.forEach((mat) => mat.color.setHex(0xe7dfd3));
        topMaterials.forEach((mat) => mat.color.setHex(0xf7f2ea));
        rimMaterials.forEach((mat) => {
          mat.emissiveIntensity = 0.85;
        });
        contactMaterials.forEach((mat) => {
          mat.opacity = 0.6;
        });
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

    const m = motionRef.current;
    m.rotY = DEFAULT_YAW;
    m.targetRotY = DEFAULT_YAW;
    m.rotX = DEFAULT_PITCH;
    m.targetRotX = DEFAULT_PITCH;
    m.dragging = false;
    m.introElapsed = prefersReducedRef.current ? INTRO_DURATION : 0;

    const resizeObserver = new ResizeObserver((obsEntries) => {
      for (const entry of obsEntries) {
        const w = Math.max(Math.round(entry.contentRect.width), 260);
        const h = Math.max(Math.round(entry.contentRect.height), 200);
        actualizeazaCamera(w, h);
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(mount);

    let isVisible = true;
    let tabHidden = document.hidden;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;

    function tick(now) {
      if (!isVisible || tabHidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsedTotal += dt;

      const reduced = prefersReducedRef.current;

      let introScale = 1;
      let introRotOffset = 0;
      let introYOffset = 0;
      if (!reduced && m.introElapsed < INTRO_DURATION) {
        m.introElapsed = Math.min(m.introElapsed + dt, INTRO_DURATION);
        const p = easeOutExpo(m.introElapsed / INTRO_DURATION);
        introScale = 0.35 + 0.65 * p;
        introRotOffset = (1 - p) * -Math.PI * 1.25;
        introYOffset = (1 - p) * 0.3;
      }

      const introDone = reduced || m.introElapsed >= INTRO_DURATION;
      if (!reduced && autoRotateRef.current && !m.dragging && introDone) {
        m.targetRotY += dt * 0.52;
      }

      const damp = reduced ? 1 : 1 - Math.exp(-10.5 * dt);
      m.rotY += (m.targetRotY - m.rotY) * damp;
      m.rotX += (m.targetRotX - m.rotX) * damp;

      entries.forEach((entry) => {
        const floatY =
          reduced || m.dragging
            ? 0
            : Math.sin(elapsedTotal * 1.9 + entry.phase) * 0.028;

        entry.productRig.rotation.y = m.rotY + introRotOffset;
        entry.productRig.rotation.x = m.rotX;
        entry.productRig.scale.setScalar(introScale);
        entry.productRig.position.y = entry.pivotY + introYOffset + floatY;
        entry.pedestalGroup.rotation.y = reduced ? 0 : -elapsedTotal * 0.14;
        if (!reduced) {
          entry.contactShadow.scale.setScalar(1 - floatY * 1.3);
        }
      });

      renderer.render(scene, camera);
    }

    function startLoop() {
      if (!rafId && isVisible && !tabHidden) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    const intersectionObserver = new IntersectionObserver(
      (obsEntries) => {
        isVisible = Boolean(obsEntries[0]?.isIntersecting);
        if (isVisible) startLoop();
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(mount);

    function handleVisibility() {
      tabHidden = document.hidden;
      if (!tabHidden) startLoop();
    }
    document.addEventListener("visibilitychange", handleVisibility);

    startLoop();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibility);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();

      entries.forEach((entry) => {
        scene.remove(entry.productRig);
        scene.remove(entry.pedestalGroup);
        disposeObject3D(entry.productMesh);
        disposeObject3D(entry.pedestalGroup);
      });
      contactTexture.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === mount) {
        mount.removeChild(canvasEl);
      }
    };
  }, [use3D, itemsSignature]);

  const handlePointerDown = useCallback((e) => {
    if (e.target.closest("button")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const m = motionRef.current;
    m.dragging = true;
    m.lastX = e.clientX;
    m.lastY = e.clientY;
    setIsDragging(true);
  }, []);

  const handlePointerMove = useCallback((e) => {
    const el = stageRef.current;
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

    const dx = e.clientX - m.lastX;
    const dy = e.clientY - m.lastY;
    m.lastX = e.clientX;
    m.lastY = e.clientY;

    m.targetRotY += dx * 0.0125;
    m.targetRotX = clamp(m.targetRotX + dy * 0.008, -MAX_PITCH, MAX_PITCH);
  }, []);

  const finishDrag = useCallback((e) => {
    const m = motionRef.current;
    if (!m.dragging) return;
    m.dragging = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setIsDragging(false);
  }, []);

  const handleKeyDown = useCallback((e) => {
    const m = motionRef.current;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      m.targetRotY -= 0.34;
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      m.targetRotY += 0.34;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      m.targetRotX = clamp(m.targetRotX - 0.16, -MAX_PITCH, MAX_PITCH);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      m.targetRotX = clamp(m.targetRotX + 0.16, -MAX_PITCH, MAX_PITCH);
    } else if (e.key === "0") {
      e.preventDefault();
      m.targetRotY = DEFAULT_YAW;
      m.targetRotX = DEFAULT_PITCH;
    }
  }, []);

  function handleResetAngle() {
    const m = motionRef.current;
    m.targetRotY = DEFAULT_YAW;
    m.targetRotX = DEFAULT_PITCH;
  }

  if (items.length === 0) return null;

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      style={{ "--cols": items.length }}
    >
      <div className={styles.topBar}>
        <div className={styles.studioPill}>
          <span className={styles.liveDot} aria-hidden="true" />
          <span>
            Studio 3D sincronizat • {items.length}{" "}
            {items.length === 1 ? "model" : "modele"}
          </span>
        </div>

        {use3D && (
          <div className={styles.controls}>
            <button
              type="button"
              className={
                autoRotate && !prefersReduced
                  ? `${styles.ctrlBtn} ${styles.ctrlBtnActive}`
                  : styles.ctrlBtn
              }
              aria-pressed={Boolean(autoRotate && !prefersReduced)}
              disabled={Boolean(prefersReduced)}
              title={
                prefersReduced
                  ? "Auto-rotirea este dezactivată conform preferinței de mișcare redusă"
                  : "Comută auto-rotirea sincronizată 360°"
              }
              onClick={() => setAutoRotate((prev) => !prev)}
            >
              <IconRotate360 size={15} />
              <span>Auto-rotire 360°</span>
            </button>

            <button
              type="button"
              className={styles.ctrlBtn}
              onClick={handleResetAngle}
              title="Resetează unghiul camerei"
              aria-label="Resetează unghiul sincronizat"
            >
              <IconReset size={14} />
              <span className={styles.ctrlHideSm}>Resetează</span>
            </button>
          </div>
        )}
      </div>

      {use3D ? (
        <div
          className={
            isDragging
              ? `${styles.canvasWrap} ${styles.canvasDragging}`
              : styles.canvasWrap
          }
          tabIndex={0}
          role="application"
          aria-label="Comparare 3D sincronizată. Trage cu mouse-ul sau folosește săgețile pentru a roti toate modelele 3D simultan."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyDown={handleKeyDown}
        >
          <div className={styles.spotlight} aria-hidden="true" />
          <div ref={mountRef} className={styles.canvasMount} />
          <span className={styles.dragHint} aria-hidden="true">
            Trage 360° pentru rotire sincronizată
          </span>
        </div>
      ) : (
        <div className={styles.fallbackGrid}>
          {items.map((item) => (
            <div key={item.id} className={styles.fallbackPedestal}>
              {item.imagine ? (
                <img
                  src={item.imagine}
                  alt={item.titlu}
                  className={styles.fallbackImg}
                />
              ) : (
                <div className={styles.fallbackPlaceholder}>
                  {item.modelLabel}
                </div>
              )}
              <div className={styles.fallbackDisk} aria-hidden="true" />
            </div>
          ))}
        </div>
      )}

      <div className={styles.overlayGrid}>
        {items.map((item) => {
          const etichetaKey = (item.eticheta || "Vanzare").toLowerCase();
          const etichetaText = ETICHETE_LABEL[item.eticheta] ?? item.eticheta;
          return (
            <div key={item.id} className={styles.pedestalTag}>
              <div className={styles.tagTop}>
                <span className={`badge badge-${etichetaKey}`}>
                  {etichetaText}
                </span>
                <span className={styles.modelType}>{item.modelLabel}</span>
              </div>
              <strong className={styles.tagTitle}>{item.titlu}</strong>
              <div className={styles.tagMetrics}>
                <span className={styles.tagPrice}>{item.pret}</span>
                <span className={styles.tagMeta}>
                  <IconWeight size={13} />
                  <span>{item.specs.greutate}</span>
                </span>
                <span className={styles.tagEco}>
                  <IconLeaf size={13} />
                  <span>−{item.eco.co2Kg} kg CO₂</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
