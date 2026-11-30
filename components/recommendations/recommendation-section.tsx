import { getCart } from "@/lib/shopware/cart";
import { getContext } from "@/lib/shopware/context";
import { getRecommendations } from "@/lib/recommendations/shopware";
import type { RecommendationView } from "@/lib/recommendations/types";
import { recommendationView } from "@/lib/recommendations/engine";
import { RecommendationCard } from "./recommendation-card";
import { ProjectAssistant } from "./project-assistant";
import styles from "./recommendations.module.css";
export async function RecommendationSection({
  sourceIds,
  placement = "product",
}: {
  sourceIds?: string[];
  placement?: "product" | "cart" | "checkout" | "mini";
}) {
  let items: RecommendationView[];
  try {
    const [cart, context] = await Promise.all([getCart(), getContext()]);
    const purchased =
      cart?.lineItems.flatMap((item) =>
        item.type === "product" && item.referencedId ? [item.referencedId] : [],
      ) ?? [];
    const sources = sourceIds ?? purchased;
    if (!sources.length) return null;
    items = (
      await getRecommendations(
        [...new Set(sources)].sort().join(","),
        [...new Set(purchased)].sort().join(","),
      )
    )
      .slice(0, placement === "mini" ? 2 : placement === "product" ? 8 : 4)
      .map((item) =>
        recommendationView(item, context.currency.isoCode, context.taxState),
      );
  } catch {
    return null;
  }
  if (!items.length) return null;
  const title =
    placement === "checkout"
      ? "Alles für Ihr Projekt?"
      : placement === "mini" || placement === "cart"
        ? "Das könnte Ihr Projekt ergänzen"
        : "Passend zu Ihrer Auswahl";
  return (
    <section
      className={`${styles.section} ${placement === "mini" ? styles.compact : placement === "checkout" ? styles.checkout : ""}`}
      aria-label={title}
    >
      <span className={styles.eyebrow}>VIERO / PROJEKTBEGLEITUNG</span>
      <h2>{title}</h2>
      <p className={styles.intro}>
        Ergänzungen und Gestaltungsideen für Ihre Oberflächen. Technische
        Voraussetzungen finden Sie bei dokumentierten Systemempfehlungen.
      </p>
      {placement === "product" ? (
        <ProjectAssistant items={items}>
          {items.map((item) => (
            <RecommendationCard key={item.id} item={item} />
          ))}
        </ProjectAssistant>
      ) : (
        <div className={styles.grid}>
          {items.map((item) => (
            <RecommendationCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
