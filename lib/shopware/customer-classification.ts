import { businessGroupId, standardGroupId } from "./guest";

export type CustomerClassificationInput = {
  id?: string;
  active?: boolean;
  accountType?: string;
  guest?: boolean;
  groupId?: string;
  requestedGroupId?: string | null;
} | null;

export type CustomerClassification =
  | "approved-business"
  | "pending-business"
  | "legacy-standard-price-business"
  | "private"
  | "ineligible";

export function classifyCustomer(
  customer: CustomerClassificationInput,
): CustomerClassification {
  if (!customer?.id || customer.active === false) return "ineligible";
  const standard = standardGroupId();

  if (customer.accountType === "business" && customer.guest === false) {
    if (
      customer.groupId === businessGroupId &&
      !customer.requestedGroupId
    )
      return "approved-business";
    if (
      customer.groupId === standard &&
      customer.requestedGroupId === businessGroupId
    )
      return "pending-business";
  }

  if (
    customer.active === true &&
    customer.accountType === "business" &&
    customer.guest === false &&
    customer.groupId === standard &&
    (customer.requestedGroupId === null ||
      customer.requestedGroupId === undefined)
  )
    return "legacy-standard-price-business";

  if (
    customer.accountType === "private" &&
    customer.groupId === standard &&
    !customer.requestedGroupId
  )
    return "private";

  return "ineligible";
}
