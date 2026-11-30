"use client";
import { useEffect, useRef } from "react";
import {
  ReleaseLock,
  useCartMutationContext,
} from "@/components/layout/mini-cart-quantity";
import { useFormStatus } from "react-dom";
export function PaymentSubmit({ label }: { label: string }) {
  const context = useCartMutationContext();
  const { pending } = useFormStatus();
  const activeRef = useRef(false);
  useEffect(() => {
    if (pending && context.acquire()) activeRef.current = true;
  }, [pending, context]);
  return (
    <>
      <button type="submit" disabled={pending || context.busy}>
        {pending ? "Wird verarbeitet …" : label}
      </button>
      <ReleaseLock
        pending={pending}
        release={context.release}
        activeRef={activeRef}
      />
    </>
  );
}
