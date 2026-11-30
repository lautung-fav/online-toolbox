"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowRight,
  CaretDown,
  Check,
  Fire,
  MagnifyingGlass,
  Plus,
  ShieldCheck,
  Shuffle,
  Star,
} from "@phosphor-icons/react";
import type { ToolDefinition } from "@/data/types";
import {
  hasPopularityData,
  popularityStore,
  refreshPopularity,
  sortToolsByPopularity,
} from "@/lib/popular-tools";
import type { PopularityIndex } from "@/lib/popular-tools";
import { parseHomeViewParam, type HomeView } from "@/lib/shell-navigation";
import { toolRegistry } from "@/lib/tool-registry";
import { resolveOrderedTools, visitorStore } from "@/lib/visitor-state";
import { ToolIcon } from "./icon";

// 首页 ?view= 读取（issue #34）：收拢在独立 Suspense 子组件内，避免静态渲染时 CSR 裁剪波及首页正文。
function HomeViewParam({ onView }: { onView: (view: HomeView) => void }) {
  const searchParams = useSearchParams();
  const view = parseHomeViewParam(searchParams.get("view"));

  useEffect(() => {
    onView(view);
  }, [onView, view]);

  return null;
}

function IconBox({
  icon,
  color,
  size = 22,
}: Pick<ToolDefinition, "icon" | "color"> & { size?: number }) {
  return (
    <span
      className="icon-box"
      style={{ "--icon-color": color } as React.CSSProperties}
    >
      <ToolIcon color={color} icon={icon} size={size} />
    </span>
  );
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
      <Link
        className="tool-card-link"
        href={`/tools/${tool.slug}`}
        onClick={() => onOpen(tool)}
      >
        <IconBox color={tool.color} icon={tool.icon} size={compact ? 21 : 23} />
        <span className="tool-card-title">{tool.shortTitle}</span>
      </Link>
      {compact && (
        <button
          aria-label={
            isFavorite ? `取消收藏 ${tool.title}` : `收藏 ${tool.title}`
          }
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

// 首页正文（issue #34 决策 3/4）：顶栏与侧边栏由共享外壳提供；分类点击
// 改为跳转分类页（侧边栏承担分类导航），首页不再有筛选逻辑；收藏/最近
// 使用视图由 /?view= 参数驱动（HomeViewParam 客户端读取）。
export function HomeClient({
  popularity,
}: {
  popularity?: PopularityIndex | null;
}) {
  const [viewMode, setViewMode] = useState<HomeView>("all");
  const { favoriteIds, recentIds } = useSyncExternalStore(
    visitorStore.subscribe,
    visitorStore.getSnapshot,
    visitorStore.getServerSnapshot
  );
  const livePopularity = useSyncExternalStore(
    popularityStore.subscribe,
    popularityStore.getSnapshot,
    popularityStore.getServerSnapshot
  );
  const effectivePopularity =
    popularity !== undefined ? popularity : livePopularity;
  const [manageFavorites, setManageFavorites] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [toast, setToast] = useState("");
  const [recommendationOffset, setRecommendationOffset] = useState(0);

  useEffect(() => {
    if (popularity !== undefined) return undefined;
    const controller = new AbortController();
    void refreshPopularity(popularityStore, { signal: controller.signal });
    return () => controller.abort();
  }, [popularity]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toolItems = toolRegistry.all();
  const toolById = useMemo(
    () => new Map(toolItems.map((tool) => [tool.id, tool])),
    [toolItems]
  );
  const favoriteTools = useMemo(
    () => resolveOrderedTools(favoriteIds, toolById),
    [favoriteIds, toolById]
  );
  const filteredTools = useMemo(() => {
    if (viewMode === "favorites") return favoriteTools;
    if (viewMode === "recent") return resolveOrderedTools(recentIds, toolById);
    return sortToolsByPopularity(toolItems, effectivePopularity);
  }, [
    effectivePopularity,
    favoriteTools,
    recentIds,
    toolById,
    toolItems,
    viewMode,
  ]);
  const recommendationTools = [
    "image-convert",
    "base64",
    "calculator",
    "regex",
    "bmi",
  ]
    .map((id) => toolById.get(id))
    .filter((tool): tool is ToolDefinition => Boolean(tool));
  const rotatedRecommendations = recommendationTools.map(
    (_, index) =>
      recommendationTools[
        (index + recommendationOffset) % recommendationTools.length
      ]
  );
  const visibleTools =
    showAll || viewMode !== "all" ? filteredTools : filteredTools.slice(0, 8);
  const activeLabel =
    viewMode === "favorites"
      ? "我的收藏"
      : viewMode === "recent"
        ? "最近使用"
        : "全部工具";
  // 热门工具标注（见 GLOSSARY.md）：仅在有热度数据时显示，否则排序已退化为目录序。
  const showPopularityHint =
    hasPopularityData(effectivePopularity) && viewMode === "all";

  const showToast = (message: string) => setToast(message);
  const openTool = (tool: ToolDefinition) => {
    visitorStore.recordRecent(tool.id);
  };
  const toggleFavorite = (id: string) => {
    const tool = toolById.get(id);
    const nowFavorite = visitorStore.toggleFavorite(id);
    showToast(
      nowFavorite
        ? `已收藏「${tool?.title ?? "工具"}」`
        : `已取消收藏「${tool?.title ?? "工具"}」`
    );
  };

  return (
    <>
      <Suspense fallback={null}>
        <HomeViewParam onView={setViewMode} />
      </Suspense>

      <section
        aria-labelledby="favorites-heading"
        className="favorites-section"
      >
        <div className="section-heading">
          <h2 id="favorites-heading">常用收藏</h2>
          <button
            className={`text-button ${manageFavorites ? "is-active" : ""}`}
            onClick={() => setManageFavorites((value) => !value)}
            type="button"
          >
            {manageFavorites ? "完成" : "管理"}
          </button>
        </div>
        <div className="favorite-grid">
          {favoriteTools.map((tool) => (
            <ToolCard
              compact
              isFavorite={favoriteIds.includes(tool.id)}
              key={tool.id}
              onOpen={openTool}
              onToggleFavorite={toggleFavorite}
              tool={tool}
            />
          ))}
          {favoriteTools.length < 9 && (
            <Link
              className="tool-card add-favorite"
              href="/"
              onClick={() => showToast("点击工具右上角的星标即可收藏")}
            >
              <Plus size={23} />
              <span className="tool-card-title">添加收藏</span>
            </Link>
          )}
        </div>
        {manageFavorites && (
          <p className="helper-note">
            <Star size={14} weight="fill" />{" "}
            点击工具右上角的星标即可移除或重新收藏
          </p>
        )}
      </section>

      <div className="content-grid">
        <section aria-labelledby="tools-heading" className="tools-panel">
          <div className="panel-header">
            <h2 id="tools-heading">{activeLabel}</h2>
            <div className="panel-header-meta">
              {showPopularityHint && (
                <span className="popularity-hint">
                  <Fire size={12} weight="fill" /> 热门 · 按最近 30 天使用量排序
                </span>
              )}
              <span className="result-count">
                {filteredTools.length} 个工具
              </span>
            </div>
          </div>
          {visibleTools.length > 0 ? (
            <div className="tool-list">
              {visibleTools.map((tool) => {
                const isFavorite = favoriteIds.includes(tool.id);
                return (
                  <div className="tool-row" key={tool.id}>
                    <Link
                      className="tool-row-main"
                      href={`/tools/${tool.slug}`}
                      onClick={() => openTool(tool)}
                    >
                      <IconBox color={tool.color} icon={tool.icon} size={22} />
                      <span className="tool-row-copy">
                        <strong>{tool.title}</strong>
                        <span>{tool.description}</span>
                      </span>
                      <span className="tool-row-category">
                        {tool.categoryLabel}
                      </span>
                      <span className="tool-row-open">
                        打开 <ArrowRight size={15} weight="bold" />
                      </span>
                    </Link>
                    <button
                      aria-label={
                        isFavorite
                          ? `取消收藏 ${tool.title}`
                          : `收藏 ${tool.title}`
                      }
                      aria-pressed={isFavorite}
                      className={`favorite-toggle tool-row-favorite ${isFavorite ? "is-favorite" : ""}`}
                      onClick={() => toggleFavorite(tool.id)}
                      type="button"
                    >
                      <Star
                        size={16}
                        weight={isFavorite ? "fill" : "regular"}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <MagnifyingGlass size={28} />
              <strong>
                {viewMode === "favorites" ? "还没有收藏工具" : "暂无最近使用"}
              </strong>
              <span>
                {viewMode === "favorites"
                  ? "点击工具右侧的星标即可添加收藏。"
                  : "打开任意工具后会记录在这里。"}
              </span>
              <Link href="/">浏览全部工具</Link>
            </div>
          )}
          {viewMode === "all" && filteredTools.length > 8 && (
            <button
              className="show-all-button"
              onClick={() => setShowAll((value) => !value)}
              type="button"
            >
              {showAll ? "收起工具" : `查看全部 ${toolItems.length} 个工具`}{" "}
              <CaretDown className={showAll ? "rotate-180" : ""} size={16} />
            </button>
          )}
        </section>

        <aside aria-labelledby="recommend-heading" className="recommend-panel">
          <div className="panel-header">
            <h2 id="recommend-heading">今日推荐</h2>
            <button
              className="refresh-button"
              onClick={() =>
                setRecommendationOffset(
                  (value) => (value + 1) % recommendationTools.length
                )
              }
              type="button"
            >
              <Shuffle size={14} /> 换一换
            </button>
          </div>
          <div className="recommend-list">
            {rotatedRecommendations.map((tool) => (
              <Link
                className="recommend-item"
                href={`/tools/${tool.slug}`}
                key={tool.id}
                onClick={() => openTool(tool)}
              >
                <IconBox color={tool.color} icon={tool.icon} size={21} />
                <span className="recommend-copy">
                  <strong>{tool.title}</strong>
                  <span>{tool.description}</span>
                  <em>{tool.categoryLabel}</em>
                </span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </aside>
      </div>

      <section aria-labelledby="new-heading" className="new-section">
        <div className="panel-header">
          <h2 id="new-heading">工具精选</h2>
          <Link className="refresh-button" href="/search">
            查看工具目录 <ArrowRight size={14} />
          </Link>
        </div>
        <div className="new-grid">
          {["time-calc", "pdf-split", "regex", "image-convert"].map((id) => {
            const tool = toolById.get(id);
            return tool ? (
              <Link
                className="new-card"
                href={`/tools/${tool.slug}`}
                key={tool.id}
                onClick={() => openTool(tool)}
              >
                <IconBox color={tool.color} icon={tool.icon} size={22} />
                <span>
                  <strong>{tool.title}</strong>
                  <em>{tool.description}</em>
                </span>
              </Link>
            ) : null;
          })}
        </div>
      </section>
      <footer className="footer-note">
        <ShieldCheck size={15} /> 浏览器本地处理 · 无需登录 ·
        不上传原始文本和文件
      </footer>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} weight="bold" /> {toast}
        </div>
      )}
    </>
  );
}
