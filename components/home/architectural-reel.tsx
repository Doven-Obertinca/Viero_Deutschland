"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Keyboard navigation switches permanently to the editorial document layout.
// No scroll listeners, state updates or frame loop are needed for the reel.
export function ArchitecturalReel({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className: string;
  id?: string;
}) {
  const reel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    let followingAnchor = true;
    const stopFollowing = () => {
      followingAnchor = false;
      cancelAnimationFrame(frame);
    };
    const revealAnchor = () => {
      if (!followingAnchor || !id || window.location.hash !== `#${id}`) return;
      // The home page is streamed: its anchor can mount after navigation's
      // initial scroll attempt. Wait for layout before revealing the gallery.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        reel.current?.scrollIntoView({ block: "start", behavior: "instant" });
      });
    };
    const onHashChange = () => {
      followingAnchor = true;
      revealAnchor();
    };
    // Product sections above the reel can finish loading after the anchor.
    // Follow those layout changes only until the visitor starts interacting.
    const observer = new ResizeObserver(revealAnchor);
    const content = reel.current?.closest("main");
    if (content) observer.observe(content);
    revealAnchor();
    window.addEventListener("hashchange", onHashChange);
    const gestures = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    gestures.forEach((event) =>
      window.addEventListener(event, stopFollowing, { passive: true }),
    );
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("hashchange", onHashChange);
      gestures.forEach((event) =>
        window.removeEventListener(event, stopFollowing),
      );
    };
  }, [id]);

  return (
    <div
      ref={reel}
      id={id}
      className={className}
      onFocusCapture={(event) => {
        if (event.target.matches(":focus-visible")) {
          event.currentTarget.dataset.static = "true";
        }
      }}
    >
      {children}
    </div>
  );
}
