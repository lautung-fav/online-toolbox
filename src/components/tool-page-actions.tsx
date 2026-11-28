"use client";

import { Moon, Star, Sun } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "./theme-provider";

const favoritesStorageKey = "toolbox:favorites:v2";

export function ToolPageActions({ toolId, toolTitle }: { toolId: string; toolTitle: string }) {
  const [favorite, setFavorite] = useState(false);
  const reportedSlugRef = useRef<string | null>(null);
  const { darkMode, toggleTheme } = useTheme();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(favoritesStorageKey) ?? "[]");
        setFavorite(Array.isArray(stored) && stored.includes(toolId));
        const recent = JSON.parse(localStorage.getItem("toolbox:recent") ?? "[]");
        const recentIds = Array.isArray(recent) ? recent.filter((id): id is string => typeof id === "string") : [];
        localStorage.setItem("toolbox:recent", JSON.stringify([toolId, ...recentIds.filter((id) => id !== toolId)].slice(0, 8)));
      } catch {
        setFavorite(false);
      }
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

  const toggleFavorite = () => {
    setFavorite((current) => {
      let next = !current;
      try {
        const stored = JSON.parse(localStorage.getItem(favoritesStorageKey) ?? "[]");
        const ids = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
        const nextIds = next ? Array.from(new Set([...ids, toolId])) : ids.filter((id) => id !== toolId);
        localStorage.setItem(favoritesStorageKey, JSON.stringify(nextIds));
      } catch {
        next = current;
      }
      return next;
    });
  };

  return <div className="tool-header-actions"><button aria-label={favorite ? `取消收藏 ${toolTitle}` : `收藏 ${toolTitle}`} aria-pressed={favorite} className={`tool-action-button ${favorite ? "is-active" : ""}`} onClick={toggleFavorite} type="button"><Star size={18} weight={favorite ? "fill" : "regular"} /> 收藏</button><button aria-label="切换主题" className="tool-action-button" onClick={toggleTheme} type="button">{darkMode ? <Moon size={18} /> : <Sun size={18} />} 主题</button></div>;
}
