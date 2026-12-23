// Transform an exported VIERO text or HTML Twig body locally. No Admin API writes.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function transferTemplate(body) {
  const condition =
    "{% if transaction.paymentMethod.technicalName == 'payment_prepayment' %}";
  const reference = "VIERO {{ order.orderNumber }}";
  const index = body.indexOf(condition);
  if (
    index < 0 ||
    body.split(condition).length !== 2 ||
    body.includes("direktueberweisung")
  )
    throw Error("Unexpected payment condition");
  const rest = body.slice(index + condition.length);
  const branch = rest.split(/{%\s*(?:else|elseif|endif)\b/)[0];
  if (
    branch.split(reference).length !== 2 ||
    body.split(reference).length !== 2
  )
    throw Error("Unexpected payment reference");
  return body
    .replace(
      condition,
      "{% if transaction.paymentMethod.technicalName in ['payment_prepayment', 'direktueberweisung'] %}",
    )
    .replace(
      reference,
      "{% if transaction.paymentMethod.technicalName == 'payment_prepayment' %}VIERO {% endif %}{{ order.orderNumber }}",
    );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.stdout.write(transferTemplate(readFileSync(0, "utf8")));
