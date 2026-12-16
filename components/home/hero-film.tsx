"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./signature-hero.module.css";

export function HeroFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const pausedByUser = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean };
      }
    ).connection;
    let visible = false;
    const sync = () => {
      if (
        !visible ||
        document.hidden ||
        pausedByUser.current ||
        motion.matches ||
        connection?.saveData
      ) {
        element.pause();
        return;
      }
      if (!element.getAttribute("src")) {
        element.src = window.matchMedia("(max-width: 640px)").matches
          ? "/brand/home/terre-etrusche-hero-mobile.mp4"
          : "/brand/home/terre-etrusche-hero.mp4";
      }
      void element.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      element.pause();
    };
  }, []);

  return (
    <>
      <div className={styles.film} aria-hidden="true">
        <video
          ref={video}
          muted
          loop
          playsInline
          preload="none"
          poster="/brand/home/terre-etrusche-poster.webp"
          width={1600}
          height={900}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setPlaying(false)}
        />
      </div>
      <div className={styles.filmControl}>
        <span className={styles.filmCaption}>
          TERRE ETRUSCHE <span> / EMOTIONAL FILM</span>
        </span>
        <button
          type="button"
          aria-label={
            playing
              ? "Hintergrundvideo pausieren"
              : "Hintergrundvideo abspielen"
          }
          onClick={() => {
            const element = video.current;
            if (!element) return;
            pausedByUser.current = !element.paused;
            if (!element.paused) element.pause();
            else {
              if (!element.getAttribute("src")) {
                element.src = window.matchMedia("(max-width: 640px)").matches
                  ? "/brand/home/terre-etrusche-hero-mobile.mp4"
                  : "/brand/home/terre-etrusche-hero.mp4";
              }
              void element.play().catch(() => {});
            }
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            {playing ? (
              <path d="M4 3h3v10H4zm5 0h3v10H9z" />
            ) : (
              <path d="M5 2.5 13 8l-8 5.5z" />
            )}
          </svg>
        </button>
      </div>
    </>
  );
}
