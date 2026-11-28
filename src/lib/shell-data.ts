// 全站外壳数据（issue #34）：侧边栏分类项与工具 slug → 分类映射。
// 在服务端（layout / not-found）构建一次，以 props 传给客户端外壳，
// 避免客户端组件直接引入整个工具目录。
import { categories } from "@/data/categories";
import type { IconKey } from "@/data/types";
import { toolRegistry } from "@/lib/tool-registry";

export interface SidebarCategoryItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconKey;
  readonly count: number;
}

export const sidebarCategories: readonly SidebarCategoryItem[] = categories.map((category) => ({
  id: category.id,
  icon: category.icon,
  label: category.label,
  count: toolRegistry.categoryCount(category.id),
}));

// 工具页按所属分类高亮侧边栏（issue #34 决策 4）。
export const toolCategoryBySlug: Readonly<Record<string, string>> = Object.fromEntries(
  toolRegistry.all().map((tool) => [tool.slug, tool.category]),
);
