import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { sidebarCategories, toolCategoryBySlug } from "@/lib/shell-data";

// 404 纳入全站共享外壳（issue #34 决策 1）：根 not-found 同时覆盖未匹配
// 路由与分类/工具页 notFound()，自身渲染 AppShell 提供顶栏与侧边栏。
export default function NotFound() {
  return (
    <AppShell sidebarCategories={sidebarCategories} toolCategoryBySlug={toolCategoryBySlug}>
      <section className="empty-state-large not-found-state"><strong>没有找到这个工具</strong><span>链接可能已失效，返回首页继续浏览。</span><Link className="primary-button" href="/">返回工具箱</Link></section>
    </AppShell>
  );
}
