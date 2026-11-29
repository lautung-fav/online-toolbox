// 全站外壳导航规则（issue #34）：首页视图参数解析、侧栏路由高亮、
// 搜索跳转地址拼装与全站搜索快捷键。

export type HomeView = "all" | "favorites" | "recent";

export function parseHomeViewParam(value: string | null | undefined): HomeView {
  return value === "favorites" || value === "recent" ? value : "all";
}

export function isSearchShortcut(event: {
  code: string;
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
}): boolean {
  const isK = event.key.toLowerCase() === "k" || event.code === "KeyK";
  return (event.ctrlKey || event.metaKey) && isK;
}

export function activeCategoryFor(
  pathname: string,
  toolCategoryBySlug: Readonly<Record<string, string>>,
): string | undefined {
  const categoryMatch = /^\/category\/([^/]+)$/.exec(pathname);
  if (categoryMatch) return categoryMatch[1];
  const toolMatch = /^\/tools\/([^/]+)$/.exec(pathname);
  if (toolMatch) {
    const slug = toolMatch[1];
    return Object.prototype.hasOwnProperty.call(toolCategoryBySlug, slug)
      ? toolCategoryBySlug[slug]
      : undefined;
  }
  return undefined;
}

export function buildSearchHref(query: string): string | null {
  const normalized = query.trim();
  return normalized ? `/search?q=${encodeURIComponent(normalized)}` : null;
}
