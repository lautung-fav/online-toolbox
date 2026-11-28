"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CaretDown,
  Check,
  Clock,
  ClockCounterClockwise,
  Fire,
  MagnifyingGlass,
  Moon,
  Plus,
  ShieldCheck,
  Shuffle,
  Star,
  Sun,
  Toolbox,
  X,
} from "@phosphor-icons/react";
import { categories } from "@/data/categories";
import type { ToolDefinition } from "@/data/types";
import { isSearchShortcut } from "@/lib/keyboard";
import { sortToolsByPopularity } from "@/lib/popular-tools";
import type { PopularityIndex } from "@/lib/popular-tools";
import { toolRegistry } from "@/lib/tool-registry";
import { toggleId } from "@/lib/tool-utils";
import { ToolIcon } from "./icon";
import { useTheme } from "./theme-provider";

const defaultFavoriteIds: string[] = [];
const defaultRecentIds = ["image-compress", "json", "pdf-merge", "timestamp"];
const favoritesStorageKey = "toolbox:favorites:v2";

function IconBox({ icon, color, size = 22 }: Pick<ToolDefinition, "icon" | "color"> & { size?: number }) {
  return <span className="icon-box" style={{ "--icon-color": color } as React.CSSProperties}><ToolIcon color={color} icon={icon} size={size} /></span>;
}

function ToolCard({
  tool,
  isFavorite,
  onToggleFavorite,
  onOpen,
  compact = false,
}: {
  tool: ToolDefinition;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onOpen: (tool: ToolDefinition) => void;
  compact?: boolean;
}) {
  return (
    <article className={`tool-card ${compact ? "tool-card-compact" : ""}`}>
      <Link className="tool-card-link" href={`/tools/${tool.slug}`} onClick={() => onOpen(tool)}>
        <IconBox color={tool.color} icon={tool.icon} size={compact ? 21 : 23} />
        <span className="tool-card-title">{tool.shortTitle}</span>
      </Link>
      {compact && (
        <button
          aria-label={isFavorite ? `取消收藏 ${tool.title}` : `收藏 ${tool.title}`}
          aria-pressed={isFavorite}
          className={`favorite-toggle ${isFavorite ? "is-favorite" : ""}`}
          onClick={() => onToggleFavorite(tool.id)}
          type="button"
        >
          <Star size={16} weight={isFavorite ? "fill" : "regular"} />
        </button>
      )}
    </article>
  );
}

