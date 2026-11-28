"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CaretLeft, Clock, Star } from "@phosphor-icons/react";
import type { SidebarCategoryItem } from "@/lib/shell-data";
import { ToolIcon } from "./icon";

const favoritesStorageKey = "toolbox:favorites:v2";

// 收藏计数是设备本地状态（CONTEXT.md：收藏），随导航回到含首页在内的
// 任一页面时按当前路径刷新一次。
function FavoriteCount() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(favoritesStorageKey) ?? "null");
        setCount(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string").length : 0);
      } catch {
        setCount(0);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return <span className="sidebar-count">{count}</span>;
}

function activeCategoryFor(pathname: string, toolCategoryBySlug: Readonly<Record<string, string>>): string | undefined {
  const categoryMatch = /^\/category\/([^/]+)$/.exec(pathname);
  if (categoryMatch) return categoryMatch[1];
  const toolMatch = /^\/tools\/([^/]+)$/.exec(pathname);
  if (toolMatch) return toolCategoryBySlug[toolMatch[1]];
  return undefined;
}

interface SidebarNavProps {
  categories: readonly SidebarCategoryItem[];
  toolCategoryBySlug: Readonly<Record<string, string>>;
  open: boolean;
  onClose: () => void;
}

// 全站持久侧边栏（issue #34 决策 4）：分类导航（11 个分类 + 计数）链接
// 到 /category/[slug]，分隔线下方"我的收藏/最近使用"跳 /?view=…。
// 高亮用 usePathname：分类页高亮当前分类，工具页按所属分类高亮。
export function SidebarNav({ categories, toolCategoryBySlug, open, onClose }: SidebarNavProps) {
  const pathname = usePathname();
  const activeCategory = activeCategoryFor(pathname, toolCategoryBySlug);

  return (
    <aside className={`sidebar ${open ? "is-open" : ""}`}>
      <nav aria-label="工具分类" className="sidebar-nav">
        <span className="nav-eyebrow">快速</span>
        {categories.map((category) => {
          const active = category.id === activeCategory;
          return (
            <Link aria-current={active ? "page" : undefined} className={`sidebar-item ${active ? "is-active" : ""}`} href={`/category/${category.id}`} key={category.id} onClick={onClose}>
              <ToolIcon icon={category.icon} size={19} weight={active ? "fill" : "regular"} />
              <span>{category.label}</span>
              <span className="sidebar-count">{category.count}</span>
            </Link>
          );
        })}
        <div className="sidebar-separator" />
        <Link className="sidebar-item" href="/?view=favorites" onClick={onClose}><Star aria-hidden="true" size={19} /><span>我的收藏</span><FavoriteCount /></Link>
        <Link className="sidebar-item" href="/?view=recent" onClick={onClose}><Clock aria-hidden="true" size={19} /><span>最近使用</span></Link>
      </nav>
      <button aria-label="收起导航菜单" className="sidebar-collapse" onClick={onClose} type="button"><CaretLeft aria-hidden="true" size={16} /><span>收起菜单</span></button>
    </aside>
  );
}
