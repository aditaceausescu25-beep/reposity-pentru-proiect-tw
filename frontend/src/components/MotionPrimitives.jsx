import { useRef } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "framer-motion";
import { EASE_EXPO } from "../constants.js";
import styles from "./MotionPrimitives.module.css";

const MOTION_ELEMENTS = {
  div: motion.div,
  span: motion.span,
  button: motion.button,
  a: motion.a,
  section: motion.section,
  article: motion.article,
};

export function ScrollReveal({
  children,
  className = "",
  delay = 0,
  y = 22,
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.52, delay, ease: EASE_EXPO }}
    >
      {children}
    </motion.div>
  );
}

export function SpotlightSurface({
  children,
  className = "",
  as = "div",
  ...props
}) {
  const ref = useRef(null);
  const Tag = as;

  function handleMove(e) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--spot-x", `${x.toFixed(1)}%`);
    el.style.setProperty("--spot-y", `${y.toFixed(1)}%`);
  }

  return (
    <Tag
      ref={ref}
      className={`${styles.spotlight} ${className}`}
      onMouseMove={handleMove}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function EcoRingGauge({
  co2Kg = 0,
  targetKg = 500,
  vanzare = 0,
  schimb = 0,
  donatie = 0,
}) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(1, Math.max(0.08, co2Kg / Math.max(targetKg, 1)));
  const dashOffset = circumference * (1 - pct);
  const total = Math.max(vanzare + schimb + donatie, 1);

  return (
    <div className={styles.gaugeWrap}>
      <div className={styles.ringBox} aria-hidden="true">
        <svg viewBox="0 0 112 112" className={styles.ringSvg}>
          <circle
            cx="56"
            cy="56"
            r={radius}
            className={styles.ringTrack}
          />
          <motion.circle
            cx="56"
            cy="56"
            r={radius}
            className={styles.ringProgress}
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 1.15, ease: EASE_EXPO, delay: 0.15 }}
          />
        </svg>
        <div className={styles.ringCenter}>
          <strong className={styles.ringVal}>{co2Kg}</strong>
          <span className={styles.ringUnit}>kg CO₂</span>
        </div>
      </div>

      <div className={styles.gaugeMeta}>
        <div className={styles.gaugeHead}>
          <span className={styles.gaugeEyebrow}>Impact circular</span>
          <strong className={styles.gaugeHeadline}>
            −{co2Kg} kg CO₂ salvați
          </strong>
        </div>

        <div
          className={styles.segmentBar}
          role="img"
          aria-label={`Distribuție: ${vanzare} vânzări, ${schimb} schimburi, ${donatie} donații`}
        >
          {vanzare > 0 && (
            <motion.span
              className={styles.segVanzare}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, ease: EASE_EXPO, delay: 0.25 }}
              style={{ width: `${(vanzare / total) * 100}%` }}
            />
          )}
          {schimb > 0 && (
            <motion.span
              className={styles.segSchimb}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, ease: EASE_EXPO, delay: 0.35 }}
              style={{ width: `${(schimb / total) * 100}%` }}
            />
          )}
          {donatie > 0 && (
            <motion.span
              className={styles.segDonatie}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, ease: EASE_EXPO, delay: 0.45 }}
              style={{ width: `${(donatie / total) * 100}%` }}
            />
          )}
        </div>

        <div className={styles.segmentLegend}>
          <span>
            <i className={styles.legDotVanzare} /> {vanzare} Vânzare
          </span>
          <span>
            <i className={styles.legDotSchimb} /> {schimb} Schimb
          </span>
          <span>
            <i className={styles.legDotDonatie} /> {donatie} Donație
          </span>
        </div>
      </div>
    </div>
  );
}

export function SplitTextReveal({
  text,
  as = "span",
  className = "",
  delay = 0,
  stagger = 0.045,
}) {
  const prefersReduced = useReducedMotion();
  const Tag = as;
  const content = String(text ?? "");
  const words = content.trim().split(/\s+/).filter(Boolean);

  if (prefersReduced || words.length === 0) {
    return <Tag className={className}>{content}</Tag>;
  }

  return (
    <Tag
      className={`${styles.splitText} ${className}`.trim()}
      aria-label={content}
    >
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className={styles.splitWordGroup} aria-hidden="true">
          <span className={styles.splitWordMask}>
            <motion.span
              className={styles.splitWordInner}
              initial={{ y: "110%", opacity: 0 }}
              whileInView={{ y: "0%", opacity: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.62,
                delay: delay + Math.min(idx, 12) * stagger,
                ease: EASE_EXPO,
              }}
            >
              {word}
            </motion.span>
          </span>
          {idx < words.length - 1 ? " " : ""}
        </span>
      ))}
    </Tag>
  );
}

