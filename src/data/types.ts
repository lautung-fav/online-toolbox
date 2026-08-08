export const categoryIds = ["text", "image", "developer", "pdf", "life"] as const;

export type CategoryId = (typeof categoryIds)[number];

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
  | "arrow-left"
  | "arrow-right"
  | "shield";

export type ToolExecutorId =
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
}
