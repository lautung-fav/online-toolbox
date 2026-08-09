"use client";

import { Moon, Star, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTheme } from "./theme-provider";

const favoritesStorageKey = "toolbox:favorites:v2";

export function ToolPageActions({ toolId, toolTitle }: { toolId: string; toolTitle: string }) {
  const [favorite, setFavorite] = useState(false);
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
