"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import styles from "./wall-finishes.module.css";

export function WallFinishesCarousel({ children }: { children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const id = useId();
  const [edges, setEdges] = useState({ start: true, end: false });

  function move(direction: number) {
    const element = track.current;
    if (!element) return;
    const card = element.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
    element.scrollBy({
      left: direction * ((card?.offsetWidth ?? element.clientWidth) + gap),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  return (
    <div className={styles.carousel}>
      <div className={styles.swipeControls} aria-label="Produkte durchblättern">
        {[-1, 1].map((direction) => (
          <button
            key={direction}
            type="button"
            aria-controls={id}
            aria-label={
              direction < 0 ? "Vorheriges Produkt" : "Nächstes Produkt"
            }
            disabled={direction < 0 ? edges.start : edges.end}
            onClick={() => move(direction)}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d={direction < 0 ? "m14 6-6 6 6 6" : "m10 6 6 6-6 6"}
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ))}
      </div>
      <div
        id={id}
        ref={track}
        className={styles.grid}
        onScroll={(event) => {
          const element = event.currentTarget;
          setEdges({
            start: element.scrollLeft <= 2,
            end:
              element.scrollLeft + element.clientWidth >=
              element.scrollWidth - 2,
          });
        }}
      >
        {children}
      </div>
    </div>
  );
}
