export const categoryIds = [
  "nav",
  "pdf",
  "image",
  "media",
  "dev",
  "chinese",
  "life",
  "finance",
  "css",
  "ee",
  "puzzle",
] as const;

// The registry is deliberately open-ended: the catalog is data-driven and may
// add a category without requiring every client component to be rewritten.
export type CategoryId = string;

export type IconKey =
  | "all"
  | "image"
  | "code"
  | "pdf"
  | "text"
  | "calculator"
  | "brackets"
  | "arrows"
  | "clock"
  | "copy"
  | "scissors"
  | "percent"
  | "calendar"
  | "circuitry"
  | "arrow-left"
  | "arrow-right"
  | "shield";

// Executors are stable group identifiers derived from executor-manifest.ts,
// never React component references.
import type { ActiveToolExecutorId, ToolCoverage, ToolExecutorId } from "./executor-manifest";

export type { ActiveToolExecutorId, ToolCoverage, ToolExecutorId };

export interface ToolDefinition {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  category: CategoryId;
  categoryLabel: string;
  keywords: readonly string[];
  icon: IconKey;
  color: string;
  executor: ToolExecutorId;
  privacy: "browser-local";
  privacyNote: string;
  seoTitle: string;
  seoDescription: string;
  featured?: boolean;
  coverage: ToolCoverage;
}
