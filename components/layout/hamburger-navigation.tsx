"use client";
import { usePathname } from "next/navigation";
import { SocialIcon } from "./social-icon";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./hamburger-navigation.module.css";
import { projectChoices } from "@/lib/catalog/project-choices";

type NavigationItem = { id: string; name: string; href: string };
const destinations = [
  ["/", "Startseite"],
  ["/produkte", "Produkte"],
  ["/raumvisualisierer", "Raumvisualisierer"],
  ["/toenung", "Tönung"],
  ["/akademie", "Akademie"],
  ["/showroom", "Showroom"],
  ["/ueber-uns", "Viero Geschichte"],
  ["/#inspiration", "Inspiration"],
  ["/kontakt", "Kontakt"],
] as const;

export function HamburgerNavigation({
  items,
  social,
}: {
  items: NavigationItem[];
  social: { title: string; href: string }[];
}) {
  const pathname = usePathname();
  const links = [
    ...destinations.map(([href, name]) => ({ href, name })),
    ...items.filter(
      (item) => !destinations.some(([href]) => href === item.href),
    ),
  ];
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [present, setPresent] = useState(false);
  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );
  function show() {
    const menu = dialog.current;
    if (!menu || menu.open) return;
    menu.showModal();
    menu.style.setProperty(
      "--menu-height",
      `${menu.getBoundingClientRect().height}px`,
    );
    // Establish the offscreen position before React applies the open state.
    menu.getBoundingClientRect();
    setPresent(true);
    setOpen(true);
  }
  function close() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(false);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    closeTimer.current = setTimeout(
      () => {
        dialog.current?.close();
        trigger.current?.focus({ preventScroll: true });
      },
      reduced ? 0 : 650,
    );
  }
  useEffect(() => {
    if (!present) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [present]);
  return (
    <>
      <button
        ref={trigger}
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="dialog"
        aria-label="Menü öffnen"
        onClick={show}
      >
        <span className={styles.icon} aria-hidden="true">
          <span />
        </span>
        <span className={styles.label}>MENÜ</span>
      </button>
      <dialog
        ref={dialog}
        id={id}
        className={styles.dialog}
        data-open={open}
        aria-label="Hauptmenü"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
        onClose={() => {
          setOpen(false);
          setPresent(false);
        }}
      >
        <div className={styles.panel}>
          <div className={styles.controls}>
            <button
              className={styles.trigger}
              aria-label="Menü schließen"
              onClick={close}
              autoFocus
            >
              <span className={styles.icon} aria-hidden="true">
                <span />
              </span>
              <span className={styles.label}>SCHLIESSEN</span>
            </button>
          </div>
          <nav aria-label="Hauptnavigation" className={styles.navigation}>
            {links.map(({ href, name }) => (
              <Link
                key={href}
                href={href}
                onClick={close}
                className={styles.navLink}
                aria-current={pathname === href ? "page" : undefined}
              >
                {name}
              </Link>
            ))}
          </nav>
          <ProjectNavigation onSelect={close} />
          {social.length > 0 && (
            <div className={styles.social}>
              {social.map(({ title, href }) => (
                <a key={title} href={href} aria-label={title}>
                  <SocialIcon name={title} />
                </a>
              ))}
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

function ProjectNavigation({ onSelect }: { onSelect: () => void }) {
  return (
    <nav
      className={styles.projectNav}
      aria-label="Produkte nach Fläche und Zimmer"
    >
      <p>Was möchten Sie beschichten?</p>
      <div className={styles.projectGroups}>
        {[
          { title: "Flächen", keys: ["waende", "boeden", "treppen"] },
          {
            title: "Zimmer",
            keys: ["wohnzimmer", "schlafzimmer", "kueche", "badezimmer"],
          },
        ].map(({ title, keys }) => (
          <div key={title}>
            <h2>{title}</h2>
            {keys.map((key) => {
              const choice = projectChoices.find((item) => item.key === key)!;
              return (
                <Link
                  key={key}
                  href={`/produkte?bereich=${key}#catalog-products`}
                  onClick={onSelect}
                >
                  {choice.label}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}
