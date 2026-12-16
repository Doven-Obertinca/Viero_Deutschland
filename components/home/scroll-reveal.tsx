"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./scroll-reveal.module.css";

export function ScrollReveal({
  children,
  scrollLinked = false,
}: {
  children: ReactNode;
  scrollLinked?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (element && scrollLinked) {
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0;
      const update = () => {
        frame = 0;
        if (motion.matches) {
          element.style.removeProperty("--reveal-progress");
          return;
        }
        // Measure the layout position without the reveal's own translation.
        const transform = new DOMMatrixReadOnly(
          getComputedStyle(element).transform,
        );
        const top = element.getBoundingClientRect().top - transform.m42;
        const previewHeight =
          document.querySelector(".preview-notice")?.getBoundingClientRect()
            .height ?? 0;
        const start = window.innerHeight * 0.9;
        const progress = Math.max(
          0,
          Math.min(1, (start - top) / Math.max(1, start - previewHeight)),
        );
        element.style.setProperty("--reveal-progress", String(progress));
      };
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(update);
      };
      update();
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule);
      motion.addEventListener("change", schedule);
      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        motion.removeEventListener("change", schedule);
        element.style.removeProperty("--reveal-progress");
      };
    }
    if (!element || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      delete element.dataset.pending;
      observer.disconnect();
    });

    if (element.getBoundingClientRect().top >= window.innerHeight) {
      element.dataset.pending = "";
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
      delete element.dataset.pending;
    };
  }, [scrollLinked]);

  return (
    <div
      ref={ref}
      className={scrollLinked ? styles.scrollLinked : styles.reveal}
    >
      {children}
    </div>
  );
}
