import { categories } from "@/data/categories";
import { validateExecutorManifest } from "@/data/executor-manifest";
import { toolDefinitions } from "@/data/tools";
import type { CategoryId, ToolDefinition } from "@/data/types";

export class ToolRegistry {
  private readonly tools: readonly ToolDefinition[];
  private readonly bySlug: ReadonlyMap<string, ToolDefinition>;

  constructor(tools: readonly ToolDefinition[]) {
    this.tools = tools;
    this.bySlug = new Map(tools.map((tool) => [tool.slug, tool]));
  }

  all(): readonly ToolDefinition[] {
    return this.tools;
  }

  getBySlug(slug: string): ToolDefinition | undefined {
    return this.bySlug.get(slug);
  }

  byCategory(category: CategoryId): readonly ToolDefinition[] {
    return this.tools.filter((tool) => tool.category === category);
  }

  search(query: string): readonly ToolDefinition[] {
    const normalized = query.trim().toLocaleLowerCase("zh-CN");
    if (!normalized) return this.tools;
    return this.tools.filter((tool) =>
      [tool.title, tool.description, tool.categoryLabel, ...tool.keywords]
        .join(" ")
        .toLocaleLowerCase("zh-CN")
        .includes(normalized),
    );
  }

  categoryCount(category: CategoryId): number {
    return this.byCategory(category).length;
  }
}

export const toolRegistry = new ToolRegistry(toolDefinitions);

export function validateToolRegistry(registry: ToolRegistry = toolRegistry): string[] {
  const errors: string[] = [];
  const tools = registry.all();
  const slugs = new Set<string>();

  for (const tool of tools) {
    if (slugs.has(tool.slug)) errors.push(`重复工具 slug: ${tool.slug}`);
    slugs.add(tool.slug);
    if (!categories.some((category) => category.id === tool.category)) {
      errors.push(`工具分类不存在: ${tool.slug}`);
    }
    if (!tool.title || !tool.description || !tool.seoTitle || !tool.seoDescription) {
      errors.push(`工具缺少页面或 SEO 文案: ${tool.slug}`);
    }
    if (tool.privacy !== "browser-local") errors.push(`工具不是本地处理: ${tool.slug}`);
    if (tool.coverage === "catalog-only" && tool.executor !== "catalog") {
      errors.push(`catalog-only 工具不能绑定执行分组: ${tool.slug} (${tool.executor})`);
    }
    if (tool.coverage !== "catalog-only" && tool.executor === "catalog") {
      errors.push(`已接入工具必须绑定活跃执行分组: ${tool.slug}`);
    }
  }

  for (const category of categories) {
    if (registry.categoryCount(category.id) === 0) {
      errors.push(`分类没有工具: ${category.id}`);
    }
  }

  errors.push(...validateExecutorManifest(slugs));

  return errors;
}
