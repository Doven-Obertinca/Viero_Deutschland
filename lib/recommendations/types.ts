import type { Product } from "../shopware/types";
export type RecommendationKind =
  "required" | "accessory" | "enhancement" | "discovery";
export type ProjectContext = {
  area: string;
  finish: string;
  surface?: number;
  substrate?: string;
  notes?: string;
};
export type Recommendation = {
  product: Product;
  kind: RecommendationKind;
  reason: string;
  compatibility: "verified" | "unverified";
  source: "shopware" | "documented-rule" | "properties" | "catalog";
  sourceProductId?: string;
  evidence?: string;
  priority: number;
  applications: string[];
};
export type RecommendationView = Omit<Recommendation, "product"> & {
  id: string;
  familyId: string;
  name: string;
  href: string;
  image: string | null;
  price: number;
  currency: string;
  taxState?: string;
  available: boolean;
  quantity: number;
  requiresSelection: boolean;
  options: string[];
};
