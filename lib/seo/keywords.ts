// Candidate terms from the brief. No demand, position or difficulty is inferred.
const groups = [
  {
    id: "wandfarben",
    terms: [
      "wandfarbe kaufen",
      "wandfarbe online kaufen",
      "hochwertige wandfarbe",
      "premium wandfarbe",
      "innenfarbe kaufen",
      "farbe online kaufen",
      "wandfarben online shop",
      "professionelle wandfarbe",
      "mineralische wandfarbe",
      "ökologische wandfarbe",
    ],
  },
  {
    id: "dekorputz",
    terms: [
      "dekorputz kaufen",
      "dekorputz innen",
      "dekorative wandgestaltung",
      "wandgestaltung modern",
      "effektfarbe kaufen",
      "effektputz kaufen",
      "designputz",
      "italienischer dekorputz",
      "hochwertige wandbeschichtung",
      "dekorative wandbeschichtung",
    ],
  },
  {
    id: "marmorino",
    terms: [
      "venezianischer putz",
      "venezianischer putz kaufen",
      "marmorputz",
      "marmorputz kaufen",
      "stucco veneziano",
      "marmorino",
      "marmorino kaufen",
      "kalkspachtel",
      "kalkspachteltechnik",
      "spachteltechnik wand",
    ],
  },
  {
    id: "mikrozement",
    terms: [
      "mikrozement kaufen",
      "mikrozement bad",
      "mikrozement dusche",
      "mikrozement boden",
      "mikrozement wand",
      "fugenloses bad",
      "fugenlose wandbeschichtung",
      "betonoptik wand",
      "betonoptik bad",
      "mikrozement kosten",
    ],
  },
  {
    id: "kalkputz",
    terms: [
      "kalkputz innen",
      "kalkputz kaufen",
      "kalkfarbe kaufen",
      "mineralputz",
      "mineralische wandbeschichtung",
      "kalkspachtel wand",
      "natürliche wandgestaltung",
    ],
  },
  {
    id: "fachbetriebe",
    terms: [
      "dekorputz für maler",
      "wandbeschichtung für fachbetriebe",
      "professionelle spachtelmasse",
      "dekorative oberflächen für architekten",
      "italienische wandfarben großhandel",
      "dekorputz fachhandel",
    ],
  },
] as const;
export const keywordMap = groups.flatMap((group) =>
  group.terms.map((keyword) => ({
    keyword,
    cluster: group.id,
    intent: keyword.includes("kosten")
      ? "informational"
      : /kaufen|shop|handel|großhandel/.test(keyword)
        ? "transactional"
        : "commercial-investigation",
    purchaseReadiness: /kaufen|shop|handel/.test(keyword)
      ? "high-provisional"
      : "needs-validation",
    productRelevance: "verify-against-technical-documentation",
    categoryRelevance: group.id,
    serpCharacteristics: null,
    businessValue: null,
    searchOpportunity: null,
    rankingFeasibility: null,
    priority: null,
    existingLandingPage:
      group.id === "dekorputz"
        ? "/kategorie/019091b56cc87f79ae89fafdfb77fa2a"
        : null,
    primaryTargetUrl:
      group.id === "dekorputz"
        ? "/kategorie/019091b56cc87f79ae89fafdfb77fa2a"
        : null,
    urlEvidence:
      group.id === "dekorputz"
        ? "SHOPWARE-VERIFICATION.json: Wanddekoration, 2026-10-26; provisional intent fit, revalidate before prioritizing"
        : "No verified dedicated landing page; assignment pending catalog and demand review",
    recommendedTarget: `One verified existing commercial category for ${group.id}; informational sub-intents need editorial review`,
    cannibalizationRisk:
      "Check category/product/article ownership before assigning a URL",
    internalLinkOpportunities: [
      "verified-category",
      "documented-product",
      "reviewed-guide",
    ],
    contentRequirements: [
      "source-backed introduction",
      "technical documentation",
      "relevant products",
      "editorial review",
    ],
    evidenceSource: "user brief; semantic hypothesis only",
    confidence: "provisional",
    searchVolume: null,
    keywordDifficulty: null,
  })),
);
export type KeywordMetrics = {
  businessValue: number;
  productRelevance: number;
  searchOpportunity: number;
  rankingFeasibility: number;
};
export function keywordPriority(metrics?: KeywordMetrics) {
  if (
    !metrics ||
    Object.values(metrics).some((value) => !Number.isFinite(value) || value < 0)
  )
    return null;
  return (
    metrics.businessValue *
    metrics.productRelevance *
    metrics.searchOpportunity *
    metrics.rankingFeasibility
  );
}
export function validateKeywordTargets(
  assignments: { cluster: string; path: string }[],
) {
  const clusters = new Set<string>(),
    urls = new Set<string>();
  for (const item of assignments) {
    if (!/^\/(?!\/)[^?#]*$/.test(item.path))
      throw new Error("Use a local canonical path");
    if (clusters.has(item.cluster) || urls.has(item.path))
      throw new Error("Conflicting primary keyword ownership");
    clusters.add(item.cluster);
    urls.add(item.path);
  }
}
