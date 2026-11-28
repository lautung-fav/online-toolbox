import { AppShell } from "@/components/app-shell";
import { sidebarCategories, toolCategoryBySlug } from "@/lib/shell-data";

// 全站共享布局（issue #34 决策 1/2）：首页、分类页、搜索页、工具页与
// 404 全部经由本外壳渲染，顶栏与侧边栏在所有页面持久保留。外壳数据在
// 模块加载时构建一次，纯目录派生、无请求开销。
export default function ShellLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <AppShell sidebarCategories={sidebarCategories} toolCategoryBySlug={toolCategoryBySlug}>
      {children}
    </AppShell>
  );
}
