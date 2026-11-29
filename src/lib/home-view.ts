// 首页浏览视图（issue #34）：侧边栏"我的收藏/最近使用"跳转 /?view=…，
// 首页客户端读取参数切换视图，不建新路由。
export type HomeView = "all" | "favorites" | "recent";

export function parseHomeViewParam(value: string | null | undefined): HomeView {
  return value === "favorites" || value === "recent" ? value : "all";
}
