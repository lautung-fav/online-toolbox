// 全站外壳数据（issue #34）：侧边栏分类项与工具 slug → 分类映射。
// 在服务端（layout / not-found）构建一次，以 props 传给客户端外壳，
// 避免客户端组件直接引入整个工具目录。
import packageJson from "../../package.json";
import { categories } from "@/data/categories";
import type { IconKey } from "@/data/types";
import { toolRegistry } from "@/lib/tool-registry";

export interface SidebarCategoryItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconKey;
  readonly count: number;
}

// layout → AppShell → SidebarNav 结伴传递的三份外壳数据捆为一个类型，
// 消掉调用点的多 props，并确保跨边界数据仅含可序列化原始值。
export interface ShellData {
  readonly sidebarCategories: readonly SidebarCategoryItem[];
  readonly toolCategoryBySlug: Readonly<Record<string, string>>;
  readonly version: string;
}

const sidebarCategories: readonly SidebarCategoryItem[] = categories.map((category) => ({
  id: category.id,
  icon: category.icon,
  label: category.label,
  count: toolRegistry.categoryCount(category.id),
}));

// 工具页按所属分类高亮侧边栏（issue #34 决策 4）。
const toolCategoryBySlug: Readonly<Record<string, string>> = Object.fromEntries(
  toolRegistry.all().map((tool) => [tool.slug, tool.category]),
);

export const shellData: ShellData = {
  sidebarCategories,
  toolCategoryBySlug,
  version: packageJson.version,
};
