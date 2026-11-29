import { getCategory } from "./categories";
import { resolveToolExecution } from "./executor-manifest";
import { expandedToolSeeds } from "./expanded-tool-seeds";
import type { ToolDefinition } from "./types";

export const toolDefinitions = expandedToolSeeds.map((seed, index) => {
  const category = getCategory(seed.categoryId);
  const { executor, coverage } = resolveToolExecution(seed.slug);
  return {
    id: seed.slug,
    slug: seed.slug,
    title: seed.title,
    shortTitle: seed.title,
    description: seed.description,
    category: seed.categoryId,
    categoryLabel: category?.label ?? seed.categoryId,
    keywords: seed.keywords,
    icon: category?.icon ?? "code",
    color: category?.color ?? "#46556b",
    executor,
    privacy: "browser-local",
    privacyNote: "本工具的输入和文件只在当前浏览器内处理，不会上传到服务器。",
    seoTitle: `${seed.title} - 在线工具箱（浏览器本地处理）`,
    seoDescription: `${seed.description} 输入仅在当前浏览器内处理，无需登录。`,
    featured: index < 12,
    coverage,
  } satisfies ToolDefinition;
}) satisfies readonly ToolDefinition[];
