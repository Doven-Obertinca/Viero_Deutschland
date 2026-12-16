import { WallFinishesDisplay } from "./wall-finishes-display";
import type { CatalogItem } from "@/lib/catalog/filters";
import { colourPreview, isColour } from "@/lib/content/product-colours";
import { showcaseProductIds } from "@/lib/home/showcase";
import { getContext } from "@/lib/shopware/context";
import type { Product } from "@/lib/shopware/types";
import styles from "./wall-finishes.module.css";

export async function WallFinishes({
  items,
  products,
}: {
  items: Promise<CatalogItem[] | undefined>;
  products: Promise<Product[]>;
}) {
  const catalog = await items;
  if (!catalog?.length) return null;

  const [source, context] = await Promise.all([
    products,
    getContext().catch(() => undefined),
  ]);
  const bestsellers = new Set(
    source
      .filter((product) => product.markAsTopseller === true)
      .map((product) => product.parentId ?? product.id),
  );
  const excluded = new Set<string>(showcaseProductIds);
  const preferred = ["Silk", "Vieroplast", "Ghibli", "Lithos"];
  const swatches = new Map(
    catalog.map((item) => {
      const variants = source.filter(
        (product) =>
          (product.parentId ?? product.id) === item.id &&
          product.available !== false,
      );
      const colours = variants.flatMap((product) =>
        (product.options ?? []).filter(isColour),
      );
      const desired =
        item.name === "Silk"
          ? "Rot"
          : item.name === "Vieroplast"
            ? "Medium-Dark"
            : item.name === "Ghibli"
              ? "Weiß"
              : "Neutral";
      const option =
        colours.find((colour) => colour.name === desired) ??
        colours.find((colour) => !colourPreview(colour).unavailable);
      return [
        item.id,
        option
          ? { name: option.name ?? "Farbton", ...colourPreview(option) }
          : undefined,
      ] as const;
    }),
  );
  const featured = catalog
    .filter(
      (item) =>
        !excluded.has(item.id) &&
        item.available !== false &&
        item.facets["Fläche"]?.includes("Wand") &&
        swatches.get(item.id) &&
        !swatches.get(item.id)?.unavailable,
    )
    .sort((a, b) => {
      const rank = (name: string) =>
        preferred.includes(name) ? preferred.indexOf(name) : preferred.length;
      return rank(a.name) - rank(b.name);
    })
    .slice(0, 4);
  if (!featured.length) return null;

  const renderHeading = () => (
    <header className={styles.header}>
      <div>
        <p className="eyebrow">VIERO DECORATIVES</p>
        <h2 id="wall-finishes-title">
          Dekorative
          <br />
          Wandoberflächen
        </h2>
        <p className={styles.intro}>
          Italienische Oberflächen. Eine Welt voller Möglichkeiten.
        </p>
      </div>
    </header>
  );

  return (
    <section className={styles.section} aria-labelledby="wall-finishes-title">
      <div className={styles.inner}>
        {renderHeading()}
        <WallFinishesDisplay
          currency={context?.currency.isoCode}
          items={featured.map((item) => ({
            id: item.id,
            name: item.name,
            href: item.href,
            colour: swatches.get(item.id)!.colour,
            colourName: swatches.get(item.id)!.name,
            price: item.price,
            category: item.facets["Produktart"]?.[0] ?? "VIERO Decoratives",
            sizes: [
              ...new Set(
                (item.variants?.length ? item.variants : [item]).flatMap(
                  (variant) => variant.facets["Gebindegröße"] ?? [],
                ),
              ),
            ]
              .filter((size) => !/^Palette/i.test(size))
              .slice(0, 3),
            bestseller: bestsellers.has(item.id),
          }))}
        />
        <p className={styles.colourNote}>
          Digitale Farbannäherungen nach den verfügbaren Shop-Farbtönen. Die
          Originaloberfläche kann abweichen.
        </p>
      </div>
    </section>
  );
}
