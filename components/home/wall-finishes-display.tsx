import { WallFinishesCarousel } from "./wall-finishes-carousel";
import { PaintSwatch } from "./paint-swatch";
import Link from "next/link";
import styles from "./wall-finishes.module.css";

export type WallFinishCard = {
  id: string;
  name: string;
  href: string;
  colour: string;
  colourName: string;
  price?: number;
  category: string;
  sizes: string[];
  bestseller: boolean;
};

export function WallFinishesDisplay({
  items,
  currency,
}: {
  items: WallFinishCard[];
  currency?: string;
}) {
  return (
    <WallFinishesCarousel>
      {items.map((item, index) => {
        return (
          <article key={item.id} className={styles.card} data-product={item.id}>
            <Link
              href={item.href}
              prefetch={false}
              className={styles.visual}
              aria-label={`${item.name} entdecken`}
            >
              <PaintSwatch
                id={item.id}
                colour={item.colour}
                name={item.colourName}
              />
            </Link>
            <div className={styles.details}>
              <div className={styles.cardTop}>
                <span>0{index + 1} / VIERO</span>
                {item.bestseller && <span>Bestseller</span>}
              </div>
              <h3>
                <Link href={item.href} prefetch={false}>
                  {item.name}
                </Link>
              </h3>
              <p className={styles.category}>{item.category}</p>
              <dl className={styles.facts}>
                <div>
                  <dt>Farbton</dt>
                  <dd>{item.colourName}</dd>
                </div>
                {item.sizes.length > 0 && (
                  <div>
                    <dt>Gebinde</dt>
                    <dd>{item.sizes.join(" · ")}</dd>
                  </div>
                )}
                {currency && item.price !== undefined && (
                  <div>
                    <dt>Preis ab</dt>
                    <dd>
                      {new Intl.NumberFormat("de-DE", {
                        style: "currency",
                        currency,
                      }).format(item.price)}
                    </dd>
                  </div>
                )}
              </dl>
              <Link
                className={styles.productLink}
                href={item.href}
                prefetch={false}
              >
                Produkt entdecken
                <span className={styles.srOnly}>: {item.name}</span>
              </Link>
            </div>
          </article>
        );
      })}
    </WallFinishesCarousel>
  );
}
