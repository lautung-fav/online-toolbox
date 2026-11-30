"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useSyncExternalStore } from "react";
import { CaretLeft, Clock, Star, Tag } from "@phosphor-icons/react";
import {
  activeCategoryFor,
  parseHomeViewParam,
  type HomeView,
} from "@/lib/shell-navigation";
import type { ShellData } from "@/lib/shell-data";
import { countValidIds, visitorStore } from "@/lib/visitor-state";
import { ToolIcon } from "./icon";

// 收藏计数是设备本地状态（GLOSSARY.md：收藏）：直接订阅访客状态模块，
// 并按 shell.toolCategoryBySlug 过滤失效 ID，避免计数与收藏列表漂移。
function FavoriteCount({
  toolCategoryBySlug,
}: {
  toolCategoryBySlug: Readonly<Record<string, string>>;
}) {
  const { favoriteIds } = useSyncExternalStore(
    visitorStore.subscribe,
    visitorStore.getSnapshot,
    visitorStore.getServerSnapshot
  );
  return (
    <span className="sidebar-count">
      {countValidIds(favoriteIds, toolCategoryBySlug)}
    </span>
  );
}

function SidebarPersonalLinksList({
  activeView,
  onClose,
  toolCategoryBySlug,
}: {
  activeView: HomeView;
  onClose: () => void;
  toolCategoryBySlug: Readonly<Record<string, string>>;
}) {
  const favActive = activeView === "favorites";
  const recentActive = activeView === "recent";

  return (
    <>
      <Link
        aria-current={favActive ? "page" : undefined}
        className={`sidebar-item ${favActive ? "is-active" : ""}`}
        href="/?view=favorites"
        onClick={onClose}
      >
        <Star
          aria-hidden="true"
          size={19}
          weight={favActive ? "fill" : "regular"}
        />
        <span>我的收藏</span>
        <FavoriteCount toolCategoryBySlug={toolCategoryBySlug} />
      </Link>
      <Link
        aria-current={recentActive ? "page" : undefined}
        className={`sidebar-item ${recentActive ? "is-active" : ""}`}
        href="/?view=recent"
        onClick={onClose}
      >
        <Clock
          aria-hidden="true"
          size={19}
          weight={recentActive ? "fill" : "regular"}
        />
        <span>最近使用</span>
      </Link>
    </>
  );
}

function SidebarPersonalLinks({
  pathname,
  onClose,
  toolCategoryBySlug,
}: {
  pathname: string;
  onClose: () => void;
  toolCategoryBySlug: Readonly<Record<string, string>>;
}) {
  const searchParams = useSearchParams();
  const activeView: HomeView =
    pathname === "/" ? parseHomeViewParam(searchParams.get("view")) : "all";
  return (
    <SidebarPersonalLinksList
      activeView={activeView}
      onClose={onClose}
      toolCategoryBySlug={toolCategoryBySlug}
    />
  );
}

interface SidebarNavProps {
  shell: ShellData;
  open: boolean;
  onClose: () => void;
}

// 全站持久侧边栏（issue #34 决策 4）：分类导航（11 个分类 + 计数）链接
// 到 /category/[slug]，分隔线下方"我的收藏/最近使用"跳 /?view=…。
// 高亮用 usePathname：分类页高亮当前分类，工具页按所属分类高亮；
// 个人视图高亮通过独立的 Suspense 子组件读取 ?view=，避免触发全站 CSR 裁剪。
export function SidebarNav({ shell, open, onClose }: SidebarNavProps) {
  const pathname = usePathname();
  const activeCategory = activeCategoryFor(pathname, shell.toolCategoryBySlug);
  const changelogActive = pathname === "/changelog";

  return (
    <aside className={`sidebar ${open ? "is-open" : ""}`} id="sidebar-nav">
      <nav aria-label="工具分类" className="sidebar-nav">
        <span className="nav-eyebrow">快速</span>
        {shell.sidebarCategories.map((category) => {
          const active = category.id === activeCategory;
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={`sidebar-item ${active ? "is-active" : ""}`}
              href={`/category/${category.id}`}
              key={category.id}
              onClick={onClose}
            >
              <ToolIcon
                icon={category.icon}
                size={19}
                weight={active ? "fill" : "regular"}
              />
              <span>{category.label}</span>
              <span className="sidebar-count">{category.count}</span>
            </Link>
          );
        })}
        <div className="sidebar-separator" />
        <Suspense
          fallback={
            <SidebarPersonalLinksList
              activeView="all"
              onClose={onClose}
              toolCategoryBySlug={shell.toolCategoryBySlug}
            />
          }
        >
          <SidebarPersonalLinks
            onClose={onClose}
            pathname={pathname}
            toolCategoryBySlug={shell.toolCategoryBySlug}
          />
        </Suspense>
      </nav>
      <div className="sidebar-footer">
        <Link
          aria-current={changelogActive ? "page" : undefined}
          className={`sidebar-version ${changelogActive ? "is-active" : ""}`}
          href="/changelog"
          onClick={onClose}
        >
          <Tag
            aria-hidden="true"
            size={17}
            weight={changelogActive ? "fill" : "regular"}
          />
          <span>更新日志</span>
          <span className="sidebar-version-tag">v{shell.version}</span>
        </Link>
        <button
          aria-label="收起导航菜单"
          className="sidebar-collapse"
          onClick={onClose}
          type="button"
        >
          <CaretLeft aria-hidden="true" size={16} />
          <span>收起菜单</span>
        </button>
      </div>
    </aside>
  );
}
