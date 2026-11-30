"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./scroll-reveal.module.css";

export function ScrollReveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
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
  }, []);

  return (
    <div ref={ref} className={styles.reveal}>
      {children}
    </div>
  );
}
