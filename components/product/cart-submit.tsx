"use client";
import { useFormStatus } from "react-dom";
export function CartSubmit({ disabled = false }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={disabled || pending} aria-busy={pending}>
      {pending ? "Wird hinzugefügt …" : "In den Warenkorb"}
    </button>
  );
}
