import { resolveToolExecution } from "./executor-manifest";
import { expandedCategorySeeds, expandedToolSeeds } from "./expanded-tool-seeds";
import type { IconKey, ToolDefinition } from "./types";

const categoryLabels = new Map(expandedCategorySeeds.map((category) => [category.id, category.label]));

const categoryIcons: Record<string, IconKey> = {
  nav: "code",
  pdf: "pdf",
  image: "image",
  media: "arrows",
  dev: "code",
  chinese: "text",
  life: "calculator",
  finance: "percent",
  css: "brackets",
  ee: "circuitry",
  puzzle: "all",
};

const categoryColors: Record<string, string> = {
  nav: "#1768ee",
  pdf: "#e6495b",
  image: "#1266f5",
  media: "#8b5cf6",
  dev: "#46556b",
  chinese: "#b7791f",
  life: "#00a889",
  finance: "#d97706",
  css: "#6657d9",
  ee: "#0891b2",
  puzzle: "#e05a33",
};

export const toolDefinitions = expandedToolSeeds.map((seed, index) => {
  const categoryLabel = categoryLabels.get(seed.categoryId) ?? seed.categoryId;
  const color = categoryColors[seed.categoryId] ?? "#46556b";
  const { executor, coverage } = resolveToolExecution(seed.slug);
  return {
    id: seed.slug,
    slug: seed.slug,
    title: seed.title,
    shortTitle: seed.title,
    description: seed.description,
    category: seed.categoryId,
    categoryLabel,
    keywords: seed.keywords,
    icon: categoryIcons[seed.categoryId] ?? "code",
    color,
    executor,
    privacy: "browser-local",
    privacyNote: "本工具的输入和文件只在当前浏览器内处理，不会上传到服务器。",
    seoTitle: `${seed.title} - 在线工具箱（浏览器本地处理）`,
    seoDescription: `${seed.description} 输入仅在当前浏览器内处理，无需登录。`,
    featured: index < 12,
    coverage,
  } satisfies ToolDefinition;
}) satisfies readonly ToolDefinition[];
