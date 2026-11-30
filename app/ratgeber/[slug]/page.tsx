import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { publishedArticles } from "@/lib/seo/editorial";
import { metadata, siteUrl } from "@/lib/seo";
import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, Container } from "@/components/ui/primitives";
import { breadcrumbSchema } from "@/lib/seo/structured-data";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const article = publishedArticles().find((article) => article.slug === slug);
  if (!article) notFound();
  return metadata(article.title, `/ratgeber/${slug}`, article.description);
}
export default async function Guide({ params }: Props) {
  const { slug } = await params;
  const article = publishedArticles().find((article) => article.slug === slug);
  if (!article) notFound();
  const path = `/ratgeber/${slug}`;
  return (
    <Container>
      <Breadcrumbs
        items={[
          { label: "Produkte", href: "/produkte" },
          { label: article.title },
        ]}
      />
      <article>
        <h1>{article.title}</h1>
        <p>{article.description}</p>
        <p>
          Redaktion: {article.author} · Veröffentlicht:{" "}
          <time dateTime={article.publishedAt}>{article.publishedAt}</time> ·
          Aktualisiert:{" "}
          <time dateTime={article.updatedAt}>{article.updatedAt}</time>
        </p>
        {article.image && (
          <Image
            src={article.image.src}
            alt={article.image.alt}
            width={article.image.width}
            height={article.image.height}
            sizes="(max-width: 800px) 100vw, 800px"
          />
        )}
        {article.sections.map((section) => (
          <section key={section.question}>
            <h2>{section.question}</h2>
            <p>{section.answer}</p>
          </section>
        ))}
        <nav aria-label="Weiterführende Informationen">
          {article.links.map((link) => (
            <p key={link.path}>
              <Link href={link.path}>{link.label}</Link>
            </p>
          ))}
        </nav>
        <h2>Quellen</h2>
        <ul>
          {article.sources.map((source) => (
            <li key={source}>
              <a href={source} rel="noopener noreferrer">
                {source}
              </a>
            </li>
          ))}
        </ul>
      </article>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: article.title,
          description: article.description,
          datePublished: article.publishedAt,
          dateModified: article.updatedAt,
          author: { "@type": "Organization", name: article.author },
          publisher: { "@id": `${siteUrl().href}#organization` },
          image: article.image?.src,
          mainEntityOfPage: new URL(path, siteUrl()).href,
        }}
      />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Produkte", path: "/produkte" },
          { name: article.title, path },
        ])}
      />
    </Container>
  );
}
