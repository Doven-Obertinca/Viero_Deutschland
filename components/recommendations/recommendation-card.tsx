import Link from "next/link";
import { CartImage } from "@/components/product/cart-image";
import type { RecommendationView } from "@/lib/recommendations/types";
import { RecommendationAdd } from "./recommendation-add";
import styles from "./recommendations.module.css";
const labels = {
  required: "Systemkomponente · Voraussetzungen beachten",
  accessory: "Verarbeitung · dokumentiert",
  enhancement: "Optionale Ergänzung",
  discovery: "Gestaltungsidee",
};
export function RecommendationCard({ item }: { item: RecommendationView }) {
  return (
    <article className={styles.card}>
      <Link
        href={item.href}
        className={styles.visual}
        aria-label={`${item.name} ansehen`}
      >
        <CartImage
          src={item.image}
          name={item.name}
          sizes="(max-width: 600px) 90px, 160px"
        />
      </Link>
      <div className={styles.details}>
        <span className={styles.label}>{labels[item.kind]}</span>
        <h3>
          <Link href={item.href}>{item.name}</Link>
        </h3>
        {item.options.length > 0 && (
          <p className={styles.options}>{item.options.join(" · ")}</p>
        )}
        <p className={styles.reason}>{item.reason}</p>
        {item.evidence && (
          <a
            className={styles.source}
            href={item.evidence}
            target="_blank"
            rel="noreferrer"
          >
            Technische Grundlage
          </a>
        )}
        <div className={styles.price}>
          {item.requiresSelection ? "Ab " : ""}
          {new Intl.NumberFormat("de-DE", {
            style: "currency",
            currency: item.currency,
          }).format(item.price)}
          {item.taxState && (
            <small>
              {item.taxState === "gross"
                ? "inkl. MwSt."
                : item.taxState === "net"
                  ? "zzgl. MwSt."
                  : "steuerfrei"}
            </small>
          )}
        </div>
        {!item.requiresSelection && item.quantity > 1 && (
          <small>Mindestmenge: {item.quantity}</small>
        )}
        {item.requiresSelection ? (
          <Link className={styles.button} href={item.href}>
            Ausführung wählen
          </Link>
        ) : (
          <RecommendationAdd
            id={item.id}
            name={item.name}
            quantity={item.quantity}
          />
        )}
      </div>
    </article>
  );
}
