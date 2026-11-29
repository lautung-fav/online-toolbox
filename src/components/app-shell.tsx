"use client";

import { List, Moon, Sun, Toolbox } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import type { ShellData } from "@/lib/shell-data";
import { SidebarNav } from "./sidebar-nav";
import { useTheme } from "./theme-provider";
import { TopbarSearch, TopbarSearchFallback } from "./topbar-search";

interface AppShellProps {
  children: React.ReactNode;
  shell: ShellData;
}

// 全站共享外壳（issue #34 决策 2/3/6）：顶栏三件套（品牌 + 全站搜索框 +
// 主题按钮）+ 持久侧边栏 + 内容区。children 由服务端 layout 传入，页面
// 内容保持服务端渲染（ADR-0001）；客户端状态只限主题按钮、收藏计数、
// 抽屉开关与搜索框。
export function AppShell({ children, shell }: AppShellProps) {
  const pathname = usePathname();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const drawerOpen = openForPath === pathname;
  const { darkMode, toggleTheme } = useTheme();
  const closeDrawer = useCallback(() => setOpenForPath(null), []);

  // ≤900px 抽屉：ESC 关闭（issue #34 决策 6）。
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenForPath(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand-area">
          <button aria-controls="sidebar-nav" aria-expanded={drawerOpen} aria-label="打开导航菜单" className="topbar-menu-button" onClick={() => setOpenForPath(pathname)} type="button"><List aria-hidden="true" size={20} /></button>
          <Link className="brand-area" href="/">
            <span className="brand-mark"><Toolbox aria-hidden="true" size={21} weight="duotone" /></span>
            <span className="brand-name">工具箱</span>
          </Link>
        </div>
        <Suspense fallback={<TopbarSearchFallback />}><TopbarSearch /></Suspense>
        <div className="top-actions">
          <button aria-label="切换主题" className="top-action" onClick={toggleTheme} type="button">{darkMode ? <Moon aria-hidden="true" size={18} /> : <Sun aria-hidden="true" size={18} />} <span>主题</span></button>
        </div>
      </header>
      <div className="workspace">
        {drawerOpen && <div aria-hidden="true" className="sidebar-backdrop" onClick={closeDrawer} />}
        <SidebarNav onClose={closeDrawer} open={drawerOpen} shell={shell} />
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
