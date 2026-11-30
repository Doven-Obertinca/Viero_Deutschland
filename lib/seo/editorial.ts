import { z } from "zod";
export const articleSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().min(5),
    description: z.string().min(20),
    cluster: z.string(),
    intent: z.string().min(5),
    status: z.enum(["draft", "review", "published"]),
    author: z.string().optional(),
    publishedAt: z.iso.date().optional(),
    updatedAt: z.iso.date().optional(),
    reviewedBy: z.string().optional(),
    reviewedAt: z.iso.date().optional(),
    image: z
      .object({
        src: z.url(),
        alt: z.string().min(3),
        width: z.number().positive(),
        height: z.number().positive(),
      })
      .optional(),
    sections: z.array(
      z.object({ question: z.string().min(5), answer: z.string().min(30) }),
    ),
    sources: z.array(z.url()),
    links: z.array(
      z.object({
        label: z.string().min(3),
        path: z.string().regex(/^\/(?!\/)[^?#]*$/),
      }),
    ),
  })
  .superRefine((article, ctx) => {
    if (article.status !== "published") return;
    if (
      !article.author ||
      !article.publishedAt ||
      !article.updatedAt ||
      !article.reviewedBy ||
      !article.reviewedAt ||
      !article.sections.length ||
      !article.sources.length ||
      !article.image ||
      !article.links.length
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Publication requires reviewed, attributed, sourced content, imagery and verified internal links",
      });
    if (
      article.publishedAt &&
      article.updatedAt &&
      article.updatedAt < article.publishedAt
    )
      ctx.addIssue({ code: "custom", message: "Update precedes publication" });
  });
export type SeoArticle = z.infer<typeof articleSchema>;
// Drafts are intentionally unavailable through routes or sitemaps until source review.
export const articles: SeoArticle[] = [
  {
    slug: "mikrozement-badezimmer",
    title: "Mikrozement im Badezimmer: Möglichkeiten und Grenzen",
    cluster: "mikrozement",
    description:
      "Redaktionsentwurf zu Untergrund, Systemaufbau und Planung dekorativer Oberflächen im Badezimmer.",
    intent: "Eignung und Grenzen vor einer Kaufentscheidung verstehen",
    status: "draft",
    sections: [
      {
        question: "Ist Mikrozement für Duschen geeignet?",
        answer:
          "Eine dekorative Beschichtung allein belegt keine Eignung als vollständige Abdichtung. Für die Dusche müssen Untergrund, Abdichtung, Anschlüsse, Beschichtungsaufbau und Pflege anhand der Dokumentation des vorgesehenen Systems geprüft werden.",
      },
    ],
    sources: [],
    links: [],
  },
  {
    slug: "dekorputz-innenwaende",
    title: "Dekorputz für Innenwände: Auswahl und Vorbereitung",
    cluster: "dekorputz",
    description:
      "Redaktionsentwurf zur Auswahl dekorativer Wandbeschichtungen und zur Prüfung der Herstellerunterlagen.",
    intent: "Material und Vorbereitung passend zum Projekt auswählen",
    status: "draft",
    sections: [
      {
        question: "Welche Grundierung benötigt Dekorputz?",
        answer:
          "Die passende Grundierung hängt vom konkreten Produkt und vom vorhandenen Untergrund ab. Maßgeblich sind der freigegebene Systemaufbau und die Verarbeitungshinweise des Herstellers; eine universelle Empfehlung ist ohne diese Angaben nicht verlässlich.",
      },
    ],
    sources: [],
    links: [],
  },
  {
    slug: "marmorino-stucco-vergleich",
    title: "Marmorino und Stucco Veneziano im Vergleich",
    cluster: "marmorino",
    description:
      "Redaktionsentwurf für einen dokumentierten Vergleich dekorativer Oberflächen und Verarbeitungssysteme.",
    intent: "Unterschiede konkreter Produkte vor der Auswahl klären",
    status: "draft",
    sections: [],
    sources: [],
    links: [],
  },
  {
    slug: "kalkputz-badezimmer",
    title: "Kalkputz im Badezimmer: Planung und Grenzen",
    cluster: "kalkputz",
    description:
      "Redaktionsentwurf zu dokumentierter Produkteignung und den Anforderungen unterschiedlicher Einsatzbereiche.",
    intent: "Geeignete Einsatzbereiche anhand von Systemunterlagen bestimmen",
    status: "draft",
    sections: [],
    sources: [],
    links: [],
  },
];
export const editorialBacklog = {
  mikrozement: [
    "Mikrozement in der Dusche",
    "Mikrozement oder Fliesen",
    "Mikrozement-Kosten richtig kalkulieren",
    "Mikrozement reinigen und pflegen",
    "Mikrozement auf bestehenden Fliesen",
    "Mikrozement für Böden und Wände",
  ],
  dekorputz: [
    "Moderne Wandgestaltung mit Dekorputz",
    "Dekorputz oder Tapete",
    "Dekorputz richtig vorbereiten",
    "Italienische Spachteltechniken",
    "Dekorputz für Wohnzimmer und Schlafzimmer",
  ],
  marmorino: [
    "Was ist Marmorino",
    "Marmorino richtig verarbeiten",
    "Venezianische Wandgestaltung",
    "Marmoroptik ohne Naturstein",
  ],
  kalkputz: [
    "Vorteile und Grenzen von Kalkputz",
    "Kalkputz und Raumklima",
    "Kalkputz oder Gipsputz",
    "Mineralische Wandgestaltung",
  ],
};
export function publishedArticles() {
  return articles
    .map((article) => articleSchema.parse(article))
    .filter((article) => article.status === "published");
}
