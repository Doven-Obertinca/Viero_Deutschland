"use client";

import {
  createContext,
  useContext,
  useId,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { updateMiniCart } from "@/app/warenkorb/actions";
import {
  quantityLimits,
  validQuantity,
  type QuantityLimits,
} from "@/lib/shopware/cart-quantity";

const MutationContext = createContext<{
  busy: boolean;
  acquire: () => boolean;
  release: () => void;
  announce: (message: string) => void;
  message: string;
}>({
  busy: false,
  acquire: () => true,
  release: () => {},
  announce: () => {},
  message: "",
});
export function useCartMutationContext() {
  return useContext(MutationContext);
}

export function CartMutationProvider({ children }: { children: ReactNode }) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, announce] = useState("");
  return (
    <MutationContext.Provider
      value={{
        busy,
        message,
        announce,
        acquire() {
          if (locked.current) return false;
          locked.current = true;
          setBusy(true);
          return true;
        },
        release() {
          locked.current = false;
          setBusy(false);
        },
      }}
    >
      {children}
      <p className="mini-cart-announcement" role="status" aria-atomic="true">
        {message}
      </p>
    </MutationContext.Provider>
  );
}

export function CartMutationStatus() {
  const { message } = useContext(MutationContext);
  return (
    <p className="mini-cart-announcement" role="status" aria-atomic="true">
      {message}
    </p>
  );
}

export function MiniCartQuantity({
  id,
  label,
  quantity,
  limits,
  stackable = true,
  removable = true,
}: {
  id: string;
  label: string;
  quantity: number;
  limits?: QuantityLimits | null;
  stackable?: boolean;
  removable?: boolean;
}) {
  const context = useContext(MutationContext);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const feedbackId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const { step } = quantityLimits(limits);
  function change(mode: "update" | "remove", next?: number) {
    if (
      (mode === "update" && !validQuantity(next!, limits)) ||
      !context.acquire()
    )
      return;
    setFeedback(null);
    context.announce("Warenkorb wird aktualisiert …");
    // A stable focus target survives disabled buttons and disappearing rows.
    const drawer = groupRef.current?.closest<HTMLElement>('[role="dialog"]');
    startTransition(async () => {
      try {
        const result = await updateMiniCart({ id, mode, quantity: next });
        setFeedback(result);
        context.announce(result.message);
        if (mode === "remove" && result.ok)
          drawer?.querySelector<HTMLButtonElement>(".mini-cart-close")?.focus();
        // revalidatePath in the action already merges the refreshed server tree.
      } catch {
        setFeedback({
          ok: false,
          message:
            "Der Warenkorb konnte nicht aktualisiert werden. Bitte versuche es erneut.",
        });
        router.refresh();
      }
    });
  }
  // Keep the shared lock until the refreshed server tree has committed.
  const wasPending = useRef(false);
  useEffect(() => {
    if (pending) wasPending.current = true;
  }, [pending]);
  return (
    <div
      ref={groupRef}
      className="mini-cart-quantity-controls"
      aria-busy={pending}
    >
      <div
        className="mini-cart-item-quantity"
        aria-label={`Menge für ${label}`}
      >
        <button
          type="button"
          aria-label={`Menge für ${label} verringern`}
          aria-disabled={
            context.busy ||
            !stackable ||
            !validQuantity(quantity - step, limits)
          }
          onClick={() => {
            if (!context.busy && stackable) change("update", quantity - step);
          }}
        >
          −
        </button>
        <span aria-live="polite" aria-atomic="true">
          {quantity}
        </span>
        <button
          type="button"
          aria-label={`Menge für ${label} erhöhen`}
          aria-disabled={
            context.busy ||
            !stackable ||
            !validQuantity(quantity + step, limits)
          }
          onClick={() => {
            if (!context.busy && stackable) change("update", quantity + step);
          }}
        >
          +
        </button>
      </div>
      {removable && (
        <button
          type="button"
          className="mini-cart-remove"
          aria-label={`${label} entfernen`}
          aria-disabled={context.busy}
          onClick={() => {
            if (!context.busy) change("remove");
          }}
        >
          Entfernen
        </button>
      )}
      <p
        id={feedbackId}
        className="mini-cart-feedback"
        role={feedback?.ok === false ? "alert" : "status"}
      >
        {pending ? "Warenkorb wird aktualisiert …" : feedback?.message}
      </p>
      <ReleaseLock
        pending={pending}
        release={context.release}
        activeRef={wasPending}
      />
    </div>
  );
}

export function ReleaseLock({
  pending,
  release,
  activeRef,
}: {
  pending: boolean;
  release: () => void;
  activeRef: { current: boolean };
}) {
  useEffect(() => {
    if (!pending && activeRef.current) {
      activeRef.current = false;
      release();
    }
  }, [pending, release, activeRef]);
  // The item may unmount after removal while its transition is pending.
  const releaseRef = useRef(release);
  useEffect(() => {
    releaseRef.current = release;
  }, [release]);
  useEffect(
    () => () => {
      if (activeRef.current) releaseRef.current();
    },
    [activeRef],
  );
  return null;
}
