import { z } from "zod";
// Local imports of authorized aggregate exports only. No trackers, PII or credentials.
export const searchPerformanceSchema = z.object({
  source: z.literal("google-search-console"),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  rows: z
    .array(
      z.object({
        query: z.string().max(500),
        path: z.string().startsWith("/"),
        clicks: z.number().nonnegative(),
        impressions: z.number().nonnegative(),
        position: z.number().positive(),
      }),
    )
    .max(100000),
});
export function searchSummary(value: unknown, brandTerms = ["viero"]) {
  const data = searchPerformanceSchema.parse(value);
  const rows = data.rows.filter(
    (row) =>
      !brandTerms.some((term) =>
        row.query
          .toLocaleLowerCase("de")
          .includes(term.toLocaleLowerCase("de")),
      ),
  );
  const clicks = rows.reduce((total, row) => total + row.clicks, 0);
  const impressions = rows.reduce((total, row) => total + row.impressions, 0);
  return {
    source: data.source,
    startDate: data.startDate,
    endDate: data.endDate,
    nonBrandedClicks: clicks,
    nonBrandedImpressions: impressions,
    ctr: impressions ? clicks / impressions : null,
    weightedPosition: impressions
      ? rows.reduce((total, row) => total + row.position * row.impressions, 0) /
        impressions
      : null,
  };
}
export const vitalsSchema = z.object({
  source: z.enum(["CrUX", "RUM"]),
  period: z.string().min(1),
  device: z.enum(["mobile", "desktop"]),
  lcpP75Ms: z.number().nonnegative(),
  inpP75Ms: z.number().nonnegative(),
  clsP75: z.number().nonnegative(),
});
export function vitalsSummary(value: unknown) {
  const data = vitalsSchema.parse(value);
  return {
    ...data,
    lcpGood: data.lcpP75Ms <= 2500,
    inpGood: data.inpP75Ms <= 200,
    clsGood: data.clsP75 <= 0.1,
  };
}
