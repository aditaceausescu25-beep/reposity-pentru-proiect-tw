import { useEffect } from "react";
import Lenis from "lenis";

export default function SmoothScroll({ children = null }) {
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis = null;
    let rafId = 0;

    function stopLenis() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (lenis) {
        lenis.destroy();
        lenis = null;
      }
    }

    function startLenis() {
      if (mediaQuery.matches || lenis) return;

      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.2,
        prevent: (node) =>
          Boolean(node?.closest?.('[role="dialog"], [data-lenis-prevent]')),
      });

      const tick = (time) => {
        if (!lenis) return;
        lenis.raf(time);
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    }

    function handleMotionChange(event) {
      if (event.matches) {
        stopLenis();
      } else {
        startLenis();
      }
    }

    startLenis();
    mediaQuery.addEventListener("change", handleMotionChange);

    return () => {
      mediaQuery.removeEventListener("change", handleMotionChange);
      stopLenis();
    };
  }, []);

  return children;
}
