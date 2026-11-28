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

// Executors are stable identifiers, not React component references. Keeping
// this type open allows catalog-only entries and independently shipped tool
// modules to coexist during the staged expansion of the toolbox.
type KnownToolExecutorId =
  | "json-formatter"
  | "base64"
  | "word-count"
  | "image-compress"
  | "image-resize"
  | "image-convert"
  | "uuid-generator"
  | "timestamp-converter"
  | "regex-tester"
  | "pdf-merge"
  | "pdf-split"
  | "pdf-to-image"
  | "percentage"
  | "bmi"
  | "date-calculator";

export type ToolExecutorId = KnownToolExecutorId | (string & {});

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
  coverage?: "full" | "partial" | "catalog-only";
}
