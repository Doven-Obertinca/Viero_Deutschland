"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./about.module.css";

export function HistoryFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const pausedByUser = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let lastTime = element.currentTime;
    let lastProgress = performance.now();
    let reloads = 0;
    let disposed = false;
    let playPending = false;
    const resume = () => {
      if (disposed || pausedByUser.current || document.hidden || playPending)
        return;
      if (element.ended) element.currentTime = 0;
      element.muted = true;
      playPending = true;
      void element
        .play()
        .catch(() => {})
        .finally(() => {
          playPending = false;
        });
    };
    const recover = () => {
      if (disposed || pausedByUser.current || document.hidden) {
        lastProgress = performance.now();
        return;
      }
      if (element.currentTime !== lastTime && !element.paused) {
        lastTime = element.currentTime;
        lastProgress = performance.now();
        reloads = 0;
      } else if (performance.now() - lastProgress > 8000 && reloads < 3) {
        // A stalled decoder or failed request may need more than play().
        reloads += 1;
        lastProgress = performance.now();
        element.load();
      }
      if (element.paused || element.ended) resume();
    };
    resume();
    const timer = window.setInterval(recover, 2000);
    const events = ["canplay", "pause", "ended"] as const;
    events.forEach((event) => element.addEventListener(event, resume));
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("online", resume);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      events.forEach((event) => element.removeEventListener(event, resume));
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("online", resume);
    };
  }, []);

  return (
    <>
      <div className={styles.film} aria-hidden="true">
        <video
          ref={video}
          src="/brand/about/viero-geschichte-cinema.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/brand/about/viero-geschichte-cinema-poster.jpg"
          width={1600}
          height={900}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setPlaying(false)}
        />
      </div>
      <div className={styles.filmControl}>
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
                element.src = "/brand/about/viero-geschichte-cinema.mp4";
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
