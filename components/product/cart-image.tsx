"use client";
import Image from "next/image";
import { useState } from "react";
import { imageUrl } from "@/lib/shopware/media";

export function CartImage({
  src,
  name,
  sizes = "150px",
}: {
  src?: string | null;
  name: string;
  sizes?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const valid = imageUrl(src);
  return valid && valid !== failedSrc ? (
    <Image
      src={valid}
      alt={name}
      fill
      sizes={sizes}
      style={{ objectFit: "contain" }}
      onError={() => setFailedSrc(valid)}
    />
  ) : (
    <span role="img" aria-label={`${name}: Abbildung nicht verfügbar`}>
      VIERO
    </span>
  );
}
