"use client";

import { Star } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { favoritesStorageKey, notifyFavoritesChanged, readStoredIdList, recentStorageKey, writeStoredIdList } from "@/lib/favorites";

// 工具页头部动作（issue #34 决策 3/5）：主题切换收拢到共享顶栏，此处只
// 保留收藏；使用事件上报（docs/adr/0002）随挂载发生，必须保留。
export function ToolPageActions({ toolId, toolTitle }: { toolId: string; toolTitle: string }) {
  const [favorite, setFavorite] = useState(false);
  const reportedSlugRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = readStoredIdList(favoritesStorageKey);
      setFavorite(stored ? stored.includes(toolId) : false);
      const recentIds = readStoredIdList(recentStorageKey) ?? [];
      writeStoredIdList(recentStorageKey, [toolId, ...recentIds.filter((id) => id !== toolId)].slice(0, 8));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [toolId]);

  // Popular-tools usage event: slug only, no user input (see docs/adr/0002).
  // The instance-level guard dedupes Strict Mode's double effect run while
  // still counting every real mount. Silently disabled when
  // NEXT_PUBLIC_STATS_URL is not configured.
  useEffect(() => {
    const statsUrl = process.env.NEXT_PUBLIC_STATS_URL;
    if (!statsUrl || reportedSlugRef.current === toolId) return;
    reportedSlugRef.current = toolId;
    try {
      const payload = JSON.stringify({ slug: toolId });
      if (typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(`${statsUrl}/events`, new Blob([payload], { type: "text/plain" }));
      } else {
        void fetch(`${statsUrl}/events`, { body: payload, headers: { "Content-Type": "text/plain" }, keepalive: true, method: "POST" });
      }
    } catch {
      // Reporting must never interfere with using the tool.
    }
  }, [toolId]);

  // 写入成功才更新状态，并向侧边栏广播收藏变更事件（即时刷新计数）。
  const toggleFavorite = () => {
    const next = !favorite;
    const ids = readStoredIdList(favoritesStorageKey) ?? [];
    const nextIds = next ? Array.from(new Set([...ids, toolId])) : ids.filter((id) => id !== toolId);
    if (writeStoredIdList(favoritesStorageKey, nextIds)) {
      notifyFavoritesChanged();
      setFavorite(next);
    }
  };

  return <div className="tool-header-actions"><button aria-label={favorite ? `取消收藏 ${toolTitle}` : `收藏 ${toolTitle}`} aria-pressed={favorite} className={`tool-action-button ${favorite ? "is-active" : ""}`} onClick={toggleFavorite} type="button"><Star size={18} weight={favorite ? "fill" : "regular"} /> 收藏</button></div>;
}