export function HomeClient({ popularity = null }: { popularity?: PopularityIndex | null }) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | ToolDefinition["category"]>("all");
  const [viewMode, setViewMode] = useState<"all" | "favorites" | "recent">("all");
  const [favoriteIds, setFavoriteIds] = useState(defaultFavoriteIds);
  const [recentIds, setRecentIds] = useState(defaultRecentIds);
  const [manageFavorites, setManageFavorites] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState("");
  const [recommendationOffset, setRecommendationOffset] = useState(0);
  const { darkMode, toggleTheme } = useTheme();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const storedFavorites = JSON.parse(localStorage.getItem(favoritesStorageKey) ?? "null");
        const storedRecent = JSON.parse(localStorage.getItem("toolbox:recent") ?? "null");
        if (Array.isArray(storedFavorites)) setFavoriteIds(storedFavorites.filter((id): id is string => typeof id === "string"));
        if (Array.isArray(storedRecent)) setRecentIds(storedRecent.filter((id): id is string => typeof id === "string"));
      } catch {
        // A blocked or malformed localStorage should not prevent using the tools.
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSearchShortcut(event)) {
        event.preventDefault();
        event.stopPropagation();
        searchRef.current?.focus();
        return;
      }
      if (event.key === "Escape" && document.activeElement === searchRef.current) {
        setQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(favoritesStorageKey, JSON.stringify(favoriteIds));
    localStorage.setItem("toolbox:recent", JSON.stringify(recentIds));
  }, [favoriteIds, hydrated, recentIds]);

  const toolItems = toolRegistry.all();
  const toolById = useMemo(() => new Map(toolItems.map((tool) => [tool.id, tool])), [toolItems]);
  const categoryItems = useMemo(
    () => [
      { id: "all" as const, label: "全部工具", count: toolItems.length, icon: "all" as const },
      ...categories.map((category) => ({ ...category, count: toolRegistry.categoryCount(category.id) })),
    ],
    [toolItems],
  );
  const favoriteTools = favoriteIds.map((id) => toolById.get(id)).filter((tool): tool is ToolDefinition => Boolean(tool));
  const filteredTools = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
    const matches = toolItems.filter((tool) => {
      const matchesCategory = activeCategory === "all" || tool.category === activeCategory;
      const matchesView = viewMode === "all" || (viewMode === "favorites" ? favoriteIds.includes(tool.id) : recentIds.includes(tool.id));
      const matchesQuery = !normalizedQuery || [tool.title, tool.description, tool.categoryLabel, ...tool.keywords].join(" ").toLocaleLowerCase("zh-CN").includes(normalizedQuery);
      return matchesCategory && matchesView && matchesQuery;
    });
    // Browsing views follow aggregate popularity; favorites/recency keep their own order.
    return viewMode === "all" ? sortToolsByPopularity(matches, popularity) : matches;
  }, [activeCategory, favoriteIds, popularity, query, recentIds, toolItems, viewMode]);
  const recommendationTools = ["image-convert", "base64", "calculator", "regex", "bmi"].map((id) => toolById.get(id)).filter((tool): tool is ToolDefinition => Boolean(tool));
  const rotatedRecommendations = recommendationTools.map((_, index) => recommendationTools[(index + recommendationOffset) % recommendationTools.length]);
  const visibleTools = showAll || query || activeCategory !== "all" || viewMode !== "all" ? filteredTools : filteredTools.slice(0, 8);
  const activeLabel = viewMode === "favorites" ? "我的收藏" : viewMode === "recent" ? "最近使用" : activeCategory === "all" ? "全部工具" : categories.find((category) => category.id === activeCategory)?.label;
  // 热门工具标注（见 CONTEXT.md）：仅在有热度数据时显示，否则排序已退化为目录序。
  const showPopularityHint = Boolean(popularity && Object.keys(popularity).length) && viewMode === "all" && activeCategory === "all" && !query;

  const showToast = (message: string) => setToast(message);
  const openTool = (tool: ToolDefinition) => {
    setRecentIds((current) => [tool.id, ...current.filter((id) => id !== tool.id)].slice(0, 8));
  };
  const toggleFavorite = (id: string) => {
    const tool = toolById.get(id);
    const wasFavorite = favoriteIds.includes(id);
    setFavoriteIds((current) => toggleId(current, id));
    showToast(wasFavorite ? `已取消收藏「${tool?.title ?? "工具"}」` : `已收藏「${tool?.title ?? "工具"}」`);
  };
  const selectCategory = (category: "all" | ToolDefinition["category"]) => {
    setActiveCategory(category);
    setViewMode("all");
    setShowAll(false);
  };
  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = query.trim();
    if (normalized) router.push(`/search?q=${encodeURIComponent(normalized)}`);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand-area" href="/">
          <span className="brand-mark"><Toolbox size={21} weight="duotone" /></span>
          <span className="brand-name">工具箱</span>
        </Link>
        <form className="search-bar" onSubmit={submitSearch} role="search">
          <MagnifyingGlass aria-hidden="true" size={19} />
          <input aria-keyshortcuts="Control+K Meta+K" aria-label="搜索工具" onChange={(event) => setQuery(event.target.value)} placeholder="快速启动：搜索工具（如：图片压缩、PDF 合并）" ref={searchRef} value={query} />
          <kbd className="search-shortcut">Ctrl K</kbd>
          {query && <button aria-label="清空搜索" className="search-clear" onClick={() => setQuery("")} type="button"><X size={14} /></button>}
        </form>
        <div className="top-actions">
          <button aria-label="查看收藏" className="top-action" onClick={() => { setViewMode("favorites"); setActiveCategory("all"); }} type="button"><Star size={18} /> <span>收藏</span></button>
          <button aria-label="查看历史" className="top-action" onClick={() => { setViewMode("recent"); setActiveCategory("all"); }} type="button"><ClockCounterClockwise size={18} /> <span>历史</span></button>
          <button aria-label="切换主题" className="top-action" onClick={toggleTheme} type="button">{darkMode ? <Moon size={18} /> : <Sun size={18} />} <span>主题</span></button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <nav aria-label="工具分类" className="sidebar-nav">
            <span className="nav-eyebrow">快速</span>
            {categoryItems.map((item) => {
              const active = viewMode === "all" && activeCategory === item.id;
              return <button aria-current={active ? "page" : undefined} aria-label={item.label} className={`sidebar-item ${active ? "is-active" : ""}`} key={item.id} onClick={() => selectCategory(item.id)} type="button"><ToolIcon icon={item.icon} size={19} weight={active ? "fill" : "regular"} /><span>{item.label}</span><span className="sidebar-count">{item.count}</span></button>;
            })}
            <div className="sidebar-separator" />
            <button aria-label="我的收藏" className={`sidebar-item ${viewMode === "favorites" ? "is-active" : ""}`} onClick={() => { setViewMode("favorites"); setActiveCategory("all"); }} type="button"><Star size={19} weight={viewMode === "favorites" ? "fill" : "regular"} /><span>我的收藏</span><span className="sidebar-count">{favoriteIds.length}</span></button>
            <button aria-label="最近使用" className={`sidebar-item ${viewMode === "recent" ? "is-active" : ""}`} onClick={() => { setViewMode("recent"); setActiveCategory("all"); }} type="button"><Clock size={19} weight={viewMode === "recent" ? "fill" : "regular"} /><span>最近使用</span></button>
          </nav>
          <button aria-label="切换主题" className="sidebar-theme" onClick={toggleTheme} type="button">{darkMode ? <Moon size={18} /> : <Sun size={18} />}<span>{darkMode ? "深色模式" : "浅色模式"}</span><ArrowRight size={15} /></button>
        </aside>

        <main className="main-content">
          <section aria-labelledby="favorites-heading" className="favorites-section">
            <div className="section-heading"><h2 id="favorites-heading">常用收藏</h2><button className={`text-button ${manageFavorites ? "is-active" : ""}`} onClick={() => setManageFavorites((value) => !value)} type="button">{manageFavorites ? "完成" : "管理"}</button></div>
            <div className="favorite-grid">
              {favoriteTools.map((tool) => <ToolCard compact isFavorite={favoriteIds.includes(tool.id)} key={tool.id} onOpen={openTool} onToggleFavorite={toggleFavorite} tool={tool} />)}
              {favoriteTools.length < 9 && <button className="tool-card add-favorite" onClick={() => { setViewMode("all"); setActiveCategory("all"); showToast("点击工具右上角的星标即可收藏"); }} type="button"><Plus size={23} /><span className="tool-card-title">添加收藏</span></button>}
            </div>
            {manageFavorites && <p className="helper-note"><Star size={14} weight="fill" /> 点击工具右上角的星标即可移除或重新收藏</p>}
          </section>

          <div className="content-grid">
            <section aria-labelledby="tools-heading" className="tools-panel">
              <div className="panel-header"><h2 id="tools-heading">{activeLabel}</h2><div className="panel-header-meta">{showPopularityHint && <span className="popularity-hint"><Fire size={12} weight="fill" /> 热门 · 按最近 30 天使用量排序</span>}<span className="result-count">{filteredTools.length} 个工具</span></div></div>
              <div aria-label="工具分类筛选" className="category-tabs" role="tablist">
                {categoryItems.map((item) => <button aria-selected={viewMode === "all" && activeCategory === item.id} className={`category-tab ${viewMode === "all" && activeCategory === item.id ? "is-active" : ""}`} key={item.id} onClick={() => selectCategory(item.id)} role="tab" type="button">{item.label}</button>)}
              </div>
              {visibleTools.length > 0 ? (
                <div className="tool-list">
                  {visibleTools.map((tool) => {
                    const isFavorite = favoriteIds.includes(tool.id);
                    return (
                      <div className="tool-row" key={tool.id}>
                        <Link className="tool-row-main" href={`/tools/${tool.slug}`} onClick={() => openTool(tool)}>
                          <IconBox color={tool.color} icon={tool.icon} size={22} />
                          <span className="tool-row-copy"><strong>{tool.title}</strong><span>{tool.description}</span></span>
                          <span className="tool-row-category">{tool.categoryLabel}</span>
                          <span className="tool-row-open">打开 <ArrowRight size={15} weight="bold" /></span>
                        </Link>
                        <button
                          aria-label={isFavorite ? `取消收藏 ${tool.title}` : `收藏 ${tool.title}`}
                          aria-pressed={isFavorite}
                          className={`favorite-toggle tool-row-favorite ${isFavorite ? "is-favorite" : ""}`}
                          onClick={() => toggleFavorite(tool.id)}
                          type="button"
                        >
                          <Star size={16} weight={isFavorite ? "fill" : "regular"} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : <div className="empty-state"><MagnifyingGlass size={28} /><strong>{viewMode === "favorites" ? "还没有收藏工具" : "没有找到匹配的工具"}</strong><span>{viewMode === "favorites" ? "点击工具右侧的星标即可添加收藏。" : "试试其他关键词，或者清除当前筛选条件"}</span><button onClick={() => { setQuery(""); setActiveCategory("all"); setViewMode("all"); }} type="button">{viewMode === "favorites" ? "浏览全部工具" : "清除筛选"}</button></div>}
              {!query && activeCategory === "all" && viewMode === "all" && filteredTools.length > 8 && <button className="show-all-button" onClick={() => setShowAll((value) => !value)} type="button">{showAll ? "收起工具" : `查看全部 ${toolItems.length} 个工具`} <CaretDown className={showAll ? "rotate-180" : ""} size={16} /></button>}
            </section>

            <aside aria-labelledby="recommend-heading" className="recommend-panel">
              <div className="panel-header"><h2 id="recommend-heading">今日推荐</h2><button className="refresh-button" onClick={() => setRecommendationOffset((value) => (value + 1) % recommendationTools.length)} type="button"><Shuffle size={14} /> 换一换</button></div>
              <div className="recommend-list">{rotatedRecommendations.map((tool) => <Link className="recommend-item" href={`/tools/${tool.slug}`} key={tool.id} onClick={() => openTool(tool)}><IconBox color={tool.color} icon={tool.icon} size={21} /><span className="recommend-copy"><strong>{tool.title}</strong><span>{tool.description}</span><em>{tool.categoryLabel}</em></span><ArrowRight size={16} /></Link>)}</div>
            </aside>
          </div>

          <section aria-labelledby="new-heading" className="new-section"><div className="panel-header"><h2 id="new-heading">工具精选</h2><Link className="refresh-button" href="/search">查看工具目录 <ArrowRight size={14} /></Link></div><div className="new-grid">{["time-calc", "pdf-split", "regex", "image-convert"].map((id) => { const tool = toolById.get(id); return tool ? <Link className="new-card" href={`/tools/${tool.slug}`} key={tool.id} onClick={() => openTool(tool)}><IconBox color={tool.color} icon={tool.icon} size={22} /><span><strong>{tool.title}</strong><em>{tool.description}</em></span></Link> : null; })}</div></section>
          <footer className="footer-note"><ShieldCheck size={15} /> 浏览器本地处理 · 无需登录 · 不上传原始文本和文件</footer>
        </main>
      </div>
      {toast && <div className="toast" role="status"><Check size={16} weight="bold" /> {toast}</div>}
    </div>
  );
}
