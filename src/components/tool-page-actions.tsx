"use client";

import { Star } from "@phosphor-icons/react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { visitorStore } from "@/lib/visitor-state";

// 工具页头部动作（issue #34 决策 3/5）：主题切换收拢到共享顶栏，此处只
// 保留收藏；使用事件上报（docs/adr/0002）随挂载发生，必须保留。
export function ToolPageActions({ toolId, toolTitle }: { toolId: string; toolTitle: string }) {
  const { favoriteIds } = useSyncExternalStore(
    visitorStore.subscribe,
    visitorStore.getSnapshot,
    visitorStore.getServerSnapshot,
  );
  const favorite = favoriteIds.includes(toolId);
  const reportedSlugRef = useRef<string | null>(null);

  useEffect(() => {
    visitorStore.recordRecent(toolId);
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

  const toggleFavorite = () => {
    visitorStore.toggleFavorite(toolId);
  };

  return <div className="tool-header-actions"><button aria-label={favorite ? `取消收藏 ${toolTitle}` : `收藏 ${toolTitle}`} aria-pressed={favorite} className={`tool-action-button ${favorite ? "is-active" : ""}`} onClick={toggleFavorite} type="button"><Star size={18} weight={favorite ? "fill" : "regular"} /> 收藏</button></div>;
}