export function MagneticButton({
  children,
  className = "",
  strength = 0.24,
  as = "div",
  onMouseMove,
  onMouseLeave,
  style,
  ...props
}) {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 20, mass: 0.55 });
  const y = useSpring(rawY, { stiffness: 260, damping: 20, mass: 0.55 });

  const MotionTag = MOTION_ELEMENTS[as] ?? motion.div;

  function handleMouseMove(e) {
    onMouseMove?.(e);
    if (prefersReduced) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    const maxOffset = 22;
    rawX.set(Math.max(-maxOffset, Math.min(maxOffset, dx)));
    rawY.set(Math.max(-maxOffset, Math.min(maxOffset, dy)));
  }

  function handleMouseLeave(e) {
    onMouseLeave?.(e);
    rawX.set(0);
    rawY.set(0);
  }

  return (
    <MotionTag
      ref={ref}
      className={`${styles.magnetic} ${className}`.trim()}
      style={prefersReduced ? style : { ...style, x, y }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      {...props}
    >
      {children}
    </MotionTag>
  );
}

export function VelocityMarquee({
  items = [],
  baseVelocity = 34,
  className = "",
}) {
  const prefersReduced = useReducedMotion();
  const baseX = useMotionValue(0);
  const directionFactor = useRef(1);
  const isHovered = useRef(false);

  const { scrollY } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, {
    damping: 50,
    stiffness: 360,
  });
  const velocityFactor = useTransform(smoothVelocity, [0, 1000], [0, 4.5], {
    clamp: false,
  });
  const skewX = useTransform(smoothVelocity, [-1600, 0, 1600], [-5.5, 0, 5.5]);
  const x = useTransform(baseX, (v) => `${v}%`);

  useAnimationFrame((_, delta) => {
    if (prefersReduced || items.length === 0) return;
    const clampedDelta = Math.min(delta, 50);
    const vf = velocityFactor.get();

    if (vf < 0) {
      directionFactor.current = -1;
    } else if (vf > 0) {
      directionFactor.current = 1;
    }

    const baseStep = (baseVelocity / 16) * (clampedDelta / 1000);
    const velocityBoost = Math.min(Math.abs(vf), 4.5);
    const hoverScale = isHovered.current ? 0.3 : 1;
    const moveBy =
      directionFactor.current * baseStep * (1 + velocityBoost) * hoverScale;

    let next = baseX.get() - moveBy;
    while (next <= -50) next += 50;
    while (next > 0) next -= 50;
    baseX.set(next);
  });

  if (items.length === 0) return null;

  if (prefersReduced) {
    return (
      <div className={`${styles.marqueeWrap} ${styles.marqueeStatic} ${className}`.trim()}>
        <div className={styles.marqueeStaticList}>
          {items.map((item, idx) => (
            <span key={`${String(item)}-${idx}`} className={styles.marqueeItem}>
              <span>{item}</span>
              {idx < items.length - 1 && (
                <span className={styles.marqueeSep} aria-hidden="true" />
              )}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const repeatCount = items.length < 5 ? 3 : 2;
  const halfSequence = Array.from({ length: repeatCount }, () => items).flat();

  return (
    <div
      className={`${styles.marqueeWrap} ${className}`.trim()}
      onMouseEnter={() => {
        isHovered.current = true;
      }}
      onMouseLeave={() => {
        isHovered.current = false;
      }}
    >
      <motion.div className={styles.marqueeTrack} style={{ x, skewX }}>
        <div className={styles.marqueeGroup}>
          {halfSequence.map((item, idx) => (
            <span key={`a-${idx}`} className={styles.marqueeItem}>
              <span>{item}</span>
              <span className={styles.marqueeSep} aria-hidden="true" />
            </span>
          ))}
        </div>
        <div className={styles.marqueeGroup} aria-hidden="true">
          {halfSequence.map((item, idx) => (
            <span key={`b-${idx}`} className={styles.marqueeItem}>
              <span>{item}</span>
              <span className={styles.marqueeSep} aria-hidden="true" />
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

export function ParallaxMedia({
  children,
  className = "",
  offset = 28,
}) {
  const containerRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });

  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.06, 1.0]);

  return (
    <div
      ref={containerRef}
      className={`${styles.parallaxOuter} ${className}`.trim()}
    >
      <motion.div
        className={styles.parallaxInner}
        style={prefersReduced ? undefined : { y, scale }}
      >
        {children}
      </motion.div>
    </div>
  );
}
