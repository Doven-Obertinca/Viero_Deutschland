import { createHash } from "node:crypto";
import { z } from "zod";
const suggestionSchema = z.object({
  id: z.string(),
  path: z.string().regex(/^\/(?!\/)[^?#]*$/),
  field: z.enum(["title", "description"]),
  before: z.string().max(1000),
  after: z.string().min(1).max(1000),
  reason: z.string().min(1),
});
export const workflowSchema = z.object({
  version: z.literal(1),
  suggestions: z.array(suggestionSchema).max(1000),
  events: z
    .array(
      z.object({
        id: z.string(),
        action: z.enum(["approved", "rejected", "rolled-back"]),
        actor: z.string().min(2).max(100),
        at: z.iso.datetime(),
      }),
    )
    .max(10000),
});
export type Workflow = z.infer<typeof workflowSchema>;
export function makeSuggestion(
  input: Omit<Workflow["suggestions"][number], "id">,
) {
  return suggestionSchema.parse({
    ...input,
    id: createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex")
      .slice(0, 20),
  });
}
export function reviewSuggestions(
  workflow: Workflow,
  ids: string[],
  action: Workflow["events"][number]["action"],
  actor: string,
  at = new Date().toISOString(),
) {
  const next = workflowSchema.parse(workflow);
  if (!ids.length || ids.length > 25 || new Set(ids).size !== ids.length)
    throw new Error("Review 1–25 unique suggestions per operation");
  for (const id of ids) {
    if (!next.suggestions.some((item) => item.id === id))
      throw new Error("Unknown suggestion");
    const previous = next.events.filter((event) => event.id === id).at(-1);
    if (action === "rolled-back" && previous?.action !== "approved")
      throw new Error("Only approved suggestions can be rolled back");
    next.events.push({ id, action, actor, at });
  }
  return workflowSchema.parse(next);
}
export function approvedExport(workflow: Workflow) {
  return workflow.suggestions.filter(
    (item) =>
      workflow.events.filter((event) => event.id === item.id).at(-1)?.action ===
      "approved",
  );
}
