"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { updateMiniCart } from "@/app/warenkorb/actions";
import {
  ReleaseLock,
  useCartMutationContext,
} from "@/components/layout/mini-cart-quantity";
import styles from "./recommendations.module.css";
export function RecommendationAdd({
  id,
  name,
  quantity,
}: {
  id: string;
  name: string;
  quantity: number;
}) {
  const context = useCartMutationContext();
  const [pending, startTransition] = useTransition();
  const activeRef = useRef(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (pending) activeRef.current = true;
  }, [pending]);
  function add() {
    if (!context.acquire()) return;
    setError("");
    const drawer = groupRef.current?.closest<HTMLElement>('[role="dialog"]');
    context.announce(`${name} wird hinzugefügt …`);
    startTransition(async () => {
      try {
        const result = await updateMiniCart({ mode: "add", id, quantity });
        const message = result.ok
          ? `${name} wurde zum Warenkorb hinzugefügt.`
          : result.message;
        context.announce(message);
        if (!result.ok) setError(message);
        else
          drawer?.querySelector<HTMLButtonElement>(".mini-cart-close")?.focus();
      } catch {
        const message =
          "Der Artikel konnte nicht hinzugefügt werden. Bitte prüfe den Warenkorb und versuche es erneut.";
        setError(message);
        context.announce(message);
      }
    });
  }
  return (
    <div ref={groupRef} className={styles.add}>
      <button
        type="button"
        className={styles.button}
        aria-label={`${name} zum Warenkorb hinzufügen`}
        aria-disabled={context.busy}
        aria-busy={pending}
        onClick={() => {
          if (!context.busy) add();
        }}
      >
        {pending ? "Wird hinzugefügt …" : "Zum Warenkorb"}
      </button>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <ReleaseLock
        pending={pending}
        release={context.release}
        activeRef={activeRef}
      />
    </div>
  );
}
