"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { firstHomeArrival } from "./arrival-session";
import Image from "next/image";
import hero from "../home/signature-hero.module.css";
import styles from "./arrival-intro.module.css";

export function ArrivalIntro() {
  const pathname = usePathname();
  return <ArrivalVisit key={pathname} pathname={pathname} />;
}

function ArrivalVisit({ pathname }: { pathname: string }) {
  const eligible = useRef<boolean | null>(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    try {
      eligible.current ??= firstHomeArrival(
        pathname,
        matchMedia("(prefers-reduced-motion: reduce)").matches,
        sessionStorage,
      );
    } catch {
      return;
    }
    if (!eligible.current) return;
    const frame = requestAnimationFrame(() => show(true));
    const end = setTimeout(() => show(false), 5200);
    const hide = () => show(false);
    window.addEventListener("pagehide", hide);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(end);
      window.removeEventListener("pagehide", hide);
    };
  }, [pathname]);
  if (pathname !== "/" || !visible) return null;
  return (
    <div className={styles.overlay} aria-hidden="true">
      <video
        className={styles.video}
        autoPlay
        muted
        playsInline
        preload="auto"
        poster="/brand/intro/arrival-poster.webp"
        src="/brand/intro/arrival-loader.mp4"
      />
      <div className={`${styles.outro} ${hero.geometry}`}>
        <div className={`${hero.stage} ${styles.outroStage}`}>
          <div className={`${hero.circle} ${styles.outroFrame}`}>
            <div className={styles.outroMark}>
              <Image
                src="/brand/viero-logo.svg"
                width={312}
                height={120}
                alt=""
                loading="eager"
                unoptimized
              />
              <div className={styles.byline}>
                Decoratives <span>by Oberflächenwelt</span>
              </div>
            </div>
          </div>
          <div className={`${hero.materialI} ${styles.outroSlash}`}>
            <span className={hero.materialDot} />
            <span className={hero.materialStem} />
          </div>
        </div>
      </div>
    </div>
  );
}
