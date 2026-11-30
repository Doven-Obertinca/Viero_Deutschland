"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { CartMutationStatus } from "./mini-cart-quantity";
import { createPortal } from "react-dom";

export function MiniCart({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const content = Children.toArray(children);
  const trigger = content[0];
  const panel = content[1];

  useEffect(() => {
    if (!open) return;

    const triggerElement = triggerRef.current;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) return;

      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !drawerRef.current.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !drawerRef.current.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      triggerElement?.focus();
    };
  }, [open]);

  return (
    <>
      <div className="mini-cart">
        <button
          ref={triggerRef}
          type="button"
          className="mini-cart-trigger"
          aria-label="Warenkorb öffnen"
          aria-expanded={open}
          aria-controls="viero-cart-drawer"
          onClick={() => setOpen(true)}
        >
          {isValidElement<{ children?: ReactNode }>(trigger)
            ? trigger.props.children
            : trigger}
        </button>
      </div>

      {open &&
        createPortal(
          <div className="mini-cart-layer">
            <button
              type="button"
              className="mini-cart-backdrop"
              aria-label="Warenkorb schließen"
              tabIndex={-1}
              onClick={() => setOpen(false)}
            />

            <div
              ref={drawerRef}
              id="viero-cart-drawer"
              className="mini-cart-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="mini-cart-title"
              onClick={(event) => {
                if (
                  event.target instanceof Element &&
                  event.target.closest("a[href]")
                ) {
                  setOpen(false);
                }
              }}
            >
              <header className="mini-cart-header">
                <div>
                  <span className="mini-cart-eyebrow">VIERO DEUTSCHLAND</span>

                  <h2 id="mini-cart-title">Dein Warenkorb</h2>
                </div>

                <button
                  ref={closeRef}
                  type="button"
                  className="mini-cart-close"
                  aria-label="Warenkorb schließen"
                  onClick={() => setOpen(false)}
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <path d="M5 5l14 14M19 5L5 19" />
                  </svg>
                </button>
              </header>

              <CartMutationStatus />
              {panel}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
