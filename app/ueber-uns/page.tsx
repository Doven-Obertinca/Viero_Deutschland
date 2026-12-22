import { storefrontOrigin } from "@/lib/shopware/config";
import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { CmsRichText } from "@/components/content/cms-rich-text";
import { getAbout } from "@/lib/content/about";
import { aboutPath } from "@/lib/content/about-route";
import { getFooterContent } from "@/lib/content/footer";
import { metadata } from "@/lib/seo";
import { InteriorGallery } from "./interior-gallery";
import { MaterialStudy } from "./material-study";
import { HistoryFilm } from "./history-film";
import { SectionStack } from "./section-stack";
import styles from "./about.module.css";

const heroImage = "/brand/about/iron-3.webp";
export async function generateMetadata() {
  const about = await getAbout();
  const base = metadata("Viero Geschichte", aboutPath);
  return {
    ...base,
    openGraph: { ...base.openGraph, images: [heroImage] },
    ...(about ? {} : { robots: { index: false } }),
  };
}

export default async function AboutPage() {
  const [about, footer] = await Promise.all([getAbout(), getFooterContent()]);
  const links = footer.groups.flatMap((group) => group.links);
  const contact = links.find((link) => /^kontakt$/i.test(link.title));

  function richText(html: string) {
    return <CmsRichText html={html} origin={footer.origin} links={links} />;
  }

  return (
    <article className={styles.page} data-history-page>
      <header className={`${styles.storyHero} ${styles.cinemaHero}`}>
        <div className={styles.storyIntro}>
          <span className={styles.storyEyebrow}>Viero Geschichte</span>
          <div className={styles.storyWords}>
            <p className={styles.storyLabel}>
              Italienische Wurzeln. Eigene Handschrift.
            </p>
            <h1>
              <span>Eine Geschichte, die weitergeht.</span>
            </h1>
            <p className={styles.storyDescription}>
              Ein Raum wird besonders durch die Menschen, die ihn gestalten. Und
              durch Materialien, die etwas in uns bewegen. Viero verbindet
              italienische Gestaltungskultur mit handwerklichem Gespür – für
              Oberflächen mit Tiefe, Charakter und einer ganz eigenen
              Geschichte.
            </p>
            <a className={styles.storyLink} href="#viero-geschichte">
              <span>Unsere Geschichte entdecken</span>
            </a>
          </div>
          <div className={styles.storySignature}>
            <span>Material. Handwerk. Gefühl.</span>
          </div>
        </div>
        <div className={styles.storyFilm}>
          <HistoryFilm />
        </div>
      </header>

      <SectionStack id="viero-geschichte">
        {about ? (
          about.chapters.map((chapter, chapterIndex) =>
            chapter.type === "timeline" ? (
              <section
                className={styles.history}
                key={chapterIndex}
                data-scroll-scene
              >
                <span className={styles.kicker} aria-hidden="true">
                  03 / 03
                </span>
                <h2>{chapter.title}</h2>
                <div className={styles.timeline}>
                  {richText(chapter.intro)}
                  {chapter.entries.map((entry, index) => (
                    <details
                      key={index}
                      name={`geschichte-${chapterIndex}`}
                      open={index === 0}
                    >
                      <summary>{entry.title}</summary>
                      <div>{richText(entry.html)}</div>
                    </details>
                  ))}
                </div>
              </section>
            ) : (
              <Fragment key={chapterIndex}>
                {richText(chapter.intro)}
                {chapter.entries.map((entry, index) => (
                  <section
                    className={styles.profile}
                    key={index}
                    data-scroll-scene
                  >
                    <div className={styles.profileCopy}>
                      <h2>{entry.title}</h2>
                      <div className={styles.prose}>{richText(entry.html)}</div>
                    </div>
                    <div className={styles.profileArt}>
                      <Image
                        src={
                          index === 0
                            ? "/brand/about/ghibli-damascato.webp"
                            : index % 2 === 0
                              ? "/brand/material-culture/gesture.webp"
                              : "/brand/spaces/domazlicka.webp"
                        }
                        alt={
                          index === 0
                            ? "Beige Ghibli-Damascato-Oberfläche mit Rundbogen und Stillleben"
                            : index % 2 === 0
                              ? "Detail aus der handwerklichen Oberflächengestaltung"
                              : "Innenraum mit grauer Spachtelwand und schwarzen Akzenten"
                        }
                        fill
                        quality={90}
                        sizes="(max-width: 1024px) 88vw, 47vw"
                      />
                    </div>
                  </section>
                ))}
                <InteriorGallery />
                <section
                  className={styles.materialScene}
                  aria-label="Material und Raum"
                  data-scroll-scene
                >
                  <MaterialStudy />
                </section>
              </Fragment>
            ),
          )
        ) : (
          <div className={styles.unavailable}>
            <p>Die Inhalte sind vorübergehend nicht verfügbar.</p>
            <a href={storefrontOrigin() + "/UEber-uns/"}>
              Viero Geschichte im Viero-Shop ↗
            </a>
          </div>
        )}
        <section
          className={styles.closing}
          aria-label="Produkte und Kontakt"
          data-scroll-scene
        >
          <Image
            src="/brand/about/spatolato-rustico.webp"
            alt=""
            fill
            quality={90}
            sizes="100vw"
          />
          <div className={styles.actions}>
            <Link href="/produkte">Produkte entdecken</Link>
            <Link href={contact?.href ?? "/showroom"}>Kontakt aufnehmen</Link>
          </div>
        </section>
      </SectionStack>
    </article>
  );
}
